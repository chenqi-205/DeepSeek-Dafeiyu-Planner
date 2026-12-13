import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import {
  CONFERENCE_SOURCE,
  convertConferenceTime,
  readCatalog,
  filterCatalog,
  asPlan,
  getCatalogText,
} from '../src/ccf.js'
import { agenda, ACTIONS, clockText, dayKey, forDay } from '../src/plan.js'
import { changePlan, initialSnapshot } from '../src/model.js'

const fixtures = readCatalog(readFileSync(new URL('../assets/ccfddl.yml', import.meta.url), 'utf8'))
const date = Date.parse('2026-12-13T06:00:00Z')
const sample = filterCatalog(fixtures, { text: 'ACL 2027', now: date })[0]
test('CCFDDL 日期换算覆盖 AoE、太平洋夏令时和无效日期', () => {
  assert.equal(convertConferenceTime('2027-01-04 23:59:59', 'AoE'), Date.parse('2027-01-05T11:59:59Z'))
  assert.equal(convertConferenceTime('2027-01-04 23:59:59', 'UTC-12'), Date.parse('2027-01-05T11:59:59Z'))
  assert.equal(convertConferenceTime('2026-06-20 14:20:10', 'PT'), Date.parse('2026-06-20T21:20:10Z'))
  assert.equal(convertConferenceTime('2026-12-20 14:20:10', 'PT'), Date.parse('2026-12-20T22:20:10Z'))
  assert.equal(convertConferenceTime('2026-11-01 01:30:00', 'PT'), null)
  assert.equal(convertConferenceTime('2026-03-08 02:30:00', 'PT'), null)
  assert.equal(convertConferenceTime('2026-12-20 00:05:10', 'UTC+05:30'), Date.parse('2026-12-19T18:35:10Z'))
  assert.equal(convertConferenceTime('2027-02-29 23:59:59', 'UTC+8'), null)
  assert.equal(convertConferenceTime('TBD', 'UTC'), null)
  assert.equal(convertConferenceTime('2026-12-13 01:00:00', '未知时区'), null)
})
test('内置数据解析、简称排序和准备状态', () => {
  assert.ok(fixtures.length > 3000)
  assert.equal(sample.name, 'ACL')
  assert.equal(sample.year, 2027)
  assert.equal(sample.at, Date.parse('2027-01-05T11:59:59Z'))
  assert.equal(clockText((sample.at - date) / 1000), '23天 05:59:59')
  assert.ok(filterCatalog(fixtures, { text: 'VLDB 2027', now: date }).length > 1)
  assert.equal(filterCatalog(fixtures, { text: 'acmmm 2027', now: date, history: true })[0].name, 'ACM MM')
  assert.equal(
    filterCatalog(fixtures, { text: 'ACL 2027', rank: 'B', now: date }).some((t) => t.name === 'ACL'),
    false,
  )
  assert.throws(() => asPlan({ at: null }))
  assert.throws(() => readCatalog('<html>temporarily unavailable</html>'))
})
test('会议不同轮次和不同阶段可以独立跟踪，不会将未定时间放入手帐', () => {
  const data = readCatalog(
    JSON.stringify([
      {
        title: 'ACONF',
        confs: [
          {
            id: 'a27',
            year: 2027,
            timezone: 'AoE',
            timeline: [
              {
                abstract_deadline: '2027-01-02 23:59:59',
                deadline: '2027-01-09 23:59:59',
                comment: 'cycle1',
              },
              { abstract_deadline: 'TBD', deadline: '2027-02-01 15:04:45', comment: 'cycle2' },
            ],
          },
        ],
      },
    ]),
  )
  assert.equal(data.length, 4)
  assert.equal(new Set(data.map((t) => t.key)).size, 4)
  assert.equal(filterCatalog(data, { stage: 'abstract_deadline', now: date }).length, 2)
  assert.throws(() => asPlan(data.find((t) => t.raw === 'TBD')))
  let i = 0
  const rules = data.filter((t) => t.at).map(asPlan)
  const s = changePlan(initialSnapshot(), { type: 'import', rules }, () => String(i++))
  assert.equal(agenda(s, new Date(date)).clocks.length, 3)
  assert.equal(
    changePlan(s, { type: 'add', rules }, () => String(i++)),
    s,
  )
})
test('秒级日程持久化、改期和完成去重', () => {
  let s = changePlan(initialSnapshot(), { type: 'add', rules: [asPlan(sample)] }, () => 'conf')
  s = JSON.parse(JSON.stringify(s))
  const current = agenda(s, new Date(sample.at - 4000))
  assert.equal(current.clock.left, 4)
  assert.equal(current.clock.text, '00:04')
  assert.equal(agenda(s, new Date(sample.at)).clock.text, '00:00')
  const revised = { ...sample, at: sample.at + 86400000 }
  const op = { type: 'edit', id: 'conf', before: s.rules.at(-1), rule: asPlan(revised) }
  const after = changePlan(s, op)
  assert.equal(agenda(after, new Date(date)).clocks.length, 1)
  assert.equal(agenda(after, new Date(date)).clocks[0].target, revised.at)
  const day = dayKey(new Date(revised.at))
  assert.ok(forDay(after.rules, day).some((t) => t.begin === revised.at))
  const done = changePlan(after, { type: 'done', id: 'conf', day, value: true })
  assert.equal(agenda(done, new Date(date)).clocks.length, 0)
})
test('更新只访问固定 HTTPS 源，拒绝失败响应及过大的内容', async () => {
  assert.equal(
    await getCatalogText(async (url, opts) => {
      assert.equal(url, CONFERENCE_SOURCE)
      assert.equal(opts.credentials, 'omit')
      assert.equal(opts.redirect, 'error')
      return new Response('content')
    }),
    'content',
  )
  await assert.rejects(getCatalogText(async () => new Response('invalid', { status: 503 })))
  await assert.rejects(
    getCatalogText(async () => new Response('large', { headers: { 'content-length': '5600000' } })),
  )
})
test('228 份透明超分辨率素材均有 3840 像素宽高，内容不重复', () => {
  const hashes = new Set()
  for (const mode of Object.keys(ACTIONS))
    for (let i = 1; i <= 12; i++) {
      const f = readFileSync(
        new URL('../assets/uhd/' + mode + '/' + String(i).padStart(2, '0') + '.webp', import.meta.url),
      )
      assert.equal(f.toString('ascii', 8, 16), 'WEBPVP8X')
      assert.ok((f[20] & 16) !== 0)
      assert.ok(f.length > 90000)
      assert.equal(f.readUIntLE(24, 3) + 1, 3840)
      assert.equal(f.readUIntLE(27, 3) + 1, 3840)
      hashes.add(createHash('sha256').update(f).digest('hex'))
    }
  assert.equal(hashes.size, 228)
})
