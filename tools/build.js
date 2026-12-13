import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { draw, role } from './art.js'
const base = fileURLToPath(new URL('../', import.meta.url))
const read = (p) => readFileSync(base + p, 'utf8')
const pkg = JSON.parse(read('package.json'))
const avatar = 'data:image/png;base64,' + readFileSync(base + 'assets/icon.png').toString('base64')
const write = (p, data) => writeFileSync(base + p, data)
for (const dir of ['art', 'lib']) mkdirSync(base + dir, { recursive: true })
const modes = Object.keys(role)
const scenes = (url, deferred = true) =>
  Object.fromEntries(modes.map((mode) => [mode, draw(mode, url, 'pet', deferred)]))
const dataURL = (name) =>
  'data:image/webp;base64,' + readFileSync(base + 'assets/' + name + '.webp').toString('base64')
const frames = (name, n) => dataURL('frames/' + name + '/' + n)
const embedded = scenes(frames, false)
for (const [mode, svg] of Object.entries(embedded)) write('art/' + mode + '.svg', svg)
const vendor =
  'const YAML5=(()=>{const module={exports:{}},exports=module.exports;\n' +
  read('vendor/js-yaml.cjs').split('//# sourceMappingURL')[0] +
  '\nreturn module.exports})()\n'
const backup =
  'const CCF_BACKUP=' +
  JSON.stringify({ stamp: Date.parse('2026-12-13T00:45:05Z'), body: read('assets/ccfddl.yml') }).replaceAll(
    '<',
    '\\u003c',
  ) +
  '\n'
const notices =
  '/*\n' +
  ['vendor/ccflic', 'vendor/js-yaml.LICENSE', 'vendor/esrlic', 'vendor/Anime4K.LICENSE']
    .map(read)
    .join('\n') +
  '\n*/\n'
const bundle =
  notices +
  vendor +
  backup +
  [
    'src/plan.js',
    'src/ccf.js',
    'src/ccf-ui.js',
    'src/model.js',
    'src/roam.js',
    'src/edge.js',
    'src/layout.js',
    'src/ui.js',
    'src/adapters.js',
  ]
    .map((f) =>
      read(f)
        .replace(/^import YAML5 from [^\n]+/m, '')
        .replaceAll('__FISH_ICON__', avatar)
        .replace(/^import\s*\{[^}]*\}\s*from\s*['"][^'"]*['"];?/gm, '')
        .replace(/^export /gm, ''),
    )
    .join('\n')
const shared = (art) =>
  'const ART=' + JSON.stringify(art) + ';\nconst CSS=' + JSON.stringify(read('src/view.css')) + ';\n' + bundle
const web = scenes((name, n) => '/api/dafeiyu/art/' + name + '/' + n + '.webp?v=' + encodeURIComponent(pkg.version))
const desk = scenes((name, n) => '../assets/frames/' + name + '/' + n + '.webp')
write(
  'lib/client.js',
  'window.__ModuleLoader__.load({id:' + JSON.stringify(pkg.name) + ',factory:()=>{\n' +
    shared(web) +
    '\nreturn {name:"dafeiyu-client",apply(){return mountPet(harnessAdapter(),ART,CSS)}};\n}});\n',
)
write(
  'desktop/renderer.js',
  '(()=>{"use strict";\n' + shared(desk) + '\nmountPet(window.fishDesk,ART,CSS);\n})();\n',
)
// Store the original playback frames as inert text. No data URI is touched until
// a scene becomes visible. Full UHD sources remain separate in the source package.
const bank = modes.flatMap((name) => Array.from({ length: 12 }, (_, i) => {
  const n = String(i + 1).padStart(2, '0')
  return '<script type="application/octet-stream" id="cel-' + name + '-' + n + '">' +
    frames(name, n) + '</script>'
})).join('\n')
const preview = scenes((name, n) => '#cel-' + name + '-' + n)
const stills = Object.fromEntries([...modes, 'cover'].map((key) => [key, dataURL('stills/' + key)]))
const gallery = read('src/preview.html')
  .replaceAll('__FISH_ICON__', avatar)
  .replace('/* CSS */', () => read('src/preview.css'))
  .replace('<!-- CELLS -->', () => bank)
  .replace('/* SCRIPT */', () => shared(preview) + '\nconst STILLS=' + JSON.stringify(stills) + ';' + '\n' + read('src/gallery.js') + '\n' + read('src/poster.js'))
write('Preview.html', gallery)
const cli = process.argv.indexOf('--standalone')
if (cli >= 0) writeFileSync(process.argv[cli + 1], gallery)
