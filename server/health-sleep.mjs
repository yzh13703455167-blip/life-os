import { createHash, randomUUID } from 'node:crypto'
import { rows } from './db.mjs'
import { requireThat, short, uuid } from './engine.mjs'
import { DAY, H, M, day } from './rules.mjs'

const stages = ['in_bed', 'asleep', 'awake', 'core', 'deep', 'rem']
const specific = ['core', 'deep', 'rem']
const separateSleep = 3 * H

function normalize(sample, now) {
  requireThat(
    sample && typeof sample === 'object' && !Array.isArray(sample),
    '睡眠样本必须是对象',
  )
  const parse = (value) =>
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(
      value,
    )
      ? Date.parse(value)
      : NaN
  const start_at = parse(sample.startAt),
    end_at = parse(sample.endAt)
  requireThat(
    Number.isFinite(start_at) &&
      start_at > 0 &&
      end_at > start_at &&
      end_at - start_at <= DAY &&
      end_at <= now,
    '睡眠样本需要有效的开始、结束和时区，且时长最多 24 小时',
  )
  const stage = Number.isInteger(sample.stage)
    ? stages[sample.stage]
    : sample.stage
  requireThat(stages.includes(stage), '未知睡眠阶段')
  requireThat(
    sample.source == null || short(sample.source, 120),
    '来源名称无效',
  )
  requireThat(
    sample.id == null || uuid(sample.id),
    '样本 ID 必须是 HealthKit UUID',
  )
  const source = sample.source?.trim() || null,
    sample_uuid = sample.id?.toLowerCase() ?? null
  const sample_key = createHash('sha256')
    .update(JSON.stringify([start_at, end_at, stage, source]))
    .digest('hex')
  return { sample_key, sample_uuid, start_at, end_at, stage, source }
}

function disjointIntervals(samples) {
  const edges = samples
    .filter((s) => s.stage !== 'in_bed')
    .flatMap((s) => [
      { at: s.start_at, sample: s, starts: true },
      { at: s.end_at, sample: s, starts: false },
    ])
    .sort((a, b) => a.at - b.at)
  const active = new Set(),
    intervals = []
  for (let i = 0; i < edges.length;) {
    const start = edges[i].at
    while (i < edges.length && edges[i].at === start) {
      const { sample, starts } = edges[i++]
      if (starts) active.add(sample)
      else active.delete(sample)
    }
    if (!active.size || i === edges.length) continue
    const present = new Set([...active].map((s) => s.stage))
    const detailed = specific.filter((stage) => present.has(stage))
    const stage = present.has('awake')
      ? 'awake'
      : detailed.length === 1
        ? detailed[0]
        : 'asleep'
    const sources = [...active]
      .filter((s) =>
        stage === 'awake' ? s.stage === 'awake' : s.stage !== 'awake',
      )
      .map((s) => s.source)
      .filter(Boolean)
    intervals.push({ start, end: edges[i].at, stage, sources })
  }
  return intervals
}

export function summarizeNights(samples) {
  const intervals = disjointIntervals(samples),
    nights = new Map()
  let episode = []
  function saveEpisode() {
    if (!episode.length) return
    const start = episode[0].start,
      end = episode.at(-1).end
    const lengths = {},
      sources = new Set()
    for (const p of episode) {
      lengths[p.stage] = (lengths[p.stage] ?? 0) + p.end - p.start
      for (const source of p.sources) sources.add(source)
    }
    const actual = episode.reduce(
      (total, p) => total + (p.stage === 'awake' ? 0 : p.end - p.start),
      0,
    )
    const seconds = (stage) =>
      lengths[stage] === undefined ? null : lengths[stage] / 1000
    const wakeDay = day(end)
    if (actual / 1000 <= (nights.get(wakeDay)?.asleepSeconds ?? 0)) return
    nights.set(wakeDay, {
      wakeDay,
      sleepOnset: new Date(start).toISOString(),
      wakeAt: new Date(end).toISOString(),
      asleepSeconds: actual / 1000,
      deepSeconds: seconds('deep'),
      coreSeconds: seconds('core'),
      remSeconds: seconds('rem'),
      awakeSeconds: seconds('awake'),
      unspecifiedSeconds: (lengths.asleep ?? 0) / 1000,
      unobservedSeconds: (end - start - actual - (lengths.awake ?? 0)) / 1000,
      sources: [...sources].sort(),
    })
  }
  let lastSleep = null
  let pendingAwake = []
  for (const p of intervals) {
    if (p.stage === 'awake') {
      if (lastSleep !== null) pendingAwake.push(p)
      continue
    }
    if (lastSleep !== null && p.start - lastSleep >= separateSleep) {
      saveEpisode()
      episode = []
      pendingAwake = []
    }
    episode.push(...pendingAwake, p)
    pendingAwake = []
    lastSleep = p.end
  }
  saveEpisode()
  return nights
}

export async function sleepStatus(tx) {
  const [{ health_sleep_synced_at: at }] = await rows(
    tx,
    'select health_sleep_synced_at from life.profiles',
  )
  const [latest] = await rows(
    tx,
    'select summary from life.health_sleep_nights order by wake_day desc limit 1',
  )
  return {
    lastSyncedAt: at === null ? null : new Date(at).toISOString(),
    latest: latest?.summary ?? null,
  }
}

const shortcutStages = new Map(
  Object.entries({
    inbed: 'in_bed',
    awake: 'awake',
    asleep: 'asleep',
    asleepunspecified: 'asleep',
    core: 'core',
    deep: 'deep',
    rem: 'rem',
    asleepcore: 'core',
    asleepdeep: 'deep',
    asleeprem: 'rem',
    卧床: 'in_bed',
    清醒: 'awake',
    醒着: 'awake',
    睡着: 'asleep',
    睡眠: 'asleep',
    核心: 'core',
    核心睡眠: 'core',
    深度: 'deep',
    深度睡眠: 'deep',
    快速动眼: 'rem',
    快速动眼睡眠: 'rem',
    快速眼动: 'rem',
    快速眼动睡眠: 'rem',
    躺在床上: 'in_bed',
    在床上: 'in_bed',
    睡眠未指定: 'asleep',
    未指定: 'asleep',
    未指定睡眠: 'asleep',
    rem睡眠: 'rem',
  }),
)

function shortcutSamples(text) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean)
  return lines.map((line) => {
    const [startAt, endAt, rawStage, ...sourceParts] = line.split('|')
    const key = rawStage
      ?.toLowerCase()
      .replace(/^hkcategoryvaluesleepanalysis/, '')
      .replace(/[\s_()（）-]/g, '')
    const stage = /^[0-5]$/.test(key)
      ? stages[Number(key)]
      : shortcutStages.get(key)
    requireThat(stage, '快捷指令返回了无法识别的睡眠阶段')
    return {
      startAt,
      endAt,
      stage,
      source: sourceParts.join('|').trim() || null,
    }
  })
}

export async function syncSleep(tx, user, body, now) {
  const fromShortcut =
    typeof body.shortcutRows === 'string' && body.samples === undefined
  const raw = fromShortcut ? shortcutSamples(body.shortcutRows) : body.samples
  if (fromShortcut && raw.length === 0)
    return {
      accepted: 0,
      inserted: 0,
      duplicates: 0,
      ...(await sleepStatus(tx)),
    }
  requireThat(
    Array.isArray(raw) && raw.length > 0 && raw.length <= 500,
    '每批需要 1 至 500 条睡眠样本',
  )
  const inputs = raw.map((s) => normalize(s, now))
  const aliases = new Map()
  for (const s of inputs) {
    if (!s.sample_uuid) continue
    requireThat(
      !aliases.has(s.sample_uuid) ||
        aliases.get(s.sample_uuid) === s.sample_key,
      '同一 UUID 对应不同样本',
      409,
    )
    aliases.set(s.sample_uuid, s.sample_key)
  }
  const [existing] = await rows(
    tx,
    `select 1 from life.health_sleep_ids
   where sample_uuid=any($1::uuid[]) and not (sample_key = ($2::jsonb->>sample_uuid::text)) limit 1`,
    [[...aliases.keys()], JSON.stringify(Object.fromEntries(aliases))],
  )
  requireThat(!existing, '同一 UUID 对应不同样本', 409)
  const inserted = await rows(
    tx,
    `insert into life.health_sleep_samples
   (user_id,sample_key,start_at,end_at,stage,source)
   select $1,sample_key,start_at,end_at,stage,source
   from jsonb_to_recordset($2::jsonb) as s(sample_key text,start_at float8,end_at float8,stage text,source text)
   on conflict do nothing returning sample_key`,
    [user, JSON.stringify(inputs)],
  )
  await tx.query(
    `insert into life.health_sleep_ids (user_id,sample_uuid,sample_key)
   select $1,sample_uuid,sample_key from jsonb_to_recordset($2::jsonb) as s(sample_uuid uuid,sample_key text)
   where sample_uuid is not null on conflict do nothing`,
    [user, JSON.stringify(inputs)],
  )
  if (inserted.length) {
    const samples = await rows(
      tx,
      'select start_at,end_at,stage,source from life.health_sleep_samples',
    )
    const nights = summarizeNights(samples)
    const old = new Map(
      (
        await rows(
          tx,
          'select wake_day::text,event_id,summary from life.health_sleep_nights',
        )
      ).map((row) => [row.wake_day, row]),
    )
    const device = 'Apple 健康'
    if (nights.size)
      await tx.query(
        'insert into life.devices values($1,$2) on conflict do nothing',
        [user, device],
      )
    for (const [date, night] of nights) {
      const prior = old.get(date)
      old.delete(date)
      if (
        prior &&
        Object.keys(night).every(
          (k) => JSON.stringify(night[k]) === JSON.stringify(prior.summary[k]),
        )
      )
        continue
      const id = prior?.event_id ?? randomUUID()
      await tx.query(
        `insert into life.events(user_id,id,device,kind,at,value) values($1,$2,$3,'sleep',$4,$5)
       on conflict(user_id,id) do update set at=excluded.at,value=excluded.value`,
        [
          user,
          id,
          device,
          Date.parse(night.wakeAt),
          Math.max(1, Math.round((night.asleepSeconds * 1000) / M)),
        ],
      )
      await tx.query(
        `insert into life.health_sleep_nights values($1,$2,$3,$4)
       on conflict(user_id,wake_day) do update set summary=excluded.summary`,
        [user, date, id, JSON.stringify(night)],
      )
    }
    for (const { event_id } of old.values())
      await tx.query('delete from life.events where id=$1', [event_id])
  }
  await tx.query(
    'update life.profiles set health_sleep_synced_at=greatest(health_sleep_synced_at,$1)',
    [now],
  )
  return {
    accepted: inputs.length,
    inserted: inserted.length,
    duplicates: inputs.length - inserted.length,
    ...(await sleepStatus(tx)),
  }
}
