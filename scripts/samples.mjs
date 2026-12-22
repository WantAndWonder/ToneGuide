// Prepare lightweight previews of the built-in canvas artwork for first paint.
// Run with npm run samples after changing the bundled monochrome source textures.
import { chromium } from 'playwright'
import { palettes } from '../src/lib/settings.ts'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL })
try {
  const page = await browser.newPage()
  await mkdir('public/previews', { recursive: true })
  for (const [name, source, width, preset] of [
    ['original', 'muse', 960],
    ...Object.keys(palettes).map((k) => [
      k === 'Blue' ? 'guide' : 'guide-' + k.toLowerCase().replace(' ', '-'),
      'muse',
      960,
      k,
    ]),
    ['muse', 'muse', 640],
    ['rose', 'rose', 640],
    ['tiger', 'tiger', 640],
  ]) {
    const data = (await readFile('public/art/' + source + '.jpg')).toString('base64')
    const output = await page.evaluate(
      async ({ name, data, width, palette }) => {
        const img = new Image()
        img.src = 'data:image/jpeg;base64,' + data
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = width
        const ctx = canvas.getContext('2d')
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(img, 0, 0, width, width)
        if (name.startsWith('guide')) {
          const frame = ctx.getImageData(0, 0, width, width)
          const rgb = palette.map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)))
          for (let i = 0; i < frame.data.length; i += 4) {
            const n = frame.data[i]
            const color =
              n < 5
                ? [8, 13, 20]
                : rgb[n < 29 ? 0 : n < 56 ? 1 : n < 87 ? 2 : n < 128 ? 3 : n < 186 ? 4 : 5]
            frame.data.set(color, i)
          }
          ctx.putImageData(frame, 0, 0)
        }
        return canvas.toDataURL('image/webp', width === 640 ? 0.78 : 0.9).split(',')[1]
      },
      { name, data, width, palette: palettes[preset ?? 'Blue'] },
    )
    await writeFile('public/previews/' + name + '.webp', Buffer.from(output, 'base64'))
  }
} finally {
  await browser.close()
}
