// Pure position integration. The renderer and independent desktop use the same physical speed.
export function nextWalk(pos, bounds, mode, elapsed) {
  const dt = Math.max(0, Math.min(0.08, elapsed))
  const left = bounds.x,
    top = bounds.y
  const right = Math.max(left, left + bounds.width - pos.width)
  const bottom = Math.max(top, top + bounds.height - pos.height)
  const pin = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
  let x = pin(pos.x, left, right),
    y = pin(pos.y, top, bottom)
  let dx = pos.dx === -1 ? -1 : 1,
    dy = pos.dy === -1 ? -1 : 1
  const line = mode === 'free' ? Math.max(top, bottom - bounds.height * 0.43) : bottom
  let hold = Math.max(0, (pos.hold || 0) - dt)
  if (mode === 'pin') return { ...pos, x, y }
  if (y < line) {
    // Walk back to the strip instead of jumping to the Dock on release.
    y = Math.min(line, y + 166 * dt)
  } else if (mode === 'free' && !hold) {
    if (y >= bottom) dy = -1
    if (y <= line) dy = 1
    y = pin(y + (26 + 7 * Math.sin(x / 132)) * dy * dt, line, bottom)
  }
  if (!hold && right > left) {
    x += dx * dt * 69
    if ((dx < 0 && x <= left) || (dx > 0 && x >= right)) {
      x = pin(x, left, right)
      dx *= -1
      hold = 0.38
    }
  }
  return { ...pos, x, y, dx, dy, hold }
}
