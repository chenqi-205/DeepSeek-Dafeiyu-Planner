// Optional 7 s bonus chapter. From the plugin directory, run in a shell with binary pipes:
// node tools/peek-video.cjs --rgba | ffmpeg -f rawvideo -pix_fmt rgba -s 3840x2160 -r 24 -i - -vf "scale=out_color_matrix=bt709,format=yuv420p,setsar=1" -c:v libx264 -preset veryfast -crf 15 -profile:v high -level 5.1 -colorspace bt709 -an peek.mp4
if (process.argv[2] !== '--rgba' || process.stdout.isTTY) {
  console.error('请将 --rgba 的输出传给 FFmpeg。完整命令见本文件顶部。')
  process.exit(1)
}
const { createCanvas, loadImage, Path2D } = require('@napi-rs/canvas')
const sharp = require('sharp'),
  { join } = require('node:path'),
  { once } = require('events')
const DPI = 5,
  W = 768,
  H = 432,
  size = 242
const paper = createCanvas(W * DPI, H * DPI),
  g = paper.getContext('2d')
g.scale(DPI, DPI)
g.imageSmoothingEnabled = true
g.imageSmoothingQuality = 'high'
const norm = (x) => Math.min(1, Math.max(x, 0)),
  ease = (x) => norm(x) ** 2 * (3 - 2 * norm(x))
function circle(x, y, r, color, border) {
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  g.fillStyle = color
  g.fill()
  if (border) {
    g.lineWidth = 1
    g.strokeStyle = border
    g.stroke()
  }
}
function txt(s, x, y, z, weight, color, al = 'left') {
  g.fillStyle = color
  g.font = weight + ' ' + z + 'px "Noto Sans CJK SC", sans-serif'
  g.textAlign = al
  g.textBaseline = 'middle'
  g.fillText(s, x, y)
}
function rect(x, y, w, h, r, c) {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  g.fillStyle = c
  g.fill()
}
function gradient(x, y) {
  let f = g.createLinearGradient(0, 0, 728, 316)
  f.addColorStop(0, x)
  f.addColorStop(1, y)
  return f
}
async function load(name, i) {
  const file = join(__dirname, '../assets/uhd', name, String(i + 1).padStart(2, '0') + '.webp')
  const data = await sharp(file)
    .resize(size * DPI, size * DPI)
    .ensureAlpha()
    .raw()
    .toBuffer()
  if (name === 'walk')
    for (let j = 3; j < data.length; j += 4) data[j] = Math.max(0, Math.round(1.86 * data[j] - 0.86 * 255))
  const canvas = createCanvas(size * DPI, size * DPI),
    ctx = canvas.getContext('2d')
  const px = ctx.createImageData(size * DPI, size * DPI)
  px.data.set(data)
  ctx.putImageData(px, 0, 0)
  return canvas
}
async function run() {
  const icon = await loadImage(join(__dirname, '../assets/icon.png')),
    peek = [],
    walk = []
  for (let i = 0; i < 12; i++) {
    peek.push(await load('peek', i))
    walk.push(await load('walk', i))
  }
  for (let j = 0; j < 168; j++) {
    const t = j / 24
    g.fillStyle = gradient('#eef3fb', '#f5f7fc')
    g.fillRect(0, 0, W, H)
    g.drawImage(icon, 40, 17, 24, 24)
    txt('大肥鱼', 69, 29, 14, 900, '#192c58')
    txt('桌宠手帐', 131, 29, 10, 500, '#7385a7')
    rect(120, 24, 0.65, 11, 0, '#c2cde1')
    txt('V1.0    /    新动作', 730, 29, 10, 700, '#556a93', 'right')
    g.save()
    rect(34.5, 58.5, 699, 331, 24, gradient('#e1edff', '#c4dafa'))
    g.clip()
    circle(551, 224, 126, '#fff2b4')
    for (const [x, y, r] of [
      [386, 260, 7],
      [671, 148, 15],
      [644, 102, 8],
      [423, 116, 10],
    ]) {
      const by = y + 9 * Math.sin((t * 2 * Math.PI) / 7 + x)
      circle(x, by, r, '#ffffff40', '#ffffffc8')
      circle(x - r * 0.4, by - r * 0.4, r * 0.18, 'white')
    }
    for (const [path, c] of [
      ['M26 343 C163 272 205 423 399 335 S568 424 760 267 V400 H30Z', '#ffffff50'],
      ['M27 380 C179 302 265 398 425 353 S620 394 750 307 V410 H29Z', '#ffffff78'],
    ]) {
      g.fillStyle = c
      g.fill(new Path2D(path))
    }
    g.lineWidth = 1.5
    g.strokeStyle = '#ffffffbf'
    g.stroke(new Path2D('M29 323 C172 269 234 426 405 344 S608 421 753 277'))
    rect(373, 362, 365, 3, 1.5, '#ffffffd0')
    rect(75, 126, 139, 24, 12, '#ffffffcc')
    circle(87, 138, 2.6, '#627cdb')
    txt('动作预览    /    贴边探头', 97, 137.6, 9.6, 700, '#3855a9')
    txt('躲到边边，', 75, 185, 37, 900, '#172854')
    txt('偷偷看你。', 75, 234, 37, 900, '#385bd1')
    txt('把鼠标移到她露出的小脑袋上，她就会出来。', 75, 280, 11.7, 500, '#506b93')
    if (t < 2.28 || t >= 5.03) {
      const back = t >= 5.03
      const c = back
        ? 861 - 258 * ease((t - 5.03) / 0.64) - 91 * Math.max(0, t - 5.67)
        : 470 + 81 * Math.min(1.64, t) + 258 * ease((t - 1.64) / 0.64)
      g.save()
      g.translate(c, 129)
      if (back) g.scale(-1, 1)
      g.drawImage(walk[Math.floor((12 * t) / 1.02) % 12], -size / 2, 0, size, size)
      g.restore()
    } else {
      const shift = (1 - ease((t - 2.28) / 0.37) + ease((t - 4.86) / 0.17)) * 95
      g.drawImage(peek[Math.floor((t - 2.28) / 0.18) % 12], 733.5 - size + shift, 115, size, size)
    }
    if (t >= 3.78 && t < 5.55) {
      const a = ease((t - 3.82) / 1.04),
        b = ease((t - 4.97) / 0.58)
      g.save()
      g.globalAlpha = ease((t - 3.78) / 0.25) * (1 - b)
      g.translate(536 + 157 * a - 46 * b, 360 - 104 * a + 50 * b)
      const mouse = new Path2D('M0 0L2.5 24L8 18L13.5 28L18 25.5L13 16L21.5 15Z')
      g.shadowColor = '#28468a5c'
      g.shadowBlur = 19
      g.fillStyle = '#192646'
      g.lineJoin = 'round'
      g.lineWidth = 1.7
      g.strokeStyle = '#fff'
      g.fill(mouse)
      g.stroke(mouse)
      g.restore()
    }
    g.restore()
    if (!process.stdout.write(paper.data())) await once(process.stdout, 'drain')
  }
}
run().catch((e) => {
  console.error(e)
  process.exit(1)
})
