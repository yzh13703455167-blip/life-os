import { api } from './api.mjs'
import { productionDb } from './db.mjs'
import { relayConfig } from './jobs.mjs'
export async function production(req) {
  if (
    !process.env.DATABASE_URL ||
    !process.env.VITE_SUPABASE_URL ||
    !process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  )
    return Response.json(
      { error: '服务端尚未配置' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  try {
    const cfg = relayConfig()
    return await api({
      db: productionDb(),
      integrations: { email: !!cfg.email, webhook: !!cfg.webhook },
      verifyOwner: async (token) => {
        const res = await fetch(
          new URL('/auth/v1/user', process.env.VITE_SUPABASE_URL),
          {
            headers: {
              apikey: process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
              Authorization: 'Bearer ' + token,
            },
            signal: AbortSignal.timeout(5000),
          },
        )
        if (!res.ok) return null
        const user = await res.json()
        return user.is_anonymous ? null : user.id
      },
    })(req)
  } catch {
    return Response.json(
      { error: '后端配置或连接异常' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  }
}
