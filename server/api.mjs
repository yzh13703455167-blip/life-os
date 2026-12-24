import { randomBytes, randomUUID, createHash } from 'node:crypto'
import { asMember, rows } from './db.mjs'
import {
  evaluate,
  ingest,
  snapshot,
  contextOf,
  requireThat,
  HttpError,
  uuid,
  short,
} from './engine.mjs'
import { definitions, defaults, settingsOf, midnight, H, M } from './rules.mjs'
import { sleepStatus, syncSleep } from './health-sleep.mjs'
import { timeline } from './timeline.mjs'
import { provider, prepareTurn, streamTurn } from './provider.mjs'
export const hash = (t) => createHash('sha256').update(t).digest('hex')
const permissions = {
  capture: ['POST events'],
  health_sleep: ['POST health/sleep/samples'],
  companion: [
    'GET state',
    'GET anomalies',
    'GET context',
    'POST result',
    'POST feedback',
  ],
  assistant: ['GET context', 'GET anomalies', 'POST result'],
}
const tables = [
  'profiles',
  'devices',
  'events',
  'sessions',
  'alerts',
  'feedback',
  'messages',
  'outbox',
  'health_sleep_samples',
  'health_sleep_nights',
  'health_sleep_ids',
]
const json = (body, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  })
function validateSettings(input, old) {
  const out = structuredClone(settingsOf(old))
  for (const [key, v] of Object.entries(input)) {
    requireThat(Object.hasOwn(defaults, key), '未知设置')
    if (key === 'rules') {
      requireThat(v && typeof v === 'object', '规则格式错误')
      for (const [name, r] of Object.entries(v)) {
        const d = definitions[name]
        requireThat(
          Object.hasOwn(definitions, name) &&
            typeof r?.enabled === 'boolean' &&
            Number.isInteger(r.threshold) &&
            r.threshold >= d[2] &&
            r.threshold <= d[3],
          '规则阈值超出范围',
        )
        out.rules[name] = { enabled: r.enabled, threshold: r.threshold }
      }
    } else {
      if (['email', 'webhook', 'paused'].includes(key))
        requireThat(typeof v === 'boolean', '需要开关值')
      else if (['entertainment', 'shortVideo'].includes(key))
        requireThat(
          Array.isArray(v) && v.length <= 80 && v.every((x) => short(x, 80)),
          'App 列表无效',
        )
      else {
        const [min, max] = {
          cooldown: [5, 1440],
          repeat: [1, 3],
          quietStart: [0, 1439],
          quietEnd: [0, 1439],
          sleepMinutes: [60, 720],
        }[key]
        requireThat(
          Number.isInteger(v) && v >= min && v <= max,
          '设置超出允许范围',
        )
      }
      out[key] = v
    }
  }
  return out
}
async function readBody(req, limit = 16384) {
  requireThat(
    req.headers.get('content-type')?.split(';')[0] === 'application/json',
    '需要 JSON',
    415,
  )
  const reader = req.body?.getReader(),
    chunks = []
  let size = 0
  if (reader) {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length
      if (size > limit) {
        await reader.cancel()
        throw new HttpError(413, '请求过大')
      }
      chunks.push(value)
    }
  }
  let b
  try {
    b = JSON.parse(Buffer.concat(chunks).toString())
  } catch {
    throw new HttpError(400, 'JSON 无效')
  }
  requireThat(b && typeof b === 'object' && !Array.isArray(b), '需要 JSON 对象')
  return b
}
export function api({
  db,
  verifyOwner,
  clock = Date.now,
  integrations = {},
  model = provider,
}) {
  return async (req) => {
    try {
      const url = new URL(req.url),
        route = url.pathname.replace(/^\/api\/v1\//, ''),
        key = req.method + ' ' + route
      const token = req.headers
        .get('authorization')
        ?.match(/^Bearer (\S+)$/i)?.[1]
      requireThat(token && token.length <= 8192, '需要授权', 401)
      let user,
        scope = 'owner',
        digest
      if (token.startsWith('life_')) {
        digest = hash(token)
        const [cred] = await rows(
          db,
          'select user_id,scope from life.tokens where hash=$1',
          [digest],
        )
        requireThat(cred, '凭证无效或已撤销', 401)
        user = cred.user_id
        scope = cred.scope
        requireThat(permissions[scope]?.includes(key), '凭证没有此权限', 403)
      } else {
        user = await verifyOwner(token)
        requireThat(uuid(user), '登录已失效', 401)
      }
      const body =
          req.method === 'POST'
            ? await readBody(
                req,
                route === 'health/sleep/samples' ? 262144 : 16384,
              )
            : {},
        now = clock()
      const output = await db.transaction((tx) =>
        asMember(tx, user, async () => {
          if (digest)
            requireThat(
              (
                await rows(tx, 'select 1 from life.tokens where hash=$1', [
                  digest,
                ])
              ).length,
              '凭证已撤销',
              401,
            )
          await tx.query('update life.profiles set requests=requests+1')
          switch (key) {
            case 'GET health/sleep':
              return sleepStatus(tx)
            case 'POST health/sleep/samples': {
              const result = await syncSleep(tx, user, body, now)
              if (result.inserted) await evaluate(tx, user, now)
              const { latest, ...receipt } = result
              return scope === 'owner' ? { ...receipt, latest } : receipt
            }
            case 'POST events': {
              const saved = await ingest(tx, user, body, now)
              return {
                ...saved,
                intervention: saved.duplicate
                  ? null
                  : await evaluate(tx, user, now),
              }
            }
            case 'GET state':
            case 'GET context':
            case 'GET anomalies':
            case 'GET dashboard': {
              const { data, state } = await snapshot(tx, now),
                context = contextOf(data, state)
              if (route === 'context') return context
              if (route === 'anomalies')
                return {
                  current: state.candidates,
                  recent: data.alerts.slice(0, 10),
                }
              if (route === 'state')
                return {
                  status: context.status,
                  sleep: state.sleep,
                  energy: state.energy,
                  mood: state.mood,
                  updatedAt: now,
                }
              return {
                context,
                settings: data.settings,
                definitions,
                alerts: data.alerts,
                feedback: data.feedback,
                events: data.events.slice(0, 180),
                messages: await rows(
                  tx,
                  'select id,at,role,body,alert_id from life.messages order by at desc limit 80',
                ),
                tokens: await rows(
                  tx,
                  'select id,at,scope from life.tokens order by at desc',
                ),
                outbox: await rows(
                  tx,
                  'select id,channel,status,attempts,error_code,due from life.outbox order by due desc limit 20',
                ),
                usage: {
                  requests: Number(data.profile.requests),
                  checks: Number(data.profile.checks),
                },
                healthSleep: await sleepStatus(tx),
                provider: model.name,
                integrations,
              }
            }
            case 'POST model/stream':
              requireThat(model.connected, '模型未连接', 501)
              return prepareTurn(tx, body, now)
            case 'POST memory':
              requireThat(
                typeof body.summary === 'string' && body.summary.length <= 4000,
                '摘要最长 4000 字符',
              )
              await tx.query('update life.profiles set memory_summary=$1', [
                body.summary || null,
              ])
              return { saved: true }
            case 'POST settings': {
              const [p] = await rows(tx, 'select settings from life.profiles')
              const settings = validateSettings(body, p.settings)
              await tx.query('update life.profiles set settings=$1', [
                JSON.stringify(settings),
              ])
              await evaluate(tx, user, now)
              return { settings }
            }
            case 'POST feedback':
            case 'POST result':
            case 'POST chat': {
              requireThat(uuid(body.id), '需要请求 UUID')
              if (route !== 'chat') {
                requireThat(uuid(body.alertId), '需要干预 ID')
                requireThat(
                  (
                    await rows(tx, 'select id from life.alerts where id=$1', [
                      body.alertId,
                    ])
                  ).length,
                  '找不到干预',
                  404,
                )
              }
              if (route === 'feedback') {
                requireThat(
                  ['done', 'later', 'easier'].includes(body.choice),
                  '反馈无效',
                )
                const added = await rows(
                  tx,
                  'insert into life.feedback values($1,$2,$3,$4,$5) on conflict do nothing returning id',
                  [user, body.id, body.alertId, now, body.choice],
                )
                if (added.length) await evaluate(tx, user, now)
                else {
                  const [old] = await rows(
                    tx,
                    'select * from life.feedback where id=$1',
                    [body.id],
                  )
                  requireThat(
                    old.choice === body.choice && old.alert_id === body.alertId,
                    '反馈 ID 已被占用',
                    409,
                  )
                }
              } else {
                requireThat(short(body.text, 2000), '消息为空或过长')
                const role = route === 'chat' ? 'user' : 'assistant_external'
                const [added] = await rows(
                  tx,
                  'insert into life.messages values($1,$2,$3,$4,$5,$6) on conflict do nothing returning id',
                  [
                    user,
                    body.id,
                    now,
                    role,
                    body.text.trim(),
                    body.alertId ?? null,
                  ],
                )
                if (!added) {
                  const [old] = await rows(
                    tx,
                    'select * from life.messages where id=$1',
                    [body.id],
                  )
                  requireThat(
                    old.body === body.text.trim() &&
                      old.role === role &&
                      old.alert_id === (body.alertId ?? null),
                    '消息 ID 已被占用',
                    409,
                  )
                }
              }
              return { saved: true, modelConnected: model.connected }
            }
            case 'POST tokens': {
              requireThat(
                Object.hasOwn(permissions, body.scope),
                '凭证权限无效',
              )
              const secret = 'life_' + randomBytes(32).toString('base64url'),
                id = randomUUID()
              await tx.query('insert into life.tokens values($1,$2,$3,$4,$5)', [
                user,
                id,
                hash(secret),
                body.scope,
                now,
              ])
              return { id, secret }
            }
            case 'POST revoke':
              requireThat(uuid(body.id), '凭证 ID 无效')
              await tx.query('delete from life.tokens where id=$1', [body.id])
              return { revoked: true }
            case 'GET timeline':
              return timeline(tx, url, now)
            case 'GET export': {
              const result = {
                version: 1,
                exportedAt: new Date(now).toISOString(),
              }
              for (const t of tables)
                result[t] = await rows(tx, 'select * from life.' + t)
              result.credentials = await rows(
                tx,
                'select id,scope,at from life.tokens',
              )
              return result
            }
            case 'POST delete':
              requireThat(body.confirm === '删除全部生活数据', '请输入确认文字')
              await tx.query('delete from life.profiles where user_id=$1', [
                user,
              ])
              return { deleted: true }
            case 'POST simulate':
              return simulation(tx, user, now)
            default:
              throw new HttpError(404, '接口不存在')
          }
        }),
      )
      if (key === 'POST model/stream')
        return streamTurn(model, output, req.signal, (text) =>
          db.transaction((tx) =>
            asMember(tx, user, async () => {
              // A deleted source cancels a pending save, including after a full personal-data reset.
              const anchor = body.mode === 'chat' ? 'messages' : 'alerts'
              requireThat(
                (
                  await rows(
                    tx,
                    'select 1 from life.' + anchor + ' where id=$1',
                    [body.anchorId],
                  )
                ).length,
                '来源已删除',
                409,
              )
              await tx.query(
                'insert into life.messages values($1,$2,$3,$4,$5,$6)',
                [
                  user,
                  body.id,
                  clock(),
                  'assistant',
                  text,
                  body.mode === 'proactive' ? body.anchorId : null,
                ],
              )
            }),
          ),
        )
      return json(output)
    } catch (e) {
      return json(
        { error: e instanceof HttpError ? e.message : '服务暂时不可用' },
        e instanceof HttpError ? e.status : 503,
      )
    }
  }
}
// Use the actual storage and evaluator inside a savepoint. The fixture never enters the personal history.
async function simulation(tx, user, requestTime) {
  const now = midnight(requestTime) + 12 * H
  await tx.query('savepoint simulation')
  await tx.query('delete from life.profiles where user_id=$1', [user])
  await tx.query('insert into life.profiles(user_id,settings) values($1,$2)', [
    user,
    JSON.stringify({
      ...defaults,
      quietStart: 0,
      quietEnd: 0,
      rules: {
        ...defaults.rules,
        night_open: { enabled: false, threshold: 23 },
        day_run: { enabled: true, threshold: 20 },
      },
    }),
  ])
  const e = {
    id: randomUUID(),
    kind: 'app_open',
    device: '模拟 iPhone',
    app: '抖音',
    at: new Date(now - 25 * M).toISOString(),
  }
  await ingest(tx, user, e, now)
  const id = await evaluate(tx, user, now),
    { data, state } = await snapshot(tx, now)
  const result = {
    simulated: true,
    intervention: id,
    context: contextOf(data, state),
  }
  await tx.query('rollback to savepoint simulation')
  return result
}
