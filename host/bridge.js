import { createServer } from 'node:http'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdirSync, writeFileSync, rmSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { dataDir } from './store.js'
// The separate native window discovers live output locally. Only the short-lived capability goes on disk.
export async function openBridge(activity, folder = dataDir()) {
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  const token = randomBytes(32).toString('hex')
  const file = join(folder, 'live-' + process.pid + '-' + token.slice(0, 8) + '.json')
  const server = createServer((req, res) => {
    const candidate = Buffer.from(req.headers.authorization || ''),
      expected = Buffer.from('Bearer ' + token)
    if (
      req.method !== 'GET' ||
      req.url !== '/activity' ||
      candidate.length !== expected.length ||
      !timingSafeEqual(candidate, expected)
    ) {
      res.writeHead(403)
      res.end()
      return
    }
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
    res.end(JSON.stringify(activity.current()))
  })
  await new Promise((ok, fail) => {
    server.once('error', fail)
    server.listen(0, '127.0.0.1', ok)
  })
  try {
    writeFileSync(file, JSON.stringify({ port: server.address().port, token }), { mode: 0o600, flag: 'wx' })
  } catch (e) {
    server.close()
    throw e
  }
  server.unref()
  return () => {
    rmSync(file, { force: true })
    server.close()
    server.closeAllConnections()
  }
}
export async function nativeActivity(folder = dataDir()) {
  const files = readdirSync(folder).filter((f) => /^live-\d+-[0-9a-f]{8}\.json$/.test(f))
  const states = await Promise.all(
    files.map(async (file) => {
      try {
        const { port, token } = JSON.parse(readFileSync(join(folder, file), 'utf8'))
        if (!Number.isInteger(port) || port < 1 || port > 65535 || !/^[a-f0-9]{64}$/.test(token)) return null
        const res = await fetch('http://127.0.0.1:' + port + '/activity', {
          headers: { authorization: 'Bearer ' + token },
          signal: AbortSignal.timeout(650),
          redirect: 'error',
        })
        if (res.ok) return await res.json()
      } catch {}
      return null
    }),
  )
  const connected = states.filter(Boolean)
  const live = connected
    .filter((x) => x.kind !== 'idle' && x.until > Date.now())
    .sort((a, b) => (b.updated || 0) - (a.updated || 0))[0]
  return { live: live || null, connected: connected.length > 0 }
}
