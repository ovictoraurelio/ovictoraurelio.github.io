const { test, expect } = require('@playwright/test')

for (const locale of ['pt-BR', 'en-US']) {
  for (const [width, height] of [[320, 568], [390, 844]]) {
    test(`foco acima do aviso na home em ${locale}, ${width}x${height}`, async ({ browser, baseURL }) => {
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
        for (let i = 0; i < 12 && !await links.first().evaluate(el => el === document.activeElement); i++) {
          await page.keyboard.press('Tab')
        }

        for (const [step, index] of [0, 1, 2, 3, 2, 1, 0].entries()) {
          if (step) await page.keyboard.press(step <= 3 ? 'Tab' : 'Shift+Tab')
          const link = links.nth(index)
          await expect(link).toBeFocused()
          await expect(notice).toBeVisible()
          const visible = await link.evaluate(el => {
            const rect = el.getBoundingClientRect()
            const style = getComputedStyle(el)
            const ring = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth)
            return el.matches(':focus-visible') && style.outlineStyle !== 'none' &&
              rect.top - ring >= document.querySelector('header').getBoundingClientRect().bottom &&
              rect.bottom + ring <= document.querySelector('.cookie-consent-banner').getBoundingClientRect().top &&
              rect.left - ring >= 0 && rect.right + ring <= innerWidth &&
              el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
          })
          expect(visible, `link ${index}, passo ${step}`).toBe(true)
        }
        await page.keyboard.press('Enter')
        await expect(page).toHaveURL(new URL('/calendar', baseURL).href)
        await page.goBack()
        await expect(notice).toBeVisible()
        expect(await page.evaluate(() => document.cookie.includes('cookiesAccepted='))).toBe(false)
      } finally {
        await context.close()
      }
    })
  }
}
