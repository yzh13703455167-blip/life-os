import { rows } from './db.mjs'
import { requireThat } from './engine.mjs'
import { DAY, MAX_SESSION } from './rules.mjs'
// Each branch is tenant-filtered by RLS and date-bounded before pagination.
export async function timeline(tx, url, now) {
  const date = url.searchParams.get('date'),
    page = Number(url.searchParams.get('page') || 0)
  requireThat(
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number.isInteger(page) &&
      page >= 0 &&
      page <= 10000,
    '日期或分页无效',
  )
  const start = Date.parse(date + 'T00:00:00+08:00')
  requireThat(Number.isFinite(start), '日期无效')
  const sql = `select * from (
 select id,at,'event' as type,kind,app,value,label,device,null::text as note from life.events where at>=$1 and at<$2
 union all select id,at,'alert',rule,null,null,null,null,context->>'reason' from life.alerts where at>=$1 and at<$2
 union all select id,at,'feedback',choice,null,null,null,null,null from life.feedback where at>=$1 and at<$2
 union all select id,at,'assistant',role,null,null,null,null,body from life.messages where at>=$1 and at<$2 and role='assistant_external'
 ) as entries order by at desc,id desc,type limit 61 offset $3`
  const entries = await rows(tx, sql, [start, start + DAY, page * 60])
  const sessions =
    page === 0
      ? await rows(
          tx,
          `select app,start_at,end_at,quality from life.sessions where start_at<$2 and
 (start_at>=$1 or end_at>$1 or (end_at is null and start_at>$1-$3::float8)) order by start_at desc`,
          [start, start + DAY, MAX_SESSION],
        )
      : []
  return {
    entries: entries.slice(0, 60),
    hasMore: entries.length > 60,
    sessions: sessions.map((s) => ({
      ...s,
      quality:
        s.quality === 'open' && now - s.start_at >= MAX_SESSION
          ? 'unknown'
          : s.quality,
    })),
  }
}
