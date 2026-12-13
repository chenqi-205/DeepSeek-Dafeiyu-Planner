import { nextWalk } from '../src/roam.js'
import { atEdge, headHit, roamStep } from '../src/edge.js'

// Always keep the OS window inside one display. The transparent band beyond
// the visible head must pass mouse events to the application underneath.
export function startMotion(win, screen, expanded, save) {
  let route = 'pin',
    policy = 'off',
    pos = null,
    face = 1,
    frame = null,
    previous = 0
  let userUntil = 0,
    expected = null,
    saveLater,
    paused = false,
    pass = false
  let edgeTag = '',
    inside = false,
    asked = false,
    dragging = false,
    disposed = false
  const valid = () => !disposed && !win.isDestroyed() && !win.webContents.isDestroyed()
  function tell(direction, freeze, edge) {
    const tag = edge ? edge.phase + ':' + edge.side : ''
    if (!valid() || (direction === face && freeze === paused && tag === edgeTag)) return
    face = direction
    paused = freeze
    edgeTag = tag
    win.webContents.send('fish:face', face, paused, edge ? { phase: edge.phase, side: edge.side } : null)
  }
  function through(ignore) {
    if (pass === ignore || !valid()) return
    pass = ignore
    win.setIgnoreMouseEvents(ignore, ignore ? { forward: true } : undefined)
  }
  function pause() {
    userUntil = Date.now() + 1300
    pos = null
    expected = null
    asked = false
    through(false)
    tell(face, true, null)
  }
  function willMove() {
    if (expanded()) return
    dragging = true
    pause()
  }
  function changed() {
    if (!valid() || expanded()) return
    const b = win.getBounds()
    if (expected && Math.abs(b.x - expected.x) < 2 && Math.abs(b.y - expected.y) < 2) return
    pause()
    clearTimeout(saveLater)
    saveLater = setTimeout(() => {
      if (!valid() || expanded()) return
      save()
      const rect = win.getBounds()
      const side = atEdge(rect, screen.getDisplayMatching(rect).workArea)
      if (dragging && side) win.webContents.send('fish:edge-drop', side)
      dragging = false
    }, 380)
  }
  function screenChange() {
    if (!valid()) return
    const b = win.getBounds(),
      area = screen.getDisplayMatching(b).workArea
    const at = nextWalk(b, area, 'pin', 0)
    pause()
    expected = { x: Math.round(at.x), y: Math.round(at.y) }
    win.setPosition(expected.x, expected.y, false)
  }
  function step() {
    if (!valid()) return
    const now = performance.now(),
      elapsed = (now - previous) / 1000
    previous = now
    if (expanded() || route === 'pin' || Date.now() < userUntil) {
      through(false)
      tell(face, route !== 'pin', null)
      pos = null
      return
    }
    const b = win.getBounds(),
      area = screen.getDisplayMatching(b).workArea
    const pointer = screen.getCursorScreenPoint()
    const x = pointer.x - b.x,
      y = pointer.y - b.y
    if (
      !pos ||
      pos.width !== b.width ||
      pos.height !== b.height ||
      Math.abs(Math.round(pos.x) - b.x) > 2 ||
      Math.abs(Math.round(pos.y) - b.y) > 2
    ) {
      pos = { ...b, dx: face, dy: -1 }
    }
    const atHead = pos.edge && pos.edge.phase !== 'back'
    const hover = atHead
      ? headHit(b, x, y, pos.edge.side)
      : x >= 12 && x < b.width - 12 && y >= b.height - (paused ? 330 : 233) && y < b.height
    through(!hover)
    pos = roamStep(pos, area, route, elapsed, policy, hover || asked)
    asked = false
    tell(pos.dx, !pos.edge && hover ? true : pos.hold ? 'turn' : false, pos.edge)
    const nx = Math.round(pos.x),
      ny = Math.round(pos.y)
    if (nx !== b.x || ny !== b.y) {
      expected = { x: nx, y: ny }
      win.setPosition(nx, ny, false)
    }
  }
  // Chromium may suppress the pointer events over a native drag handle.
  const hoverTimer = setInterval(() => {
    if (!valid()) return
    const b = win.getBounds(),
      pointer = screen.getCursorScreenPoint()
    const x = pointer.x - b.x,
      y = pointer.y - b.y
    const moving = route !== 'pin'
    const over =
      !expanded() &&
      !pos?.edge &&
      Math.abs(x - b.width / 2) < (moving ? 99 : 113) &&
      y > b.height - (moving ? 202 : 259) &&
      y < b.height - (moving ? 0 : 39)
    if (inside !== over) {
      inside = over
      win.webContents.send('fish:hover', inside)
    }
  }, 100)
  function setRoute(next, edge = 'brief') {
    if (next === route && edge === policy) return
    route = next
    policy = edge
    pos = null
    asked = false
    if (next === 'pin') {
      clearInterval(frame)
      frame = null
      through(false)
      tell(1, false, null)
    } else {
      if (next === 'preview') userUntil = 0
      previous = performance.now()
      if (!frame) frame = setInterval(step, 1000 / 36)
    }
  }
  const events = ['display-added', 'display-removed', 'display-metrics-changed']
  win.on('will-move', willMove)
  win.on('move', changed)
  for (const event of events) screen.on(event, screenChange)
  return {
    setRoute,
    reveal() {
      if (pos?.edge) asked = true
    },
    dispose() {
      disposed = true
      clearInterval(hoverTimer)
      clearInterval(frame)
      clearTimeout(saveLater)
      win.removeListener('will-move', willMove)
      win.removeListener('move', changed)
      for (const event of events) screen.removeListener(event, screenChange)
    },
  }
}
