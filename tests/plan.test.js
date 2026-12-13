import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { initialSnapshot, changePlan } from '../src/model.js'
import { agenda, visual, dayKey, shiftDay, forDay, localDate, normalizeRule, parseList } from '../src/plan.js'
import { Store } from '../host/store.js'

const day = '2026-12-12'
const once = { repeat: 'once', from: day }
const at = (time, plan = initialSnapshot(), date = day) => agenda(plan, localDate(date, time))
let count = 0
function add(plan, text, scope = once) {
  return changePlan(plan, { type: 'import', rules: parseList(text, scope) }, () => String(++count))
}

test('三餐和午休的开始含在时段内，结束点恢复原状态', () => {
  const states = {
    '07:59': 'daze',
    '08:00': 'breakfast',
    '08:59': 'breakfast',
    '09:00': 'daze',
    '11:29': 'daze',
    '11:30': 'lunch',
    '12:29': 'lunch',
    '12:30': 'daze',
    '12:59': 'daze',
    '13:00': 'rest',
    '13:29': 'rest',
    '13:30': 'daze',
    '17:29': 'daze',
    '17:30': 'dinner',
    '18:29': 'dinner',
    '18:30': 'daze',
  }
  for (const [time, action] of Object.entries(states)) assert.equal(visual(at(time)).action, action, time)
  assert.match(visual(at('17:39')).line, /晚饭/)
  assert.match(visual(at('19:00')).note, /明天 08:00 吃早餐/)
  assert.equal(initialSnapshot().lead, 5)
})

test('整单导入解析中文、Markdown、跨天和 24:00，重复导入不会叠加', () => {
  const text = '- [ ] 9：00至10:00 读论文\n* 10:00—11:30 写代码\n14:00~15:00 组会\n22:15-24:00 调试'
  const s = add(initialSnapshot(), text)
  assert.equal(s.rules.length, 8)
  assert.equal(add(s, text), s)
  assert.deepEqual(
    s.rules.slice(-4).map((r) => r.action),
    ['focus', 'coding', 'meeting', 'coding'],
  )
  assert.equal(at('09:05', s).next.title, '写代码')
  assert.equal(at('23:59', s).current[0].title, '调试')
  assert.equal(at('00:00', s, shiftDay(day, 1)).current.length, 0)
  assert.throws(() => add(s, '09:00-11:00 阅读\n25:00-26:00 组会'), /第 2 行/)
  assert.throws(() => add(s, '08:00-08:00 早餐'), /开始/)
  assert.throws(() => add(s, '08:00-10:00 早饭', { repeat: 'once', from: '2026-02-29' }), /生效日期/)
  assert.throws(
    () => add(s, '8:00-9:00 早饭', { repeat: 'range', from: day, until: '2026-09-01' }),
    /生效日期/,
  )
  assert.equal(s.rules.length, 8)
})

test('永久、一次和日期区间并存，区间含首尾两天', () => {
  const a = add(initialSnapshot(), '09:00-10:00 每日讨论', { repeat: 'daily' })
  const b = add(a, '10:00-11:00 开发', { repeat: 'range', from: day, until: shiftDay(day, 2) })
  const c = add(b, '14:00-16:00 临时任务')
  assert.deepEqual(
    [-1, 0, 1, 2, 3, 100].map((n) => forDay(c.rules, shiftDay(day, n)).length),
    [5, 7, 6, 6, 5, 5],
  )
  assert.equal(dayKey(localDate('2028-02-29')), '2028-02-29')
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01')
  assert.equal(at('00:14', add(a, '23:30-00:15 隔夜任务'), shiftDay(day, 1)).current[0].title, '隔夜任务')
})

test('饭点和休息优先，文本仍显示在气泡里，结束时回到原工作', () => {
  const s = add(initialSnapshot(), '09:00-15:00 读论文')
  assert.equal(visual(at('10:30', s), { kind: 'coding' }).action, 'coding')
  assert.equal(visual(at('10:35', s), { kind: 'speaking', text: '你好' }).line, '你好')
  const lunch = visual(at('12:20', s), { kind: 'speaking', text: '开始总结' })
  assert.equal(lunch.action, 'lunch')
  assert.equal(lunch.line, '开始总结')
  assert.match(lunch.reminder, /午餐/)
  assert.match(lunch.note, /12:30 继续读论文/)
  assert.equal(visual(at('13:15', s), { kind: 'coding' }).action, 'rest')
  assert.equal(visual(at('13:30', s)).action, 'focus')
})

test('勾选只对当天生效，修改和删除会检查是否覆盖了别人的改动', () => {
  const s = initialSnapshot(),
    before = s.rules[0]
  const b = changePlan(s, { type: 'done', id: before.id, day, value: true })
  assert.equal(at('08:00', b).current.length, 0)
  assert.equal(at('08:00', b, shiftDay(day, 1)).current.length, 1)
  const c = changePlan(b, { type: 'edit', id: before.id, before, rule: { ...before, title: '和朋友吃早餐' } })
  assert.equal(c.done.length, 1)
  assert.match(visual(at('08:10', c, shiftDay(day, 1))).line, /和朋友/)
  assert.throws(() => changePlan(c, { type: 'delete', id: before.id, before }), /另一窗口/)
  assert.equal(changePlan(c, { type: 'delete', id: before.id, before: c.rules[0] }).rules.length, 3)
  assert.equal(changePlan(c, { type: 'lead', value: 10 }).lead, 10)
  assert.throws(() => changePlan(c, { type: 'lead', value: -5 }), /提前提醒/)
})

test('SQLite 跨窗口读取、整批回滚、重启持久化和通知去重', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'dafeiyu-plan-'))
  const x = new Store(folder),
    y = new Store(folder)
  t.after(() => {
    x.close()
    y.close()
    rmSync(folder, { recursive: true, force: true })
  })
  const rule = normalizeRule({ ...once, title: '复核结果', start: '14:10', end: '15:10' })
  assert.throws(() => x.change({ type: 'import', rules: [rule, { ...rule, start: '25:00' }] }))
  assert.equal(y.get().rules.length, 4)
  x.change({ type: 'add', rules: [rule] })
  assert.equal(y.get().rules.length, 5)
  const key = 'soon/' + day + '/fixed-breakfast/08:00'
  assert.ok(x.claim(key))
  assert.equal(y.claim(key), false)
  assert.ok(y.claim('start/' + day + '/fixed-breakfast/08:00'))
  assert.throws(() => y.claim('invalid'))
  const z = new Store(folder)
  try {
    assert.deepEqual(z.get(), x.get())
    assert.equal(z.claim(key), false)
  } finally {
    z.close()
  }
})
