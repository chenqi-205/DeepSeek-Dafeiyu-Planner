import { changePlan, initialSnapshot } from './model.js'
function browserAlerts() {
  return {
    canNotify: () => typeof Notification !== 'undefined' && Notification.permission === 'granted',
    allowNotify: async () =>
      typeof Notification !== 'undefined' && (await Notification.requestPermission()) === 'granted',
    notify: async (title, body) => {
      const n = new Notification(title, { body, tag: 'dafeiyu-' + title, silent: false })
      n.onclick = () => {
        window.focus()
        n.close()
      }
    },
  }
}
export function harnessAdapter() {
  async function call(path, body) {
    const request = {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(path === 'ccfddl' ? 20000 : 7000),
    }
    if (body !== undefined)
      Object.assign(request, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-dafeiyu-request': 'planner' },
        body: JSON.stringify(body),
      })
    const res = await fetch('/api/dafeiyu/' + path, request)
    let data
    try {
      data = await res.json()
    } catch {
      throw Error('没有收到插件服务的响应，请检查大肥鱼插件是否已启用。')
    }
    if (!res.ok) throw Error(data.error || '无法连接手帐服务。')
    return data
  }
  return {
    mode: 'harness',
    catalog: async () => (await call('ccfddl')).body,
    ...browserAlerts(),
    state: (v) => call('state' + (v === undefined ? '' : '?v=' + v)),
    change: (op) => call('change', op),
    claim: (key) => call('claim', { key }),
    dropDraft: (id) => call('draft', { id }),
    detach: () => call('detach', {}),
  }
}
export function previewAdapter() {
  const key = 'dafeiyu.preview.v1'
  function read() {
    try {
      const v = localStorage.getItem(key)
      if (v) return JSON.parse(v)
    } catch {}
    return null
  }
  let cache = read() || initialSnapshot()
  return {
    mode: 'preview',
    ...browserAlerts(),
    interval: 1300,
    state: async () => ({ plan: read() || cache, connected: false, live: null, draft: null }),
    change: async (op) => {
      cache = changePlan(
        read() || cache,
        op,
        () => crypto.randomUUID?.() || Math.random().toString(36).slice(2),
      )
      try {
        localStorage.setItem(key, JSON.stringify(cache))
      } catch {
        throw Error('浏览器未允许保存本地数据，请在 Harness 中使用手帐。')
      }
      return { plan: cache }
    },
    claim: async () => ({ won: false }),
    dropDraft: async () => {},
    detach: async () => {},
  }
}
