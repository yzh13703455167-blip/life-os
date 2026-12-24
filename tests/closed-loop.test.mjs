import { before, after, test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { localDb, localUser } from '../server/local.mjs'
import { api } from '../server/api.mjs'
import { asMember, rows } from '../server/db.mjs'
import { runJobs } from '../server/jobs.mjs'
import { M, H, DAY } from '../server/rules.mjs'
let db
before(async () => {
  db = await localDb()
})
after(async () => {
  await db.close()
})
async function fixture(date = '2026-12-05T12:00:00+08:00') {
  const user = await localUser(db),
    owner = randomUUID()
  const f = { now: Date.parse(date), user, owner }
  const handle = api({
    db,
    clock: () => f.now,
    verifyOwner: async (t) => (t === owner ? user : null),
  })
  f.req = async (path, body, credential = owner) => {
    const response = await handle(
      new Request('http://localhost/api/v1/' + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          Authorization: 'Bearer ' + credential,
          'Content-Type': 'application/json',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    )
    return {
      status: response.status,
      data: await response.json(),
      headers: response.headers,
    }
  }
  f.ok = async (...args) => {
    const r = await f.req(...args)
    assert.equal(r.status, 200, JSON.stringify(r.data))
    return r.data
  }
  f.event = (kind, extra = {}, at = f.now) => ({
    id: randomUUID(),
    device: 'iPhone A',
    at: new Date(at).toISOString(),
    kind,
    ...extra,
  })
  f.send = (kind, extra, at) => f.ok('events', f.event(kind, extra, at))
  return f
}
test('01 上传抖音、并发重传、内容冲突和网络重试', async () => {
  const f = await fixture('2026-12-05T23:10:00+08:00'),
    e = f.event('app_open', { app: '抖音' })
  const [a, b] = await Promise.all([f.ok('events', e), f.ok('events', e)])
  assert.deepEqual([a.duplicate, b.duplicate].sort(), [false, true])
  const snap = await f.ok('dashboard')
  assert.equal(snap.alerts.length, 1)
  assert.equal(snap.events.length, 1)
  assert.equal(snap.context.lastIntervention.rule, 'night_open')
  assert.equal((await f.req('events', { ...e, app: '快手' })).status, 409)
  assert.equal((await f.ok('events', e)).intervention, null)
})
test('02 无退出时独立定时检查达到阈值，产生上下文，反馈后降低难度并封顶', async () => {
  const f = await fixture()
  await f.ok('settings', {
    cooldown: 5,
    rules: { day_run: { enabled: true, threshold: 20 } },
  })
  const { intervention } = await f.send('app_open', { app: '抖音' })
  assert.equal(intervention, null)
  f.now += 21 * M
  await runJobs(db, f.now, {})
  const context = await f.ok('context'),
    a = context.lastIntervention
  assert.equal(a.rule, 'day_run')
  assert.equal(a.ordinal, 1)
  for (const k of [
    'reason',
    'at',
    'recentEvents',
    'recentInterventions',
    'energy',
    'mood',
    'sleep',
    'suggestion',
  ])
    assert.ok(Object.hasOwn(a.context, k))
  assert.equal(context.active[0].end_at, null)
  assert.equal(context.sleep, null)
  const feedback = { id: randomUUID(), alertId: a.id, choice: 'easier' }
  await f.ok('feedback', feedback)
  await f.ok('feedback', feedback)
  f.now += 16 * M
  await runJobs(db, f.now, {})
  const d = await f.ok('dashboard')
  assert.equal(d.feedback.length, 1)
  assert.equal(d.alerts.length, 2)
  assert.match(d.alerts[0].context.suggestion, /呼一口气/)
  f.now += 16 * M
  await runJobs(db, f.now, {})
  assert.equal((await f.ok('dashboard')).alerts.length, 2)
})
test('03 跨午夜、乱序补传、跨设备重叠和历史时间线', async () => {
  const f = await fixture('2026-12-06T00:30:00+08:00')
  await f.send('app_close', { app: '抖音' }, f.now - 20 * M)
  await f.send('app_open', { app: '抖音' }, f.now - 40 * M)
  await f.send('app_open', { app: '快手', device: 'B' }, f.now - 35 * M)
  await f.send('app_close', { app: '快手', device: 'B' }, f.now - 25 * M)
  const c = await f.ok('context')
  assert.deepEqual(
    c.trends.slice(-2).map((x) => x.minutes),
    [10, 10],
  )
  assert.equal(c.trends.at(-1).night, 10)
  assert.equal(c.active.length, 0)
  assert.equal(c.sleep, null)
  const t = await f.ok('timeline?date=2026-12-05')
  assert.equal(t.entries.length, 2)
  assert.equal(t.sessions.length, 2)
})
test('04 未授权、错权、撤销、他人干预、RLS 和匿名 SQL 访问', async () => {
  const a = await fixture(),
    b = await fixture()
  assert.equal((await a.req('context', undefined, 'invalid')).status, 401)
  const capture = await a.ok('tokens', { scope: 'capture' }),
    assistant = (await a.ok('tokens', { scope: 'assistant' })).secret
  assert.equal((await a.req('context', undefined, capture.secret)).status, 403)
  assert.equal((await a.req('events', a.event('wake'), assistant)).status, 403)
  await a.ok('events', a.event('energy', { value: 1 }), capture.secret)
  const c = await a.ok('context', undefined, assistant)
  assert.ok(c.lastIntervention)
  await a.ok(
    'result',
    { id: randomUUID(), alertId: c.lastIntervention.id, text: '先靠一会儿。' },
    assistant,
  )
  assert.equal(
    (await a.ok('context', undefined, assistant)).lastAssistantResult.body,
    '先靠一会儿。',
  )
  assert.equal(
    (
      await b.req('feedback', {
        id: randomUUID(),
        alertId: c.lastIntervention.id,
        choice: 'done',
      })
    ).status,
    404,
  )
  await a.ok('revoke', { id: capture.id })
  assert.equal(
    (await a.req('events', a.event('wake'), capture.secret)).status,
    401,
  )
  await db.transaction((tx) =>
    asMember(tx, b.user, async () =>
      assert.equal(
        (await rows(tx, 'select * from life.events where user_id=$1', [a.user]))
          .length,
        0,
      ),
    ),
  )
  await assert.rejects(
    db.transaction((tx) =>
      asMember(tx, b.user, () =>
        tx.query('insert into life.devices values($1,$2)', [
          a.user,
          'invalid-owner',
        ]),
      ),
    ),
  )
  await assert.rejects(
    db.transaction(async (tx) => {
      await tx.query('set local role anon')
      await tx.query('select * from life.events')
    }),
  )
})
test('05 延迟、完成、睡眠免打扰、夜间窗口和暂停恢复', async () => {
  const f = await fixture()
  await f.ok('settings', { cooldown: 5 })
  await f.send('energy', { value: 1 })
  let a = (await f.ok('context')).lastIntervention
  await f.ok('feedback', { id: randomUUID(), alertId: a.id, choice: 'later' })
  f.now += 16 * M
  await runJobs(db, f.now, {})
  assert.equal((await f.ok('dashboard')).alerts.length, 1)
  f.now += 16 * M
  await runJobs(db, f.now, {})
  a = (await f.ok('context')).lastIntervention
  assert.equal(a.ordinal, 2)
  await f.ok('feedback', { id: randomUUID(), alertId: a.id, choice: 'done' })
  await f.ok('settings', { repeat: 3 })
  f.now += 16 * M
  await runJobs(db, f.now, {})
  assert.equal((await f.ok('dashboard')).alerts.length, 2)
  const g = await fixture('2026-12-05T23:15:00+08:00')
  await g.send('bed')
  assert.equal((await g.send('app_open', { app: '抖音' })).intervention, null)
  await g.ok('settings', { paused: true })
  g.now += M
  await g.send('wake')
  assert.equal((await g.ok('dashboard')).alerts.length, 0)
  await g.ok('settings', { paused: false })
  assert.equal((await g.ok('context')).lastIntervention.rule, 'night_open')
  const h = await fixture('2026-12-06T01:00:00+08:00')
  assert.equal((await h.send('mood', { value: 1 })).intervention, null)
})
test('06 睡眠缺口不会触发连续短睡，显式心情数据可触发', async () => {
  const f = await fixture()
  await f.send('sleep', { value: 340 }, f.now - 2 * DAY)
  await f.send('sleep', { value: 350 })
  assert.equal((await f.ok('context')).anomalies.length, 0)
  await f.send('sleep', { value: 360 }, f.now - DAY)
  assert.equal((await f.ok('context')).lastIntervention.rule, 'short_sleep')
  const g = await fixture()
  await g.send('mood', { value: 1 })
  assert.equal((await g.ok('context')).lastIntervention.rule, 'low_mood')
})
test('07 超时未知、无依据退出、切换娱乐 App 与禁用规则', async () => {
  const f = await fixture()
  await f.send('app_close', { app: '快手' }, f.now - 4 * H)
  await f.send('app_open', { app: '抖音' }, f.now - 3 * H)
  assert.equal((await f.ok('context')).sessions[0].quality, 'unknown')
  await f.send('app_open', { app: '抖音' }, f.now - 61 * M)
  await f.send('app_open', { app: '快手' }, f.now - 30 * M)
  let c = await f.ok('context')
  assert.ok(c.anomalies.some((x) => x.rule === 'day_run'))
  await f.ok('settings', {
    rules: { day_run: { enabled: false, threshold: 60 } },
  })
  c = await f.ok('context')
  assert.ok(!c.anomalies.some((x) => x.rule === 'day_run'))
})
test('08 模拟隔离、导出清理、删除后撤销所有凭证', async () => {
  const f = await fixture()
  await f.send('wake')
  const { secret } = await f.ok('tokens', { scope: 'assistant' })
  const sim = await f.ok('simulate', {})
  assert.ok(sim.intervention)
  assert.equal(sim.context.active[0].app, '抖音')
  let dump = await f.ok('export')
  assert.equal(dump.events.length, 1)
  assert.equal(dump.alerts.length, 0)
  assert.ok(!JSON.stringify(dump).includes(secret))
  assert.equal((await f.req('delete', { confirm: 'no' })).status, 422)
  await f.ok('delete', { confirm: '删除全部生活数据' })
  dump = await f.ok('export')
  assert.equal(dump.events.length, 0)
  assert.equal(dump.credentials.length, 0)
  assert.equal((await f.req('context', undefined, secret)).status, 401)
})
test('09 邮件与 Webhook 的模拟、失败重试、幂等键与终止', async () => {
  const f = await fixture()
  await f.ok('settings', { email: true, webhook: true })
  await f.send('energy', { value: 1 })
  const keys = [],
    relay = { email: 'https://relay.invalid/out', token: 'mock' }
  const fail = async (url, init) => {
    keys.push(init.headers['Idempotency-Key'])
    return new Response(null, { status: 503 })
  }
  await runJobs(db, f.now, relay, fail)
  let d = await f.ok('dashboard')
  assert.equal(
    d.outbox.find((o) => o.channel === 'webhook').status,
    'simulated',
  )
  assert.equal(
    d.outbox.find((o) => o.channel === 'email').error_code,
    'relay_unavailable',
  )
  for (const delay of [15, 30]) {
    f.now += delay * M
    await runJobs(db, f.now, relay, fail)
  }
  d = await f.ok('dashboard')
  const first = d.outbox.find(
    (o) => o.channel === 'email' && o.id === d.alerts.at(-1).id,
  )
  assert.equal(first.status, 'failed')
  assert.equal(first.attempts, 3)
  assert.equal(keys.filter((k) => k === keys[0]).length, 3)
})
test('10 每日累计、夜间持续、阈值校验与空观测', async () => {
  const f = await fixture('2026-12-05T23:40:00+08:00')
  await f.send('app_open', { app: '快手' }, f.now - 35 * M)
  assert.ok(
    (await f.ok('context')).anomalies.some((c) => c.rule === 'night_run'),
  )
  await f.ok('settings', { rules: { daily: { enabled: true, threshold: 30 } } })
  assert.ok((await f.ok('context')).anomalies.some((c) => c.rule === 'daily'))
  assert.equal((await f.req('settings', { cooldown: 0 })).status, 422)
  const g = await fixture()
  assert.equal((await g.ok('context')).trends.at(-1).minutes, null)
})

test('11 未连接模型返回 501，注入测试适配器可流式生成并保存完整结果', async () => {
  const f = await fixture(),
    anchorId = randomUUID()
  await f.ok('chat', { id: anchorId, text: '记录一次状态' })
  await f.ok('memory', { summary: '偏好短建议' })
  const body = { id: randomUUID(), mode: 'chat', anchorId }
  assert.equal((await f.req('model/stream', body)).status, 501)
  const model = {
    name: '自动化测试适配器',
    connected: true,
    async *stream(input) {
      assert.equal(input.memory, '偏好短建议')
      assert.equal(input.history.at(-1).body, '记录一次状态')
      assert.equal(input.context.timezone, 'Asia/Shanghai')
      yield '测试'
      yield '片段'
    },
  }
  const handler = api({ db, verifyOwner: async () => f.user, model })
  const req = () =>
    new Request('http://test/api/v1/model/stream', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer test',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
  const res = await handler(req())
  assert.equal(res.status, 200)
  assert.equal(await res.text(), '测试片段')
  assert.equal(
    (await f.ok('dashboard')).messages.find((x) => x.id === body.id).role,
    'assistant',
  )
  assert.equal((await handler(req())).status, 409)
})
test('12 匹配的长会话可恢复，跨夜切换时按各时段计算连续阈值', async () => {
  const f = await fixture('2026-12-05T23:01:00+08:00')
  await f.send('app_open', { app: '抖音' }, f.now - 2 * H)
  assert.ok(
    !(await f.ok('context')).anomalies.some((x) => x.rule === 'night_run'),
  )
  f.now += 21 * M
  await runJobs(db, f.now, {})
  assert.ok(
    (await f.ok('context')).anomalies.some((x) => x.rule === 'night_run'),
  )
  const g = await fixture()
  await g.send('app_open', { app: '抖音' }, g.now - 4 * H)
  await g.send('app_close', { app: '抖音' })
  assert.equal((await g.ok('context')).entertainmentMinutes, 240)
})
test('13 Apple 健康跨午夜汇总、来源、卧床排除与重传去重', async () => {
  const f = await fixture()
  const uploads = 'health/sleep/samples'
  const { secret, id: credential } = await f.ok('tokens', {
    scope: 'health_sleep',
  })
  const sample = (stage, startAt, endAt, source = 'Apple Watch') => ({
    stage,
    startAt,
    endAt,
    source,
  })
  const samples = [
    sample(0, '2026-12-04T22:30:00+08:00', '2026-12-05T06:30:00+08:00'),
    sample(
      1,
      '2026-12-04T23:00:00+08:00',
      '2026-12-05T06:00:00+08:00',
      'iPhone',
    ),
    sample(3, '2026-12-04T23:00:00+08:00', '2026-12-05T00:00:00+08:00'),
    sample(4, '2026-12-05T00:00:00+08:00', '2026-12-05T01:00:00+08:00'),
    sample(5, '2026-12-05T01:00:00+08:00', '2026-12-05T02:00:00+08:00'),
    sample(2, '2026-12-05T02:00:00+08:00', '2026-12-05T02:15:00+08:00'),
  ]
  assert.equal((await f.req(uploads, { samples }, '')).status, 401)
  assert.equal((await f.req('health/sleep', undefined, secret)).status, 403)
  assert.equal((await f.req('events', f.event('wake'), secret)).status, 403)
  const a = await f.ok(uploads, { samples }, secret)
  assert.equal(a.inserted, 6)
  assert.ok(!Object.hasOwn(a, 'latest'))
  const { latest } = await f.ok('health/sleep')
  assert.equal(latest.wakeDay, '2026-12-05')
  assert.equal(latest.sleepOnset, '2026-12-04T15:00:00.000Z')
  assert.equal(latest.wakeAt, '2026-12-04T22:00:00.000Z')
  assert.equal(latest.asleepSeconds, 24300)
  assert.equal(latest.deepSeconds, 3600)
  assert.equal(latest.coreSeconds, 3600)
  assert.equal(latest.remSeconds, 3600)
  assert.equal(latest.awakeSeconds, 900)
  assert.deepEqual(latest.sources, ['Apple Watch', 'iPhone'])
  assert.equal((await f.ok('context')).sleep.value, 405)
  const id = randomUUID()
  f.now += M
  const repeated = await f.ok(
    uploads,
    {
      samples: [...samples]
        .reverse()
        .map((s) => (s.stage === 3 ? { ...s, id } : s)),
    },
    secret,
  )
  assert.equal(repeated.inserted, 0)
  assert.equal(repeated.duplicates, 6)
  assert.equal(repeated.lastSyncedAt, new Date(f.now).toISOString())
  const mismatch = await f.req(
    uploads,
    { samples: [{ ...samples[2], id, stage: 'rem' }] },
    secret,
  )
  assert.equal(mismatch.status, 409)
  const dumped = await f.ok('export')
  assert.equal(dumped.health_sleep_samples.length, 6)
  assert.equal(dumped.health_sleep_ids.length, 1)
  assert.equal(dumped.events.filter((e) => e.kind === 'sleep').length, 1)
  const other = await fixture()
  assert.equal((await other.ok('health/sleep')).latest, null)
  await f.ok('revoke', { id: credential })
  assert.equal((await f.req(uploads, { samples }, secret)).status, 401)
  await f.ok('delete', { confirm: '删除全部生活数据' })
  assert.deepEqual(await f.ok('health/sleep'), {
    lastSyncedAt: null,
    latest: null,
  })
})

test('14 Apple 健康缺测不当作清醒，补发冲突阶段和跨日分段', async () => {
  const f = await fixture()
  const t = (startAt, endAt, stage) => ({
    startAt: '2026-12-05T' + startAt + ':00+08:00',
    endAt: '2026-12-05T' + endAt + ':00+08:00',
    stage,
  })
  const send = (...samples) => f.ok('health/sleep/samples', { samples })
  const bed = t('00:00', '09:00', 'in_bed'),
    core = t('00:30', '02:00', 'core'),
    deep = t('02:30', '03:30', 'deep')
  assert.equal((await send(bed)).latest, null)
  assert.equal(
    (
      await f.req('health/sleep/samples', {
        samples: [core, { ...deep, stage: 'unknown' }],
      })
    ).status,
    422,
  )
  const first = await send(core, deep, t('08:00', '08:20', 'asleep'))
  assert.equal(first.latest.wakeAt, '2026-12-04T19:30:00.000Z')
  assert.equal(first.latest.awakeSeconds, null)
  assert.equal(first.latest.unobservedSeconds, 1800)
  const corrected = await send(t('01:30', '02:00', 'rem'))
  assert.equal(corrected.latest.asleepSeconds, 9000)
  assert.equal(corrected.latest.coreSeconds, 3600)
  assert.equal(corrected.latest.remSeconds, null)
  assert.equal(corrected.latest.unspecifiedSeconds, 1800)
  assert.equal(
    (await f.ok('export')).events.filter((e) => e.kind === 'sleep').length,
    1,
  )
})

test('15 已签名睡眠快捷指令的请求格式可入库，并区分卧床与睡着', async () => {
  const f = await fixture()
  const { secret } = await f.ok('tokens', { scope: 'health_sleep' })
  const endpoint = 'health/sleep/samples'
  const noSamples = await f.ok(endpoint, { shortcutRows: '' }, secret)
  assert.equal(noSamples.lastSyncedAt, null)
  const shortcutRows = [
    '2026-12-04T22:00:00+08:00|2026-12-05T08:00:00+08:00|卧床|iPhone',
    '2026-12-04T23:00:00+08:00|2026-12-05T01:00:00+08:00|核心睡眠|Apple Watch',
    '2026-12-05T01:00:00+08:00|2026-12-05T02:30:00+08:00|Asleep (Deep)|Apple Watch',
    '2026-12-05T02:30:00+08:00|2026-12-05T03:30:00+08:00|5|Apple Watch',
  ].join('\n')
  assert.equal((await f.ok(endpoint, { shortcutRows }, secret)).inserted, 4)
  const { latest } = await f.ok('health/sleep')
  assert.equal(latest.asleepSeconds, 16200)
  assert.equal(latest.deepSeconds, 5400)
  assert.equal(latest.remSeconds, 3600)
  assert.equal((await f.ok(endpoint, { shortcutRows }, secret)).duplicates, 4)
  assert.equal(
    (
      await f.req(
        endpoint,
        { shortcutRows: shortcutRows.replace('卧床', '无法识别') },
        secret,
      )
    ).status,
    422,
  )
})
