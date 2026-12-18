const { test, expect } = require('@playwright/test')

for (const locale of ['pt-BR', 'en-US']) {
  for (const [width, height] of [[320, 568], [390, 844]]) {
    test(`foco nas durações e no contato da agenda em ${locale}, ${width}x${height}`, async ({ browser, baseURL }) => {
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
        await page.goto(new URL('/calendar', baseURL).href)
        const notice = page.locator('.cookie-consent-banner')
        await expect(notice).toBeVisible()
        await expect(page.locator('html')).toHaveAttribute('lang', locale === 'pt-BR' ? 'pt-BR' : 'en')
        await page.evaluate(() => document.fonts.ready)
        const controls = ['#roam-30min', '#roam-1hora', '.calendar-alternative']
        for (let i = 0; i < 12 && !await page.locator('#roam-30min:focus').count(); i++) {
          await page.keyboard.press('Tab')
        }
        const checkFocus = async selector => {
          const control = page.locator(selector)
          await expect(control).toBeFocused()
          await expect(notice).toBeVisible()
          const visible = await control.evaluate(el => {
            const rect = el.getBoundingClientRect()
            const style = getComputedStyle(el)
            const ring = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth)
            return el.matches(':focus-visible') && style.outlineStyle !== 'none' &&
              rect.top - ring >= document.querySelector('header').getBoundingClientRect().bottom &&
              rect.bottom + ring <= document.querySelector('.cookie-consent-banner').getBoundingClientRect().top &&
              rect.left >= ring && rect.right + ring <= innerWidth &&
              el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
          })
          expect(visible, selector).toBe(true)
        }
        for (const [step, index] of [0, 1, 2, 1, 0].entries()) {
          if (step) await page.keyboard.press(step <= 2 ? 'Tab' : 'Shift+Tab')
          await checkFocus(controls[index])
        }
        for (const [index, key] of ['Enter', 'Space'].entries()) {
          if (index) await page.keyboard.press('Tab')
          await page.keyboard.press(key)
          await expect(page.locator(controls[index])).toHaveAttribute('aria-pressed', 'true')
          await checkFocus('.calendar-panel-heading h2')
          await page.keyboard.press('Tab')
          await checkFocus('.calendar-panel-heading button')
          await page.keyboard.press('Enter')
          await checkFocus(controls[index])
        }
      } finally {
        await context.close()
      }
    })
  }
}
