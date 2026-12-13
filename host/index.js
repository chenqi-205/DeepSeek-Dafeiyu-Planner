import { getCatalogText } from '../src/ccf.js'
import { spawn } from 'node:child_process'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { Store } from './store.js'
import { Activity } from './activity.js'
import { openBridge } from './bridge.js'
import { parseList, dayKey, validDay } from '../src/plan.js'
export const name = 'dafeiyu-planner'
export const inject = ['webServer']
const appDir = fileURLToPath(new URL('../desktop/', import.meta.url))
export function launchNative() {
  const pkg = join(appDir, 'node_modules', 'electron')
  const marker = join(pkg, 'path.txt')
  if (!existsSync(marker))
    throw Error(process.platform === 'win32'
      ? '首次跨应用使用，请双击插件目录里的 desktop/Start-Windows.cmd。当前窗口仍可用。'
      : '首次跨应用使用，请在插件目录打开终端，运行 bash desktop/Start-macOS.command。当前窗口仍可用。')
  const binary = readFileSync(marker, 'utf8').trim()
  const exe = join(pkg, 'dist', binary)
  if (!existsSync(exe)) throw Error('缺少桌面运行时，请再次运行 desktop 文件夹中的启动脚本。')
  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE
  return new Promise((ok, fail) => {
    const p = spawn(exe, [appDir], { cwd: appDir, env, windowsHide: true, detached: true, stdio: 'ignore' })
    p.once('error', fail)
    p.once('spawn', () => {
      p.unref()
      ok()
    })
  })
}
function send(res, status, data) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  res.end(JSON.stringify(data))
}
async function readBody(req) {
  let bytes = 0
  const parts = []
  for await (const chunk of req) {
    bytes += chunk.length
    if (bytes > 131072) throw Error('内容过长。')
    parts.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString())
  } catch {
    throw Error('无法读取计划内容。')
  }
}
export function apply(ctx) {
  const store = new Store(),
    activity = new Activity()
  let bridgeClose,
    ended = false,
    draft = null
  openBridge(activity)
    .then((close) => {
      if (ended) close()
      else bridgeClose = close
    })
    .catch((e) => console.warn('[大肥鱼] 桌面联动：' + e.message))
  ctx.on('agent/assistant-stream', ({ agent, frame }) => activity.frame(agent?.session?.id, frame), {
    global: true,
  })
  ctx.on('session/event', (session, event) => activity.event(session?.id, event), { global: true })
  ctx.on(
    'agent/disposed',
    ({ agent }) => {
      const id = agent?.session?.id
      activity.sessions.delete(id)
      activity.finish(id, 0)
    },
    { global: true },
  )
  // A chat command proposes a local import. Only the owner's planner can accept it.
  ctx.inject(['commands'], (scope) => {
    scope.effect(() =>
      scope.commands.register({
        name: 'fish-plan',
        description: '把工作计划送到大肥鱼手帐，支持一行或多行。',
        recordInput: false,
        input: { hint: '[YYYY-MM-DD] 09:00-10:00 阅读论文' },
        handler: ({ rawInput }) => {
          try {
            let raw = rawInput.trim(),
              date = ''
            const m = raw.match(/^(\d{4}-\d{2}-\d{2})\s+([\s\S]+)$/)
            if (m) {
              date = m[1]
              raw = m[2]
              if (!validDay(date)) throw Error('日期格式有误。')
            }
            parseList(raw, { repeat: 'once', from: date || dayKey() })
            draft = { id: randomUUID(), text: raw, day: date, expires: Date.now() + 600000 }
            return { kind: 'success', text: '大肥鱼收到计划了。点击桌宠的「查看待导入计划」确认日期和内容。' }
          } catch (e) {
            return { kind: 'error', text: e.message }
          }
        },
      }),
    )
  })
  const release = ctx.webServer.register({
    kind: 'prefix',
    path: '/api/dafeiyu',
    auth: 'required',
    handler: async (req, res, peer) => {
      if (peer?.principal?.kind !== 'owner') return send(res, 403, { error: '个人手帐仅对本机所有者开放。' })
      const path = new URL(req.url, 'http://localhost').pathname
      try {
        if (req.method === 'GET' && path === '/api/dafeiyu/ccfddl')
          return send(res, 200, { body: await getCatalogText() })
        const match =
          /^\/api\/dafeiyu\/art\/(idle|speaking|coding|focus|breakfast|lunch|dinner|rest|proud|walk|deadline|sleep|meeting|fitness|gaming|laundry|shopping|daze|peek)\/(0[1-9]|1[012])\.webp$/.exec(
            path,
          )
        if (req.method === 'GET' && match) {
          const data = readFileSync(new URL('../assets/frames/' + match[1] + '/' + match[2] + '.webp', import.meta.url))
          res.writeHead(200, {
            'content-type': 'image/webp',
            'content-length': data.length,
            'cache-control': 'private, max-age=86400',
            'x-content-type-options': 'nosniff',
          })
          res.end(data)
          return
        }
        if (req.method === 'GET' && path === '/api/dafeiyu/state') {
          const snapshot = store.get(),
            rev = new URL(req.url, 'http://localhost').searchParams.get('v')
          const pending = draft && draft.expires > Date.now() ? draft : null
          return send(res, 200, {
            plan: rev === String(snapshot.revision) ? null : snapshot,
            live: activity.current(),
            connected: true,
            draft: pending,
          })
        }
        if (
          req.method !== 'POST' ||
          req.headers['x-dafeiyu-request'] !== 'planner' ||
          !/^application\/json\b/i.test(req.headers['content-type'] || '')
        )
          return send(res, 405, { error: '请求方式无效。' })
        const op = await readBody(req)
        if (path === '/api/dafeiyu/change') return send(res, 200, { plan: store.change(op) })
        if (path === '/api/dafeiyu/claim') return send(res, 200, { won: store.claim(op.key) })
        if (path === '/api/dafeiyu/draft') {
          if (op.id === draft?.id) draft = null
          return send(res, 200, { ok: true })
        }
        if (path === '/api/dafeiyu/detach') {
          await launchNative()
          return send(res, 200, { ok: true })
        }
        return send(res, 404, { error: '接口不存在。' })
      } catch (e) {
        return send(res, 400, { error: e.message })
      }
    },
  })
  return () => {
    ended = true
    release()
    bridgeClose?.()
    store.close()
  }
}
