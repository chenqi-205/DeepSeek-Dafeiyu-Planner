import { nextWalk } from './roam.js'

// Work-area coordinates are always kept on one screen. Only the two sprites
// inside the stationary window pass behind its boundary (also on adjoining displays).
export const EDGE_TIMING = Object.freeze({ hide: 0.64, peek: 8, back: 0.74 })
export function atEdge(box, area, threshold = 8) {
  const w = area.width - box.width
  if (w < 24) return 0
  const x = box.x - area.x
  return x <= threshold ? -1 : x >= w - threshold ? 1 : 0
}
export function headHit(box, x, y, side) {
  const size = box.height <= 320 ? 144 : 202
  const inward = side < 0 ? x : box.width - x
  return inward >= 0 && inward < size * 0.39 && y >= box.height - size * 0.98 && y < box.height
}
export function roamStep(pos, area, route, seconds, policy, hover = false) {
  const dt = Math.max(0, Math.min(0.08, seconds || 0))
  const manual = route === 'preview'
  const mode = manual ? 'dock' : route
  const room = area.width - pos.width
  const enabled = mode !== 'pin' && policy !== 'off' && room >= 24
  const current = nextWalk(pos, area, 'pin', 0)
  if (mode === 'pin') return { ...current, edge: null, hold: 0 }
  let edge = enabled ? pos.edge : null
  if (edge) {
    const { side, phase } = edge
    let left = edge.left - dt
    let next = phase
    if (phase !== 'back' && hover) next = 'back'
    else if (left <= 0) {
      if (phase === 'hide') next = 'peek'
      else if (phase === 'peek' && policy !== 'stay') next = 'back'
      else if (phase === 'back') next = ''
      else left = 0
    }
    const pinned = { ...current, x: area.x + (side < 0 ? 0 : room), hold: 0 }
    if (!next) return { ...pinned, dx: -side, edge: null, leaving: true, previewed: true }
    if (phase !== next) left = EDGE_TIMING[next]
    return { ...pinned, dx: next === 'back' ? -side : side, edge: { side, phase: next, left } }
  }
  if (hover) return { ...current, edge: null }
  const first = !pos.started
  let p = { ...current, started: true, edge: null }
  if (enabled && manual && !pos.previewed) {
    const side = pos.aim || (p.x - area.x < room / 2 ? -1 : 1)
    const x = area.x + (side < 0 ? 0 : room)
    const speed = Math.max(190, room / 2.2)
    p = { ...p, aim: side, dx: side, x: p.x + side * Math.min(Math.abs(x - p.x), speed * dt) }
  } else {
    if (enabled && first && atEdge(p, area)) p.dx = atEdge(p, area)
    p = nextWalk(p, area, mode, dt)
    if (p.leaving && !atEdge(p, area, 12)) p.leaving = false
  }
  const side = atEdge(p, area, first ? 8 : 0.1)
  if (enabled && side && !p.leaving && (side === p.dx || p.hold > 0)) {
    return {
      ...p,
      x: area.x + (side < 0 ? 0 : room),
      dx: side,
      hold: 0,
      edge: { side, phase: 'hide', left: EDGE_TIMING.hide },
    }
  }
  return p
}
