import http from 'node:http'
import https from 'node:https'
import { isIPv4 } from 'node:net'
import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createServer, loadEnv } from 'vite'
import { localDb, localUser } from '../server/local.mjs'
import { api } from '../server/api.mjs'
import { production } from '../server/production.mjs'
import { runJobs } from '../server/jobs.mjs'

const fileEnv = loadEnv('development', process.cwd(), '')
for (const [key, value] of Object.entries(fileEnv))
  if (process.env[key] === undefined) process.env[key] = value
const cloud = !!(
  process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_PUBLISHABLE_KEY
)
const lanHost = process.env.LIFE_HEALTH_LAN_IP
const lanPort = Number(process.env.LIFE_HEALTH_LAN_PORT || 5443)
let lanUrl, tls, lanServer
if (lanHost) {
  if (
    cloud ||
    !isIPv4(lanHost) ||
    !/^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(lanHost)
  )
    throw new Error('Apple 健康本地入口需要本地数据库和 Mac 的局域网 IP')
  if (!Number.isInteger(lanPort) || lanPort < 1024 || lanPort > 65535)
    throw new Error('Apple 健康本地入口端口无效')
  const { LIFE_HEALTH_TLS_CERT: cert, LIFE_HEALTH_TLS_KEY: key } = process.env
  if (!cert || !key)
    throw new Error('Apple 健康本地入口需要可在 iPhone 受信的证书和私钥')
  tls = { cert: await readFile(cert), key: await readFile(key) }
  lanUrl = 'https://' + lanHost + ':' + lanPort + '/api/v1/health/sleep/samples'
}
let db,
  sign,
  handler = production
if (!cloud) {
  const path = process.env.LIFE_LOCAL_DIR || '.local'
  await mkdir(path, { recursive: true, mode: 0o700 })
  let secret
  try {
    secret = await readFile(path + '/signing-key')
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
    secret = randomBytes(48)
    await writeFile(path + '/signing-key', secret, { mode: 0o600, flag: 'wx' })
  }
  sign = (user) => createHmac('sha256', secret).update(user).digest('base64url')
  db = await localDb(path + '/db')
  handler = api({
    db,
    integrations: lanUrl ? { healthSleepLanUrl: lanUrl } : {},
    verifyOwner: async (t) => {
      const [u, s] = t.split('.'),
        expected = sign(u)
      return s &&
        Buffer.byteLength(s) === expected.length &&
        timingSafeEqual(Buffer.from(s), Buffer.from(expected))
        ? u
        : null
    },
  })
}
if (tls) {
  lanServer = https.createServer(tls, async (req, res) => {
    if (
      req.method !== 'POST' ||
      req.url !== '/api/v1/health/sleep/samples' ||
      req.headers.host !== new URL(lanUrl).host
    ) {
      res.writeHead(404).end()
      return
    }
    if (!/^Bearer life_/.test(req.headers.authorization || '')) {
      res.writeHead(401, { 'Cache-Control': 'no-store' }).end()
      return
    }
    try {
      const response = await handler(
        new Request(lanUrl, {
          method: 'POST',
          headers: req.headers,
          body: req,
          duplex: 'half',
        }),
      )
      res.writeHead(response.status, Object.fromEntries(response.headers))
      res.end(Buffer.from(await response.arrayBuffer()))
    } catch {
      res.writeHead(503).end()
    }
  })
  lanServer.listen(lanPort, lanHost, () =>
    console.info('Apple 健康本地 HTTPS 上传：' + lanUrl),
  )
}
let vite
const port = Number(process.env.PORT || 5173)
const server = http.createServer(async (req, res) => {
  try {
    if (
      !['localhost', '127.0.0.1'].includes(
        (req.headers.host || '').split(':')[0],
      )
    ) {
      res.writeHead(403).end()
      return
    }
    if (!req.url.startsWith('/api/')) return vite.middlewares(req, res)
    const origin = 'http://' + req.headers.host
    if (req.headers.origin && req.headers.origin !== origin) {
      res.writeHead(403).end()
      return
    }
    if (!cloud && req.url === '/api/demo' && req.method === 'POST') {
      if (req.headers['x-life-demo'] !== '1') {
        res.writeHead(403).end()
        return
      }
      const u = await localUser(db, true)
      res
        .writeHead(200, {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
        })
        .end(JSON.stringify({ token: u + '.' + sign(u) }))
      return
    }
    const init = { method: req.method, headers: req.headers }
    if (req.method !== 'GET' && req.method !== 'HEAD')
      Object.assign(init, { body: req, duplex: 'half' })
    const response = await handler(new Request(origin + req.url, init))
    res.writeHead(response.status, Object.fromEntries(response.headers))
    res.end(Buffer.from(await response.arrayBuffer()))
  } catch {
    res.writeHead(503).end()
  }
})
vite = await createServer({
  server: {
    middlewareMode: true,
    ws: { server },
    hmr: { server },
    // Dev-server URLs must never expose the local signing key or database files.
    fs: {
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem,key}',
        '**/.git/**',
        '**/.local/**',
        '**/signing-key',
        '**/db/**',
      ],
    },
  },
  appType: 'spa',
})
server.listen(port, '127.0.0.1', () =>
  console.info(
    'Life OS ' +
      (cloud ? '云端连接' : '本地演示') +
      '：http://127.0.0.1:' +
      port,
  ),
)
let busy = false
const timer = db
  ? setInterval(async () => {
      if (busy) return
      busy = true
      try {
        await runJobs(db)
      } catch {
        console.error('本地到期检查失败')
      } finally {
        busy = false
      }
    }, 15 * 60000)
  : null
async function close() {
  clearInterval(timer)
  server.close()
  lanServer?.close()
  await vite.close()
  if (db) await db.close()
  process.exit()
}
process.on('SIGTERM', close)
process.on('SIGINT', close)
