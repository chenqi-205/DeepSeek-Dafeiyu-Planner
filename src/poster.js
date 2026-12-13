// Create a 4K pose sheet from the exact cels bundled with this preview, entirely offline.
async function makePoster() {
  const cells = {}
  // Export from small pre-rendered poses, never decode full animation sheets.
  await Promise.all(
    Object.entries(STILLS).map(async ([key, source]) => {
      const im = new Image()
      im.src = source
      await im.decode()
      cells[key] = im
    }),
  )
  const canvas = document.createElement('canvas')
  canvas.width = 3840
  canvas.height = 2160
  const g = canvas.getContext('2d')
  g.scale(2, 2)
  g.imageSmoothingEnabled = true
  g.imageSmoothingQuality = 'high'
  const typeface = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif'
  function disc(x, y, r, color) {
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fillStyle = color
    g.fill()
  }
  const blue = g.createLinearGradient(0, 0, 1760, 1020)
  blue.addColorStop(0, '#eff4ff')
  blue.addColorStop(0.41, '#d9e7ff')
  blue.addColorStop(1, '#eceaff')
  g.fillStyle = blue
  g.fillRect(0, 0, 1920, 1080)
  function wave(y, color) {
    g.beginPath()
    g.moveTo(0, y + 12)
    g.bezierCurveTo(270, y - 106, 500, y + 98, 790, y - 12)
    g.bezierCurveTo(1160, y - 96, 1640, y + 40, 1920, y - 10)
    g.lineTo(1920, 1080)
    g.lineTo(0, 1080)
    g.closePath()
    g.fillStyle = color
    g.fill()
  }
  wave(855, '#ffffff65')
  wave(949, '#ffffff9e')
  disc(344, 630, 295, '#fff0ca')
  for (const [x, y, r] of [
    [53, 117, 23],
    [643, 255, 34],
    [583, 337, 14],
    [79, 882, 20],
    [47, 805, 8],
    [649, 837, 18],
  ]) {
    disc(x, y, r, '#ffffff66')
    g.lineWidth = 2.3
    g.strokeStyle = '#fff'
    g.stroke()
    disc(x - r * 0.36, y - r * 0.45, r * 0.22, 'white')
  }
  function cel(key, x, y, size) {
    g.save()
    g.shadowColor = '#2b427826'
    g.shadowOffsetY = 13
    g.shadowBlur = 16
    g.drawImage(cells[key], x - size / 2, y - size / 2, size, size)
    g.restore()
  }
  function twinkle(x, y, r) {
    g.save()
    g.translate(x, y)
    g.scale(r / 25, r / 25)
    const p = new Path2D('M0 -25Q4 -4 21 0Q4 4 0 25Q-4 4 -21 0Q-4 -4 0 -25Z')
    g.fillStyle = '#ffe084'
    g.strokeStyle = '#fff'
    g.lineWidth = 3
    g.fill(p)
    g.stroke(p)
    g.restore()
  }
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.save()
  g.translate(345, 171)
  g.rotate(-0.065)
  g.lineJoin = 'round'
  for (const [line, y, size] of [
    ['我是吃白饭的', -55, 79],
    ['蓝色大肥鱼！', 50, 94],
  ]) {
    g.font = '900 ' + size + 'px ' + typeface
    g.strokeStyle = '#566ab3'
    g.lineWidth = 22
    g.strokeText(line, 0, y + 7)
    g.strokeStyle = '#182855'
    g.lineWidth = 19
    g.strokeText(line, 0, y)
    g.fillStyle = 'white'
    g.fillText(line, 0, y)
  }
  g.restore()
  twinkle(77, 364, 26)
  twinkle(124, 333, 14)
  twinkle(616, 586, 19)
  g.drawImage(cells.cover, 6, 330, 615, 615)
  // The new scene curls out from the right side of the feature panel.
  g.save()
  g.fillStyle = '#ffffffea'
  g.beginPath()
  g.roundRect(118, 916, 478, 104, 35)
  g.fill()
  g.clip()
  g.fillStyle = '#354cae'
  g.font = '800 30px ' + typeface
  g.fillText('V1.0  ·  贴边探头', 309, 969)
  g.drawImage(cells.peek, 481, 891, 154, 154)
  g.restore()

  const images = [
    ['daze', '发呆', '#d9e8ff'],
    ['meeting', '开组会', '#e4e6ff'],
    ['fitness', '健身', '#d8f4ed'],
    ['gaming', '打游戏', '#e6deff'],
    ['laundry', '洗衣服', '#d5f0ff'],
    ['shopping', '购物', '#ffe2d9'],
    ['idle', '打招呼', '#e2eaff'],
    ['walk', '桌边散步', '#d8f2f1'],
    ['deadline', '举牌提醒', '#fff2d5'],
    ['speaking', '说话', '#ffe4ed'],
    ['coding', '写代码', '#d9e8ff'],
    ['focus', '翻书', '#d8f2f1'],
    ['proud', '叉腰', '#e3ddff'],
    ['breakfast', '早餐', '#ffebce'],
    ['lunch', '午餐', '#ffedc9'],
    ['rest', '午休', '#e5e2ff'],
    ['dinner', '晚餐', '#ffe6cb'],
    ['sleep', '夜间睡觉', '#ddd9ff'],
  ]
  images.forEach(([mode, label, accent], i) => {
    const x = 704 + (i % 6) * 197,
      y = 51 + Math.floor(i / 6) * 333
    g.save()
    g.shadowColor = '#4160b11b'
    g.shadowOffsetY = 9
    g.shadowBlur = 25
    g.fillStyle = '#ffffffed'
    g.beginPath()
    g.roundRect(x, y, 182, 310, 30)
    g.fill()
    g.restore()
    disc(x + 91, y + 134, 77, accent)
    cel(mode, x + 91, y + 134, 180)
    if (mode === 'deadline') {
      g.fillStyle = '#fff6e6'
      g.fillRect(x + 34, y + 56, 114, 24)
      g.fillStyle = '#25366f'
      g.font = 'bold 14px monospace'
      g.fillText('3天 04:52:16', x + 91, y + 68)
    }
    g.fillStyle = '#273962'
    g.font = '800 28px ' + typeface
    g.fillText(label, x + 91, y + 256)
  })
  return new Promise((ok, fail) =>
    canvas.toBlob((blob) => (blob ? ok(blob) : fail(Error('无法创建图片'))), 'image/png'),
  )
}
id('poster').onclick = async (e) => {
  const b = e.currentTarget
  b.disabled = true
  b.textContent = '正在生成…'
  try {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(await makePoster())
    link.download = 'Dafeiyu-V1.0.png'
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    b.textContent = '保存动作总览'
  } catch {
    b.textContent = '生成失败，点此重试'
  } finally {
    b.disabled = false
  }
}
