const cards = {
  peek: ['贴边探头', '躲到边边，', '偷偷看你。', '点「试试贴边」，再把鼠标移到屏幕边缘的脑袋上，叫我出来。'],
  daze: ['发呆', '托着腮，', '等你安排。', '把鼠标移到我身上，听听我在想什么。'],
  meeting: ['开组会', '轮到我汇报啦！', '请看这张图。', '组会开始后，我会拿起教鞭，陪你讲这周的进展。'],
  fitness: ['健身', '一、二、三，', '再来一组！', '该活动一下啦。把哑铃慢慢举起来，再轻轻放下。'],
  gaming: ['打游戏', '手柄拿好，', '一起开一局！', '工作告一段落，来玩会儿游戏吧。'],
  laundry: ['洗衣服', '搓出泡泡，', '洗掉小污渍。', '衣服洗好了，别忘了趁着太阳还在把它们晾起来。'],
  shopping: ['购物', '清单带上了，', '出发去采购！', '左手提面包，右手提零食。还有什么要买的吗？'],
  idle: ['打招呼', '初次见面，', '我是大肥鱼！', '挥挥手，今天也一起把计划做完吧。'],
  walk: ['散步', '沿着桌边，', '走一个来回。', '空闲时我会去散步。把鼠标移过来，我就停下来等你。'],
  deadline: ['倒计时', '距离开会，', '还剩多久？', '会议开始或投稿截止前，我会举起倒计时牌。'],
  speaking: ['说话', '有话，', '慢慢说。', '输出文字时，回复会出现在我的对话框里。'],
  coding: ['写代码', '你来想思路，', '我来敲代码！', '开始输出代码时，我会坐到电脑前陪你写。'],
  focus: ['读书', '这一页，', '我们一起读。', '把论文翻到下一页，再记下一个值得追问的问题。'],
  proud: ['叉腰', '没吃饱喵！', '还能再来一碗。', '碗已经空了，肚子还没饱。'],
  breakfast: ['早餐', '早上好，', '来口煎蛋吐司！', '08:00 – 09:00　先吃早餐，再开始今天的工作。'],
  lunch: ['午餐', '我是吃白饭的', '蓝色大肥鱼！', '11:30 – 12:30　今天也要记得好好吃午饭。'],
  rest: ['午休', '借你小鲸鱼，', '一起睡个午觉。', '13:00 – 13:30　闭上眼睛，半小时后再继续。'],
  dinner: ['晚餐', '晚饭时间到，', '趁热吃面啦！', '17:30 – 18:30　让电脑歇一会儿，我们去吃饭吧。'],
  sleep: ['晚安', '月亮上班了，', '我们该睡了。', '夜里空闲时，我会钻进被窝。可以在工作手帐里改作息。'],
}
mountPet(previewAdapter(), ART, CSS)
const id = (n) => document.getElementById(n)
const petHost = id('dafeiyu-planner-companion')
const shadow = petHost.shadowRoot
const get = (n) => shadow.querySelector('[data-id="' + n + '"]')
const petBox = shadow.querySelector('.pet')
const select = get('demoSelect')
const stage = document.querySelector('.stage')
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)')
let previewNow,
  typed,
  previewClock,
  lastIndex = -1,
  frameIndex = 0
let current = '',
  shown = false
const played = () => id('picture').querySelector('svg')
let rafId = 0, nextFrame = 0
function framed(mode) {
  const target = id('picture')
  const svg = presentScene(target, ART[mode].replaceAll('pet-', 'scene-'))
  if (mode === 'peek') svg.setAttribute('preserveAspectRatio','xMaxYMid meet')
  if (lessMotion.matches) {
    svg.pauseAnimations?.()
    svg.setCurrentTime?.(0)
  }
}
function update() {
  const follow = !select.value
  id('follow').setAttribute('aria-pressed', String(follow))
  id('follow').querySelector('span').textContent = follow ? '正在跟随计划' : '跟随计划'
  id('scene').textContent = (follow ? '当前安排' : '动作预览') + '　/　' + cards[current][0]
  const talking = current === 'speaking'
  const invite = ['daze', 'walk'].includes(current) && (!follow || get('drawing').dataset.invite === 'true')
  const hero = id('hero')
  hero.dataset.invite = String(invite)
  hero.tabIndex = invite ? 0 : -1
  const hint = invite && (overHero || hero.matches(':focus-visible') || tapped)
  if (hint) id('demoBalloon').textContent = IDLE_HINT
  const editing = !follow && ['speaking', 'deadline'].includes(current)
  id('subtitle').hidden = editing || talking
  id('subtitle').textContent = follow ? get('speech').textContent : cards[current][3]
  id('sayEdit').hidden = follow || !talking
  id('timeEdit').hidden = follow || current !== 'deadline'
  id('demoBalloon').hidden = !talking && !hint
  if (talking) {
    const box = id('demoBalloon'),
      value = follow ? get('speech').textContent : (typed ?? id('say').value)
    if (box.textContent !== value) {
      const near = box.scrollHeight - box.scrollTop - box.clientHeight < 24
      box.textContent = value || '…'
      if (near) box.scrollTop = box.scrollHeight
    }
  }
  if (current === 'deadline' && previewClock) {
    writeSign(id('picture'), previewClock)
    id('line1').textContent = previewClock.title
    id('line1').title = previewClock.title
    id('line2').textContent =
      previewClock.left <= 0 ? previewClock.label : previewClock.label + ' ' + previewClock.text
  }
  id('upcoming').textContent = get('note').textContent || '正在读取工作手帐…'
  id('active-note').textContent = follow ? '按本地时间自动切换' : '每组 12 帧'
  showEdgeStatus()
}
function show(mode, force = false) {
  if (!Object.hasOwn(cards, mode)) return
  if (current !== mode || force) {
    tapped = false
    current = mode
    id('tryEdge').hidden = mode !== 'peek'
    stage.dataset.current = mode
    framed(mode)
    lastIndex = -1
    id('picture').style.transform = ''
    id('line1').title = ''
    clearInterval(previewNow)
    id('line1').textContent = cards[mode][1]
    id('line2').textContent = cards[mode][2]
    for (const b of id('gallery').children) {
      const selected = String(b.dataset.mode === mode)
      if (b.getAttribute('aria-pressed') !== selected) b.setAttribute('aria-pressed', selected)
    }
    animatePreview()
  }
  update()
}
function choose(mode) {
  typed = undefined
  if (mode === 'deadline') resetTime()
  if (mode === 'speaking') feed({ speech: id('say').value })
  const restart = current === mode
  select.value = mode
  select.dispatchEvent(new Event('change'))
  if (restart) {
    played()?.setCurrentTime?.(0)
    animatePreview()
  }
}
for (const [mode, info] of Object.entries(cards)) {
  const button = document.createElement('button')
  button.className = 'tile'
  button.dataset.mode = mode
  button.innerHTML = '<span class="thumbnail" aria-hidden="true"></span><span></span>'
  const img = document.createElement('img')
  img.src = STILLS[mode]
  img.alt = ''
  img.decoding = 'async'
  img.width = img.height = 360
  button.firstElementChild.append(img)
  if (mode === 'deadline') {
    const sign = document.createElement('span')
    sign.className = 'thumb-time'
    sign.textContent = '3天 04:00:00'
    button.firstElementChild.append(sign)
  }
  button.lastElementChild.textContent = info[0]
  button.addEventListener('click', () => choose(mode))
  id('gallery').append(button)
}
petHost.addEventListener('dafeiyu-action', (ev) => show(ev.detail))
select.addEventListener('change', () => show(select.value || get('drawing').dataset.action))
id('plan').onclick = () => get('open').click()
id('findDDL').onclick = () => get('ccfBtn').click()
petHost.addEventListener('dafeiyu-ccf-preview', (ev) => {
  id('meeting').value = ev.detail.title
  id('minutes').value = 'custom'
  id('target').value = localTimeInput(ev.detail.at)
  choose('deadline')
  stage.scrollIntoView({ block: 'nearest' })
})
id('follow').onclick = () => choose('')
id('replay').onclick = () => {
  if (current === 'deadline' && select.value) resetTime()
  if (current === 'speaking' && select.value) {
    typed = undefined
    feed({ speech: id('say').value })
  }
  const svg = played()
  svg?.setCurrentTime?.(0)
  if (!lessMotion.matches) svg?.unpauseAnimations?.()
  animatePreview()
  update()
  get('drawing').querySelector('svg')?.setCurrentTime?.(0)
}
function float(on) {
  shown = on
  if (petBox.hidden === shown) {
    petBox.hidden = !shown
    petHost.dispatchEvent(new CustomEvent('dafeiyu-preview-visibility'))
  }
  id('floating').setAttribute('aria-pressed', String(on))
  id('floating').querySelector('span').textContent = on ? '收起悬浮窗' : '显示悬浮窗'
  if (on) window.dispatchEvent(new Event('resize'))
  showEdgeStatus()
}
id('floating').onclick = () => float(!shown)
id('tryEdge').onclick = () => {
  choose('peek')
  float(true)
}
function showEdgeStatus() {
  id('tryEdge').textContent = lessMotion.matches ? '查看探头' : shown ? '再试一次' : '试试贴边'
  if (current === 'peek' && select.value === 'peek') {
    id('subtitle').textContent = lessMotion.matches ? '系统已开启减少动态效果，手动点下方帧格可以逐帧查看。' :
      !shown ? cards.peek[3] : '她会走到页面边缘。移到露出的脑袋上或轻点一下，她就会出来。'
  }
}

float(false)
let overHero = false,
  tapped = false
const heroArea = id('hero')
heroArea.setAttribute('aria-label', '大肥鱼，悬停或轻触查看空闲提示')
let resumeWalk = false
heroArea.onpointerenter = (e) => {
  if (e.pointerType === 'touch') return
  overHero = true
  if (current === 'walk') {
    const svg = id('picture').querySelector('svg')
    resumeWalk = !!svg && !svg.animationsPaused()
    if (resumeWalk) { svg.pauseAnimations(); animatePreview() }
  }
  update()
}
heroArea.onpointerleave = () => {
  overHero = false
  if (current === 'walk' && resumeWalk && !lessMotion.matches)
    id('picture').querySelector('svg')?.unpauseAnimations()
  resumeWalk = false
  animatePreview()
  update()
}
heroArea.onpointerup = (e) => {
  if (e.pointerType === 'touch') {
    tapped = !tapped
    update()
  }
}
heroArea.onfocus = () => update()
heroArea.onblur = () => {
  tapped = false
  update()
}
heroArea.onkeydown = (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    id('plan').click()
  }
}
select.value = 'peek'
show('peek')
select.dispatchEvent(new Event('change'))
const speechUpdates = new MutationObserver(update)
for (const name of ['note', 'speech']) speechUpdates.observe(get(name), { childList: true })
lessMotion.addEventListener?.('change', () => show(current, true))

function feed(data) {
  petHost.dispatchEvent(new CustomEvent('dafeiyu-preview-input', { detail: data }))
}
function localTimeInput(stamp) {
  const d = new Date(stamp)
  return (
    dayKey(d) +
    'T' +
    [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':')
  )
}
function resetTime() {
  const preset = id('minutes'),
    target = id('target')
  const fixed = preset.value === 'custom' && !!target.value
  const until = fixed
    ? +new Date(target.value)
    : Date.now() + Number(preset.value === 'custom' ? 273600 : preset.value) * 1000
  if (!Number.isFinite(until)) return
  if (!fixed) target.value = localTimeInput(until)
  feed({
    title: id('meeting').value.trim() || '会议',
    until,
  })
}
petHost.addEventListener('dafeiyu-clock', (e) => {
  previewClock = e.detail
  if (current === 'deadline') update()
})
id('meeting').oninput = () => feed({ title: id('meeting').value.trim() || '会议' })
id('minutes').onchange = resetTime
id('target').oninput = () => {
  if (id('target').value) {
    id('minutes').value = 'custom'
    resetTime()
  }
}
id('resetTime').onclick = () => {
  if (id('minutes').value === 'custom') id('minutes').value = '273600'
  resetTime()
}
id('say').oninput = () => {
  clearInterval(previewNow)
  typed = undefined
  feed({ speech: id('say').value })
  update()
}
id('stream').onclick = () => {
  clearInterval(previewNow)
  const text = [...id('say').value],
    step = Math.max(1, Math.ceil(text.length / 170))
  let n = 0
  typed = ''
  feed({ speech: typed })
  previewNow = setInterval(() => {
    n += step
    typed = text.slice(0, n).join('')
    feed({ speech: typed })
    update()
    if (n >= text.length) clearInterval(previewNow)
  }, 63)
}
function scrub(i) {
  const svg = played()
  if (!svg) return
  svg.pauseAnimations()
  requestPose(svg.querySelectorAll('[data-grid] image')[i])
  svg.setCurrentTime((Number(svg.dataset.cycle) * (i + 0.5)) / 12)
  frameIndex = i
  animatePreview()
}
for (let i = 0; i < 12; i++) {
  const b = document.createElement('button')
  b.type = 'button'
  b.title = b.ariaLabel = '第 ' + (i + 1) + ' 帧'
  b.onclick = () => scrub(i)
  id('scrub').append(b)
}
id('play').onclick = () => {
  const svg = played()
  if (svg.animationsPaused()) svg.unpauseAnimations()
  else svg.pauseAnimations()
  animatePreview()
}
id('step').onclick = () => scrub((frameIndex + 1) % 12)
function paint() {
  const svg = played()
  if (!svg || !id('scrub').childElementCount) return
  const t = svg.getCurrentTime(),
    cycle = Number(svg.dataset.cycle)
  const i = Math.floor(((t % cycle) / cycle) * 12) % 12
  frameIndex = i
  const label = svg.animationsPaused() ? '播放' : '暂停'
  if (id('play').textContent !== label) id('play').textContent = label
  if (lastIndex !== i) {
    id('pos').textContent = String(i + 1).padStart(2, '0') + ' / 12'
    const parts = id('scrub').children
    if (lastIndex === -1) {
      for (const b of parts) b.setAttribute('aria-pressed', 'false')
    } else parts[lastIndex].setAttribute('aria-pressed', 'false')
    parts[i].setAttribute('aria-pressed', 'true')
    lastIndex = i
  }
  if (current === 'walk') {
    const phase = (t / 3.6 + 0.18) % 2,
      dx = phase < 1 ? 1 : -1
    const x = (phase < 1 ? phase : 2 - phase) * 54 - 27
    id('picture').style.transform = 'translateX(' + x + '%) scaleX(' + dx + ')'
  }
  return { t, cycle, paused: svg.animationsPaused() }
}
// SVG advances on its own. Only the walking translation needs a display-rate update.
// Follow the exact next frame boundary for the scrubber; never tick a paused scene.
function animatePreview() {
  clearTimeout(nextFrame)
  cancelAnimationFrame(rafId)
  if (document.hidden) return
  const state = paint()
  if (!state || state.paused) return
  if (current === 'walk') rafId = requestAnimationFrame(animatePreview)
  else {
    const interval = state.cycle * 1000 / 12
    const wait = interval - ((state.t * 1000) % interval)
    nextFrame = setTimeout(() => { rafId = requestAnimationFrame(animatePreview) }, Math.max(4, wait - 8))
  }
}
document.addEventListener('visibilitychange', animatePreview)
animatePreview()
