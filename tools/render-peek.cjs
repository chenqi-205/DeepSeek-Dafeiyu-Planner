// Optional animation export. Reuses complete hand-drawn poses at their source resolution.
// The right of the 202-DIP stage is the occluder. Nothing is cut out of a character:
// the same whole body leans into the frame. Mirror the stage at runtime for the other side.
const sharp = require('sharp')
const { mkdirSync } = require('node:fs')
const { join } = require('node:path')
const assets = join(__dirname, '..', 'assets')
const exposure = [196, 195, 194, 193, 193, 194, 196, 197, 197, 196, 196, 196]
const lean = [-53, -53, -52, -51, -51, -52, -53, -54, -55, -55, -54, -53]
const dip = [95, 94, 93, 93, 94, 95, 96, 97, 97, 96, 96, 95]

async function render() {
  sharp.cache(false)
  for (const kind of ['uhd', 'frames']) mkdirSync(join(assets, kind, 'peek'), { recursive: true })
  for (let i = 0; i < 12; ++i) {
    const file = String(i + 1).padStart(2, '0') + '.webp'
    // The source cels contain a drawn blink and distinct fin, hair and cheek poses.
    const src = await sharp(join(assets, 'uhd', 'daze', file))
      .png({ compressionLevel: 1 })
      .toBuffer()
    const stage =
      Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="3840" height="3840" viewBox="0 0 202 202">
      <g transform="translate(${exposure[i]} ${dip[i]}) rotate(${lean[i]})">
        <image x="-100" y="-92" width="212" height="212" xlink:href="data:image/png;base64,${src.toString('base64')}"/>
      </g></svg>`)
    const { data, info } = await sharp(stage, { unlimited: true })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const cel = () => sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    await cel()
      .webp({ quality: 96, alphaQuality: 100, effort: 5 })
      .toFile(join(assets, 'uhd', 'peek', file))
    await cel()
      .resize(724, 724)
      .webp({ quality: 95, alphaQuality: 100, effort: 5 })
      .toFile(join(assets, 'frames', 'peek', file))
    if (i === 2)
      await cel()
        .extract({ left: 1950, top: 30, width: 1890, height: 3640 })
        .resize(360, 360, {
          fit: 'contain',
          background: '#00000000',
        })
        .webp({ quality: 94 })
        .toFile(join(assets, 'stills', 'peek.webp'))
    console.log('peek', file)
  }
}
render().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
