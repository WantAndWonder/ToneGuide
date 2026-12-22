import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function png(page: Page, name: string) {
  const next = page.waitForEvent('download')
  await button(page, name).click()
  const download = await next
  const bytes = await readFile(await download.path())
  expect(bytes.toString('ascii', 1, 4)).toBe('PNG')
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
}
async function ready(page: Page) {
  await expect(button(page, 'Export')).toBeEnabled({ timeout: 12000 })
}
async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}
test('12 MP JPG stays local, is downscaled and exports all formats under a subpath', async ({
  page,
  context,
}) => {
  const requests: string[] = []
  context.on('request', (r) => {
    const url = new URL(r.url())
    if (url.protocol === 'blob:' || url.protocol === 'data:') return
    if (
      url.origin !== 'http://127.0.0.1:4173' ||
      !url.pathname.startsWith('/toneguide/') ||
      url.search ||
      r.method() !== 'GET' ||
      r.postData()
    )
      requests.push(r.url())
  })
  await page.goto('./')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.evaluate(async () => {
    const el = document.createElement('canvas')
    el.width = 4000
    el.height = 3000
    const c = el.getContext('2d')!
    const img = new Image()
    img.src = './art/tiger.jpg'
    await img.decode()
    c.drawImage(img, 0, 0, 4000, 3000)
    const blob = await new Promise<Blob>((resolve) =>
      el.toBlob((b) => resolve(b!), 'image/jpeg', 0.92),
    )
    const data = new DataTransfer()
    data.items.add(new File([blob], 'private-12MP-reference.jpg', { type: 'image/jpeg' }))
    document
      .querySelector('main')!
      .dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: data }))
  })
  await ready(page)
  await button(page, 'Original').click()
  await expect(page.getByText(/4000 × 3000/)).toBeVisible()
  await button(page, 'Edit').click()
  await button(page, 'Rotate 90°').click()
  await page.getByLabel('Left', { exact: true }).press('ArrowRight')
  await button(page, 'Vectorize').click()
  await button(page, 'Recommended').click()
  await button(page, 'Gradient map').click()
  await page.getByLabel('Palette', { exact: true }).selectOption('Cool')
  await page.getByText('Band thresholds').click()
  await page.getByLabel('Threshold 1', { exact: true }).press('End')
  await button(page, 'Zoom in').click()
  await button(page, 'Reset view').click()
  await ready(page)
  await button(page, 'Export').click()
  for (const label of ['Save guide PNG', 'Clean bands PNG', 'Printable stencil PNG']) {
    expect(await png(page, label)).toEqual([1521, 2048])
  }
  await button(page, 'Close dialog').click()
  await context.setOffline(true)
  await page.reload()
  await ready(page)
  await expect(page.getByLabel('Palette', { exact: true })).toHaveValue('Cool')
  await fits(page)
  expect(requests).toEqual([])
})
test('phone tools, labels, focus, split, local recovery and deletion', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    baseURL,
  })
  const page = await context.newPage()
  await page.goto('./')
  await fits(page)
  await button(page, 'Try Marble bust').tap()
  await ready(page)
  await fits(page)
  await button(page, 'Expand tools').tap()
  const range = page.getByRole('slider', { name: 'Tonal divisions' })
  await range.press('ArrowRight')
  await expect(range).toHaveValue('7')
  await page.getByLabel('Tone 2 name').fill('Wash')
  await page.getByLabel('Tone 2 percentage').fill('100')
  await expect(page.getByText(/share a percentage/)).toBeVisible()
  await page.getByLabel('Tone 2 percentage').fill('64')
  await button(page, 'Numbers').tap()
  await button(page, 'Lines').tap()
  await ready(page)
  await button(page, 'Focus').tap()
  await button(page, 'Isolate tone 2').tap()
  await ready(page)
  await expect(button(page, 'Focus')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Collapse tools').tap()
  await button(page, 'Split view').tap()
  const slider = page.getByRole('slider', { name: 'Before and after' })
  const { x, y, width, height } = (await slider.boundingBox())!
  const client = await context.newCDPSession(page)
  for (const [type, dx] of [
    ['touchStart', 0],
    ['touchMove', -65],
    ['touchEnd', 0],
  ] as const) {
    await client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: x + width / 2 + dx, y: y + height / 2 }],
    })
  }
  await expect.poll(async () => Number(await slider.getAttribute('aria-valuenow'))).toBeLessThan(45)
  await slider.press('ArrowRight')
  await fits(page)
  await ready(page)
  await button(page, 'Export').tap()
  const [w, h] = await png(page, 'Save guide PNG')
  expect(w).toBeGreaterThan(1000)
  expect(w).toEqual(h)
  await page.reload()
  await ready(page)
  await expect(page.getByLabel('Tone 2 name')).toHaveValue('Wash')
  await expect(page.getByLabel('Tone 2 percentage')).toHaveValue('64')
  await button(page, 'Clear project').tap()
  await button(page, 'Cancel').tap()
  await button(page, 'Clear project').tap()
  await page.getByRole('dialog').getByRole('button', { name: 'Clear project' }).tap()
  await expect(button(page, 'Upload image')).toBeVisible()
  await context.close()
})
test('file upload, settings transfer, unsupported format and project switch', async ({ page }) => {
  await page.goto('./')
  const file = page.locator('input[type=file]').first()
  await file.setInputFiles({ name: 'bad.gif', mimeType: 'image/gif', buffer: Buffer.from('bad') })
  await expect(page.getByText(/Unsupported image/)).toBeVisible()
  await file.setInputFiles('public/art/rose.jpg')
  await ready(page)
  await page.getByLabel('Tone 1 name').fill('Ink')
  const wait = page.waitForEvent('download')
  await button(page, 'Export settings JSON').click()
  const path = await (await wait).path()
  await button(page, 'New project').click()
  await button(page, 'Try Tiger').click()
  await ready(page)
  await page
    .locator('input[type=file]')
    .last()
    .setInputFiles({
      name: 'tone.json',
      mimeType: 'application/json',
      buffer: await readFile(path),
    })
  await expect(page.getByLabel('Tone 1 name')).toHaveValue('Ink')
  await button(page, 'Projects').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^rose.jpg/ })
    .click()
  await ready(page)
  await expect(page.getByText('rose.jpg', { exact: true })).toBeVisible()
})

test('paste, pick a region, verify focus pixels and keyboard comparison', async ({ page }) => {
  await page.goto('./')
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 600
    canvas.height = 500
    const c = canvas.getContext('2d')!
    c.fillStyle = '#0a0a0a'
    c.fillRect(0, 0, 300, 500)
    c.fillStyle = '#fafafa'
    c.fillRect(300, 0, 300, 500)
    const file = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!)))
    const transfer = new DataTransfer()
    transfer.items.add(new File([file], 'halves.png', { type: 'image/png' }))
    window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer }))
  })
  await ready(page)
  const viewport = page.locator('.artboard')
  const rect = (await viewport.boundingBox())!
  await page.mouse.click(rect.x + rect.width * 0.75, rect.y + rect.height * 0.6)
  await expect(button(page, 'Pick tone 6')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Focus').click()
  await ready(page)
  const readPixels = () =>
    page
      .locator('.artboard canvas')
      .first()
      .evaluate((el: HTMLCanvasElement) => {
        const ctx = el.getContext('2d')!
        return [100, 450].map((x) => [...ctx.getImageData(x, 20, 1, 1).data])
      })
  expect(await readPixels()).toEqual([
    [135, 135, 139, 255],
    [255, 108, 19, 255],
  ])
  await button(page, 'Split view').click()
  const divider = page.getByRole('slider', { name: 'Before and after' })
  await divider.press('ArrowRight')
  await expect(divider).toHaveAttribute('aria-valuenow', '52')
  await button(page, 'Export').click()
  const wait = page.waitForEvent('download')
  await button(page, 'Save guide PNG').click()
  const raw = await readFile(await (await wait).path())
  const pixels = await page.evaluate(async (encoded) => {
    const img = new Image()
    img.src = 'data:image/png;base64,' + encoded
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.width
    c.height = img.height
    const ctx = c.getContext('2d')!
    ctx.drawImage(img, 0, 0)
    return [100, 310, 315].map((x) => [...ctx.getImageData(x, 20, 1, 1).data])
  }, raw.toString('base64'))
  expect(pixels).toEqual([
    [10, 10, 10, 255],
    [250, 250, 250, 255],
    [255, 108, 19, 255],
  ])
})

test('tablet and phone landscape, pinch zoom, reset, and repeated resizing', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    viewport: { width: 820, height: 1050 },
    isMobile: true,
    hasTouch: true,
    baseURL,
  })
  const page = await context.newPage()
  await page.goto('./')
  await button(page, 'Try Rose').tap()
  await ready(page)
  await button(page, 'Close tools').tap()
  const client = await context.newCDPSession(page)
  const { x, y, width, height } = (await page.locator('.artboard').boundingBox())!
  for (const [type, delta] of [
    ['touchStart', 45],
    ['touchMove', 95],
    ['touchEnd', 0],
  ] as const) {
    await client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints:
        type === 'touchEnd'
          ? []
          : [-1, 1].map((dir, i) => ({
              id: i + 1,
              x: x + width / 2 + dir * delta,
              y: y + height / 2,
            })),
    })
  }
  await expect(page.locator('.zoom span')).not.toHaveText('100%')
  await button(page, 'Reset view').tap()
  await expect(page.locator('.zoom span')).toHaveText('100%')
  await button(page, 'Tools').tap()
  for (const [width, height] of [
    [844, 390],
    [667, 375],
    [375, 667],
    [320, 568],
    [768, 1024],
  ]) {
    await page.setViewportSize({ width, height })
    await ready(page)
    await fits(page)
    expect(await page.locator('.viewport').evaluate((el) => el.clientHeight)).toBeGreaterThan(100)
    expect(
      await page.locator('.panel-scroll').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true)
  }
  await context.close()
})
test('preview palette carries into custom colours, project restore and three vector downloads', async ({
  page,
}) => {
  await page.goto('./')
  await page.getByLabel('Preview palette').selectOption('Warm')
  await expect(page.locator('.demo image').last()).toHaveAttribute(
    'href',
    './previews/guide-warm.webp',
  )
  await button(page, 'Try Marble bust').click()
  await ready(page)
  await expect(page.getByLabel('Palette', { exact: true })).toHaveValue('Warm')
  await page.getByText('Custom colours', { exact: true }).click()
  await page.getByLabel('Tone 2 colour').fill('#27c152')
  await expect(page.getByLabel('Palette', { exact: true })).toHaveValue('Custom')
  await ready(page)
  await page.reload()
  await ready(page)
  await expect(page.getByLabel('Tone 2 colour')).toHaveValue('#27c152')
  await button(page, 'Split view').click()
  await button(page, 'Export').click()
  await button(page, 'SVG').click()
  for (const [label, kind] of [
    ['Save guide SVG', 'guide'],
    ['Clean bands SVG', 'bands'],
    ['Printable stencil SVG', 'stencil'],
  ]) {
    const next = page.waitForEvent('download')
    await button(page, label).click()
    const file = await next
    expect(file.suggestedFilename()).toBe('Marble-bust-' + kind + '.svg')
    const contents = await readFile(await file.path(), 'utf8')
    expect(contents).toContain('<svg xmlns=')
    expect(contents).not.toMatch(/<image|data:image/)
    expect(contents.includes('<text')).toBe(kind === 'guide')
    expect(contents.includes('id="contours"')).toBe(kind === 'stencil')
    expect(contents.includes('fill="#27c152"')).toBe(kind !== 'stencil')
    expect(
      await page.evaluate((svg) => {
        const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
        return !doc.querySelector('parsererror') && !!doc.querySelector('path[d^="M"]')
      }, contents),
    ).toBe(true)
  }
  await button(page, 'Close dialog').click()
  await page.getByRole('slider', { name: 'Tonal divisions' }).press('ArrowRight')
  await expect(page.getByLabel('Palette', { exact: true })).toHaveValue('Warm')
})
test('paint sampler reads the underlying photo and tracks mirrored coordinates', async ({
  page,
}) => {
  await page.goto('./')
  const img = await page.evaluate(() => {
    const el = document.createElement('canvas')
    el.width = 200
    el.height = 100
    const ctx = el.getContext('2d')!
    ctx.fillStyle = '#ff0000'
    ctx.fillRect(0, 0, 100, 100)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(100, 0, 100, 100)
    return el.toDataURL().split(',')[1]
  })
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name: 'paint.png', mimeType: 'image/png', buffer: Buffer.from(img, 'base64') })
  await ready(page)
  await button(page, 'Paint').click()
  await button(page, 'Photo').click()
  await ready(page)
  await page.getByLabel('Transfer grid').selectOption('4')
  await expect(page.locator('.artboard svg path').first()).toHaveAttribute(
    'd',
    'M50 0V100M0 50H200M100 0V100M150 0V100',
  )
  const box = (await page.locator('.artboard').boundingBox())!
  const tap = () => page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.45)
  await tap()
  await expect(page.locator('.sampler')).toContainText('#FF0000')
  await expect(page.locator('.sampler')).toContainText('2.1/10')
  await button(page, 'Mirror').click()
  await button(page, 'Focus').click()
  await ready(page)
  await page.waitForTimeout(350)
  await tap()
  await expect(page.locator('.sampler')).toContainText('#FFFFFF')
  await expect(page.locator('.sampler')).toContainText('10.0/10')
  await button(page, 'Guide').click()
  await button(page, 'Exit paint').click()
  await ready(page)
  await expect(page.locator('.artboard svg')).toHaveCount(0)
  await expect(page.getByLabel('Palette', { exact: true })).toBeVisible()
})
