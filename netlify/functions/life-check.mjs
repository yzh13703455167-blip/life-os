import { runJobs } from '../../server/jobs.mjs'
import { productionDb } from '../../server/db.mjs'
export default async function () {
  if (process.env.DATABASE_URL) await runJobs(productionDb())
}
export const config = { schedule: '*/15 * * * *' }
