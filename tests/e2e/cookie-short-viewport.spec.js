const { expect, test } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173'

const isolate = async (context) => {
  await context.routeWebSocket('**/*', socket => socket.close())
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.hostname === 'fonts.googleapis.com')
      return route.fulfill({ contentType: 'text/css', body: '' })
    return url.origin === new URL(baseURL).origin ? route.continue() : route.abort()
  })
}

const geometry = locator => locator.evaluate(element => {
  const rect = element.getBoundingClientRect()
  const banner = element.closest('.cookie-consent-banner')
  const clip = banner.getBoundingClientRect()
  const style = getComputedStyle(element)
  return {
    top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right,
    reachable: rect.top >= Math.max(0, clip.top) &&
      rect.bottom <= Math.min(innerHeight, clip.bottom) &&
      rect.left >= Math.max(0, clip.left) &&
      rect.right <= Math.min(innerWidth, clip.right),
    hit: element.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)),
    outline: style.outlineStyle, outlineWidth: style.outlineWidth,
    focusRingReachable: rect.top - 7 >= Math.max(0, clip.top + 1) &&
      rect.bottom + 7 <= Math.min(innerHeight, clip.bottom - 1),
    scrollTop: banner.scrollTop, scrollHeight: banner.scrollHeight,
    clientHeight: banner.clientHeight,
    overflow: document.documentElement.scrollWidth - innerWidth
  }
})

const screenshot = async (page, name) => {
  if (!process.env.COOKIE_EVIDENCE) return
  fs.mkdirSync(process.env.COOKIE_EVIDENCE, { recursive: true })
  await page.screenshot({ path: path.join(process.env.COOKIE_EVIDENCE, name + '.png') })
}

for (const locale of ['pt-BR', 'en-US']) {
  for (const [width, height] of [[320, 140], [320, 180], [320, 640], [390, 844], [1440, 900]]) {
    test(`aviso alcançável em ${locale}, ${width}x${height}`, async ({ browser }, testInfo) => {
      const context = await browser.newContext({ locale, viewport: { width, height }, hasTouch: width < 800, serviceWorkers: 'block' })
      try {
        await isolate(context)
        const page = await context.newPage()
        await page.goto(baseURL)
        const banner = page.locator('.cookie-consent-banner')
        await expect(banner).toBeVisible()
        await expect(page.locator('html')).toHaveAttribute('lang', locale === 'pt-BR' ? 'pt-BR' : 'en')
        const initial = await geometry(banner)
        await testInfo.attach('initial-geometry', { body: JSON.stringify(initial), contentType: 'application/json' })
        await screenshot(page, `${locale}-${width}x${height}-initial`)
        expect(initial.top).toBeGreaterThanOrEqual(width < 800 ? 12 : 20)
        expect(initial.bottom).toBeLessThanOrEqual(height)
        expect(initial.overflow).toBe(0)

        for (const selector of ['h2', 'p', '.cookie-close', '.cookie-actions button', '.cookie-actions a']) {
          const target = banner.locator(selector)
          await target.scrollIntoViewIfNeeded()
          await expect.poll(async () => (await geometry(target)).reachable, selector).toBe(true)
        }
        const scrollable = await banner.evaluate(e => ({ scrollHeight: e.scrollHeight, clientHeight: e.clientHeight }))
        if (height <= 180) {
          expect(scrollable.scrollHeight).toBeGreaterThan(scrollable.clientHeight)
          await page.mouse.move(width / 2, height / 2)
          await page.mouse.wheel(0, -500)
          await expect.poll(() => banner.evaluate(e => e.scrollTop)).toBe(0)
          await page.mouse.wheel(0, 500)
          await expect.poll(() => banner.evaluate(e => e.scrollTop)).toBeGreaterThan(0)
        } else expect(scrollable.scrollHeight).toBe(scrollable.clientHeight)

        // Seed the preceding link, then acquire and leave the notice using native Tab.
        const preceding = page.locator('footer a').last()
        await preceding.focus()
        for (const selector of ['.cookie-close', '.cookie-actions button', '.cookie-actions a']) {
          await page.keyboard.press('Tab')
          const control = banner.locator(selector)
          await expect(control).toBeFocused()
          const state = await geometry(control)
          expect(state.reachable).toBe(true)
          expect(state.hit).toBe(true)
          expect(state.outline).toBe('solid')
          expect(state.outlineWidth).toBe('2px')
          expect(state.focusRingReachable).toBe(true)
          await screenshot(page, `${locale}-${width}x${height}-${selector.includes('close') ? 'close' : selector.includes('button') ? 'accept' : 'privacy'}-focus`)
        }
        await page.keyboard.press('Tab')
        expect(await banner.evaluate(e => e.contains(document.activeElement))).toBe(false)
        if (await page.locator('body').evaluate(e => e === document.activeElement)) await page.keyboard.press('Tab')
        await expect(page.locator('.skip-link')).toBeFocused()
        await preceding.focus()
        await page.keyboard.press('Tab')
        await expect(banner.locator('.cookie-close')).toBeFocused()
        await page.keyboard.press('Shift+Tab')
        await expect(preceding).toBeFocused()
        await banner.locator('.cookie-actions a').focus()
        await page.keyboard.press('Shift+Tab')
        await expect(banner.locator('button.button')).toBeFocused()
        await page.keyboard.press('Shift+Tab')
        await expect(banner.locator('.cookie-close')).toBeFocused()
        await page.keyboard.press('Shift+Tab')
        await expect(preceding).toBeFocused()

        await banner.locator('h2').scrollIntoViewIfNeeded()
        if (width < 800) await banner.locator('.cookie-close').tap()
        else await banner.locator('.cookie-close').click()
        await expect(banner).toHaveCount(0)
        expect(await page.evaluate(() => sessionStorage.getItem('cookieNoticeDismissed'))).toBe('true')
        expect((await context.cookies()).find(c => c.name === 'cookiesAccepted')).toBeUndefined()
        await page.reload()
        await expect(page.locator('.site-header')).toHaveClass(/is-enhanced/)
        await expect(banner).toHaveCount(0)
      } finally { await context.close() }
    })
  }

  test(`aceitar e privacidade em contextos separados, ${locale}`, async ({ browser }) => {
    for (const action of ['accept', 'privacy']) {
      const context = await browser.newContext({ locale, viewport: { width: 320, height: 140 }, hasTouch: true, serviceWorkers: 'block' })
      try {
        await isolate(context)
        const page = await context.newPage()
        await page.goto(baseURL)
        const banner = page.locator('.cookie-consent-banner')
        await expect(banner).toBeVisible()
        if (action === 'accept') {
          await banner.locator('button.button').tap()
          await expect(banner).toHaveCount(0)
          expect((await context.cookies()).find(c => c.name === 'cookiesAccepted')?.value).toBe('true')
          expect(await page.evaluate(() => sessionStorage.getItem('cookieNoticeDismissed'))).toBeNull()
          await page.reload()
          await expect(page.locator('.site-header')).toHaveClass(/is-enhanced/)
          await expect(banner).toHaveCount(0)
        } else {
          await banner.locator('a').tap()
          await expect(page).toHaveURL(new URL('/privacy', baseURL).href)
          await expect(page.locator('h1')).toHaveText(locale === 'pt-BR' ? 'Política de Privacidade' : 'Privacy Policy')
          expect((await context.cookies()).find(c => c.name === 'cookiesAccepted')).toBeUndefined()
        }
      } finally { await context.close() }
    }
  })

  test(`sem JavaScript mantém aviso ausente, ${locale}`, async ({ browser }) => {
    const context = await browser.newContext({ locale, javaScriptEnabled: false, viewport: { width: 320, height: 140 }, serviceWorkers: 'block' })
    try {
      await isolate(context)
      const page = await context.newPage()
      await page.goto(baseURL)
      await expect(page.locator('.cookie-consent-banner')).toHaveCount(0)
      await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
      await expect(page.locator('.skip-link')).toHaveAttribute('href', '#main-content')
    } finally { await context.close() }
  })
}
