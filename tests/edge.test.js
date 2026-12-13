import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { atEdge, EDGE_TIMING, headHit, roamStep } from '../src/edge.js'
import { petPrefs } from '../src/plan.js'
import { Store } from '../host/store.js'

const area = { x: -1600, y: -90, width: 1600, height: 850 }
const box = { x: -1589, y: 312, width: 280, height: 376, dx: -1, dy: -1 }
function advance(p, seconds, route = 'dock', policy = 'brief') {
  for (let i = 0; i < Math.round(seconds * 50); ++i) {
    p = roamStep(p, area, route, 0.02, policy)
    assert.ok(p.x >= area.x && p.x + p.width <= area.x + area.width)
    assert.ok(p.y >= area.y && p.y + p.height <= area.y + area.height)
  }
  return p
}

test('左右边缘先藏起，探头八秒，随后面朝屏幕内侧继续走', () => {
  assert.equal(EDGE_TIMING.peek, 8)
  for (const route of ['dock', 'free'])
    for (const side of [-1, 1]) {
      const wall = side === -1 ? area.x : area.x + area.width - box.width
      let p = advance({ ...box, x: wall - side * 11, dx: side }, 0.24, route)
      assert.deepEqual([p.x, p.edge.phase, p.edge.side], [wall, 'hide', side])
      p = advance(p, 0.64, route)
      assert.equal(p.edge.phase, 'peek')
      p = advance(p, 7.8, route)
      assert.deepEqual([p.x, p.edge.phase], [wall, 'peek'])
      p = advance(p, 0.25, route)
      assert.equal(p.edge.phase, 'back')
      p = advance(p, 0.96, route)
      assert.deepEqual([p.edge, p.dx], [null, -side])
      assert.ok(Math.abs(p.x - wall) > 10)
    }
})

test('等待唤回可长驻，悬停后只返回一次，手帐或任务可立即中断', () => {
  const at = advance(box, 85, 'dock', 'stay')
  assert.equal(at.edge.phase, 'peek')
  const back = roamStep(at, area, 'dock', 0.02, 'stay', true)
  assert.equal(back.edge.phase, 'back')
  assert.equal(advance(back, 1.2, 'dock', 'stay').edge, null)
  assert.equal(roamStep(at, area, 'pin', 0.02, 'off').edge, null)
  assert.equal(roamStep(at, area, 'dock', 0.02, 'off').edge, null)
})

test('关闭贴边时正常转向，固定位置和极窄窗口不会进入隐藏状态', () => {
  let p = box
  for (let i = 0; i < 90; i++) {
    p = roamStep(p, area, 'dock', 0.02, 'off')
    assert.equal(p.edge, null)
  }
  assert.equal(p.dx, 1)
  assert.equal(advance(box, 3, 'pin').x, box.x)
  assert.equal(atEdge({ ...box, x: -1595 }, area), -1)
  assert.equal(atEdge({ ...box, x: -285 }, area), 1)
  const narrow = { ...area, width: 285 }
  assert.equal(roamStep(box, narrow, 'dock', 0.04, 'brief').edge, null)
})

test('试播选择近的一侧，正常漫步不受试播速度影响', () => {
  const mid = { ...box, x: -840 }
  const demo = advance(mid, 2, 'preview')
  assert.deepEqual([demo.edge.side, demo.edge.phase], [1, 'peek'])
  const p = advance(mid, 2, 'dock')
  assert.ok(Math.abs(p.x - mid.x + 138) < 0.01)
  assert.equal(p.edge, null)
})

test('只有当前边缘露出的脑袋区域接收鼠标，兼容小窗口', () => {
  for (const height of [376, 300]) {
    for (const side of [-1, 1]) {
      const b = { ...box, height },
        x = side < 0 ? 20 : b.width - 20
      assert.ok(headHit(b, x, height - 65, side))
      assert.ok(!headHit(b, x, height - 65, -side))
      assert.ok(!headHit(b, b.width / 2, height - 65, side))
      assert.ok(!headHit(b, x, 5, side))
    }
  }
})

test('旧手帐默认短暂探头，保存的选择可跨窗口读取且不改变计划', () => {
  assert.equal(petPrefs({ route: 'free' }).edge, 'brief')
  assert.throws(() => petPrefs({ edge: 'invalid' }), /贴边/)
  const folder = mkdtempSync(join(tmpdir(), 'dafeiyu-edge-'))
  const a = new Store(folder),
    b = new Store(folder)
  try {
    const rules = a.get().rules
    a.change({ type: 'settings', patch: { edge: 'stay', route: 'free' } })
    assert.equal(b.get().settings.edge, 'stay')
    b.change({ type: 'settings', patch: { edge: 'off' } })
    assert.equal(a.get().settings.route, 'free')
    assert.equal(a.get().settings.edge, 'off')
    assert.deepEqual(a.get().rules, rules)
  } finally {
    a.close()
    b.close()
    rmSync(folder, { recursive: true, force: true })
  }
})

test('贴边探头两种分辨率均有十二张独立透明画帧', () => {
  for (const [kind, size] of [
    ['frames', 724],
    ['uhd', 3840],
  ]) {
    const distinct = new Set()
    for (let i = 1; i <= 12; i++) {
      const path = '../assets/' + kind + '/peek/' + String(i).padStart(2, '0') + '.webp'
      const data = readFileSync(new URL(path, import.meta.url))
      assert.equal(data.toString('ascii', 8, 16), 'WEBPVP8X')
      assert.ok(data[20] & 0x10)
      for (const offset of [24, 27]) assert.equal(data.readUIntLE(offset, 3) + 1, size)
      distinct.add(createHash('sha256').update(data).digest('hex'))
    }
    assert.equal(distinct.size, 12)
  }
})

test('插件入口和构建的前端标识一致，桌面运行时与主包版本一致', () => {
  const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8')
  const pkg = JSON.parse(read('package.json'))
  assert.equal(read('cordis.patch.yml').match(/name:\s*(\S+)/)[1], pkg.name)
  assert.ok(
    read('lib/client.js')
      .slice(0, 200)
      .includes('id:' + JSON.stringify(pkg.name)),
  )
  assert.equal(JSON.parse(read('desktop/package.json')).version, pkg.version)
  const lock = JSON.parse(read('desktop/package-lock.json'))
  assert.equal(lock.version, pkg.version)
  assert.equal(lock.packages[''].version, pkg.version)
})
