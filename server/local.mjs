import { PGlite } from '@electric-sql/pglite'
import { readFile, readdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { asMember } from './db.mjs'
import { ingest, evaluate } from './engine.mjs'
import { midnight, DAY, H, M } from './rules.mjs'
export async function localDb(path) {
  const db = new PGlite(path)
  const dir = new URL('../supabase/migrations/', import.meta.url)
  const files = (await readdir(dir)).filter((x) => x.endsWith('.sql')).sort()
  await db.transaction(async (tx) => {
    const existing = (
      await tx.query("select to_regnamespace('life') as existing")
    ).rows[0].existing
    await tx.exec(
      `create schema if not exists local_meta;create table if not exists local_meta.migrations(name text primary key)`,
    )
    if (!existing) {
      await tx.exec(`create schema auth;create table auth.users(id uuid primary key);
    create role anon;create role authenticated;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`)
    } else if (
      !(await tx.query('select 1 from local_meta.migrations limit 1')).rows
        .length
    ) {
      await tx.query('insert into local_meta.migrations values($1)', [files[0]])
    }
    for (const file of files) {
      if (
        (
          await tx.query('select 1 from local_meta.migrations where name=$1', [
            file,
          ])
        ).rows.length
      )
        continue
      await tx.exec(await readFile(new URL(file, dir), 'utf8'))
      await tx.query('insert into local_meta.migrations values($1)', [file])
    }
  })
  return db
}
export async function localUser(db, seed = false, now = Date.now()) {
  const user = randomUUID()
  await db.query('insert into auth.users values($1)', [user])
  if (seed)
    await db.transaction((tx) =>
      asMember(tx, user, async () => {
        const start = midnight(now)
        for (let i = 6; i >= 0; i--) {
          const base = start - i * DAY
          const records = [
            [7 * H, 'sleep', [405, 428, 380, 443, 418, 452, 436][6 - i]],
            [7 * H + M, 'wake'],
            [8 * H, 'energy', 3 + (i % 3)],
            [8 * H + M, 'mood', 4],
            [9 * H, 'app_open', null, '哔哩哔哩'],
            [9 * H + (24 + i * 4) * M, 'app_close', null, '哔哩哔哩'],
            [10 * H, 'exercise', 20],
          ]
          for (const [offset, kind, value, app] of records)
            if (base + offset < now)
              await ingest(
                tx,
                user,
                {
                  at: new Date(base + offset).toISOString(),
                  id: randomUUID(),
                  device: '示例 iPhone',
                  kind,
                  value,
                  app,
                },
                now,
              )
        }
        await evaluate(tx, user, now)
      }),
    )
  return user
}
