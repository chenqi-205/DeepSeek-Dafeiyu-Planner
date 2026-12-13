import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MarkdownStream, Activity } from '../host/activity.js'
import { openBridge, nativeActivity } from '../host/bridge.js'
import { ACTIONS } from '../src/plan.js'

test('代码块标记可拆开传输，长代码与围栏不会出现在气泡中', () => {
  for (const mark of ['```', '~~~', '````']) {
    const s = new MarkdownStream()
    assert.equal(s.push('先看结果。').kind, 'speaking')
    s.push('\n' + mark.slice(0, 2))
    assert.equal(s.push(mark.slice(2) + 'python\n').kind, 'coding')
    assert.equal(s.push('print("' + 'x'.repeat(20000) + '")\n').kind, 'coding')
    s.push(mark + '\n')
    assert.deepEqual(s.push('已完成。'), { kind: 'speaking', text: '先看结果。\n已完成。' })
  }
  assert.equal(new MarkdownStream().push('def compare(x, y):\n    return x==y').kind, 'coding')
  assert.equal(new MarkdownStream().push('在 `src` 里阅读说明。').kind, 'speaking')
})

test('接受递增版本号，丢弃重复片段和过期尝试，回答后回到日程', () => {
  let clock = 100
  const a = new Activity(() => clock)
  const start = (attemptId) => a.frame('s', { type: 'start', revision: 1, attemptId })
  const part = (index, text, attemptId = 'first') =>
    a.frame('s', {
      type: 'chunk',
      index,
      revision: index + 2,
      attemptId,
      chunk: { type: 'text-delta', text },
    })
  start('first')
  part(0, '我在')
  part(1, '整理结果。')
  part(1, '不应出现')
  assert.equal(a.current().text, '我在整理结果。')
  part(2, '\n``')
  part(3, '`js\nconst x=1\n')
  assert.equal(a.current().kind, 'coding')
  part(4, '```\n可以运行了。')
  assert.equal(a.current().text, '我在整理结果。\n可以运行了。')
  start('second')
  part(5, '丢弃迟到的消息')
  assert.equal(a.current().kind, 'idle')
  part(0, '新的回复', 'second')
  a.frame('s', {
    type: 'end',
    index: 1,
    revision: 3,
    attemptId: 'second',
    outcome: { kind: 'committed', eventType: 'assistant/message' },
  })
  clock += 6499
  assert.equal(a.current().text, '新的回复')
  clock += 1
  assert.equal(a.current().kind, 'idle')
})

test('只显示回复正文，写文件触发敲键盘，工具参数、工具结果和思考块不展示', () => {
  let clock = 100
  const a = new Activity(() => clock)
  a.frame('x', { type: 'start', attemptId: '1', revision: 1 })
  a.frame('x', {
    type: 'chunk',
    attemptId: '1',
    index: 0,
    revision: 2,
    chunk: { type: 'thinking-delta', text: '思考内容' },
  })
  assert.equal(a.current().kind, 'idle')
  a.frame('x', {
    type: 'chunk',
    attemptId: '1',
    index: 1,
    revision: 3,
    chunk: { type: 'tool-call-delta', name: 'edit', id: 'tool', argumentsDelta: '文件内容' },
  })
  assert.equal(a.current().kind, 'coding')
  assert.equal(a.current().text, '')
  a.event('x', { type: 'tool/call', data: { name: 'write', callId: '1' } })
  a.event('x', { type: 'tool/result', data: { message: { toolCallId: '1', content: '工具结果' } } })
  clock += 1201
  assert.equal(a.current().kind, 'idle')
  a.event('x', {
    type: 'assistant/message',
    data: {
      message: {
        content: [
          { type: 'thinking', text: '忽略' },
          { type: 'text', text: '修改完毕。' },
        ],
      },
    },
  })
  assert.equal(a.current().text, '修改完毕。')
  a.event('y', { type: 'turn/end', data: { reason: { kind: 'cancelled' } } })
  assert.equal(a.current().session, 'x')
  a.event('x', { type: 'turn/end', data: { reason: { kind: 'cancelled' } } })
  assert.equal(a.current().kind, 'idle')
})

test('桌面窗口只读联动、未授权访问及断开后的回退', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'dafeiyu-bridge-'))
  const activity = new Activity()
  const close = await openBridge(activity, folder)
  t.after(() => {
    close()
    rmSync(folder, { recursive: true, force: true })
  })
  const [name] = readdirSync(folder)
  const { port } = JSON.parse(readFileSync(join(folder, name), 'utf8'))
  const response = await fetch('http://127.0.0.1:' + port + '/activity')
  assert.equal(response.status, 403)
  assert.deepEqual(await nativeActivity(folder), { live: null, connected: true })
  activity.event('a', { type: 'assistant/message', data: { message: { content: '收到工作计划。' } } })
  assert.equal((await nativeActivity(folder)).live.text, '收到工作计划。')
  assert.doesNotMatch(readFileSync(join(folder, name), 'utf8'), /工作计划/)
  close()
  assert.deepEqual(await nativeActivity(folder), { live: null, connected: false })
})

test('桌面、预览和插件使用相同的 228 个离线播放帧', () => {
  const root = new URL('../', import.meta.url)
  const read = (f) => readFileSync(new URL(f, root), 'utf8')
  const browser = read('Preview.html'),
    client = read('lib/client.js'),
    desktop = read('desktop/renderer.js')
  assert.equal(Object.keys(ACTIONS).length, 19)
  const bank = new Map([...browser.matchAll(/id="cel-([a-z]+-\d\d)">(data:image\/webp;base64,[^<]+)<\/script>/g)]
    .map(([,key,data]) => [key,data]))
  assert.equal(bank.size,228)
  for (const name of Object.keys(ACTIONS)) {
    const svg = read('art/' + name + '.svg')
    for (let i = 1; i <= 12; i++) {
      const num = String(i).padStart(2,'0')
      const img = name + '/' + num + '.webp'
      const data = readFileSync(new URL('assets/frames/' + img, root))
      assert.equal(data.toString('ascii',8,16), 'WEBPVP8X')
      assert.equal(data.readUIntLE(24,3)+1,724)
      assert.equal(data.readUIntLE(27,3)+1,724)
      const uri = 'data:image/webp;base64,' + data.toString('base64')
      assert.ok(svg.includes(uri),img)
      assert.ok(bank.get(name+'-'+num)===uri,img)
      assert.ok(client.includes('/api/dafeiyu/art/' + img) && desktop.includes('../assets/frames/' + img))
    }
    assert.match(svg, /width="3840" height="2160" viewBox="0 0 1000 1000"/)
    assert.match(svg, /data-frames="12"/)
    assert.doesNotMatch(svg, /<script|<foreignObject|href="(?!data:image\/webp;base64,|#)/i)
    const steps = svg.match(/<g data-grid="".*?<animateTransform [^>]*values="([^"]+)"/)[1].split(';')
    assert.equal(steps.length, 13)
    assert.equal(new Set(steps.slice(0, 12)).size, 12, name)
    assert.equal(steps[0], steps[12])
  }
})

test('默认预览和桌宠不包含大图播放器、按钮或 UHD 请求', () => {
  for (const name of ['Preview.html', 'desktop/renderer.js', 'lib/client.js']) {
    const content = readFileSync(new URL('../' + name, import.meta.url), 'utf8')
    assert.ok(!/hdOpen|view4k|查看\s*4K\s*动作|df4-|art\/uhd\/|assets\/uhd\//i.test(content), name)
    assert.ok(!content.includes('application/octet-stream') || name === 'Preview.html')
  }
  const html = readFileSync(new URL('../Preview.html', import.meta.url))
  assert.ok(html.length < 32 * 1024 * 1024)
})
