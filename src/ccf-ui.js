import { readCatalog, filterCatalog, getCatalogText, asPlan, catalogLimit } from './ccf.js'
import { dayKey, localClock, clockText } from './plan.js'
// CCF_BACKUP is embedded by tools/build.js from the versioned public catalog.
export function setupConference({
  doc,
  win,
  ctl,
  panel,
  set,
  toggle,
  savePref,
  pref,
  notice,
  adapter,
  getPlan,
  mutate,
  viewDate,
  openPanel,
  closeEditor,
  showTimer,
}) {
  let items = null,
    stamp = '',
    locked = false,
    timer = 0,
    limit = 12,
    disposed = false,
    labels = []
  const dateTime = (ms) => dayKey(new Date(ms)) + ' ' + localClock(ms, true)
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '本地'
  const cacheName = 'ccfddl.cache.v5'
  function status(msg = '') {
    set('ccfStatus', (msg ? msg + ' · ' : '') + stamp)
  }
  function reset() {
    limit = 12
    draw()
  }
  function close() {
    clearInterval(timer)
    labels = []
    toggle('ccfView', false)
    toggle('mainView', true)
    panel.scrollTop = 0
  }
  function init() {
    if (items) return
    try {
      const saved = JSON.parse(pref(cacheName) || 'null')
      if (saved?.body && typeof saved.when === 'number' && saved.when >= CCF_BACKUP.stamp) {
        items = readCatalog(saved.body)
        stamp = '本地缓存 · ' + dateTime(saved.when).slice(0, 16)
        return
      }
    } catch {}
    items = readCatalog(CCF_BACKUP.body)
    stamp = '内置会议表 · ' + dayKey(new Date(CCF_BACKUP.stamp))
  }
  function open() {
    openPanel()
    closeEditor()
    toggle('mainView', false)
    toggle('ccfView', true)
    panel.scrollTop = 0
    try {
      init()
      status()
      reset()
    } catch {
      set('ccfStatus', '内置数据无法读取，请尝试联网更新。')
    }
    ctl('ccfSearch').focus({ preventScroll: true })
    clearInterval(timer)
    timer = win.setInterval(updateClocks, 1000)
  }
  async function refresh(file) {
    if (locked) return
    locked = true
    const loader = ctl('ccfLoad')
    loader.disabled = true
    set('ccfStatus', file ? '正在读取本地会议表…' : '正在从 ccfddl.com 更新…')
    try {
      if (file && file.size > catalogLimit) throw Error('size')
      const body = file
        ? await file.text()
        : adapter.catalog
          ? await adapter.catalog()
          : await getCatalogText()
      const parsed = readCatalog(body)
      if (disposed) return
      const when = Date.now()
      items = parsed
      const serialized = JSON.stringify({ when, body })
      savePref(cacheName, serialized)
      stamp = (file ? '本地导入' : '官网更新') + ' · ' + dateTime(when).slice(0, 16)
      status(pref(cacheName) === serialized ? '' : '本次有效，浏览器未保存')
      reset()
    } catch {
      if (!disposed) status(file ? '导入失败，请检查文件' : '更新失败，仍可用已保存的数据')
    } finally {
      locked = false
      loader.disabled = false
    }
  }
  function element(tag, cls, txt) {
    const node = doc.createElement(tag)
    node.className = cls
    node.textContent = txt
    return node
  }
  function updateClocks() {
    let expired = false
    for (const [node, t] of labels) {
      const seconds = Math.ceil((t.at - Date.now()) / 1000)
      if (seconds <= 0) {
        expired = true
        continue
      }
      node.textContent = clockText(seconds)
    }
    if (expired) draw()
  }
  function draw() {
    if (!items || disposed || ctl('ccfView').hidden) return
    const list = ctl('ccfResults'),
      plan = getPlan()
    const matches = filterCatalog(items, {
      text: ctl('ccfSearch').value,
      stage: ctl('ccfStage').value,
      rank: ctl('ccfRank').value,
      history: ctl('ccfHistory').checked,
    })
    const top = panel.scrollTop
    list.replaceChildren()
    labels = []
    set('ccfSummary', matches.length + ' 条记录 · ' + zone + ' 本地时间')
    toggle('ccfMore', matches.length > limit)
    if (!matches.length)
      list.append(
        element('p', 'empty', '未查到符合条件的日期。试试只搜会议简称、选择其他阶段或勾选“含已过期”。'),
      )
    for (const t of matches.slice(0, limit)) {
      const card = element('article', 'cf-card', '')
      card.dataset.conference = t.key
      const head = element('div', 'cf-heading', '')
      const heading = element('strong', '', t.name + ' ' + t.year) // use textContent for all public catalog values
      heading.title = t.desc
      head.append(
        heading,
        element('span', 'cf-level', 'CCF ' + t.rank),
        element('b', 'cf-kind', [t.track, t.label].filter(Boolean).join(' · ')),
      )
      card.append(head)
      if (t.comment) card.append(element('div', 'cf-comment', t.comment))
      card.append(element('div', 'cf-local', t.at ? dateTime(t.at) : '日期或时区待确认'))
      card.append(element('div', 'cf-source', '原时间　' + t.raw + ' ' + t.zone))
      const foot = element('div', 'cf-line', '')
      if (!t.at || t.at <= Date.now()) {
        foot.append(element('span', 'cf-stale', t.at ? '已过期' : '未定，暂不能添加'))
      } else {
        const clock = element('strong', 'cf-clock', clockText((t.at - Date.now()) / 1000))
        labels.push([clock, t])
        foot.append(clock)
        if (adapter.mode === 'preview') {
          const peek = element('button', 'ghost cf-peek', '试举牌')
          peek.type = 'button'
          peek.onclick = () => showTimer(t)
          foot.append(peek)
        }
        const before = plan?.rules?.find((r) => r.conference?.key === t.key)
        const same = before?.conference.at === t.at
        const add = element('button', 'cf-add', same ? '已在手帐' : before ? '确认改期' : '加入手帐')
        add.type = 'button'
        if (!same) add.setAttribute('data-primary', '')
        if (before && !same) {
          card.append(
            element(
              'div',
              'cf-moved',
              '旧提醒 ' + dateTime(before.conference.at) + '，确认后按上方时间更新。',
            ),
          )
        }
        add.onclick = async () => {
          if (same) {
            close()
            viewDate(dayKey(new Date(t.at)))
            return
          }
          if (t.at <= Date.now()) {
            draw()
            return
          }
          add.disabled = true
          try {
            const next = asPlan(t)
            const op = before
              ? {
                  type: 'edit',
                  id: before.id,
                  before,
                  rule: { ...next, window: before.window ?? 0, action: before.action },
                }
              : { type: 'add', rules: [next] }
            const ok = await mutate(op)
            if (!ok) {
              status('保存未完成，请重试')
              return
            }
            close()
            viewDate(next.from)
            notice((before ? '已更新' : '已添加') + ' · ' + t.title + ' · ' + dateTime(t.at))
          } catch {
            status('保存未完成，请重试')
          } finally {
            add.disabled = false
          }
        }
        foot.append(add)
      }
      if (t.link && adapter.mode !== 'native') {
        const anchor = element('a', 'cf-website', '会议官网 ↗')
        anchor.href = t.link
        anchor.rel = 'noopener noreferrer'
        anchor.target = '_blank'
        card.append(anchor)
      }
      card.append(foot)
      list.append(card)
    }
    panel.scrollTop = top
  }
  ctl('ccfBtn').onclick = open
  ctl('ccfBack').onclick = close
  ctl('ccfLoad').onclick = () => refresh()
  ctl('ccfSearch').oninput = reset
  for (const key of ['ccfRank', 'ccfStage', 'ccfHistory']) ctl(key).onchange = reset
  ctl('ccfMore').onclick = () => {
    limit += 12
    draw()
  }
  ctl('ccfFile').onchange = (e) => {
    const f = e.target.files?.[0]
    if (f) void refresh(f)
    e.target.value = ''
  }
  return {
    close,
    dispose() {
      disposed = true
      clearInterval(timer)
    },
  }
}
