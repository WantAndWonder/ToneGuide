import { expect, test, type Page } from '@playwright/test'

const sizes = [
  [320, 568],
  [360, 740],
  [390, 844],
  [430, 932],
  [600, 960],
  [667, 375],
  [768, 1024],
  [844, 390],
  [1024, 768],
  [1440, 900],
]
async function checkWidths(page: Page) {
  const issues = await page.evaluate(() => {
    const nodes = document.querySelectorAll<HTMLElement>(
      'body,.app,header,.landing,.workspace,.panel,.panel-scroll,.chips,.canvas-bar,.paint-tools,.sampler,.colour-grid,.project-name small,.tone-row,.range,.segmented,.modal-content,dialog,.exports,.project,button',
    )
    const problems: string[] = []
    for (const el of nodes) {
      if (!el.offsetWidth || !el.offsetHeight) continue
      if (el.scrollWidth > el.clientWidth + 1)
        problems.push(
          [
            el.tagName,
            el.className,
            el.scrollWidth,
            el.clientWidth,
            el.innerText.slice(0, 24),
          ].join(' '),
        )
      if (el.matches('button') && getComputedStyle(el).whiteSpace !== 'nowrap')
        problems.push(el.innerText + ' wraps')
    }
    return problems
  })
  expect.soft(issues, JSON.stringify(page.viewportSize())).toEqual([])
}
test('fixed media dimensions, metadata and visible focus with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  const social = await page.locator('meta[property="og:image"]').getAttribute('content')
  expect(social).toBeTruthy()
  expect(await page.locator('meta[name="twitter:image"]').getAttribute('content')).toEqual(social)
  expect(
    await page.evaluate(async () => {
      const img = new Image()
      img.src = './toneguide-preview.jpg'
      await img.decode()
      return [img.width, img.height]
    }),
  ).toEqual([1200, 630])
  await page.keyboard.press('Tab')
  for (let i = 0; i < 9; i++) {
    const ring = await page.evaluate(() => {
      const focused = document.activeElement!
      const style = getComputedStyle(focused)
      return (
        focused === document.body ||
        (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2)
      )
    })
    expect(ring).toBe(true)
    await page.keyboard.press('Tab')
  }
  await expect(page.locator('.sample img').first()).toHaveCSS('transition-duration', '0s')
  await page.locator('.demo .divider').focus()
  await page.keyboard.press('End')
  await expect(page.locator('.callout.hair')).toHaveCSS('opacity', '0')
  await expect(page.locator('.demo .divider')).toHaveCSS('outline-style', 'solid')
})
test('single-line buttons, no sideways scroll, crowded palettes and dialogs', async ({ page }) => {
  await page.goto('./')
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await checkWidths(page)
  }
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('Try Tiger')
  await expect(page.getByRole('button', { name: 'Export', exact: true })).toBeEnabled()
  await page.getByRole('slider', { name: 'Tonal divisions' }).press('End')
  await page.getByLabel('Tone 2 name').fill('WWWWWWWWWWWWWWWWWWWW')
  await page.getByText('Band thresholds', { exact: true }).click()
  await page.getByText('Custom colours', { exact: true }).click()
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await expect(page.getByRole('button', { name: 'Export', exact: true })).toBeEnabled()
    await checkWidths(page)
  }
  await page.setViewportSize({ width: 320, height: 568 })
  await click('Export')
  await checkWidths(page)
  await click('Close dialog')
  await click('Projects')
  await checkWidths(page)
  await click('Close dialog')
  await click('Clear project')
  await checkWidths(page)
  await expect(page.locator('dialog')).toContainText('can’t undo')
  await click('Cancel')
})

test('paste button imports a local clipboard image and reports denied access in words', async ({
  page,
}) => {
  await page.goto('./')
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        read: async () => {
          throw new Error('denied')
        },
      },
    })
  })
  const paste = page.getByRole('button', { name: 'Paste image from clipboard' })
  await paste.click()
  await expect(page.getByRole('status')).toContainText('Clipboard access is unavailable')
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        read: async () => {
          const image = await (await fetch('./art/muse.jpg')).blob()
          return [{ types: ['image/jpeg'], getType: async () => image }]
        },
      },
    })
  })
  await paste.click()
  await expect(page.getByRole('button', { name: 'Export', exact: true })).toBeEnabled()
  await expect(page.getByLabel('Palette', { exact: true })).toHaveValue('Blue')
})

test('optional motion is retired on an over-budget animation frame', async ({ page }) => {
  await page.goto('./')
  await page.evaluate(() => {
    // Two timestamps emulate a frame over the 1000 / 24 ms budget.
    let time = 100
    const raf = window.requestAnimationFrame
    window.requestAnimationFrame = (handler) =>
      raf(() => {
        time += 50
        handler(time)
      })
    const sample = document.querySelector('.sample img')!
    sample.animate([{ opacity: 1 }, { opacity: 0.9 }], { duration: 1000 })
    sample.dispatchEvent(new Event('animationstart', { bubbles: true }))
  })
  await expect(page.locator('html')).toHaveClass(/low-motion/)
  await expect(page.locator('.sample img').first()).toHaveCSS('transition-duration', '0s')
})
test('paint tools fit from narrow phones to large screens', async ({ page }) => {
  await page.goto('./')
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('Try Rose')
  await click('Paint')
  await page.getByLabel('Transfer grid').selectOption('12')
  for (const [width, height] of [
    ...sizes,
    [366, 720],
    [380, 780],
    [541, 320],
    [812, 375],
    [960, 750],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(page.getByRole('button', { name: 'Export', exact: true })).toBeEnabled()
    await checkWidths(page)
    const rect = await page.locator('.viewport').boundingBox()
    expect.soft(rect!.height).toBeGreaterThan(90)
  }
})
