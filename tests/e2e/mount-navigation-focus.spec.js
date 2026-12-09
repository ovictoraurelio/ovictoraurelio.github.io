const { expect, test } = require('@playwright/test')
const { writeFileSync } = require('node:fs')

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173'

const prepare = async (browser, width, locale = 'pt-BR', path = '/') => {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    locale,
    reducedMotion: 'reduce',
    serviceWorkers: 'block'
  })
  await context.addCookies([{ name: 'cookiesAccepted', value: 'true', url: baseURL }])
  await context.routeWebSocket('**/*', (socket) => socket.close())
  let release
  let held
  const gate = new Promise((resolve) => { release = resolve })
  const requested = new Promise((resolve) => { held = resolve })
  await context.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== new URL(baseURL).origin || request.method() !== 'GET') {
      return route.abort()
    }
    if (/^\/assets\/app\.[^/]+\.js$/.test(url.pathname) || url.pathname === '/src/main.js') {
      held()
      await gate
    }
    return route.continue()
  })
  const page = await context.newPage()
  await page.goto(baseURL + path, { waitUntil: 'commit' })
  await requested
  await expect(page.locator('header')).toBeVisible()
  await expect(page.locator('.language-selector')).toBeHidden()
  return { context, page, release }
}

const tabTo = async (page, selector) => {
  for (let step = 0; step < 30; step += 1) {
    await page.keyboard.press('Tab')
    if (await page.locator(selector).evaluate((element) => element === document.activeElement)) return
  }
  throw new Error(`Keyboard did not reach ${selector}`)
}

const record = async (page, label) => {
  const dataPath = test.info().outputPath(label + '.json')
  writeFileSync(dataPath, JSON.stringify(await page.evaluate(() => {
      const active = document.activeElement
      const rect = active.getBoundingClientRect()
      const style = getComputedStyle(active)
      return {
        url: location.href,
        lang: document.documentElement.lang,
        active: { tag: active.tagName, text: active.textContent.trim().slice(0, 100), href: active.getAttribute('href'), class: active.className },
        rect: rect.toJSON(),
        focusVisible: active.matches(':focus-visible'),
        outline: style.outline,
        unobstructed: active.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)),
        header: document.querySelector('header').getBoundingClientRect().toJSON(),
        expanded: document.querySelector('.menu-toggle').getAttribute('aria-expanded'),
        scrollWidth: document.documentElement.scrollWidth,
        width: innerWidth
      }
    }), null, 2))
  await test.info().attach(label, { path: dataPath, contentType: 'application/json' })
  const imagePath = test.info().outputPath(label + '.png')
  await page.screenshot({ path: imagePath })
  await test.info().attach(label + '-screen', { path: imagePath, contentType: 'image/png' })
}

const cases = [
  { width: 320, selector: '.main-nav a[href="/#about"]', next: '.main-nav a[href="/#work"]', menu: true },
  { width: 390, selector: '.main-nav a[href="/#projects"]', next: '.mobile-contact', menu: true },
  { width: 390, selector: '.brand', next: '.language-selector button', menu: false },
  { width: 1440, selector: '.main-nav a[href="/#about"]', next: '.main-nav a[href="/#work"]', menu: false },
  { width: 390, selector: '.mobile-contact', next: '.language-selector button', menu: true },
  { width: 1440, selector: '.header-contact', next: '.hero-actions .button', menu: false },
  { width: 390, locale: 'en-US', selector: '.main-nav a[href="/#about"]', next: '.main-nav a[href="/#work"]', menu: true }
]

for (const scenario of cases) {
  test(`preserva foco de ${scenario.selector} ao montar em ${scenario.width}px ${scenario.locale || 'pt-BR'}`, async ({ browser }) => {
    const { context, page, release } = await prepare(browser, scenario.width, scenario.locale)
    try {
      const target = page.locator('header ' + scenario.selector).first()
      await tabTo(page, 'header ' + scenario.selector)
      await record(page, 'before-mount')
      release()
      await expect(page.locator('header')).toHaveClass(/is-enhanced/)
      await record(page, 'after-mount')
      await expect(target).toBeFocused()
      await expect(target).toBeVisible()
      await expect(page.locator('.menu-toggle')).toHaveAttribute('aria-expanded', String(scenario.menu))
      expect(await target.evaluate((element) => {
        const rect = element.getBoundingClientRect()
        return element.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
      })).toBe(true)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      await page.keyboard.press('Tab')
      await expect(page.locator(scenario.next).first()).toBeFocused()
      await record(page, 'next-tab')
      if (scenario.menu) {
        await page.keyboard.press('Escape')
        await expect(page.locator('.menu-toggle')).toBeFocused()
        await expect(page.locator('.menu-toggle')).toHaveAttribute('aria-expanded', 'false')
        await record(page, 'escape')
      }
      if (scenario.locale) await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    } finally {
      release()
      await context.close()
    }
  })
}

for (const mode of ['none', 'other-content', 'activated-anchor', 'direct-hash', 'new-focus-during-mount']) {
  test(`não restaura intenção antiga de navegação: ${mode}`, async ({ browser }) => {
    const { context, page, release } = await prepare(browser, 390, 'pt-BR', mode === 'direct-hash' ? '/#history' : '/')
    try {
      if (mode === 'other-content' || mode === 'activated-anchor' || mode === 'new-focus-during-mount') {
        await tabTo(page, 'header .main-nav a[href="/#history"]')
      }
      if (mode === 'other-content') await tabTo(page, '.about-details summary')
      if (mode === 'activated-anchor') await page.keyboard.press('Enter')
      if (mode === 'new-focus-during-mount') {
        // A competing focus owner during replacement must win over the saved header target.
        await page.evaluate(() => {
          const originalHeader = document.querySelector('header')
          const observer = new MutationObserver(() => {
            if (originalHeader.isConnected) return
            const summary = document.querySelector('.about-details summary')
            if (!summary) return
            summary.focus()
            observer.disconnect()
          })
          observer.observe(document.querySelector('#app'), { childList: true, subtree: true })
        })
      }
      await record(page, 'negative-before')
      release()
      await expect(page.locator('header')).toHaveClass(/is-enhanced/)
      await record(page, 'negative-after')
      await expect(page.locator('.menu-toggle')).toHaveAttribute('aria-expanded', 'false')
      expect(await page.evaluate(() => document.querySelector('header').contains(document.activeElement))).toBe(false)
      if (mode === 'new-focus-during-mount') await expect(page.locator('.about-details summary')).toBeFocused()
      if (mode === 'activated-anchor' || mode === 'direct-hash') {
        await expect(page).toHaveURL(baseURL + '/#history')
        expect(await page.locator('#history-title').evaluate((element) => {
          const heading = element.getBoundingClientRect()
          return heading.top >= document.querySelector('header').getBoundingClientRect().bottom && heading.bottom < innerHeight
        })).toBe(true)
        await page.keyboard.press('Tab')
        expect(await page.locator('#history').evaluate((element) => element.contains(document.activeElement))).toBe(true)
      }
    } finally {
      release()
      await context.close()
    }
  })
}
