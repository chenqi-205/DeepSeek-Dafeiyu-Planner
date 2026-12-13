export const ACTIONS = Object.freeze({
  meeting: '开组会',
  fitness: '健身',
  gaming: '打游戏',
  laundry: '洗衣服',
  shopping: '购物',
  daze: '发呆',
  focus: '专注工作',
  coding: '写代码',
  speaking: '说话',
  breakfast: '吃早餐',
  lunch: '吃午餐',
  dinner: '吃晚餐',
  rest: '休息',
  idle: '打招呼',
  walk: '散步',
  peek: '贴边探头',
  proud: '叉腰',
  deadline: '倒计时',
  sleep: '睡觉',
})
export const ROUTINE = ['breakfast', 'lunch', 'dinner', 'rest']
export const DEFAULTS = [
  ['breakfast', '08:00', '09:00', '吃早餐'],
  ['lunch', '11:30', '12:30', '吃午餐'],
  ['rest', '13:00', '13:30', '午休'],
  ['dinner', '17:30', '18:30', '吃晚餐'],
].map(([action, start, end, title]) => ({
  id: 'fixed-' + action,
  title,
  start,
  end,
  action,
  repeat: 'daily',
  from: '',
  until: '',
}))

export function dayKey(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export function localDate(day, time = '12:00') {
  const [y, m, d] = day.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  return new Date(y, m - 1, d, h, min)
}
export function shiftDay(day, count) {
  const d = localDate(day)
  d.setDate(d.getDate() + count)
  return dayKey(d)
}
export function validDay(v) {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && dayKey(localDate(v)) === v
}
export const IDLE_HINT = '请添加计划吧！'
const isDueTitle = (title) => /ddl|deadline|截[止稿]|截单|到期|死线|最后期限|\bdue\b/i.test(title)
const isGroup = (title) => /组会|组内汇报|实验室例会|lab\s*meeting/i.test(title)
export function guessAction(title) {
  if (isGroup(title) && !isDueTitle(title)) return 'meeting'
  if (/打招呼|挥手/.test(title)) return 'idle'
  if (/发呆|神游|放空|摸鱼|daydream/i.test(title)) return 'daze'
  if (
    /健身|锻炼|撸铁|举铁|举哑铃|练腿|练背|练胸|力量训练|跑步|有氧运动|运动打卡|\bgym\b|workout|fitness/i.test(
      title,
    )
  )
    return 'fitness'
  if (/洗衣|洗被|洗床单|晾衣|洗袜|洗裤|洗外套|洗T恤|laundry/i.test(title)) return 'laundry'
  if (/购物|网购|采购|逛街|逛商场|买菜|买衣服|逛超市|去超市|购置|shopping|groceries/i.test(title))
    return 'shopping'
  if (/早餐|早饭/.test(title)) return 'breakfast'
  if (/午餐|午饭/.test(title)) return 'lunch'
  if (/晚餐|晚饭/.test(title)) return 'dinner'
  if (/晚安|晚间睡眠|睡觉|夜间睡眠|就寝|sleep\b/i.test(title)) return 'sleep'
  if (/叉腰|没吃饱/.test(title)) return 'proud'
  if (/散步|走路|遛弯/.test(title)) return 'walk'
  if (/午休|休息|小睡|午睡|nap\b/i.test(title)) return 'rest'
  if (/代码|编程|开发|调试|coding|debug|实现|写程序|单元测试/i.test(title)) return 'coding'
  if (/打球|游泳|健走|健美|运动|练瑜伽|骑行/.test(title)) return 'fitness'
  if (/打游戏|玩游戏|电子游戏|电竞|打电玩|打两局|打排位|打王者|玩原神|游戏|gaming|play games/i.test(title))
    return 'gaming'
  if (
    !isDueTitle(title) &&
    /会议|例会|周会|开会|晨会|汇报|答辩|研讨会|meeting|stand[- ]?up|zoom/i.test(title)
  )
    return 'meeting'
  if (/讨论|讲解|面谈|说话/.test(title)) return 'speaking'
  return 'focus'
}
export function localClock(value, withSeconds = false) {
  const d = new Date(value)
  return [d.getHours(), d.getMinutes(), ...(withSeconds ? [d.getSeconds()] : [])]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}
function checkConference(c, point, repeat) {
  if (!c) return null
  if (
    !point ||
    repeat !== 'once' ||
    typeof c.key !== 'string' ||
    !c.key ||
    c.key.length > 160 ||
    !Number.isSafeInteger(c.at) ||
    c.at < Date.UTC(1990, 0, 1) ||
    c.at >= Date.UTC(2200, 0, 1) ||
    typeof c.source !== 'string' ||
    c.source.length > 88 ||
    !['deadline', 'abstract_deadline', 'rebuttal_deadline', 'decision_deadline'].includes(c.field)
  )
    throw Error('会议数据格式错误，请重新查询。')
  return { key: c.key, at: c.at, source: c.source, field: c.field }
}
export function normalizeRule(raw) {
  const title = String(raw.title ?? '').trim()
  if (!title || title.length > 160) throw Error('事项名称请填写 1–160 个字。')
  const time = (v, end) => {
    const s = String(v ?? '')
      .trim()
      .replace('：', ':')
    if (end && s === '24:00') return s
    if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(s)) throw Error('时间请用 24 小时制，例如 09:30。')
    return s.padStart(5, '0')
  }
  const start = time(raw.start, false),
    end = raw.point ? minuteAfter(start) : time(raw.end, true)
  if (start === end) throw Error('开始与结束时间须不同。')
  const repeat = raw.repeat || 'once'
  if (!['once', 'daily', 'range'].includes(repeat)) throw Error('请选择有效的重复方式。')
  const from = repeat === 'daily' ? '' : raw.from
  const until = repeat === 'once' ? from : repeat === 'daily' ? '' : raw.until
  if (repeat !== 'daily' && (!validDay(from) || !validDay(until) || until < from))
    throw Error('请检查生效日期，结束日需与开始日相同或更晚。')
  const action = raw.action || guessAction(title)
  if (!Object.hasOwn(ACTIONS, action)) throw Error('请选择有效动作。')
  const clock = raw.clock || 'auto',
    window = Number(raw.window ?? 15)
  if (raw.point != null && typeof raw.point !== 'boolean') throw Error('提醒类型无效。')
  if (!['auto', 'start', 'end', 'off'].includes(clock) || !CLOCK_WINDOWS.includes(window))
    throw Error('请检查倒计时设置。')
  if (action === 'deadline') throw Error('请选择常规动作，再设置倒计时。')
  const point = raw.point === true
  const conference = checkConference(raw.conference, point, repeat)
  return {
    title,
    start,
    end,
    action,
    automatic: raw.automatic === true || !raw.action,
    repeat,
    from,
    until,
    clock: point && clock === 'end' ? 'start' : clock,
    window,
    point,
    ...(conference ? { conference } : {}),
  }
}
export function parseList(input, scope) {
  if (typeof input !== 'string' || input.length > 32000) throw Error('每次最多粘贴 32,000 字。')
  const entries = []
  for (const [i, line] of input.split(/\r?\n/).entries()) {
    let s = line
      .trim()
      .replace(/^[-*]\s+/, '')
      .replace(/^(\[[ xX]\]\s*)/, '')
    if (!s) continue
    const dated = s.match(/^(\d{4}-\d\d-\d\d)\s+(.+)$/)
    const lineScope = dated ? { ...scope, from: dated[1], repeat: 'once' } : scope
    if (dated) s = dated[2]
    const m = s.match(/^(\d{1,2}[:：]\d{2})\s*(?:[-–—~～至到])\s*(\d{1,2}[:：]\d{2})\s+(.+)$/)
    const single = !m && s.match(/^(\d{1,2}[:：]\d{2})\s+([^\s–—~～至到-].*)$/)
    if (!m && !single)
      throw Error(
        '第 ' + (i + 1) + ' 行格式有误，请用「09:00-10:00 阅读论文」或「2027-01-20 23:59 投稿 DDL」。',
      )
    try {
      if (single)
        entries.push(normalizeRule({ ...lineScope, start: single[1], title: single[2], point: true }))
      else entries.push(normalizeRule({ ...lineScope, start: m[1], end: m[2], title: m[3] }))
    } catch (e) {
      throw Error('第 ' + (i + 1) + ' 行：' + e.message)
    }
  }
  if (!entries.length || entries.length > 120) throw Error('每次请填写 1–120 行计划。')
  return entries
}
export function occurs(rule, day) {
  if (rule.conference) return dayKey(new Date(rule.conference.at)) === day
  return rule.repeat === 'daily' || (rule.from <= day && day <= rule.until)
}
export function occurrence(rule, day) {
  const inferred = guessAction(rule.title)
  const upgrade =
    rule.automatic == null &&
    ['speaking', 'focus'].includes(rule.action) &&
    ['meeting', 'fitness', 'gaming', 'laundry', 'shopping', 'daze'].includes(inferred)
  const finishDay = rule.end < rule.start ? shiftDay(day, 1) : day
  return {
    ...rule,
    // Earlier plans persisted inferred actions without an automatic flag.
    action: rule.automatic || upgrade ? inferred : rule.action,
    day,
    key: day + '/' + rule.id,
    ...(rule.conference
      ? {
          start: localClock(rule.conference.at),
          end: minuteAfter(localClock(rule.conference.at)),
          from: day,
          until: day,
        }
      : {}),
    begin: rule.conference?.at ?? +localDate(day, rule.start),
    finish: rule.conference ? rule.conference.at + 60000 : +localDate(finishDay, rule.end),
  }
}
export function forDay(rules, day) {
  return rules
    .filter((r) => occurs(r, day))
    .map((r) => occurrence(r, day))
    .sort((a, b) => a.begin - b.begin || a.finish - b.finish || a.id.localeCompare(b.id))
}
export function agenda(snapshot, now = new Date()) {
  const today = dayKey(now),
    currentTime = +now
  const done = new Set(snapshot.done)
  const near = [shiftDay(today, -1), today]
    .flatMap((day) => forDay(snapshot.rules, day))
    .filter((o) => !done.has(o.key))
  const priority = (a, b) =>
    Number(ROUTINE.includes(b.action)) - Number(ROUTINE.includes(a.action)) ||
    b.begin - a.begin ||
    a.id.localeCompare(b.id)
  const current = near.filter((o) => o.begin <= currentTime && currentTime < o.finish).sort(priority)
  const future = []
  for (const rule of snapshot.rules) {
    let day = rule.conference
      ? dayKey(new Date(rule.conference.at))
      : rule.from && rule.from > today
        ? rule.from
        : today
    while (occurs(rule, day)) {
      const o = occurrence(rule, day)
      if (o.begin > currentTime && !done.has(o.key)) {
        future.push(o)
        break
      }
      day = shiftDay(day, 1)
    }
  }
  future.sort((a, b) => a.begin - b.begin || priority(a, b))
  let next = future[0]
  // An interruption can end before the next new task starts. Show the work to resume.
  const resume = current.find((o) => o.finish > current[0].finish)
  if (resume && (!next || current[0].finish < next.begin)) {
    const when = new Date(current[0].finish)
    const start = [when.getHours(), when.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':')
    next = { ...resume, begin: +when, day: dayKey(when), start, title: '继续' + resume.title, resuming: true }
  }
  const clocks = clockAgenda(near, future, currentTime)
  return {
    current,
    next,
    future,
    today,
    clocks,
    clock: clocks.find((t) => t.visible) || null,
    night: isNight(snapshot.settings, now),
  }
}
export function lineFor(o) {
  const labels = {
    breakfast: '吐司烤好了，该吃早餐啦。',
    lunch: '大肥鱼开饭啦，一起吃午餐吧！',
    dinner: '面要趁热吃，你也该吃晚饭啦！',
    rest: '该休息了。把眼睛从屏幕上移开一会儿。',
    sleep: '晚安，明天再继续吧。',
    walk: '一起站起来走两步吧。',
    meeting: '开组会啦，带上这周的进展和问题。',
    fitness: '热热身，准备开练！',
    gaming: '手柄就位，开一局吧！',
    shopping: '带上购物袋和清单，我们出发。',
    laundry: '洗好衣服，记得晾起来喔。',
    daze: '放空一会儿吧。',
  }
  if (labels[o.action])
    return DEFAULTS.some((r) => r.id === o.id && r.title === o.title && r.action === o.action)
      ? labels[o.action]
      : o.title + ' · ' + labels[o.action]
  return '现在该做「' + o.title + '」了。'
}
export function nextLabel(o, today) {
  if (!o) return '今天的计划都安排完了。'
  const day = o.day === today ? '' : o.day === shiftDay(today, 1) ? '明天 ' : o.day.slice(5) + ' '
  return '接下来　' + day + o.start + ' ' + o.title
}

export function visual(ag, live) {
  const current = ag.current[0],
    inRoutine = current && ROUTINE.includes(current.action)
  const active = live && (live.kind === 'coding' || live.kind === 'speaking')
  const clock = ag.clock
  const meetingBegan =
    clock && clock.left <= 0 && current?.action === 'meeting' && !clock.due && current.key === clock.key
  const sign =
    !!clock && !meetingBegan && !active && !inRoutine && (clock.left <= 3600 || (!current && !ag.night))
  const action = inRoutine
    ? current.action
    : active
      ? live.kind
      : sign
        ? 'deadline'
        : current?.action || (ag.night ? 'sleep' : 'daze')
  const message = clock
    ? '「' + clock.title + '」' + clock.label + (clock.left > 0 ? ' ' + clock.text : '！')
    : ''
  const line =
    live?.kind === 'speaking' && live.text
      ? live.text
      : live?.kind === 'coding' && !inRoutine
        ? '我在电脑前写代码。'
        : sign
          ? '「' +
            clock.title +
            '」' +
            (clock.left <= 0
              ? clock.label + '！'
              : clock.due
                ? clock.left > 3600
                  ? '别忘了截止日期。'
                  : '即将截止。'
                : clock.left > 3600
                  ? '记下这场会议啦。'
                  : '就要开始啦。')
          : current
            ? lineFor(current)
            : action === 'sleep'
              ? '晚安，明天见。'
              : '发会儿呆，等你安排。'
  const reminder = live?.kind === 'speaking' && inRoutine ? lineFor(current) : ''
  const note = clock
    ? sign
      ? clock.label + (clock.left > 0 ? '　' + clock.text : '')
      : message
    : nextLabel(ag.next, ag.today)
  return { action, line, reminder, note, clock }
}
export function ruleIdentity(r) {
  return JSON.stringify([
    r.title,
    r.conference ? '' : r.start,
    r.conference ? '' : r.end,
    r.action,
    r.repeat,
    r.conference ? '' : r.from,
    r.conference ? '' : r.until,
    r.clock || 'auto',
    r.window ?? 15,
    !!r.point,
    r.conference?.key || '',
    r.conference?.at || 0,
  ])
}

export const CLOCK_WINDOWS = [0, 1, 5, 10, 15, 30, 60, 180, 1440, 4320, 10080, 20160, 43200, 129600, 525600]
export const DEFAULT_PET = Object.freeze({ route: 'dock', edge: 'brief', bedtime: '23:00', wake: '07:00', night: true })
export function petPrefs(settings) {
  const s = { ...DEFAULT_PET, ...settings }
  if (!['dock', 'free', 'pin'].includes(s.route)) throw Error('选择一种活动方式。')
  for (const time of [s.bedtime, s.wake])
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw Error('请检查夜间时段。')
  if (s.night && s.bedtime === s.wake) throw Error('入睡与起床时间需要不同。')
  if (!['brief', 'stay', 'off'].includes(s.edge)) throw Error('请选择贴边方式。')
  return { route: s.route, edge: s.edge, bedtime: s.bedtime, wake: s.wake, night: Boolean(s.night) }
}
export function isNight(settings, date) {
  const { bedtime, wake, night } = petPrefs(settings)
  const t = [date.getHours(), date.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':')
  return night && (bedtime > wake ? t >= bedtime || t < wake : t >= bedtime && t < wake)
}
export function clockMode(rule) {
  if (rule.clock && rule.clock !== 'auto') return rule.clock
  if (rule.point) return 'start'
  if (isDueTitle(rule.title)) return 'end'
  if (rule.action === 'meeting') return 'start'
  if (
    /会议|组会|例会|开会|周会|晨会|答辩|面试|面谈|汇报|研讨会|讨论会|腾讯会议|meeting|stand[- ]?up|zoom/i.test(
      rule.title,
    )
  )
    return 'start'
  return 'off'
}
export function clockText(seconds) {
  const n = Math.max(0, Math.ceil(seconds))
  const two = (x) => String(x).padStart(2, '0')
  const days = Math.floor(n / 86400)
  return (
    (days ? days + '天 ' : '') +
    (n >= 3600 ? two(Math.floor(n / 3600) % 24) + ':' : '') +
    two(Math.floor(n / 60) % 60) +
    ':' +
    two(n % 60)
  )
}
export function clockFor(o, now) {
  const mode = clockMode(o)
  if (mode === 'off') return null
  const target = mode === 'end' ? o.finish : o.begin
  const left = Math.ceil((target - now) / 1000)
  const due = o.conference
    ? o.conference.field !== 'decision_deadline'
    : mode === 'end' || (o.point && isDueTitle(o.title))
  return {
    key: o.key,
    title: o.title,
    target,
    left,
    due,
    label:
      o.conference?.field === 'decision_deadline'
        ? left <= 0
          ? '公布时间到'
          : '距离公布'
        : left <= 0
          ? due
            ? '已截止'
            : '时间到'
          : due
            ? '距离截止'
            : '距离开始',
    text: left <= 0 ? '00:00' : clockText(left),
    visible: left <= 60 * (o.window || 15) && left > -12,
  }
}
function clockAgenda(near, future, now) {
  const ticks = [],
    seen = new Set()
  for (const o of [...near, ...future]) {
    if (seen.has(o.key)) continue
    seen.add(o.key)
    const timer = clockFor(o, now)
    if (timer && timer.left > -60) ticks.push({ ...timer, occurrence: o })
  }
  ticks.sort((a, b) => a.target - b.target || a.key.localeCompare(b.key))
  return ticks
}
export function minuteAfter(start) {
  const [h, m] = start.replace('：', ':').split(':').map(Number)
  return [h + Number(m === 59), (m + 1) % 60].map((n) => String(n).padStart(2, '0')).join(':')
}
// An idle minute includes one glance at the next smart reminder, then rest and a walk.
// A live reply, scheduled action, night sleep or last-minute reminder always takes precedence.
export function idlePhase(ag, elapsed, canWalk) {
  const distant = ag.clocks.find((c) => c.left > 0 && c.occurrence.window === 0)
  const phase = Math.max(0, elapsed) % 60000
  if (distant && phase >= 52000) return { action: 'deadline', clock: distant }
  return { action: phase >= 12000 && phase < 52000 && canWalk ? 'walk' : 'daze' }
}
export function writeSign(el, clock) {
  if (!el || !clock) return
  const number = el.querySelector('[data-time]')
  if (!number) return
  if (number.getAttribute('aria-label') === clock.label + ' ' + clock.text && number.textContent === clock.text) return
  number.setAttribute(
    'font-size',
    String(
      clock.text.length > 8
        ? Math.min(91, Math.floor(990 / (clock.text.length + 0.4)))
        : clock.text.length > 5
          ? 104
          : 113,
    ),
  )
  number.setAttribute('y', clock.text.length > 8 ? '161' : '171')
  number.setAttribute('fill', clock.left <= 60 ? '#bd3a52' : '#25366f')
  if (number.textContent !== clock.text) number.textContent = clock.text
  number.setAttribute('aria-label', clock.label + ' ' + clock.text)
}
