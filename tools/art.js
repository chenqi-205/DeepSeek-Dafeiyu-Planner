// Twelve intact poses in a clipped 4x3 grid. No limb masks, interpolation or cross-fading.
export const role = {
  meeting: '开组会',
  fitness: '健身',
  gaming: '打游戏',
  laundry: '洗衣服',
  shopping: '购物',
  daze: '发呆',
  idle: '挥手打招呼',
  walk: '沿桌面散步',
  peek: '贴边探头',
  deadline: '举牌倒计时',
  speaking: '说话',
  coding: '敲键盘',
  focus: '翻书',
  proud: '叉腰等待加饭',
  breakfast: '吃吐司',
  lunch: '吃白饭',
  rest: '午睡',
  dinner: '吃面',
  sleep: '夜间睡觉',
}
export const cycles = {
  meeting: 1.85,
  fitness: 1.56,
  gaming: 1.3,
  laundry: 2.12,
  shopping: 1.32,
  daze: 3.6,
  idle: 1.52,
  walk: 1.02,
  peek: 2.16,
  deadline: 1.82,
  speaking: 1.15,
  coding: 1.16,
  focus: 2.24,
  proud: 2.12,
  breakfast: 1.84,
  lunch: 2.06,
  rest: 3.04,
  dinner: 2.06,
  sleep: 3.45,
}
const motion = (attr, values, keys, dur, discrete = false, begin = 0) =>
  `<animate attributeName="${attr}" values="${values}" keyTimes="${keys}" dur="${dur}s" begin="${begin}s" calcMode="${discrete ? 'discrete' : 'linear'}" repeatCount="indefinite"/>`
const move = (points, dur, begin = 0) =>
  `<animateTransform attributeName="transform" type="translate" values="${points}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>`
const discrete = (seq, keys, dur) => motion('opacity', seq, keys, dur, true)
const shine = (x, y, r, delay = 0, color = '#ffca54') => `<g transform="translate(${x} ${y})"><g opacity="0">
${motion('opacity', '0;1;1;0;0', '0;.22;.33;.55;1', 2.25, false, delay)}
<animateTransform attributeName="transform" type="scale" values="0.45;1;0.72;0.43;0.45" dur="2.25s" begin="${delay}s" repeatCount="indefinite"/>
<path d="M0 -25Q2 -2 20 0Q2 3 0 25Q-2 3 -20 0Q-2 -3 0 -25Z" transform="scale(${r / 25})" fill="${color}" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></g></g>`
const steam = (x, y) =>
  [0, 0.68]
    .map(
      (delay, i) =>
        `<g transform="translate(${x + i * 28} ${y})"><g opacity="0">${move('0 5;4 -21;-1 -48', 1.65, delay)}${motion('opacity', '0;.85;0', '0;.46;1', 1.65, false, delay)}<path d="M-4 1Q8 -11 0 -20T1 -42" fill="none" stroke="white" stroke-width="7" stroke-linecap="round" /></g></g>`,
    )
    .join('')
const bubble = (x, y, r, delay) =>
  `<g transform="translate(${x} ${y})"><g opacity="0">${move('0 0;13 -44;-4 -92;5 -140', 3.6, delay)}${motion('opacity', '0;1;.7;0', '0;.25;.73;1', 3.6, false, delay)}<circle r="${r}" stroke="#96b9ff" stroke-width="3" fill="#b7d4ff" fill-opacity=".45"/><circle cx="${-r * 0.27}" cy="${-r * 0.4}" r="${r * 0.22}" fill="white"/></g></g>`
const sleep = () =>
  [0, 1.15, 2.3]
    .map(
      (t, i) =>
        `<g transform="translate(728 222)"><g opacity="0">${motion('opacity', '0;1;1;0', '0;.23;.69;1', 3.45, false, t)}${move('0 0;18 -63;76 -112;92 -172', 3.45, t)}<path d="M-15 -14H15L-15 14H15" transform="rotate(${i % 2 ? 12 : -9})" stroke="#7584d3" stroke-width="10" stroke-linejoin="round" stroke-linecap="round" fill="none"/></g></g>`,
    )
    .join('')

export function draw(mode, url, prefix = 'pet', deferred = false) {
  if (!Object.hasOwn(role, mode)) throw Error('Unknown scene')
  const id = prefix + '-' + mode,
    dur = cycles[mode],
    walk = mode === 'walk'
  const time = Array.from({ length: 13 }, (_, i) => Number((i / 12).toFixed(7))).join(';')
  const cell = Array.from({ length: 13 }, (_, i) => {
    const n = i % 12
    return -1000 * (n % 4) + ' ' + -1000 * Math.floor(n / 4)
  }).join(';')
  const images = Array.from({ length: 12 }, (_, i) => {
    const num = String(i + 1).padStart(2, '0')
    const attr = deferred ? 'data-source' : 'href'
    return '<image ' + attr + '="' + url(mode, num) + '" x="' + (i % 4) * 1000 +
      '" y="' + Math.floor(i / 4) * 1000 + '" width="1000" height="1000" preserveAspectRatio="none"/>'
  }).join('')
  const effects =
    {
      laundry: bubble(155, 680, 30, 0.6) + bubble(755, 616, 16, 1.5),
      fitness: shine(126, 273, 23, 0.68),
      gaming: shine(804, 170, 17, 0.42),
      shopping: shine(129, 179, 22, 0.4),
      daze: bubble(800, 315, 24, 0.15) + bubble(836, 276, 16, 0.88),
      idle: shine(98, 185, 27) + bubble(882, 244, 21, 0.4),
      coding: shine(825, 144, 17),
      speaking: shine(875, 225, 23, 0.4),
      focus: shine(129, 201, 20, 0.7),
      proud: bubble(837, 260, 21, 0.9),
      breakfast: shine(118, 245, 22),
      lunch: shine(112, 152, 21) + shine(158, 94, 14, 0.35),
      dinner: steam(470, 552),
      sleep: sleep() + shine(157, 194, 17, 0.52),
      rest: sleep(),
    }[mode] || ''
  const label =
    mode === 'deadline'
      ? '<g class="plate"><rect x="143" y="44" rx="42" width="714" height="182" stroke="#2d3359" stroke-width="14" fill="#fff6e6"/><text data-time="" text-anchor="middle" x="500" y="168" font-family="ui-monospace,Menlo,Consolas,monospace" font-size="108" font-weight="800" fill="#25366f">05:00</text></g>'
      : ''
  const fit = mode === 'peek' ? 'translate(0 0)' : walk ? 'translate(0 42)' : 'translate(30 32) scale(.94)'
  // Only the walking sequence has a faint semitransparent matte on dark desktops.
  const matte = walk
    ? '<filter id="' +
      id +
      '-alpha" filterUnits="userSpaceOnUse" x="0" y="0" width="1000" height="1000" color-interpolation-filters="sRGB"><feComponentTransfer><feFuncA type="linear" slope="1.86" intercept="-.86"/></feComponentTransfer></filter>'
    : ''
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="3840" height="2160" viewBox="0 0 1000 1000" role="img" data-frames="12" data-cycle="' +
    dur +
    '" aria-label="大肥鱼 · ' +
    role[mode] +
    '">' +
    '<defs><clipPath id="' +
    id +
    '-cell"><rect width="1000" height="1000"/></clipPath>' +
    matte +
    '</defs>' +
    (walk || mode === 'peek' ? '' : '<ellipse cx="500" cy="933" rx="290" ry="18" fill="#485598" opacity=".09"/>') +
    '<g transform="' +
    fit +
    '">' +
    (walk ? '<g filter="url(#' + id + '-alpha)">' : '') +
    '<g clip-path="url(#' +
    id +
    '-cell)"><g data-grid="">' +
    images +
    '<animateTransform attributeName="transform" type="translate" values="' +
    cell +
    '" keyTimes="' +
    time +
    '" calcMode="discrete" dur="' +
    dur +
    's" repeatCount="indefinite"/>' +
    '</g></g>' +
    (walk ? '</g>' : '') +
    label +
    effects +
    '</g></svg>'
  )
}
