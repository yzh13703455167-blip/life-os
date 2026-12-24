import pg from 'pg'
let pool
export function productionDb() {
  if (!pool) {
    const uri = new URL(process.env.DATABASE_URL)
    for (const key of ['sslmode', 'sslrootcert', 'sslcert', 'sslkey'])
      uri.searchParams.delete(key)
    pool = new pg.Pool({
      connectionString: uri.href,
      max: 2,
      allowExitOnIdle: true,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 10000,
      ssl: {
        rejectUnauthorized: true,
        ca: process.env.DATABASE_CA?.replaceAll('\\n', '\n'),
      },
    })
    pool.on('error', () => console.error('数据库连接中断'))
  }
  return {
    close: () => pool.end(),
    query: (...args) => pool.query(...args),
    transaction: async (fn) => {
      const c = await pool.connect()
      try {
        await c.query('begin')
        const result = await fn(c)
        await c.query('commit')
        return result
      } catch (e) {
        await c.query('rollback')
        throw e
      } finally {
        c.release()
      }
    },
  }
}
export async function asMember(tx, user, fn) {
  await tx.query('set local role life_member')
  await tx.query(
    "select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",
    [user, JSON.stringify({ sub: user })],
  )
  // All tenant tables have owner RLS. The profile lock serializes event pairing and alert decisions.
  await tx.query(
    'insert into life.profiles(user_id) values($1) on conflict do nothing',
    [user],
  )
  await tx.query(
    'select user_id from life.profiles where user_id=$1 for update',
    [user],
  )
  return fn(tx)
}
export const rows = async (tx, sql, args = []) =>
  (await tx.query(sql, args)).rows
export async function loadData(tx, now) {
  const [profile] = await rows(
    tx,
    'select settings,next_check,requests,checks from life.profiles',
  )
  const events = await rows(
    tx,
    `with recent as (
   select * from life.events where at<=$2 order by at desc,id desc limit 180
  ), daily_reports as (
   select distinct on (kind,floor((at+28800000)/86400000)) * from life.events
   where kind in ('sleep','mood','energy') and at between $1 and $2
   order by kind,floor((at+28800000)/86400000),at desc,id desc
  ), latest_signals as (
   select e.* from unnest(array['sleep','energy','mood','bed','wake']) as k(kind)
   cross join lateral (select * from life.events where kind=k.kind and at<=$2 order by at desc,id desc limit 1) e
  ) select id,kind,device,at,app,value,label from recent union
    select id,kind,device,at,app,value,label from daily_reports union
    select id,kind,device,at,app,value,label from latest_signals`,
    [now - 9 * 86400000, now],
  )
  events.sort((a, b) => b.at - a.at || b.id.localeCompare(a.id))
  const sessions = await rows(
    tx,
    'select id,device,app,start_at,end_at,quality from life.sessions where start_at<=$2 and (start_at>=$1 or end_at>=$1) order by start_at desc',
    [now - 9 * 86400000, now],
  )
  const alerts = await rows(
    tx,
    'select id,rule,incident,ordinal,at,context from life.alerts order by at desc limit 60',
  )
  const feedback = await rows(
    tx,
    'select id,alert_id,at,choice from life.feedback order by at desc limit 60',
  )
  const [lastResult] = await rows(
    tx,
    "select id,at,body,alert_id from life.messages where role='assistant_external' order by at desc limit 1",
  )
  return {
    events,
    sessions,
    alerts,
    feedback,
    profile,
    lastResult: lastResult ?? null,
  }
}
