import { rows, asMember } from './db.mjs'
import { evaluate, snapshot } from './engine.mjs'
import { M, H } from './rules.mjs'
export function relayConfig() {
  return {
    email: process.env.LIFE_EMAIL_RELAY,
    webhook: process.env.LIFE_WEBHOOK_RELAY,
    token: process.env.LIFE_RELAY_TOKEN,
  }
}
export async function runJobs(
  db,
  now = Date.now(),
  relay = relayConfig(),
  send = fetch,
) {
  await db.query('update life.job_totals set runs=runs+1 where singleton')
  const due = await rows(
    db,
    'select user_id from life.profiles where next_check <= $1 order by next_check limit 24',
    [now],
  )
  const started = Date.now()
  for (const { user_id } of due) {
    if (Date.now() - started > 17000) break
    await db.transaction(async (tx) => {
      // Lock existing row first so a deleted profile cannot be recreated by an old scheduled job.
      if (
        !(
          await rows(
            tx,
            'select 1 from life.profiles where user_id=$1 and next_check<=$2 for update skip locked',
            [user_id, now],
          )
        ).length
      )
        return
      await asMember(tx, user_id, async () => {
        await evaluate(tx, user_id, now)
        await tx.query('update life.profiles set checks=checks+1')
      })
    })
  }
  for (let i = 0; i < 3 && Date.now() - started < 21000; i++) {
    const processed = await db.transaction(async (tx) => {
      const [owner] = await rows(
        tx,
        `select p.user_id from life.profiles p join life.outbox o using(user_id)
    where o.status='pending' and o.due<=$1 order by o.due limit 1 for update of p skip locked`,
        [now],
      )
      if (!owner) return false
      return asMember(tx, owner.user_id, async () => {
        const [job] = await rows(
          tx,
          "select * from life.outbox where status='pending' and due<=$1 order by due limit 1 for update",
          [now],
        )
        if (!job) return false
        const { id, channel } = job
        const { data, state } = await snapshot(tx, now),
          s = data.settings
        const alert = data.alerts.find((a) => a.id === id)
        let status = 'pending',
          code = null,
          due = now,
          attempts = job.attempts
        const [previous] = await rows(
          tx,
          "select due from life.outbox where channel=$1 and status='sent' order by due desc limit 1",
          [channel],
        )
        if (
          !s[channel] ||
          s.paused ||
          state.sleeping ||
          state.quiet ||
          !alert ||
          !state.candidates.some(
            (c) => c.rule === alert.rule && c.incident === alert.incident,
          ) ||
          now - alert.at > 2 * H ||
          data.feedback.some((f) => f.alert_id === id)
        )
          status = 'suppressed'
        else if (previous && previous.due + s.cooldown * M > now)
          due = previous.due + s.cooldown * M
        else if (!relay[channel]) status = 'simulated'
        else {
          attempts++
          try {
            const url = new URL(relay[channel])
            if (url.protocol !== 'https:' || !relay.token) throw new Error()
            const res = await send(url, {
              method: 'POST',
              redirect: 'error',
              signal: AbortSignal.timeout(2500),
              headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer ' + relay.token,
                'Idempotency-Key': id + '-' + channel,
              },
              body: JSON.stringify({
                version: 1,
                event: 'life.intervention',
                channel,
                id,
                rule: alert.rule,
                occurredAt: new Date(alert.at).toISOString(),
              }),
            })
            if (!res.ok) throw new Error()
            status = 'sent'
          } catch {
            code = 'relay_unavailable'
            status = attempts >= 3 ? 'failed' : 'pending'
            due = now + attempts * 15 * M
          }
        }
        await tx.query(
          'update life.outbox set status=$1,error_code=$2,due=$3,attempts=$4 where id=$5 and channel=$6',
          [status, code, due, attempts, id, channel],
        )
        return true
      })
    })
    if (!processed) break
  }
}
