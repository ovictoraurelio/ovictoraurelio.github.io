const { test, expect } = require('@playwright/test')

for (const locale of ['pt-BR', 'en-US']) {
  for (const [width, height] of [[320, 568], [390, 844], [640, 280], [568, 320], [640, 440]]) {
    test(`foco livre do aviso na home em ${locale}, ${width}x${height}`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({
        locale, viewport: { width, height }, hasTouch: true, serviceWorkers: 'block'
      })
      try {
        await context.routeWebSocket('**/*', socket => socket.close())
        await context.route('**/*', route => {
          const request = route.request()
          return new URL(request.url()).origin === new URL(baseURL).origin && request.method() === 'GET'
            ? route.continue()
            : route.abort()
        })
        const page = await context.newPage()
        await page.goto(baseURL)
        const notice = page.locator('.cookie-consent-banner')
        await expect(notice).toBeVisible()
        await expect(page.locator('html')).toHaveAttribute('lang', locale === 'pt-BR' ? 'pt-BR' : 'en')
        const links = page.locator('.hero-copy a')
        await expect(links.first()).toHaveAttribute('href', '/calendar')
        const toggle = page.locator('.menu-toggle')
        for (let i = 0; i < 12 && !await toggle.evaluate(el => el === document.activeElement); i++) {
          await page.keyboard.press('Tab')
        }
        await expect(toggle).toBeFocused()
        await page.keyboard.press('Tab')

        const checkFocus = async index => {
          const link = links.nth(index)
          await expect(link).toBeFocused()
          await expect(notice).toBeVisible()
          const visible = await link.evaluate(el => {
            const rect = el.getBoundingClientRect()
            const banner = document.querySelector('.cookie-consent-banner').getBoundingClientRect()
            const style = getComputedStyle(el)
            const ring = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth)
            return el.matches(':focus-visible') && style.outlineStyle !== 'none' &&
              rect.top - ring >= document.querySelector('header').getBoundingClientRect().bottom &&
              rect.bottom + ring <= innerHeight &&
              (rect.bottom + ring <= banner.top || rect.left - ring >= banner.right) &&
              rect.left - ring >= 0 && rect.right + ring <= innerWidth &&
              [[.5, .5], [.1, .1], [.9, .9], [.5, .95], [.5, .05]].every(([x, y]) =>
                el.contains(document.elementFromPoint(rect.x + rect.width * x, rect.y + rect.height * y)))
          })
          expect(visible, `link ${index}`).toBe(true)
        }
        await checkFocus(0)
        await page.keyboard.press('Shift+Tab')
        await expect(toggle).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(page.locator('.main-nav a').first()).toBeFocused()
        await page.keyboard.press('Escape')
        await expect(toggle).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(page.locator('.main-nav a').first()).toBeFocused()
        for (let i = 0; i < 7; i++) await page.keyboard.press('Tab')
        await expect(toggle).toBeFocused()
        await page.keyboard.press('Tab')
        await expect(toggle).toHaveAttribute('aria-expanded', 'false')
        for (const [step, index] of [0, 1, 2, 3, 2, 1, 0].entries()) {
          if (step) await page.keyboard.press(step <= 3 ? 'Tab' : 'Shift+Tab')
          await checkFocus(index)
        }
        await page.keyboard.press('Enter')
        await expect(page).toHaveURL(new URL('/calendar', baseURL).href)
        await expect(page.locator('.calendar-page h1')).toBeVisible()
        await page.goBack()
        await expect(page).toHaveURL(new URL('/', baseURL).href)
        await expect(page.locator('#hero-title')).toBeVisible()
        await expect(notice).toBeVisible()
        expect(await page.evaluate(() => sessionStorage.getItem('cookieNoticeDismissed'))).toBeNull()
        expect(await page.evaluate(() => document.cookie.includes('cookiesAccepted='))).toBe(false)
      } finally {
        await context.close()
      }
    })
  }
}
