const { test, expect } = require('@playwright/test')

for (const locale of ['pt-BR', 'en-US']) {
  for (const [width, height] of [[320, 568], [390, 844]]) {
    test(`foco no formulário acima do aviso em ${locale}, ${width}x${height}`, async ({ browser, baseURL }) => {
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
        await page.goto(new URL('/contact', baseURL).href)
        const notice = page.locator('.cookie-consent-banner')
        await expect(notice).toBeVisible()
        await expect(page.locator('html')).toHaveAttribute('lang', locale === 'pt-BR' ? 'pt-BR' : 'en')
        const form = page.locator('.contact-form')
        for (let i = 0; i < 15 && !await form.locator('#name:focus').count(); i++) {
          await page.keyboard.press('Tab')
        }

        const controls = ['#name', '#phone', '#email', '#message', 'button', 'a']
        const path = [...controls, ...controls.slice(0, -1).reverse()]
        for (const [step, selector] of path.entries()) {
          if (step) await page.keyboard.press(step < controls.length ? 'Tab' : 'Shift+Tab')
          const control = form.locator(selector)
          await expect(control).toBeFocused()
          await expect(notice).toBeVisible()
          const visible = await control.evaluate(async el => {
            await new Promise(requestAnimationFrame)
            const rect = el.getBoundingClientRect()
            const style = getComputedStyle(el)
            const ring = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth)
            const top = document.querySelector('.site-header').getBoundingClientRect().bottom
            const bottom = document.querySelector('.cookie-consent-banner').getBoundingClientRect().top
            const label = el.labels?.[0]
            return el.matches(':focus-visible') && style.outlineStyle !== 'none' &&
              (!label || label.getBoundingClientRect().top >= top) &&
              rect.top - ring >= top && rect.bottom + ring <= bottom &&
              rect.left - ring >= 0 && rect.right + ring <= innerWidth &&
              el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
          })
          expect(visible, `${selector}, passo ${step}`).toBe(true)
        }
      } finally {
        await context.close()
      }
    })
  }
}
