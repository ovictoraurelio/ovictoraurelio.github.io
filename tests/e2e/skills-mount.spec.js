const { test, expect } = require('@playwright/test')

const origin = new URL(process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173').origin
const selector = '.tools-details > summary'
const frame = (page) => page.evaluate(() => new Promise((resolve) =>
  requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
))

for (const mode of ['closed', 'open', 'close', 'touch', 'read', 'back', 'other', 'hash']) {
  test(`continua a leitura do repertório após a montagem: ${mode}`, async ({ browser }) => {
    const desktop = mode === 'open' || mode === 'close'
    const context = await browser.newContext({
      viewport: desktop ? { width: 1440, height: 900 } : { width: 390, height: 844 },
      locale: desktop ? 'en-US' : 'pt-BR',
      hasTouch: !desktop,
      serviceWorkers: 'block'
    })
    if (desktop) await context.addCookies([{ name: 'cookiesAccepted', value: 'true', url: origin }])
    await context.routeWebSocket('**/*', (socket) => socket.close())
    let release, held
    const gate = new Promise((resolve) => { release = resolve })
    const requested = new Promise((resolve) => { held = resolve })
    await context.route('**/*', async (route) => {
      const url = new URL(route.request().url())
      if (url.origin !== origin || route.request().method() !== 'GET') return route.abort()
      if (/^\/assets\/app\.[^/]+\.js$/.test(url.pathname) || url.pathname === '/src/main.js') {
        held()
        await gate
      }
      return route.continue()
    })
    try {
      const page = await context.newPage()
      const summary = page.locator(selector)
      const top = () => summary.evaluate((el) => el.getBoundingClientRect().top)
      await page.goto(origin + (mode === 'back' ? '/#project-cep' : '/'), { waitUntil: 'commit' })
      await requested
      await expect(summary).toHaveCSS('display', 'flex')
      await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
      if (mode === 'back') {
        await page.locator('.main-nav a[href="/#projects"]').click({ noWaitAfter: true })
        await page.waitForFunction(() => location.hash === '#projects')
        await page.evaluate(() => new Promise((resolve) => {
          addEventListener('hashchange', () => resolve(), { once: true })
          history.back()
        }))
        await frame(page)
      }
      if (mode === 'touch') await summary.tap()
      else {
        for (let i = 0; i < 60; i++) {
          await page.keyboard.press('Tab')
          if (await summary.evaluate((el) => el === document.activeElement)) break
        }
        await expect(summary).toBeFocused()
        if (!['closed', 'back'].includes(mode)) await page.keyboard.press('Enter')
        if (mode === 'close') await page.keyboard.press('Space')
      }
      const open = !['closed', 'back', 'close'].includes(mode)
      const details = page.locator('.tools-details')
      await expect(details).toHaveJSProperty('open', open)
      if (mode === 'read') {
        await page.mouse.wheel(0, 520)
        await expect.poll(top).toBeLessThan(0)
      }
      if (mode === 'other') await page.keyboard.press('Tab')
      if (mode === 'hash') {
        await page.locator('.main-nav a[href="/#about"]').click({ noWaitAfter: true })
        await page.waitForFunction(() => location.hash === '#about')
      }
      await frame(page)
      const before = await top()
      const url = page.url()
      release()
      await page.waitForLoadState()
      await expect(page.locator('header')).toHaveClass(/is-enhanced/)
      await frame(page)
      expect(page.url()).toBe(url)
      await expect(page.locator('html')).toHaveAttribute('lang', desktop ? 'en' : 'pt-BR')
      expect(await details.evaluate((el) => el.open)).toBe(open)
      if (mode === 'hash') {
        await expect(page.locator('#about')).toBeInViewport()
        await expect(summary).not.toBeFocused()
        return
      }
      const next = page.locator('.closing-section a')
      if (mode === 'other') {
        await expect(next).toBeFocused()
        return
      }
      expect(Math.abs(await top() - before)).toBeLessThan(2)
      if (mode === 'touch') {
        await expect(summary).not.toBeFocused()
        return
      }
      expect(await summary.evaluate((el) => el.matches(':focus-visible'))).toBe(true)
      await page.keyboard.press(desktop ? 'Shift+Tab' : 'Tab')
      await expect(desktop ? page.locator('.projects-more button') : next).toBeFocused()
    } finally {
      release()
      await context.close()
    }
  })
}
