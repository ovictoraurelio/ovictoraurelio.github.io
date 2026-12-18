const { test, expect } = require('@playwright/test')

const origin = new URL(process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173').origin
const selector = '.tools-details > summary'
const frame = (page) => page.evaluate(() => new Promise((resolve) =>
  requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
))

const searches = {
  empty: ['/?projectSearch=', '/', ''],
  repeated: ['/?projectSearch=CEP&projectSearch=outro#project-cep', '/?projectSearch=CEP#project-cep', 'CEP'],
  spaces: ['/home?x=a%20b&projectSearch=Energia%20Consumida&x=2', '/home?x=a+b&projectSearch=Energia+Consumida&x=2', 'Energia Consumida'],
  incompatible: ['/?x=1&projectSearch=MATLAB&projectSearch=CEP&x=2#project-cep', '/?x=1&projectSearch=MATLAB&x=2#project-cep', 'MATLAB'],
  canonical: ['/?projectSearch=CEP#project-cep', '/?projectSearch=CEP#project-cep', 'CEP']
}
const modifiers = ['Shift', 'Control', 'Alt', 'Meta']

for (const mode of ['closed', 'open', 'close', 'touch', 'read', 'back', 'other', 'hash', 'wheel', 'lateTab',
  ...Object.keys(searches), ...modifiers, 'changedUrl', 'unsupported']) {
  test(`continua a leitura do repertório após a montagem: ${mode}`, async ({ browser }) => {
    const search = searches[mode]
    const freeze = modifiers.includes(mode) || mode === 'changedUrl' || mode === 'wheel'
    const desktop = mode === 'open' || mode === 'close'
    const context = await browser.newContext({
      viewport: desktop ? { width: 1440, height: 900 } : { width: 390, height: 844 },
      locale: desktop ? 'en-US' : 'pt-BR',
      hasTouch: !desktop,
      serviceWorkers: 'block'
    })
    if (desktop) await context.addCookies([{ name: 'cookiesAccepted', value: 'true', url: origin }])
    await context.routeWebSocket('**/*', (socket) => socket.close())
    const traversal = ['back', 'wheel', 'lateTab'].includes(mode)
    let release, held, finish
    const slow = new Promise((resolve) => { finish = resolve })
    const gate = new Promise((resolve) => { release = resolve })
    const requested = new Promise((resolve) => { held = resolve })
    await context.route('**/*', async (route) => {
      const url = new URL(route.request().url())
      if (url.origin !== origin || route.request().method() !== 'GET') return route.abort()
      if (url.pathname === '/slow.png') {
        await slow
        return route.abort()
      }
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
      const path = search?.[0] || (traversal ? '/#project-cep' : '/')
      await page.goto(origin + path, { waitUntil: 'commit' })
      await requested
      await expect(summary).toHaveCSS('display', 'flex')
      await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
      if (traversal) {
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
      const url = search ? origin + search[1] : page.url()
      const length = await page.evaluate(() => history.length)
      if (mode === 'unsupported') {
        await page.evaluate(() => {
          const matches = Element.prototype.matches
          Element.prototype.matches = function (selector) {
            if (selector === ':focus-visible') throw new DOMException('Unsupported', 'SyntaxError')
            return matches.call(this, selector)
          }
        })
      }
      if (freeze) {
        await page.evaluate(() => {
          const raf = window.requestAnimationFrame
          const frames = []
          window.requestAnimationFrame = (cb) => frames.push(cb)
          window.resumeFrames = () => {
            window.requestAnimationFrame = raf
            frames.forEach((cb) => raf(cb))
          }
        })
      }
      if (mode === 'lateTab') {
        await page.evaluate(() => {
          const img = document.createElement('img')
          img.src = '/slow.png'
          document.body.appendChild(img)
        })
      }
      release()
      if (modifiers.includes(mode) || mode === 'changedUrl') {
        await page.waitForLoadState()
        if (mode === 'changedUrl') {
          await page.evaluate(() => history.replaceState(history.state, '', '/?x=2'))
          await page.evaluate(() => window.resumeFrames())
          await frame(page)
          expect(page.url()).toBe(origin + '/?x=2')
          await expect(summary).not.toBeFocused()
          return
        }
        await page.keyboard.press(mode)
        await page.evaluate(() => window.resumeFrames())
      }
      if (mode === 'wheel') {
        await page.waitForLoadState()
        const y = await page.evaluate(() => scrollY)
        await page.mouse.wheel(0, 380)
        await page.waitForFunction((start) => scrollY > start, y, { polling: 20 })
        const choice = await page.evaluate(() => scrollY)
        await page.evaluate(() => window.resumeFrames())
        await frame(page)
        expect(await page.evaluate(() => scrollY)).toBe(choice)
        await expect(summary).not.toBeFocused()
        return
      }
      if (mode === 'lateTab') {
        await page.waitForSelector('header.is-enhanced', { state: 'attached' })
        await expect(summary).toBeFocused()
        await page.keyboard.press('Tab')
        await expect(page.locator('.closing-section a')).toBeFocused()
        finish()
      }
      await page.waitForLoadState()
      await expect(page.locator('header')).toHaveClass(/is-enhanced/)
      await frame(page)
      expect(page.url()).toBe(url)
      if (search) {
        const state = await page.evaluate(() => ({ length: history.length, current: history.state.current }))
        expect(state).toEqual({ length, current: path })
        await expect(page.locator('#project-search')).toHaveValue(search[2])
      }
      await expect(page.locator('html')).toHaveAttribute('lang', desktop ? 'en' : 'pt-BR')
      expect(await details.evaluate((el) => el.open)).toBe(open)
      if (mode === 'hash') {
        await expect(page.locator('#about')).toBeInViewport()
        await expect(summary).not.toBeFocused()
        return
      }
      const next = page.locator('.closing-section a')
      if (mode === 'other' || mode === 'lateTab') {
        await expect(next).toBeFocused()
        await expect(next).toBeInViewport()
        return
      }
      expect(Math.abs(await top() - before)).toBeLessThan(2)
      if (mode === 'touch' || mode === 'unsupported') {
        await expect(summary).not.toBeFocused()
        return
      }
      expect(await summary.evaluate((el) => el.matches(':focus-visible'))).toBe(true)
      await page.keyboard.press(desktop ? 'Shift+Tab' : 'Tab')
      await expect(desktop ? page.locator('.projects-more button') : next).toBeFocused()
    } finally {
      release()
      finish()
      await context.close()
    }
  })
}
