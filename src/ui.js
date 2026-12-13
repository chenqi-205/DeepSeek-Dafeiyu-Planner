import {
  ACTIONS,
  localClock,
  IDLE_HINT,
  idlePhase,
  clockFor,
  clockText,
  clockMode,
  writeSign,
  petPrefs,
  agenda,
  dayKey,
  shiftDay,
  forDay,
  guessAction,
  lineFor,
  nextLabel,
  visual,
  parseList,
  normalizeRule,
  validDay,
} from './plan.js'
import { roamStep, atEdge } from './edge.js'
import { setupConference } from './ccf-ui.js'
import { UI_LAYOUT } from './layout.js'
// Each scene uses the same 12 full poses everywhere. Only the visible scene
// requests frames. Switching away invalidates any unfinished work for that SVG.
function requestPose(image) {
  if (!image?.isConnected || image.hasAttribute('href')) return
  const ref = image.getAttribute('data-source')
  image.setAttribute('href', ref.startsWith('#cel-')
    ? image.ownerDocument.getElementById(ref.slice(1)).textContent
    : ref)
}
function presentScene(target, svgMarkup) {
  target.innerHTML = svgMarkup
  const svg = target.querySelector('svg')
  const poses = svg.querySelectorAll('[data-grid] image')
  const win = target.ownerDocument.defaultView
  requestPose(poses[0])
  // Even the fastest cycle allows 85 ms per frame. Start one extra decode every
  // 20 ms so the current frame can be painted during a cold scene change.
  for (let i = 1; i < poses.length; i++)
    win.setTimeout(() => requestPose(poses[i]), i * 20)
  return svg
}
export function mountPet(adapter, art, styles, options = {}) {
  const doc = options.doc || document,
    win = doc.defaultView
  if (doc.getElementById('dafeiyu-planner-companion')) return () => {}
  const host = doc.createElement('div')
  host.id = 'dafeiyu-planner-companion'
  doc.body.append(host)
  const root = host.attachShadow({ mode: 'open' })
  root.innerHTML = '<style>' + styles + '</style>' + UI_LAYOUT
  const q = (s) => root.querySelector(s),
    ui = q('.wrap'),
    pet = q('.pet'),
    panel = q('.panel')
  const nodes = new Map()
  const ctl = (n) => {
    if (!nodes.has(n)) nodes.set(n, q('[data-id="' + n + '"]'))
    return nodes.get(n)
  }
  const set = (n, x) => {
      if (ctl(n).textContent !== String(x)) ctl(n).textContent = x
    },
    toggle = (n, on) => {
      const el = ctl(n)
      if (el.hidden === !!on) el.hidden = !on
    }
  const isNative = adapter.mode === 'native',
    pip = adapter.mode === 'pip',
    demo = adapter.mode === 'preview'
  if (demo) pet.hidden = true
  ui.classList.toggle('native', isNative || pip)
  toggle('quit', isNative || pip)
  toggle('demo', true)
  if (!demo) {
    const instruction = doc.createElement('span')
    instruction.textContent = '试播 15 秒，打开手帐即可结束。'
    ctl('demo').append(instruction)
  }
  toggle('detach', !demo && !isNative && !pip)
  toggle('system', !demo)
  if (pip) set('quit', '收起')
  let snapshot = null,
    live = null,
    draft = null,
    date = dayKey(),
    followToday = true,
    lastDay = date
  let panelOpen = false,
    editorMode = '',
    editing = null,
    proposed = null,
    stopped = false,
    locked = false
  let asset = '',
    sample = '',
    sampleEnd = 0,
    sampleStarted = null,
    untilNotice = 0,
    tag = '',
    serial = 0,
    connected = false,
    polling = false
  let preserveSpeech = false,
    lastSpeech = '',
    pipWindow = null,
    detachPip = null
  const alerts = new Set(),
    now = () => new Date()
  const storage = () => {
    try {
      return win.localStorage
    } catch {
      return null
    }
  }
  const pref = (key) => {
    try {
      return storage()?.getItem('dafeiyu.' + key)
    } catch {
      return null
    }
  }
  const savePref = (key, v) => {
    try {
      storage()?.setItem('dafeiyu.' + key, v)
    } catch {}
  }
  let systemAlerts = pref('alerts') === 'yes'

  const motion = win.matchMedia?.('(prefers-reduced-motion: reduce)')
  const motionReduced = () => !!motion?.matches
  let idleSince = null,
    route = 'pin',
    lastRoute = '',
    ticker = 0,
    pace = null,
    lastMove = 0,
    hovering = false,
    onPet = false,
    manualPause = 0,
    settingsDirty = false
  let sampleSpeech = '收到！我们先读论文，再把实验结果整理出来。',
    previewTimer = 0,
    previewTitle = '会议投稿 DDL'
  const peekHead = ctl('peekHead')
  let edgePolicy = 'off', edgePhase = '', edgeSide = 0, wakeRequested = false
  function paintEdge(edge) {
    const phase = edge?.phase || '', side = edge?.side || 0
    if (phase === edgePhase && side === edgeSide) return
    edgePhase = phase
    edgeSide = side
    if (!phase) {
      delete pet.dataset.edge
      delete pet.dataset.phase
      peekHead.hidden = true
      peekHead.replaceChildren()
      wakeRequested = false
      return
    }
    // At both edges the transparent window stays fully in the work area. Its
    // moving subject and the clickable head have independent hit regions.
    if (!peekHead.firstChild) {
      presentScene(peekHead, art.peek)
      const out = Math.ceil((pet.clientWidth + ctl('drawing').offsetWidth) / 2) + 2
      pet.style.setProperty('--out', side * out + 'px')
    }
    pet.dataset.edge = side < 0 ? 'left' : 'right'
    pet.dataset.phase = phase
    if (phase === 'peek') {
      peekHead.hidden = false
      peekHead.querySelector('svg')?.setCurrentTime?.(0)
    }
  }
  function revealHead() {
    if (!edgePhase || edgePhase === 'back') return
    if (isNative) adapter.reveal?.()
    else wakeRequested = true
  }
  peekHead.addEventListener('pointerenter', revealHead)
  peekHead.addEventListener('pointerdown', revealHead)
  peekHead.addEventListener('click', revealHead)
  function droppedNearEdge(side) {
    if (!side || !snapshot || panelOpen || pip || motionReduced() || sample) return
    const c = petPrefs(snapshot.settings)
    if (c.edge === 'off' || c.route === 'pin' || idleSince === null) return
    idleSince = Date.now() - 12100
    redraw()
  }
  const offDrop = adapter.onEdgeDrop?.(droppedNearEdge)
  function face(dx, pause, edge) {
    const art = ctl('drawing')
    if ((asset !== 'walk' && asset !== 'peek') || route === 'pin') return
    paintEdge(edge)
    if (art.dataset.dir !== String(dx)) art.dataset.dir = String(dx)
    const svg = art.querySelector('svg')
    pet.classList.toggle('paused', pause === true)
    const freeze = !!pause || motionReduced() || edge?.phase === 'peek'
    if (!svg || svg.animationsPaused?.() === freeze) return
    if (freeze) svg.pauseAnimations?.()
    else svg.unpauseAnimations?.()
  }
  const offFace = adapter.onFace?.(face)
  function travel(ts) {
    ticker = 0
    if (stopped || route === 'pin') return
    ticker = win.requestAnimationFrame(travel)
    if (pet.hidden || panelOpen || isNative || pip) return
    const dt = lastMove ? (ts - lastMove) / 1000 : 0
    lastMove = ts
    if (drag || Date.now() < manualPause) {
      face(+(ctl('drawing').dataset.dir || 1), true)
      pace = null
      return
    }
    if (!pace) {
      const b = pet.getBoundingClientRect()
      pace = { x: b.x, y: b.y, width: b.width, height: b.height, dx: b.x > win.innerWidth / 2 ? -1 : 1, dy: -1 }
    }
    const area = { x: 0, y: 0, width: win.innerWidth, height: win.innerHeight }
    const freeze = wakeRequested || (hovering && !edgePhase)
    if (freeze && !pace.edge) {
      face(pace.dx, true)
      return
    }
    pace = roamStep(pace, area, route, dt, edgePolicy, freeze)
    wakeRequested = false
    face(pace.dx, pace.hold ? 'turn' : false, pace.edge)
    if (pet.style.right !== 'auto') pet.style.right = 'auto'
    if (pet.style.bottom !== 'auto') pet.style.bottom = 'auto'
    pet.style.left = pace.x + 'px'
    pet.style.top = pace.y + 'px'
  }
  function setMovement(next, policy = 'off') {
    route = next
    if (lastRoute === next && edgePolicy === policy) return
    lastRoute = next
    edgePolicy = policy
    pace = null
    paintEdge(null)
    pet.classList.toggle('walking', next !== 'pin')
    pet.classList.remove('paused')
    if (isNative) adapter.route?.(route, policy)
    if (route === 'pin') {
      ctl('drawing').dataset.dir = '1'
      if (ticker) win.cancelAnimationFrame(ticker)
      ticker = 0
      pace = null
      lastMove = 0
      if (!isNative && !pip) win.requestAnimationFrame(() => clamp())
    } else if (!isNative && !pip && !ticker) ticker = win.requestAnimationFrame(travel)
  }
  pet.addEventListener('pointerenter', () => {
    hovering = true
  })
  pet.addEventListener('pointerleave', () => {
    hovering = false
  })
  function enterPet(flag) {
    if (onPet === flag || stopped) return
    onPet = flag
    redraw()
  }
  // Native drag regions may suppress Chromium pointer events.
  const offHover = adapter.onHover?.(enterPet)
  if (!isNative) {
    ctl('drawing').addEventListener('pointerenter', () => enterPet(true))
    ctl('drawing').addEventListener('pointerleave', () => enterPet(false))
  }
  function notice(msg, error = false) {
    if (!msg) return
    if (edgePhase) revealHead()
    set('feedback', msg)
    ctl('feedback').className = error ? 'error' : 'info'
    toggle('feedback', true)
    set('toast', msg)
    toggle('toast', true)
    untilNotice = Date.now() + 10000
  }
  function clearFeedback() {
    toggle('feedback', false)
  }
  // The standalone preview already displays the large scene. Only mount a second
  // animation when the user explicitly opens the floating pet.
  let rendered = '', lastSign = ''
  function viewArt(mode) {
    const changed = asset !== mode
    asset = mode
    const box = ctl('drawing')
    if (pet.hidden || panelOpen) {
      if (rendered) {
        box.replaceChildren()
        rendered = ''
      }
    } else if (rendered !== mode) {
      const svg = presentScene(box, mode === 'peek' && !motionReduced() && !pip ? art.walk : art[mode] || art.idle)
      rendered = mode
      if (motionReduced()) svg?.pauseAnimations?.()
    }
    if (!changed) return
    box.dataset.action = mode
    if (demo) host.dispatchEvent(new win.CustomEvent('dafeiyu-action', { detail: mode }))
    ctl('dot').dataset.kind = mode
    set('mode', ACTIONS[mode])
  }
  if (demo) host.addEventListener('dafeiyu-preview-visibility', () => redraw())
  function redraw() {
    if (!snapshot) return
    const d = now(),
      today = dayKey(d)
    if (today !== lastDay) {
      if (followToday) date = today
      lastDay = today
      alerts.clear()
      tag = ''
    }
    const ag = agenda(snapshot, d),
      state = visual(ag, live?.until > Date.now() ? live : null)
    if (sample === 'peek' && !demo && (live?.until > Date.now() || ag.current.length && !panelOpen && sampleStarted && !sampleStarted.has(ag.current[0].key))) {
      sample = ''
      ctl('demoSelect').value = ''
    }
    if (!demo && sample && (Date.now() >= sampleEnd || panelOpen || (ag.clock && ag.clock.left <= 60))) {
      sample = ''
      ctl('demoSelect').value = ''
    }
    if (sample) {
      state.action = sample
      state.line = {
        coding: '键盘交给我，你帮我看看结果！',
        speaking: '收到！我们先读论文，再把实验结果整理出来。',
        breakfast: '煎蛋吐司做好啦，趁热吃早餐吧。',
        lunch: '我是吃白饭的蓝色大肥鱼！你也该吃午饭啦。',
        dinner: '面要趁热吃。你也该吃晚饭啦！',
        rest: '午休啦，陪我眯一会儿。',
        focus: '一起把今天的事情做好。',
        idle: '我在这里，陪你工作。',
        daze: '发会儿呆，等你安排。',
        fitness: '举起来，再慢慢放下。还有最后一组！',
        gaming: '手柄就位，开一局吧！',
        meeting: '轮到我汇报了！先看这周的实验结果。',
        laundry: '搓一搓，再把泡泡漂干净。',
        shopping: '带上清单，我们去买点好吃的。',
      }[sample]
    }

    const config = petPrefs(snapshot.settings)
    let sign = state.clock
    if (sample) {
      state.note = '动作预览 · ' + ACTIONS[sample]
      state.reminder = ''
      if (sample === 'speaking') state.line = sampleSpeech
      if (sample === 'peek') state.line = '把鼠标移到露出的脑袋上，我就回来。'
      if (sample === 'proud') state.line = '没吃饱喵！还能再来一碗。'
      if (sample === 'walk') state.line = '沿着桌面走一走，指针靠近我就停。'
      if (sample === 'sleep') state.line = '晚安，梦里见。'
      if (sample === 'deadline') {
        const left = Math.max(0, Math.ceil((previewTimer - Date.now()) / 1000))
        const due = clockMode({ title: previewTitle }) === 'end'
        sign = {
          left,
          text: clockText(left),
          label: left ? (due ? '距离截止' : '距离开始') : due ? '已截止' : '时间到',
          title: previewTitle,
        }
        state.line = '「' + previewTitle + '」' + (left ? '倒计时' : '时间到！')
        state.note = '演示　' + sign.text
      }
    }
    const canIdle = state.action === 'daze' && !ag.current.length && !sample && !panelOpen
    const nextTimer = ag.clocks.find((t) => t.left > 0)
    const clockHint = !sample && !ag.clock && nextTimer && ['daze', 'walk'].includes(state.action)
    if (!canIdle) idleSince = null
    else {
      if (idleSince === null) idleSince = Date.now()
      const phase = idlePhase(ag, Date.now() - idleSince, config.route !== 'pin' && !motionReduced() && !pip)
      state.action = phase.action === 'daze' && edgePhase ? 'walk' : phase.action
      if (phase.clock && !onPet) {
        sign = phase.clock
        state.line = '「' + sign.title + '」'
        state.note = sign.label + '　' + sign.text
      } else if (phase.clock) state.action = 'daze'
      if (state.action === 'walk') state.line = '我去桌边散散步。'
    }
    const hintEnabled = (canIdle && state.action !== 'deadline') || sample === 'daze' || sample === 'walk'
    if (ctl('drawing').dataset.invite !== String(hintEnabled)) ctl('drawing').dataset.invite = String(hintEnabled)
    if (onPet && hintEnabled) state.line = IDLE_HINT // Preserve the reply and active work in other states.
    const showCounter = clockHint && state.action === 'daze'
    toggle('countNote', showCounter)
    if (showCounter) {
      const txt = nextTimer.title
      set(
        'countNote',
        (Array.from(txt).length > 6 ? Array.from(txt).slice(0, 6).join('') + '…' : txt) +
          ' · ' +
          nextTimer.text,
      )
      ctl('countNote').title = txt + ' ' + nextTimer.label + ' ' + nextTimer.text
    }
    const previewPeek = state.action === 'peek'
    const walking = (state.action === 'walk' || previewPeek) && !motionReduced() && !pip
    const nextRoute = !walking || panelOpen || pet.hidden ? 'pin' : previewPeek ? 'preview'
      : sample === 'walk' && config.route === 'pin' ? 'dock' : config.route
    const policy = previewPeek ? 'brief' : draft || (!sample && Date.now() < untilNotice) ? 'off' : config.edge
    viewArt(state.action)
    setMovement(nextRoute, nextRoute === 'pin' ? 'off' : policy)
    if (state.action === 'deadline') writeSign(ctl('drawing'), sign)
    if (demo && state.action === 'deadline' && sign) {
      const key = JSON.stringify([sign.title, sign.label, sign.text])
      if (key !== lastSign) host.dispatchEvent(new win.CustomEvent('dafeiyu-clock', { detail: sign }))
      lastSign = key
    } else lastSign = ''
    if (state.action !== 'speaking' && live?.kind !== 'speaking') q('.bubble').classList.remove('open')
    const expandable = state.line.length > 52 || state.line.split('\n').length >= 3
    toggle('more', expandable)
    if (!expandable) q('.bubble').classList.remove('open')
    set('more', q('.bubble').classList.contains('open') ? '收起回复' : '展开回复')

    if (state.line !== lastSpeech) {
      const speech = ctl('speech'),
        follow = !preserveSpeech || speech.scrollHeight - speech.scrollTop - speech.clientHeight < 22
      speech.textContent = state.line
      lastSpeech = state.line
      if (follow) speech.scrollTop = speech.scrollHeight
    }
    set('note', state.reminder ? state.reminder + '　' + state.note : state.note)
    if (Date.now() > untilNotice) toggle('toast', false)
    toggle('pending', Boolean(draft))
    toggle('pendingInPanel', Boolean(draft))
    if (panelOpen) {
      renderTimers(ag.clocks.filter((t) => t.left >= 0))
      if (!settingsDirty) {
        ctl('route').value = config.route
        ctl('edge').value = config.edge
        ctl('edge').disabled = config.route === 'pin'
        ctl('night').checked = config.night
        ctl('bedtime').value = config.bedtime
        ctl('wake').value = config.wake
      }
      const signature = [snapshot.revision, date, ag.current.map((o) => o.key), ag.next?.key, connected].join(
        '|',
      )
      if (tag !== signature) {
        tag = signature
        renderList(ag)
      }
    }
    if (!demo || !sample) deliver(ag, d)
  }
  async function deliver(ag, d) {
    const due = ag.current
      .slice()
      .reverse()
      .map((o) => ['start', o])
    if (snapshot.lead > 0)
      for (const o of ag.future) if (o.begin - Number(d) <= snapshot.lead * 60000) due.push(['soon', o])

    if (snapshot.lead > 0)
      for (const x of ag.clocks) {
        if (clockMode(x.occurrence) === 'end' && x.left > 0 && x.left <= snapshot.lead * 60)
          due.push(['due', x.occurrence])
      }
    for (const x of ag.clocks)
      if (clockMode(x.occurrence) === 'end' && x.left <= 0 && x.left > -60) due.push(['end', x.occurrence])
    for (const [type, o] of due) {
      const ending = ['due', 'end'].includes(type),
        at = ending ? o.end : o.start
      const key = type + '/' + o.key + '/' + at
      if (alerts.has(key)) continue
      alerts.add(key)
      const title =
        { due: '即将截止', end: '已到截止时间', start: '现在', soon: '接下来' }[type] + ' · ' + o.title
      const body = ending
        ? type === 'end'
          ? at + ' 已到截止时间。'
          : at + ' 截止，还剩 ' + Math.max(1, Math.ceil((o.finish - Number(d)) / 60000)) + ' 分钟。'
        : type === 'start'
          ? lineFor(o)
          : o.start + ' 开始，还剩 ' + Math.max(1, Math.ceil((o.begin - Number(d)) / 60000)) + ' 分钟。'
      notice(title + '　' + (ending || type === 'soon' ? body : o.point ? at : o.start + '–' + o.end))
      if (!demo && systemAlerts && adapter.canNotify()) {
        try {
          if ((await adapter.claim(key)).won && !stopped) await adapter.notify(title, body)
        } catch {
          alerts.delete(key)
        }
      }
    }
  }
  async function sync() {
    if (stopped || polling) return
    polling = true
    const when = serial
    try {
      const reply = await adapter.state(snapshot?.revision)
      if (stopped) return
      if (reply.plan && (!snapshot || reply.plan.revision >= snapshot.revision)) snapshot = reply.plan
      if (when === serial) {
        live = reply.live
        draft = reply.draft
        connected = reply.connected
      }
      redraw()
    } catch (e) {
      if (stopped) return
      connected = false
      live = null
      if (!snapshot) {
        set('speech', e.message)
        set('note', '点击下方手帐重试。')
        if (!demo) viewArt('idle')
      } else redraw()
    } finally {
      polling = false
    }
  }
  function showPanel(open) {
    if (!open && !ctl('ccfView').hidden) conf.close()
    panelOpen = open
    if (open) onPet = false
    if (open) setMovement('pin')
    if (!open) {
      manualPause = Date.now() + 1200
      settingsDirty = false
      hovering = false
      idleSince = Date.now()
    }
    ui.classList.toggle('panel-open', open)
    panel.hidden = !open
    adapter.resize?.(open)
    tag = ''
    if (open) {
      clearFeedback()
      redraw()
      ctl('close').focus({ preventScroll: true })
      void sync()
    } else {
      closeEditor()
      redraw()
      ctl('open').focus({ preventScroll: true })
    }
  }
  let timerSignature = '' // Only rebuild when the set of countdown targets changes.
  function renderTimers(timers) {
    toggle('timebar', timers.length > 0)
    const list = ctl('countList')
    const sig = JSON.stringify(timers.map((t) => [t.key, t.title, t.target, t.due]))
    if (timerSignature !== sig) {
      timerSignature = sig
      list.replaceChildren()
      for (const t of timers) {
        const button = doc.createElement('button')
        button.type = 'button'
        button.innerHTML = '<span class="count-title"></span><small></small><b></b>'
        button.firstChild.textContent = t.title
        button.title = '查看 ' + t.occurrence.day + ' 的「' + t.title + '」'
        const target = new Date(t.target)
        button.querySelector('small').textContent =
          (target.getFullYear() === now().getFullYear() ? dayKey(target).slice(5) : dayKey(target)) +
          ' ' +
          String(target.getHours()).padStart(2, '0') +
          ':' +
          String(target.getMinutes()).padStart(2, '0') +
          (t.occurrence.conference ? ':' + String(target.getSeconds()).padStart(2, '0') : '') +
          (t.occurrence.conference?.field === 'decision_deadline' ? ' 公布' : t.due ? ' 截止' : ' 开始')
        button.onclick = () => {
          setDate(t.occurrence.day)
          ctl('list').scrollIntoView({ block: 'nearest' })
        }
        list.append(button)
      }
    }
    timers.forEach((t, i) => {
      const b = list.children[i]
      if (b.lastChild.textContent !== t.text) b.lastChild.textContent = t.text
      b.dataset.soon = String(t.left <= 3600)
    })
  }
  function renderList(ag) {
    ctl('date').value = date
    ctl('lead').value = String(snapshot.lead)
    set(
      'connection',
      demo
        ? '离线预览 · 示例计划独立保存'
        : isNative
          ? connected
            ? '桌面窗口 · 已连接 Harness'
            : '桌面窗口 · 计划提醒运行中'
          : 'DeepSeek Harness · 工作手帐',
    )
    set('system', systemAlerts && adapter.canNotify() ? '系统通知已开' : '开启系统通知')
    set('currentTitle', ag.current.length ? '现在 · ' + ag.current[0].title : '现在没有进行中的事项')
    set('next', nextLabel(ag.next, ag.today))
    const list = ctl('list')
    list.replaceChildren()
    const today = forDay(snapshot.rules, date)
    if (!today.length) {
      const el = doc.createElement('p')
      el.className = 'empty'
      el.textContent = '这一天还没有安排。'
      list.append(el)
    }
    for (const o of today) {
      const done = snapshot.done.includes(o.key),
        active = ag.current.some((a) => a.key === o.key)
      const row = doc.createElement('div')
      row.className = 'event'
      row.dataset.on = String(active)
      row.dataset.done = String(done)
      row.innerHTML =
        '<div class="time"><span></span><small></small></div><div><div class="title"></div><div class="meta"></div></div><div class="row-actions"><button class="done"></button><button class="edit">编辑</button></div>'
      row.querySelector('.time span').textContent = o.start
      if (o.conference) row.title = 'CCFDDL · ' + o.conference.source + ' → 本地 ' + localClock(o.begin, true)
      row.querySelector('.time small').textContent = o.point
        ? o.conference
          ? 'CCFDDL'
          : '定时'
        : (o.end < o.start ? '次日 ' : '') + o.end
      row.querySelector('.title').textContent = o.title
      const scope =
        o.repeat === 'daily'
          ? '每天'
          : o.repeat === 'once'
            ? '仅当天'
            : o.from.slice(5) + ' 至 ' + o.until.slice(5)
      row.querySelector('.meta').textContent =
        (done ? '已完成 · ' : active ? '进行中 · ' : '') +
        scope +
        ' · ' +
        ACTIONS[o.action] +
        (clockMode(o) === 'off' ? '' : ' · ' + (clockMode(o) === 'end' ? '结束' : '开始') + '前举牌')
      const check = row.querySelector('.done')
      check.textContent = done ? '✓' : '○'
      check.title = done ? '撤销完成' : '完成今天这项'
      check.setAttribute('aria-label', check.title + '：' + o.title)
      check.onclick = () => mutate({ type: 'done', id: o.id, day: date, value: !done })
      row.querySelector('.edit').onclick = () => openEditor('edit', o)
      list.append(row)
    }
  }
  function setDate(v) {
    if (!validDay(v)) return
    date = v
    followToday = date === dayKey()
    closeEditor()
    tag = ''
    redraw()
  }
  function timeFields() {
    const point = ctl('point').value === 'one' && editorMode !== 'import'
    toggle('endField', !point)
    set('startLabel', point ? '提醒时刻' : '开始时间')
    ctl('clock').querySelector('option[value=end]').disabled = point
    if (point && ctl('clock').value === 'end') ctl('clock').value = 'start'
    ctl('window').disabled = ctl('clock').value === 'off'
  }
  function scopeFields() {
    const repeat = ctl('repeat').value
    toggle('fromWrap', repeat !== 'daily')
    toggle('untilWrap', repeat === 'range')
    set('fromLabel', repeat === 'once' ? '计划日期' : '起始日期')
  }
  function openEditor(mode, rule = null, proposal = null) {
    if (!snapshot) return
    editing = rule
    proposed = proposal
    editorMode = mode
    clearFeedback()
    toggle('editor', true)
    toggle('single', mode !== 'import')
    toggle('bulk', mode === 'import')
    set('editTitle', mode === 'import' ? '整张计划单' : mode === 'edit' ? '编辑事项' : '写一项计划')
    toggle('remove', mode === 'edit')
    toggle('confirmDelete', false)
    ctl('repeat').value = rule?.repeat || 'once'
    ctl('from').value = rule?.from || proposal?.day || date
    ctl('until').value = rule?.until || ctl('from').value
    ctl('title').value = rule?.title || ''
    toggle('originInfo', !!rule?.conference)
    if (rule?.conference)
      set(
        'originInfo',
        'CCFDDL · ' +
          rule.conference.source +
          '，本地 ' +
          localClock(rule.conference.at, true) +
          '。修改日期、时刻或重复方式后改为手动计划。',
      )
    ctl('start').value = rule?.start || '09:00'
    ctl('end').value = rule?.end === '24:00' ? '00:00' : rule?.end || '10:00'
    ctl('action').value = rule?.automatic ? 'auto' : rule?.action || 'auto'
    ctl('raw').value = proposal?.text || ''
    ctl('file').value = ''
    ctl('point').value = rule?.point ? 'one' : 'range'
    ctl('clock').value = rule?.clock || 'auto'
    ctl('window').value = String(rule?.window ?? (rule ? 15 : 0))
    timeFields()
    scopeFields()
    ctl('editor').scrollIntoView({ block: 'nearest' })
    ctl(mode === 'import' ? 'raw' : 'title').focus({ preventScroll: true })
  }
  function closeEditor() {
    editorMode = ''
    editing = null
    proposed = null
    toggle('editor', false)
  }
  async function mutate(op, msg = '') {
    if (locked) return false
    locked = true
    serial++
    try {
      const old = snapshot.rules.length,
        res = await adapter.change(op)
      if (stopped) return false
      snapshot = res.plan
      tag = ''
      closeEditor()
      clearFeedback()
      if (demo && sample && ['add', 'import', 'edit'].includes(op.type)) {
        ctl('demoSelect').value = ''
        ctl('demoSelect').dispatchEvent(new win.Event('change'))
      }
      redraw()
      if (msg)
        notice(msg === 'import' ? '已添加 ' + (snapshot.rules.length - old) + ' 项，相同计划自动跳过。' : msg)
      return true
    } catch (e) {
      notice(e.message, true)
      void sync()
      return false
    } finally {
      locked = false
    }
  }
  async function save(e) {
    e.preventDefault()
    if (locked) return
    try {
      const scope = {
        repeat: ctl('repeat').value,
        from: ctl('from').value,
        until: ctl('until').value,
        clock: ctl('clock').value,
        window: Number(ctl('window').value),
      }
      const p = proposed
      if (editorMode === 'import') {
        const rules = parseList(ctl('raw').value, scope)
        if ((await mutate({ type: 'import', rules }, 'import')) && p) {
          await adapter.dropDraft(p.id)
          draft = null
          void sync()
        }
      } else {
        const title = ctl('title').value,
          action = ctl('action').value
        const rule = normalizeRule({
          ...scope,
          point: ctl('point').value === 'one',
          conference:
            editing?.conference &&
            ctl('point').value === 'one' &&
            scope.repeat === 'once' &&
            scope.from === editing.day &&
            ctl('start').value === editing.start
              ? editing.conference
              : null,
          title,
          start: ctl('start').value,
          end: ctl('end').value === '00:00' ? '24:00' : ctl('end').value,
          action: action === 'auto' ? guessAction(title) : action,
          automatic: action === 'auto',
        })
        await mutate(
          editing ? { type: 'edit', id: editing.id, before: editing, rule } : { type: 'add', rules: [rule] },
          '计划已保存。',
        )
      }
    } catch (e) {
      notice(e.message, true)
    }
  }
  function openDraft() {
    if (!draft) return
    showPanel(true)
    openEditor('import', null, draft)
  }
  const conf = setupConference({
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
    getPlan: () => snapshot,
    mutate,
    viewDate: setDate,
    openPanel: () => showPanel(true),
    closeEditor,
    showTimer: (t) => {
      if (!demo) return
      showPanel(false)
      host.dispatchEvent(new win.CustomEvent('dafeiyu-ccf-preview', { detail: { title: t.title, at: t.at } }))
    },
  })
  ctl('open').onclick = () => showPanel(true)
  ctl('close').onclick = () => showPanel(false)
  ctl('pending').onclick = openDraft
  ctl('pendingInPanel').onclick = openDraft
  ctl('prev').onclick = () => setDate(shiftDay(date, -1))
  ctl('forward').onclick = () => setDate(shiftDay(date, 1))
  ctl('today').onclick = () => setDate(dayKey())
  ctl('date').onchange = (e) => setDate(e.target.value)
  ctl('add').onclick = () => openEditor('add')
  ctl('bulkBtn').onclick = () => openEditor('import')
  ctl('cancel').onclick = closeEditor
  ctl('repeat').onchange = scopeFields

  ctl('point').onchange = timeFields
  ctl('clock').onchange = timeFields
  ctl('petForm').oninput = () => {
    ctl('edge').disabled = ctl('route').value === 'pin'
    settingsDirty = true
  }
  ctl('petForm').onsubmit = async (e) => {
    e.preventDefault()
    const patch = {
      route: ctl('route').value,
      edge: ctl('edge').value,
      night: ctl('night').checked,
      bedtime: ctl('bedtime').value,
      wake: ctl('wake').value,
    }
    if (await mutate({ type: 'settings', patch }, '桌面活动设置已保存。')) {
      settingsDirty = false
      if (demo) {
        ctl('demoSelect').value = ''
        sample = ''
      }
      redraw()
    }
  }
  ctl('more').onclick = () => {
    const open = q('.bubble').classList.toggle('open')
    set('more', open ? '收起回复' : '展开回复')
    ctl('speech').scrollTop = open ? 0 : ctl('speech').scrollHeight
  }
  if (demo)
    host.addEventListener('dafeiyu-preview-input', (e) => {
      const opts = e.detail || {}
      if (typeof opts.speech === 'string') sampleSpeech = opts.speech.slice(0, 5000)
      if (typeof opts.title === 'string') previewTitle = opts.title.slice(0, 80)
      if (Number.isFinite(opts.until)) previewTimer = opts.until
      redraw()
    })
  ctl('editor').onsubmit = save
  ctl('remove').onclick = () => {
    toggle('confirmDelete', true)
    set('confirmDelete', editing.repeat === 'once' ? '确认删除这项' : '确认删除整条重复规则')
  }
  ctl('confirmDelete').onclick = () =>
    editing && mutate({ type: 'delete', id: editing.id, before: editing }, '计划已删除。')
  ctl('file').onchange = async (e) => {
    try {
      const f = e.target.files[0]
      if (f) {
        if (f.size > 128000) throw Error('请选择小于 128 KB 的计划单。')
        ctl('raw').value = await f.text()
      }
    } catch (ex) {
      notice(ex.message, true)
    }
  }
  ctl('lead').onchange = (e) => mutate({ type: 'lead', value: Number(e.target.value) }, '提前提醒已更新。')
  ctl('system').onclick = async () => {
    try {
      if (systemAlerts && adapter.canNotify()) systemAlerts = false
      else if (await adapter.allowNotify()) {
        systemAlerts = true
      } else {
        notice('系统未允许通知，桌宠气泡仍会准时提醒。', true)
        return
      }
      savePref('alerts', systemAlerts ? 'yes' : 'no')
      tag = ''
      redraw()
    } catch (e) {
      notice(e.message, true)
    }
  }
  ctl('detach').onclick = async () => {
    try {
      if (win.documentPictureInPicture && typeof win.documentPictureInPicture.requestWindow === 'function') {
        if (pipWindow && !pipWindow.closed) {
          pipWindow.focus()
          return
        }
        try {
          pipWindow = await win.documentPictureInPicture.requestWindow({ width: 300, height: 376 })
          pipWindow.document.title = '大肥鱼工作手帐'
          pipWindow.document.body.style.cssText = 'margin:0;background:#f3f6ff'
          const pipAdapter = {
            ...adapter,
            mode: 'pip',
            quit: () => pipWindow?.close(),
            resize: (open) => {
              try {
                pipWindow?.resizeTo(open ? 448 : 300, open ? 610 : 376)
              } catch {}
            },
          }
          detachPip = mountPet(pipAdapter, art, styles, { doc: pipWindow.document })
          pipWindow.addEventListener(
            'pagehide',
            () => {
              detachPip?.()
              detachPip = null
              pipWindow = null
            },
            { once: true },
          )
          notice('置顶窗口已打开。')
          return
        } catch {
          /* Some desktop shells expose the API but delegate native windows to their own host. */
        }
      }
      await adapter.detach()
      notice('桌面置顶窗口已打开。')
    } catch (e) {
      notice(e.message, true)
    }
  }
  ctl('quit').onclick = () => adapter.quit?.()
  ctl('demoSelect').onchange = (e) => {
    sample = e.target.value
    sampleStarted = sample === 'peek' && snapshot ? new Set(agenda(snapshot, now()).current.map(o => o.key)) : null
    if (sample === 'peek') {
      setMovement('pin')
      untilNotice = 0
    }
    if (!demo) sampleEnd = Date.now() + 15000
    if (sample === 'deadline' && (!demo || !previewTimer)) previewTimer = Date.now() + 273600000
    if (sample) {
      showPanel(false)
      if (sample && sample !== 'walk' && sample !== 'peek') notice('动作预览 · ' + ACTIONS[sample])
      if (!sample) notice('还有一分钟以内就到提醒时间，正在跟随计划。')
    } else {
      redraw()
      notice('已恢复跟随计划。')
    }
  }
  ctl('speech').onpointerenter = () => {
    preserveSpeech = true
  }
  ctl('speech').onpointerleave = () => {
    preserveSpeech = false
  }
  const drawing = ctl('drawing')
  const clamp = () => {
    if (isNative || pip) return
    // A bubble resizing the pet should not cancel an active peek.
    if (edgePhase && pace && !drag) {
      const b = pet.getBoundingClientRect()
      pace.width = b.width
      pace.height = b.height
      pace.y = Math.max(0, Math.min(win.innerHeight - b.height, b.top))
      pace.x = edgeSide < 0 ? 0 : Math.max(0, win.innerWidth - b.width)
      pet.style.left = pace.x + 'px'
      pet.style.top = pace.y + 'px'
      return
    }
    pace = null
    if (!isNative && !pet.hidden && pet.style.left) {
      const b = pet.getBoundingClientRect()
      pet.style.left = Math.max(0, Math.min(win.innerWidth - b.width, b.left)) + 'px'
      pet.style.top = Math.max(0, Math.min(win.innerHeight - b.height, b.top)) + 'px'
    }
  }
  let drag = null
  if (!isNative && !pip) {
    try {
      const pos = JSON.parse(pref('position') || 'null')
      if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
        pet.style.left = pos.x + 'px'
        pet.style.top = pos.y + 'px'
        pet.style.right = 'auto'
        pet.style.bottom = 'auto'
        clamp()
      }
    } catch {}
    drawing.onpointerdown = (e) => {
      if (e.button !== 0) return
      const b = pet.getBoundingClientRect()
      drag = { x: e.clientX, y: e.clientY, l: b.left, t: b.top, moved: false }
      drawing.setPointerCapture(e.pointerId)
    }
    drawing.onpointermove = (e) => {
      if (!drag) return
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y
      if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true
      if (!drag.moved) return
      pet.style.right = 'auto'
      pet.style.bottom = 'auto'
      pet.style.left = drag.l + dx + 'px'
      pet.style.top = drag.t + dy + 'px'
      clamp()
    }
    drawing.onpointerup = () => {
      if (!drag) return
      const moved = drag.moved
      drag = null
      if (moved) {
        manualPause = Date.now() + 2200
        const b = pet.getBoundingClientRect()
        savePref('position', JSON.stringify({ x: b.left, y: b.top }))
        droppedNearEdge(atEdge(b, { x: 0, width: win.innerWidth }))
      } else showPanel(true)
    }
    drawing.onpointercancel = () => {
      drag = null
    }
  }
  drawing.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      showPanel(true)
    }
  }
  const esc = (e) => {
    if (e.key === 'Tab') pet.classList.add('keyboard')
    if (e.key === 'Escape' && panelOpen) {
      if (!ctl('ccfView').hidden) conf.close()
      else if (editorMode) closeEditor()
      else showPanel(false)
      e.stopPropagation()
    }
  }
  root.addEventListener('pointerdown', () => pet.classList.remove('keyboard'))
  const wake = () => {
    if (doc.visibilityState !== 'hidden') {
      redraw()
      void sync()
    }
  }
  const observer = !isNative && !pip && win.ResizeObserver ? new win.ResizeObserver(clamp) : null
  observer?.observe(pet)
  win.addEventListener('resize', clamp)
  root.addEventListener('keydown', esc)
  doc.addEventListener('visibilitychange', wake)
  win.addEventListener('focus', wake)
  const schedule = win.setInterval(() => {
    if (polling) redraw()
    else void sync()
  }, adapter.interval || 700)
  // Render live countdown from the wall clock even when a refresh takes time.
  const clockTick = win.setInterval(() => {
    if (!stopped && snapshot && (asset === 'deadline' || panelOpen)) redraw()
  }, 320)
  if (!demo) viewArt('idle')
  void sync()
  if (options.open) showPanel(true)
  return () => {
    stopped = true
    conf.dispose()
    offFace?.()
    offHover?.()
    offDrop?.()
    if (ticker) win.cancelAnimationFrame(ticker)
    adapter.route?.('pin')
    observer?.disconnect()
    detachPip?.()
    pipWindow?.close()
    win.clearInterval(schedule)
    win.clearInterval(clockTick)
    win.removeEventListener('resize', clamp)
    win.removeEventListener('focus', wake)
    doc.removeEventListener('visibilitychange', wake)
    root.removeEventListener('keydown', esc)
    host.remove()
  }
}
