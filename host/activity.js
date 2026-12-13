// Follow only public assistant text. Incremental line state survives chunk boundaries and long fences.
const CODE_TOOL = /^(?:write|edit|apply_patch|write_file|edit_file|str_replace_editor|execute_code)$/i
const tail = (s, n = 5000) => s.slice(-n)
function rawCode(line) {
  return /^\s*(?:(?:export\s+)?(?:async\s+)?(?:def\s+\w+\s*\([^)]*\)\s*(?:->[^:]+)?:|function\s+\w+\s*\(|(?:const|let|var)\s+[\w$]+\s*=)|(?:from\s+[\w.]+\s+import\s+|import\s+(?:[\w.]+(?:\s+as\s+\w+)?\s*$|.+\s+from\s+['"]))|(?:class\s+\w+[^:;{}]*[:{])|(?:#include\s*[<"]|<\/?(?:html|div|span|script|body)(?:\s|>))|(?:SELECT\s+.+\s+FROM\s+)|(?:print|console\.log)\s*\()/i.test(
    line,
  )
}
export class MarkdownStream {
  constructor() {
    this.fence = null
    this.line = ''
    this.prose = ''
    this.lineText = ''
    this.last = 'idle'
    this.codeTail = false
  }
  lineMode() {
    const match = this.line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/)
    if (!match) return { marker: null, close: false }
    const mark = match[1],
      rest = match[2]
    if (this.fence)
      return {
        marker: mark,
        close: mark[0] === this.fence[0] && mark.length >= this.fence.length && !rest.trim(),
      }
    return { marker: mark[0] === '`' && rest.includes('`') ? null : mark, close: false }
  }
  push(fragment) {
    if (typeof fragment !== 'string' || !fragment) return this.state()
    for (const segment of fragment.match(/[^\n]*\n|[^\n]+$/g) || []) {
      const complete = segment.endsWith('\n'),
        part = complete ? segment.slice(0, -1) : segment
      this.line = (this.line + part).slice(0, 512)
      this.lineText = tail(this.lineText + part)
      const { marker, close } = this.lineMode()
      const raw = rawCode(this.line) || (this.codeTail && /^(?:\s{2,}\S|\s*[}\])];?\s*$)/.test(this.line))
      const pendingMarker = !complete && /^ {0,3}(?:`{1,2}|~{1,2})$/.test(this.line)
      if (marker || this.fence || raw) this.last = 'coding'
      else if (!pendingMarker && this.lineText.trim()) this.last = 'speaking'
      if (complete) {
        if (this.fence) {
          if (close) this.fence = null
        } else if (marker) this.fence = marker
        else if (!raw) this.prose = tail(this.prose + this.lineText + '\n')
        this.codeTail = raw
        this.line = ''
        this.lineText = ''
      }
    }
    return this.state()
  }
  state() {
    if (this.last !== 'speaking') return { kind: this.last, text: '' }
    return { kind: 'speaking', text: tail(this.prose + this.lineText).trim() }
  }
}
const empty = () => ({ kind: 'idle', text: '', session: '', until: 0 })
export class Activity {
  constructor(clock = Date.now) {
    this.clock = clock
    this.sessions = new Map()
    this.latest = empty()
  }
  record(id) {
    if (!id) return null
    let r = this.sessions.get(id)
    if (!r) {
      if (this.sessions.size >= 120) this.sessions.delete(this.sessions.keys().next().value)
      r = { stream: new MarkdownStream(), attempt: null, index: -1, calls: new Set(), toolNames: new Map() }
      this.sessions.set(id, r)
    }
    return r
  }
  publish(id, view, ttl = 120000) {
    if (view.kind === 'idle') return
    this.latest = { ...view, session: id, updated: this.clock(), until: this.clock() + ttl }
  }
  finish(id, delay = 6500) {
    if (this.latest.session === id) this.latest.until = Math.min(this.latest.until, this.clock() + delay)
  }
  frame(id, f) {
    const r = this.record(id)
    if (!r || !f) return
    if (f.type === 'start') {
      r.stream = new MarkdownStream()
      r.attempt = f.attemptId
      r.revision = f.revision
      r.index = -1
      r.toolNames.clear()
      this.finish(id, 0)
      return
    }
    if (r.attempt !== null && r.attempt !== f.attemptId) return
    // Harness increments revision on every publication including start and end.
    if (Number.isInteger(f.revision) && f.revision < r.revision) return
    r.revision = f.revision
    if (f.type === 'end') {
      const failed = f.outcome?.kind === 'abandoned' || f.outcome?.eventType === 'assistant/attempt'
      if (failed || !r.calls.size) this.finish(id, failed ? 0 : 6500)
      return
    }
    if (f.type !== 'chunk' || !f.chunk || (Number.isInteger(f.index) && f.index <= r.index)) return
    if (Number.isInteger(f.index)) r.index = f.index
    // Thinking blocks, tool arguments and outputs are never mirrored into the speech bubble.
    const c = f.chunk
    if (c.type === 'text-delta') this.publish(id, r.stream.push(c.text))
    if (c.type === 'tool-call-delta') {
      if (c.name) r.toolNames.set(c.id, c.name)
      if (CODE_TOOL.test(r.toolNames.get(c.id) || '')) this.publish(id, { kind: 'coding', text: '' })
    }
  }
  event(id, e) {
    if (!id || !e) return
    const d = e.data || {}
    if (e.type === 'turn/start') {
      this.sessions.delete(id)
      this.finish(id, 0)
      return
    }
    if (e.type === 'turn/end') {
      this.finish(id, d.reason?.kind === 'completed' ? 6500 : 0)
      this.sessions.delete(id)
      return
    }
    const r = this.record(id)
    if (e.type === 'tool/call' && CODE_TOOL.test(d.name || '')) {
      r.calls.add(d.callId)
      this.publish(id, { kind: 'coding', text: '' })
    }
    if (e.type === 'tool/result' && r.calls.delete(d.message?.toolCallId) && !r.calls.size)
      this.finish(id, 1200)
    if (e.type === 'assistant/message') {
      const b = d.message?.content
      const answer =
        typeof b === 'string'
          ? b
          : Array.isArray(b)
            ? b
                .filter((x) => x.type === 'text')
                .map((x) => x.text)
                .join('')
            : ''
      if (answer) this.publish(id, new MarkdownStream().push(answer), 6500)
    }
  }
  current() {
    return this.latest.until > this.clock() ? this.latest : empty()
  }
}
