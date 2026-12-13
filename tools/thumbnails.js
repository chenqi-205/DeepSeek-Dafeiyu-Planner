// Optional development step. Ship the prepared small stills so users only need Node to rebuild.
import { fileURLToPath } from 'node:url'
import { mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { role } from './art.js'
const root = fileURLToPath(new URL('../assets/', import.meta.url))
const target = root + 'stills/'
mkdirSync(target, { recursive: true })
const tools = process.env.IMAGEMAGICK || 'convert'
// Reuse the 18 pose indices from the original action overview for navigation.
const poses = {
  daze: 3, meeting: 3, fitness: 6, gaming: 3, laundry: 4, shopping: 4, idle: 4,
  walk: 0, deadline: 2, speaking: 3, coding: 1, focus: 5, proud: 3, breakfast: 3,
  lunch: 7, rest: 3, dinner: 6, sleep: 2,
}
for (const name of Object.keys(role)) {
  if (name === 'peek') continue // Produced with the cels by render-peek.cjs.
  const n = String(poses[name] + 1).padStart(2, '0')
  execFileSync(tools, [root + 'frames/' + name + '/' + n + '.webp', '-resize', '360x360',
    '-strip', '-quality', '92', target + name + '.webp'])
}
execFileSync(tools, [root + 'uhd/lunch/01.webp', '-resize', '1344x1344', '-strip',
  '-quality', '92', target + 'cover.webp'])
