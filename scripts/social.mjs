// Render the actual ToneGuide UI with a compact crop for sharing. The clean
// browser context never opens a saved user project.
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({
  server: { host: '127.0.0.1', port: 0, open: false },
  logLevel: 'error',
})
await server.listen()
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL })
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    reducedMotion: 'reduce',
  })
  await page.goto(server.resolvedUrls.local[0], { waitUntil: 'networkidle' })
  await page.addStyleTag({
    content: `
    .samples, .privacy, .upload-actions, .dropzone, nav{display:none}
    .start header{position:absolute;top:88px;left:64px;width:auto}
    .brand{font-size:32px;gap:12px}
    .brand img{width:46px;height:46px}
    .start .landing{padding:0;max-width:none;width:100%}
    .hero{grid-template-columns: 50% 50%;gap:0}
    .hero .demo{border-radius:0;aspect-ratio:auto;height:630px}
    .hero .introduction{padding:78px 0 0 64px}
    .hero h1{font-size:61px}
    .summary{font-size:24px;max-width:460px;margin:40px 0 0;line-height:1.45}
    .stamp{display:none}
    .callout{font-size:17px}
    .divider span{width:48px;height:48px}
  `,
  })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: 'public/toneguide-preview.jpg', quality: 94 })
} finally {
  await browser.close()
  await server.close()
}
