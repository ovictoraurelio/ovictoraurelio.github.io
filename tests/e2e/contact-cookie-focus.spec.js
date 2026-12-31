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

for (const locale of ['pt-BR', 'en-US']) {
  test(`primeira linha acima do aviso após corrigir o telefone em ${locale}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({
      locale, viewport: { width: 600, height: 441 }, serviceWorkers: 'block'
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
      await expect(page.locator('.cookie-consent-banner')).toBeVisible()
      await page.addStyleTag({
        content: '.contact-form *, .cookie-consent-banner * { font-size: 28px !important }'
      })
      for (let i = 0; i < 15 && !await page.locator('#name:focus').count(); i++) {
        await page.keyboard.press('Tab')
      }
      await expect(page.locator('#name')).toBeFocused()
      for (const value of ['Demo', '  ', 'x@example.invalid', 'I']) {
        await page.keyboard.insertText(value)
        await page.keyboard.press('Tab')
      }
      await page.keyboard.press('Enter')
      await expect(page.locator('#phone')).toBeFocused()
      await expect(page.locator('#field-error')).toHaveAttribute('role', 'alert')
      await page.keyboard.press('Backspace')
      await page.keyboard.press('Backspace')
      await page.keyboard.insertText('5550100')
      await page.keyboard.press('Tab')
      await page.keyboard.press('Tab')
      const message = page.locator('#message')
      await expect(message).toBeFocused()
      await page.keyboard.insertText('i')
      await expect(message).toHaveValue('Ii')
      await expect.poll(() => message.evaluate(el => {
        const rect = el.getBoundingClientRect()
        const style = getComputedStyle(el)
        const y = rect.top + el.clientTop + parseFloat(style.paddingTop) - el.scrollTop
        const line = parseFloat(style.lineHeight)
        const x = rect.left + el.clientLeft + parseFloat(style.paddingLeft)
        const ctx = document.createElement('canvas').getContext('2d')
        ctx.font = style.font
        return document.activeElement === el && el.selectionStart === 2 &&
          y >= document.querySelector('.site-header').getBoundingClientRect().bottom &&
          y + line <= document.querySelector('.cookie-consent-banner').getBoundingClientRect().top &&
          ['', 'I', 'Ii'].every(text => document.elementFromPoint(
            x + ctx.measureText(text).width + 0.5, y + line / 2
          ) === el)
      })).toBe(true)
    } finally {
      await context.close()
    }
  })
}
