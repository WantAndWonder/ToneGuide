// Optional timing check against a local preview, with browser input, CSS transitions
// and requestAnimationFrame intervals in the same renderer.
import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL })
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: width > 600 ? 900 : 844 } })
    await page.goto(process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/', {
      waitUntil: 'networkidle',
    })
    await page.evaluate(() => document.fonts.ready)
    async function measure(name, task) {
      const monitor = await page.evaluateHandle(() => {
        let id, previous
        const intervals = []
        function sample(t) {
          if (previous) intervals.push(t - previous)
          previous = t
          id = requestAnimationFrame(sample)
        }
        id = requestAnimationFrame(sample)
        return () => {
          cancelAnimationFrame(id)
          return intervals
        }
      })
      await task()
      const frames = await monitor.evaluate((stop) => stop())
      await monitor.dispose()
      const fps = (1000 * frames.length) / frames.reduce((sum, n) => sum + n, 0)
      console.log({
        width,
        name,
        frames: frames.length,
        averageFPS: +fps.toFixed(1),
        slowestMs: +Math.max(...frames).toFixed(1),
        overBudget: frames.filter((n) => n > 1000 / 24).length,
      })
    }
    const sample = page.locator('.sample').first()
    await measure('thumbnail hover', async () => {
      for (let i = 0; i < 2; i++) {
        await sample.hover()
        await page.waitForTimeout(270)
        await page.mouse.move(2, 2)
        await page.waitForTimeout(270)
      }
    })
    await sample.click()
    await page.getByRole('button', { name: 'Split view' }).click()
    await page.waitForFunction(() => !document.querySelector('nav .primary')?.disabled)
    const slider = page.getByRole('slider', { name: 'Before and after' })
    const r = await slider.boundingBox()
    const x = r.x + r.width / 2,
      y = r.y + r.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await measure('split drag', async () => {
      for (let i = 1; i <= 60; i++)
        await page.mouse.move(x + Math.sin((i / 60) * Math.PI * 2) * Math.min(width * 0.3, 200), y)
    })
    await page.mouse.up()
    await page.close()
  }
} finally {
  await browser.close()
}
