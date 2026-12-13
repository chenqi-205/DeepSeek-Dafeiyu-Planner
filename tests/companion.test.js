import test from 'node:test'
import assert from 'node:assert/strict'
import { initialSnapshot, changePlan } from '../src/model.js'
import {
  localDate,
  idlePhase,
  guessAction,
  occurrence,
  IDLE_HINT,
  agenda,
  clockMode,
  parseList,
  visual,
  clockText,
  petPrefs,
  normalizeRule,
} from '../src/plan.js'
import { nextWalk } from '../src/roam.js'
const day = '2026-12-13'
const basic = { repeat: 'once', from: day }
let idx = 0
const add = (text, scope = {}) =>
  changePlan(initialSnapshot(), { type: 'import', rules: parseList(text, { ...basic, ...scope }) }, () =>
    String(++idx),
  )
const at = (s, t, d = day) => agenda(s, localDate(d, t))
test('会议按开始倒计时，截止事项按结束倒计时，提前量可以覆盖', () => {
  const s = add('14:00-14:20 论文组会\n15:00-16:00 会议投稿 DDL')
  assert.equal(visual(at(s, '13:44')).action, 'daze')
  const t = at(s, '13:45')
  assert.equal(visual(t).action, 'deadline')
  assert.equal(t.clock.text, '15:00')
  assert.equal(t.clock.due, false)
  assert.equal(visual(t, { kind: 'coding' }).action, 'coding')
  assert.equal(visual(t, { kind: 'speaking', text: '公开答复' }).line, '公开答复')
  assert.equal(visual(at(s, '14:00')).clock.text, '00:00')
  assert.equal(visual(at(s, '14:00')).action, 'meeting')
  assert.equal(visual(at(s, '14:01')).action, 'meeting')
  assert.equal(at(s, '15:40').clock, null)
  assert.equal(at(s, '15:45').clock.due, true)
  assert.equal(at(s, '15:45').clock.text, '15:00')
  assert.equal(at(s, '16:00').clock.text, '00:00')
  assert.equal(at(s, '16:01').clock, null)
  assert.equal(
    at(add('22:30-23:30 投稿截止', { clock: 'start', window: 60 }), '21:30').clock.text,
    '01:00:00',
  )
  assert.equal(at(add('22:30-23:30 投稿截止', { clock: 'off' }), '23:27').clock, null)
})
test('单点 DDL、跨天、手动完成、明天的定时和长倒计时', () => {
  const s = add('23:59 AAAI 投稿 DDL\n23:45-00:20 写代码截止')
  assert.equal(s.rules[4].end, '24:00')
  assert.equal(clockMode(s.rules[4]), 'start')
  assert.equal(at(s, '23:58').clock.text, '01:00')
  assert.equal(at(s, '23:58').clock.due, true)
  const c = changePlan(s, { type: 'done', id: s.rules[4].id, day, value: true })
  assert.equal(at(c, '23:58').clock, null)
  assert.equal(at(s, '00:15', '2026-12-14').clock.text, '05:00')
  const b = add('00:03 组会', { from: '2026-12-14' })
  assert.equal(at(b, '23:58').clock.text, '05:00')
  assert.equal(clockText(86400 + 9), '1天 00:00:09')
  assert.equal(clockText(-5), '00:00')
  assert.equal(clockText(3.00001), '00:04')
  assert.throws(() => normalizeRule({ ...basic, title: '会议', point: true, start: '24:00' }))
  assert.throws(() => add('25:05 截止'))
  assert.throws(() => add('12:00 会议', { window: -10 }))
})
test('夜间仅在空闲时睡觉，兼容老版本数据和自定义时段', () => {
  const s = add('23:30-00:30 写代码')
  assert.equal(visual(at(s, '23:00')).action, 'sleep')
  assert.equal(visual(at(s, '00:29', '2026-12-14')).action, 'coding')
  assert.equal(visual(at(s, '03:59')).action, 'sleep')
  assert.equal(visual(at(s, '07:00')).action, 'daze')
  assert.equal(visual(at(s, '01:10'), { kind: 'speaking', text: '你好' }).action, 'speaking')
  const n = changePlan(s, { type: 'settings', patch: { night: false, route: 'pin' } })
  assert.equal(visual(at(n, '01:00')).action, 'daze')
  assert.equal(petPrefs(n.settings).route, 'pin')
  assert.throws(() => petPrefs({ bedtime: '07:00' }))
  assert.throws(() => petPrefs({ route: 'bad' }))
})
test('沿底边折返、左边屏幕负坐标、自由漫游、固定、恢复和屏幕缩小', () => {
  const r = { x: -1700, y: 13, width: 1640, height: 870 }
  for (const mode of ['dock', 'free']) {
    let p = { x: -580, y: 264, width: 280, height: 376 }
    const dirs = new Set(),
      ys = new Set()
    for (let i = 0; i < 4700; i++) {
      p = nextWalk(p, r, mode, 1 / 36)
      assert.ok(p.x >= r.x && p.x + p.width <= r.x + r.width + 0.001)
      assert.ok(p.y >= r.y && p.y + p.height <= r.y + r.height + 0.001)
      dirs.add(p.dx)
      if (i > 200) ys.add(Math.round(p.y))
    }
    assert.equal(dirs.size, 2)
    if (mode === 'dock') assert.deepEqual([...ys], [507])
    else assert.ok(ys.size > 200)
    assert.deepEqual(nextWalk(p, r, 'pin', 1), p)
    assert.equal(nextWalk(p, { x: 0, y: 0, width: 280, height: 376 }, mode, 5).x, 0)
  }
})

test('新动作按标题识别，手动动作始终优先，旧计划继续可用', () => {
  const sample = add(
    '09:00-10:00 开组会\n10:00-10:30 健身房撸铁\n14:00-14:15 洗衣服\n14:20-15:10 购物\n16:00-16:40 打游戏\n20:00-20:20 发呆',
  )
  assert.deepEqual(
    sample.rules.slice(-6).map((o) => o.action),
    ['meeting', 'fitness', 'laundry', 'shopping', 'gaming', 'daze'],
  )
  assert.equal(guessAction('会议投稿 DDL'), 'focus')
  assert.equal(guessAction('开发游戏代码'), 'coding')
  const rule = { ...sample.rules[4], action: 'speaking', automatic: false }
  assert.equal(occurrence(rule, day).action, 'speaking')
  delete rule.automatic
  assert.equal(occurrence(rule, day).action, 'meeting')
  assert.equal(IDLE_HINT, '请添加计划吧！')
})
test('跨年、单行日期、多个会议和 30 天提醒', () => {
  const s = add('2027-01-01 11:45 会议论文投稿 DDL\n2027-01-04 10:00-11:00 组会\n19:00-19:30 购物', {
    window: 43200,
    repeat: 'daily',
  })
  assert.deepEqual(
    s.rules.slice(-3).map((r) => r.repeat),
    ['once', 'once', 'daily'],
  )
  const a = at(s, '10:15')
  assert.equal(a.clocks.length, 2)
  assert.equal(a.clock.text, '19天 01:30:00')
  assert.equal(a.clock.due, true)
  assert.equal(a.clocks[1].text, '21天 23:45:00')
  assert.equal(visual(a).action, 'deadline')
  assert.equal(visual(at(s, '19:10')).action, 'shopping')
  assert.equal(visual(at(s, '23:55')).action, 'sleep')
  assert.throws(() => add('2027-02-29 23:59 截稿'))
})
test('空闲先发呆再走路，跨天智能举牌不占用任务时间', () => {
  const a = at(add('2026-12-16 16:00 会议投稿 DDL', { window: 0 }), '14:00')
  assert.equal(a.clock, null)
  assert.equal(visual(a).action, 'daze')
  assert.deepEqual(
    [0, 11999, 12000, 51999, 52000, 59999, 60000].map((t) => idlePhase(a, t, true).action),
    ['daze', 'daze', 'walk', 'walk', 'deadline', 'deadline', 'daze'],
  )
  assert.equal(idlePhase(a, 57000, true).clock.text, '3天 02:00:00')
  assert.equal(idlePhase(a, 20000, false).action, 'daze')
  assert.equal(visual(at(add('14:15 组会', { window: 0 }), '14:00')).action, 'deadline')
})
