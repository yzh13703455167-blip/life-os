import { randomUUID } from 'node:crypto'
import { rows, loadData } from './db.mjs'
import {
  analyze,
  trends,
  settingsOf,
  M,
  H,
  MAX_SESSION,
  suggestions,
  easier,
} from './rules.mjs'
export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
export function requireThat(test, message, status = 422) {
  if (!test) throw new HttpError(status, message)
}
export const uuid = (x) =>
  typeof x === 'string' &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x)
export const short = (x, max) =>
  typeof x === 'string' && x.trim().length > 0 && x.length <= max
export async function ingest(tx, user, input, now) {
  const { id, device, kind } = input
  requireThat(uuid(id) && short(device, 80), '需要有效的事件 UUID 和设备标识')
  requireThat(
    typeof input.at === 'string' && /(?:Z|[+-]\d\d:\d\d)$/.test(input.at),
    '时间需要包含时区',
  )
  const at = Date.parse(input.at)
  requireThat(
    Number.isFinite(at) && at > 0 && at <= now,
    '事件时间无效或晚于服务器时间',
  )
  requireThat(
    [
      'app_open',
      'app_close',
      'wake',
      'bed',
      'sleep',
      'exercise',
      'energy',
      'mood',
      'custom',
    ].includes(kind),
    '未知事件类型',
  )
  const isApp = kind === 'app_open' || kind === 'app_close'
  if (isApp) requireThat(short(input.app, 80), '需要 App 名称')
  if (['energy', 'mood', 'sleep', 'exercise'].includes(kind)) {
    const max = ['energy', 'mood'].includes(kind) ? 5 : 1440
    requireThat(
      Number.isInteger(input.value) && input.value >= 1 && input.value <= max,
      '数值超出范围',
    )
  }
  if (kind === 'custom')
    requireThat(short(input.label, 80), '自定义事件需要简短名称')
  const app = isApp ? input.app.trim() : null,
    value = ['energy', 'mood', 'sleep', 'exercise'].includes(kind)
      ? input.value
      : null,
    label = kind === 'custom' ? input.label.trim() : null
  await tx.query(
    'insert into life.devices values($1,$2) on conflict do nothing',
    [user, device],
  )
  const inserted = await rows(
    tx,
    `insert into life.events(user_id,id,device,kind,at,app,value,label) values($1,$2,$3,$4,$5,$6,$7,$8) on conflict do nothing returning id`,
    [user, id, device, kind, at, app, value, label],
  )
  if (!inserted.length) {
    const [old] = await rows(tx, 'select * from life.events where id=$1', [id])
    requireThat(
      old &&
        old.device === device &&
        old.kind === kind &&
        old.at === at &&
        old.app === app &&
        old.value === value &&
        old.label === label,
      '相同 ID 的事件内容不一致',
      409,
    )
    return { duplicate: true, id }
  }
  if (isApp) {
    const edge = "device=$1 and kind in ('app_open','app_close')"
    const [prev] = await rows(
      tx,
      `select * from life.events where ${edge} and (at,id)<($2,$3::uuid) order by at desc,id desc limit 1`,
      [device, at, id],
    )
    const [next] = await rows(
      tx,
      `select * from life.events where ${edge} and (at,id)>($2,$3::uuid) order by at,id limit 1`,
      [device, at, id],
    )
    const current = { id, device, app, at, kind }
    for (const [open, close] of [
      [prev, current],
      [current, next],
    ]) {
      if (open?.kind !== 'app_open') continue
      const valid =
        close &&
        ((close.kind === 'app_open' && close.at - open.at <= MAX_SESSION) ||
          (close.kind === 'app_close' && open.app === close.app))
      const quality = !close
        ? 'open'
        : !valid
          ? 'unknown'
          : close.kind === 'app_close'
            ? 'paired'
            : 'inferred'
      await tx.query(
        `insert into life.sessions values($1,$2,$3,$4,$5,$6,$7) on conflict(user_id,id)
    do update set end_at=excluded.end_at,quality=excluded.quality`,
        [user, open.id, device, open.app, open.at, close?.at ?? null, quality],
      )
    }
  }
  return { duplicate: false, id }
}
export async function snapshot(tx, now) {
  const data = await loadData(tx, now)
  data.settings = settingsOf(data.profile.settings)
  const state = analyze(data, now)
  return { data, state }
}
export function contextOf(data, state) {
  const last = data.alerts[0] ?? null,
    feedback = data.feedback.find((f) => f.alert_id === last?.id) ?? null
  const matching =
    last &&
    state.candidates.some(
      (c) => c.rule === last.rule && c.incident === last.incident,
    )
  const eligible =
    matching &&
    state.now - last.at < 2 * H &&
    !state.sleeping &&
    !state.quiet &&
    !data.settings.paused &&
    !['done', 'later'].includes(feedback?.choice)
  const series = trends(data, state)
  return {
    version: 1,
    timezone: 'Asia/Shanghai',
    updatedAt: state.now,
    lastDataAt:
      Math.max(
        0,
        data.events[0]?.at ?? 0,
        last?.at ?? 0,
        data.feedback[0]?.at ?? 0,
        data.lastResult?.at ?? 0,
      ) || null,
    lastAssistantResult: data.lastResult,
    status: state.sleeping
      ? '准备休息'
      : state.active.length
        ? 'App 使用中'
        : '未知',
    active: state.active,
    sleep: state.sleep,
    energy: state.energy,
    mood: state.mood,
    recentEvents: data.events.slice(0, 12),
    sessions: data.sessions
      .slice(0, 12)
      .map((s) => ({
        ...s,
        quality:
          s.quality === 'open' && state.now - s.start_at >= MAX_SESSION
            ? 'unknown'
            : s.quality,
      })),
    anomalies: state.candidates,
    lastIntervention: last,
    lastFeedback: feedback,
    suggestedAction: eligible
      ? feedback?.choice === 'easier'
        ? easier
        : last.context.suggestion
      : null,
    usageSource: '快捷指令事件估算',
    entertainmentMinutes: series.at(-1).minutes,
    trends: series,
  }
}
export async function evaluate(tx, user, now) {
  const { data, state } = await snapshot(tx, now),
    s = data.settings
  let created = null
  const last = data.alerts[0]
  const latest = data.feedback[0]
  const cooling = last && now - last.at < s.cooldown * M
  const delayed = latest?.choice === 'later' && now - latest.at < 30 * M
  if (!s.paused && !state.quiet && !state.sleeping && !cooling && !delayed) {
    for (const c of state.candidates) {
      const prior = await rows(
        tx,
        'select id from life.alerts where rule=$1 and incident=$2 order by ordinal desc',
        [c.rule, c.incident],
      )
      const stopped =
        prior.length &&
        (
          await rows(
            tx,
            "select 1 from life.feedback where alert_id=any($1::uuid[]) and choice='done' limit 1",
            [prior.map((x) => x.id)],
          )
        ).length
      if (stopped || prior.length >= s.repeat) continue
      const id = randomUUID(),
        ctx = {
          ...c,
          at: now,
          recentEvents: data.events.slice(0, 5),
          sleep: state.sleep,
          energy: state.energy,
          mood: state.mood,
          recentInterventions: data.alerts
            .slice(0, 3)
            .map(({ id, rule, at }) => ({ id, rule, at })),
          suggestion:
            latest?.choice === 'easier' ? easier : suggestions[c.rule],
        }
      await tx.query('insert into life.alerts values($1,$2,$3,$4,$5,$6,$7)', [
        user,
        id,
        c.rule,
        c.incident,
        prior.length + 1,
        now,
        JSON.stringify(ctx),
      ])
      for (const channel of ['email', 'webhook'])
        if (s[channel])
          await tx.query(
            'insert into life.outbox(user_id,id,channel,due) values($1,$2,$3,$4)',
            [user, id, channel, now],
          )
      created = id
      break
    }
  }
  const observedApp = state.active.some(
    (a) => s.entertainment.includes(a.app) || s.shortVideo.includes(a.app),
  )
  const pending = state.candidates.some((c) => {
    const prior = data.alerts.filter(
      (a) => a.rule === c.rule && a.incident === c.incident,
    )
    return (
      prior.length < s.repeat &&
      !data.feedback.some(
        (f) => f.choice === 'done' && prior.some((a) => a.id === f.alert_id),
      )
    )
  })
  const recheck = !s.paused && (observedApp || pending || delayed)
  // Event-driven first pass, bounded deferred checks for open sessions and recent reports.
  const until = Math.max(
    0,
    ...state.active.map((x) => x.start_at + MAX_SESSION),
    ...data.events.slice(0, 1).map((e) => e.at + 6 * H),
  )
  const due =
    recheck && now < until
      ? Math.min((Math.floor(now / (15 * M)) + 1) * 15 * M, until)
      : null
  await tx.query('update life.profiles set next_check=$1', [due])
  return created
}
