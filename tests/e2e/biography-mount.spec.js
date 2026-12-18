const { test, expect } = require('@playwright/test')

const bio = '.about-details > summary'
const tools = '.tools-details > summary'
const frame = page => page.evaluate(() => new Promise(resolve =>
  requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
))

async function tabTo(page, selector, reverse = false) {
  for (let i = 0; i < 65; i++) {
    await page.keyboard.press(reverse ? 'Shift+Tab' : 'Tab')
    if (await page.evaluate(s => document.activeElement.matches(s), selector)) return
  }
  throw new Error('Tab did not reach ' + selector)
}

for (const mode of ['closed', 'open', 'reopen', 'touch', 'read', 'bio-first', 'tools-first',
  'close-bio', 'close-tools', 'work', 'back', 'other-hash']) {
  test(`preserva a biografia durante a montagem em ${mode}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL,
      viewport: { width: 390, height: 844 }, hasTouch: true,
      locale: mode === 'read' || mode === 'tools-first' ? 'en-US' : 'pt-BR',
      serviceWorkers: 'block'
    })
    let release, held
    const gate = new Promise(resolve => { release = resolve })
    const request = new Promise(resolve => { held = resolve })
    await context.routeWebSocket('**/*', socket => socket.close())
    await context.route('**/*', async route => {
      const url = new URL(route.request().url())
      if (url.origin !== new URL(baseURL).origin || route.request().method() !== 'GET') return route.abort()
      if (/^\/assets\/app\.[^/]+\.js$/.test(url.pathname) || url.pathname === '/src/main.js') {
        held()
        await gate
      }
      return route.continue()
    })
    try {
      const page = await context.newPage()
      const press = key => page.keyboard.press(key)
      await page.goto(mode === 'back' ? '/#about' : '/', { waitUntil: 'commit' })
      await request
      await expect(page.locator(bio)).toHaveCSS('display', 'flex')
      if (mode === 'back') {
        await page.locator('.main-nav a[href="/#projects"]').click({ noWaitAfter: true })
        await page.waitForFunction(() => location.hash === '#projects')
        await page.evaluate(() => new Promise(resolve => {
          addEventListener('hashchange', () => resolve(), { once: true })
          history.back()
        }))
      }
      const toolsFirst = ['tools-first', 'close-tools'].includes(mode)
      if (toolsFirst) {
        await tabTo(page, tools)
        await press('Enter')
      }
      if (mode === 'touch') await page.locator(bio).tap()
      else {
        await tabTo(page, bio, toolsFirst)
        if (mode !== 'closed') await press('Space')
        if (mode === 'reopen') {
          await press('Enter')
          await press('Space')
        }
      }
      if (['bio-first', 'close-bio', 'close-tools'].includes(mode)) {
        await tabTo(page, tools)
        await press('Enter')
      }
      if (mode === 'close-bio') {
        await tabTo(page, bio, true)
        await press('Space')
      }
      if (mode === 'work') await press('Tab')
      if (mode === 'other-hash') {
        await page.locator('.main-nav a[href="/#work"]').click({ noWaitAfter: true })
        await page.waitForFunction(() => location.hash === '#work')
      }
      const focus = mode === 'work' ? '.current-role h3 a'
        : ['bio-first', 'close-tools'].includes(mode) ? tools : bio
      const anchor = page.locator(mode === 'read' ? '.long-bio p:nth-child(3)' : focus)
      const top = () => anchor.evaluate(el => el.getBoundingClientRect().top)
      if (mode === 'read') {
        await page.mouse.wheel(0, Math.round(await top() - 100))
        await expect.poll(top).toBeLessThan(110)
      }
      await frame(page)
      const before = await top()
      const state = () => page.evaluate(() =>
        ['.about-details', '.tools-details'].map(s => document.querySelector(s).open))
      const original = await state()
      expect(original).toEqual([!['closed', 'close-bio'].includes(mode),
        ['bio-first', 'tools-first', 'close-bio'].includes(mode)])
      release()
      await page.waitForLoadState()
      await expect(page.locator('header')).toHaveClass(/is-enhanced/)
      await frame(page)
      expect(await state()).toEqual(original)
      if (mode === 'other-hash') {
        await expect(page.locator('#work')).toBeInViewport()
        await expect(page.locator(bio)).not.toBeFocused()
        return
      }
      expect(Math.abs(await top() - before)).toBeLessThan(2)
      if (mode === 'touch') {
        await expect(page.locator(bio)).not.toBeFocused()
        return
      }
      expect(await page.locator(focus).evaluate(el => el.matches(':focus-visible'))).toBe(true)
      if (mode === 'work') return
      await press(mode === 'closed' ? 'Shift+Tab' : 'Tab')
      const next = mode === 'closed' ? '.hero-socials a:last-child'
        : focus === bio ? '.current-role h3 a' : '.closing-section a'
      await expect(page.locator(next)).toBeFocused()
    } finally {
      release()
      await context.close()
    }
  })
}
