const { expect, test } = require('@playwright/test')
const path = require('node:path')

test('SSG mantém título, ações e retrato no lugar quando a folha de estilos chega', async ({ page, baseURL }) => {
  // Keep mounting and locale restoration separate from the CSS transition.
  let stylesheet
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== new URL(baseURL).origin) return route.abort()
    if (url.pathname === '/') return route.fulfill({ path: path.resolve('dist/index.html') })
    if (url.pathname.endsWith('.css')) await stylesheet
    else if (route.request().resourceType() !== 'image') return route.abort()
    return route.fulfill({ path: path.join('dist', url.pathname) })
  })

  const targets = page.locator('#hero-title, .hero-actions a, .hero-portrait img')
  const geometry = () => targets.evaluateAll(elements => elements.map(element => {
    const { x, y, width, height } = element.getBoundingClientRect()
    return [x, y, width, height]
  }))
  for (const width of [320, 390]) {
    let release
    stylesheet = new Promise(resolve => { release = resolve })
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/', { waitUntil: 'commit' })
    await expect(targets).toHaveCount(4)
    await page.locator('.hero-portrait img').evaluate(image => image.decode())
    const inline = await geometry()
    release()
    await page.waitForFunction(() => [...document.styleSheets].some(sheet => sheet.href))
    expect.soft(await geometry(), `${width}px`).toEqual(inline)
  }
})
