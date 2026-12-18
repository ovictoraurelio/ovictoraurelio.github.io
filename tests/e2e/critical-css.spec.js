const { expect, test } = require('@playwright/test')
const path = require('node:path')

test('SSG mantém título, ações e retrato no lugar quando a folha de estilos chega', async ({ page, baseURL }) => {
  // Keep mounting and locale restoration separate from the CSS transition.
  let intercepted, release
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== new URL(baseURL).origin) return route.abort()
    if (url.pathname === '/') return route.fulfill({ path: path.resolve('dist/index.html') })
    if (url.pathname.startsWith('/assets/') && url.pathname.endsWith('.css')) {
      intercepted.resolve(url.href)
      await release.promise
    } else if (route.request().resourceType() !== 'image') return route.abort()
    return route.fulfill({ path: path.join('dist', url.pathname) })
  })

  const targets = page.locator('#hero-title, .hero-actions a, .hero-portrait img')
  const geometry = () => targets.evaluateAll(elements => elements.map(element => {
    const { x, y, width, height } = element.getBoundingClientRect()
    return [x, y, width, height]
  }))
  const sheetState = ({ target, waitForRules }) => {
    const link = [...document.querySelectorAll('link[rel="stylesheet"]')]
      .find(element => element.href === target)
    if (!link) return false
    const sheet = link.sheet
    const applied = [...document.styleSheets].some(item => item.href === target)
    const active = applied && sheet?.href === target && !sheet.disabled &&
      (!link.media || window.matchMedia(link.media).matches)
    const rules = active ? sheet.cssRules.length : 0
    if (waitForRules && !rules) return false
    return { applied, active, rules }
  }

  for (const width of [320, 390]) {
    intercepted = Promise.withResolvers()
    release = Promise.withResolvers()
    let href, before, inline
    try {
      await page.setViewportSize({ width, height: 844 })
      await page.goto('/', { waitUntil: 'commit' })
      href = await intercepted.promise
      await expect(targets).toHaveCount(4)
      await page.locator('.hero-portrait img').evaluate(image => image.decode())
      const pending = await page.waitForFunction(sheetState, { target: href, waitForRules: false })
      before = await pending.jsonValue()
      expect(before).toEqual({ applied: false, active: false, rules: 0 })
      inline = await geometry()
    } finally {
      release.resolve()
    }
    const loaded = await page.waitForFunction(sheetState, { target: href, waitForRules: true })
    const after = await loaded.jsonValue()
    const styled = await geometry()
    await test.info().attach(`critical-css-${width}.json`, {
      body: JSON.stringify({ width, href, before, inline, after, styled }),
      contentType: 'application/json'
    })
    expect.soft(styled, `${width}px`).toEqual(inline)
  }
})
