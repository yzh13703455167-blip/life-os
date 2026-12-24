export const M = 60_000,
  H = 60 * M,
  DAY = 24 * H,
  MAX_SESSION = 3 * H
export const day = (t) => new Date(t + 8 * H).toISOString().slice(0, 10)
export const midnight = (t) => Date.parse(day(t) + 'T00:00:00+08:00')
export const minute = (t) => Math.floor((t - midnight(t)) / M)
export const inWindow = (m, start, end) =>
  start === end
    ? false
    : start < end
      ? m >= start && m < end
      : m >= start || m < end
export const definitions = {
  night_open: ['夜间打开短视频', 23, 12, 23, '时'],
  night_run: ['夜间连续娱乐', 20, 1, 180, '分钟'],
  day_run: ['白天连续娱乐', 60, 1, 180, '分钟'],
  daily: ['每日娱乐累计', 120, 1, 1000, '分钟'],
  short_sleep: ['连续短睡', 2, 2, 7, '天'],
  low_energy: ['精力偏低', 2, 1, 4, '分及以下'],
  low_mood: ['心情偏低', 2, 1, 4, '分及以下'],
}
export const defaults = {
  rules: Object.fromEntries(
    Object.entries(definitions).map(([k, v]) => [
      k,
      { enabled: true, threshold: v[1] },
    ]),
  ),
  cooldown: 45,
  quietStart: 0,
  quietEnd: 420,
  paused: false,
  sleepMinutes: 420,
  repeat: 2,
  entertainment: ['抖音', '快手', '哔哩哔哩', '小红书', 'YouTube', 'TikTok'],
  shortVideo: ['抖音', '快手', 'TikTok'],
  email: false,
  webhook: false,
}
export const settingsOf = (raw) => ({
  ...defaults,
  ...raw,
  rules: { ...defaults.rules, ...raw.rules },
})
export const suggestions = {
  night_open: '给眼睛一点缓冲，试着把手机轻轻放下。',
  night_run: '看到这里就先停一停，给睡前留一点安静。',
  day_run: '要不要起身接杯水，让这一段娱乐自然收尾？',
  daily: '今天已经看了一阵子，选一件屏幕外的小事吧。',
  short_sleep: '最近几晚睡得偏短，今天可以为休息留一点余地。',
  low_energy: '找个舒服的姿势，先休息两分钟。',
  low_mood: '今天可以慢一点。要不要记下此刻最需要什么？',
}
export const easier = '只做一步就好，先放松肩膀，慢慢呼一口气。'
export function intervals(sessions, now, apps) {
  const parts = sessions
    .filter(
      (s) =>
        apps.includes(s.app) &&
        s.quality !== 'unknown' &&
        (s.end_at !== null || now - s.start_at < MAX_SESSION),
    )
    .map((s) => [s.start_at, Math.min(s.end_at ?? now, now)])
    .filter(([a, b]) => b >= a)
    .sort((a, b) => a[0] - b[0])
  const merged = []
  for (const [a, b] of parts) {
    const last = merged.at(-1)
    if (last && a <= last[1]) last[1] = Math.max(last[1], b)
    else merged.push([a, b])
  }
  return merged
}
export function duration(parts, lo, hi) {
  return (
    parts.reduce(
      (n, [a, b]) => n + Math.max(0, Math.min(b, hi) - Math.max(a, lo)),
      0,
    ) / M
  )
}
export function analyze(data, now) {
  const { events, sessions, settings: s } = data,
    latest = (kind) => events.find((e) => e.kind === kind) ?? null
  const sleep = latest('sleep'),
    energy = latest('energy'),
    mood = latest('mood')
  const rest = events.find((e) => ['bed', 'wake', 'sleep'].includes(e.kind))
  const sleeping = rest?.kind === 'bed' && now - rest.at < 12 * H
  const active = sessions.filter(
    (x) =>
      x.end_at === null &&
      x.quality === 'open' &&
      now - x.start_at < MAX_SESSION,
  )
  const parts = intervals(sessions, now, s.entertainment),
    today = midnight(now),
    m = minute(now),
    start = s.rules.night_open.threshold * 60
  const night = inWindow(m, 23 * 60, 420),
    daily = duration(parts, today, now)
  const candidates = []
  function add(rule, incident, why) {
    if (s.rules[rule].enabled)
      candidates.push({ rule, incident: String(incident), reason: why })
  }
  const playing = active.find((x) => s.entertainment.includes(x.app))
  if (playing) {
    const last = parts.at(-1),
      periodStart =
        m < 420
          ? today - DAY + 23 * H
          : m >= 23 * 60
            ? today + 23 * H
            : today + 7 * H
    const elapsed = (now - Math.max(last[0], periodStart)) / M
    const rule = night ? 'night_run' : 'day_run'
    if (elapsed >= s.rules[rule].threshold)
      add(
        rule,
        last[0],
        `连续娱乐约 ${Math.floor(elapsed)} 分钟，仍缺少结束信号`,
      )
  }
  const opened = active.find(
    (x) =>
      s.shortVideo.includes(x.app) &&
      inWindow(minute(x.start_at), start, 420) &&
      now - x.start_at < 30 * M,
  )
  if (opened) add('night_open', opened.id, `夜间打开了${opened.app}`)
  if (daily >= s.rules.daily.threshold)
    add('daily', day(now), `今日已观测到约 ${Math.floor(daily)} 分钟娱乐使用`)
  const sleeps = new Map()
  for (const e of events)
    if (e.kind === 'sleep' && !sleeps.has(day(e.at))) sleeps.set(day(e.at), e)
  if (
    sleep &&
    now - sleep.at < DAY * 1.5 &&
    Array.from({ length: s.rules.short_sleep.threshold }, (_, i) =>
      sleeps.get(day(sleep.at - i * DAY)),
    ).every((e) => e && e.value < s.sleepMinutes)
  )
    add(
      'short_sleep',
      day(sleep.at),
      `连续 ${s.rules.short_sleep.threshold} 天记录的睡眠少于 ${s.sleepMinutes} 分钟`,
    )
  for (const [rule, e] of [
    ['low_energy', energy],
    ['low_mood', mood],
  ])
    if (e && now - e.at < 6 * H && e.value <= s.rules[rule].threshold)
      add(rule, e.id, `最近一次自评为 ${e.value}/5`)
  return {
    now,
    sleep,
    energy,
    mood,
    sleeping: !!sleeping,
    active,
    parts,
    daily,
    candidates,
    quiet: inWindow(m, s.quietStart, s.quietEnd),
  }
}
export function trends(data, state) {
  return Array.from({ length: 7 }, (_, i) => {
    const from = midnight(state.now) - (6 - i) * DAY,
      ev = data.events.filter((e) => e.at >= from && e.at < from + DAY)
    const available = state.parts.some(([a, b]) => a < from + DAY && b >= from)
    const nightStart = 23 * H
    return {
      day: day(from),
      minutes: available
        ? Math.round(duration(state.parts, from, from + DAY))
        : null,
      night: available
        ? Math.round(
            duration(state.parts, from, from + 7 * H) +
              duration(state.parts, from + nightStart, from + DAY),
          )
        : null,
      sleep: ev.find((e) => e.kind === 'sleep')?.value ?? null,
      energy: ev.find((e) => e.kind === 'energy')?.value ?? null,
      mood: ev.find((e) => e.kind === 'mood')?.value ?? null,
    }
  })
}
