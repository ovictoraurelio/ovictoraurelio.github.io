const { test, expect } = require('@playwright/test')

for (const locale of ['pt-BR', 'en-US']) {
  for (const width of [598, 599]) {
    for (const height of [401, 440, 441]) {
      test(`faixa de escrita com aviso aberto, fonte ampliada, ${locale}, ${width}x${height}`, async ({ browser, baseURL }) => {
        const context = await browser.newContext({
          locale, viewport: { width, height }, serviceWorkers: 'block'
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
          const style = await page.addStyleTag({
            content: '.contact-form *, .cookie-consent-banner * { font-size: 28px !important }'
          })
          await style.evaluate(el => document.body.append(el))
          for (let i = 0; i < 20 && !await page.locator('#name:focus').count(); i++) {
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

          const space = await message.evaluate(el => {
            const style = getComputedStyle(el)
            const top = document.querySelector('.site-header').getBoundingClientRect().bottom
            const bottom = document.querySelector('.cookie-consent-banner').getBoundingClientRect().top
            return { top, bottom, line: parseFloat(style.lineHeight) }
          })
          expect(space.bottom - space.top).toBeGreaterThanOrEqual(space.line + 8)

          // A rolagem voluntária lê a mesma linha mesmo sem a proposta de foco do formulário.
          const delta = await message.evaluate((el, top) => {
            const style = getComputedStyle(el)
            return el.getBoundingClientRect().top + el.clientTop + parseFloat(style.paddingTop) - el.scrollTop - top - 4
          }, space.top)
          await page.mouse.move(width - 4, space.top + 4)
          await page.mouse.wheel(0, delta)
          await expect.poll(() => message.evaluate(el => {
            const rect = el.getBoundingClientRect()
            const style = getComputedStyle(el)
            const top = rect.top + el.clientTop + parseFloat(style.paddingTop) - el.scrollTop
            const bottom = top + parseFloat(style.lineHeight)
            const left = rect.left + el.clientLeft + parseFloat(style.paddingLeft)
            const header = document.querySelector('.site-header').getBoundingClientRect().bottom
            const notice = document.querySelector('.cookie-consent-banner').getBoundingClientRect().top
            return top >= header && bottom <= notice &&
              [top + 1, bottom - 1].every(y => el.contains(document.elementFromPoint(left + 1, y)))
          })).toBe(true)
          await expect(notice).toBeVisible()
          await expect(message).toBeFocused()
          await expect(message).toHaveValue('Ii')
          expect(await context.cookies()).toEqual([])
          expect(await page.evaluate(() => sessionStorage.getItem('cookieNoticeDismissed'))).toBeNull()
        } finally {
          await context.close()
        }
      })
    }
  }
}

for (const locale of ['pt-BR', 'en-US']) {
  test(`toque na explicação preserva o aviso com fonte padrão em ${locale}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({
      locale, viewport: { width: 599, height: 441 }, hasTouch: true, serviceWorkers: 'block'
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
      const point = await notice.locator('p').evaluate(el => {
        const range = document.createRange()
        range.selectNodeContents(el)
        const first = range.getClientRects()[0]
        return { x: first.right - 3, y: first.top + first.height / 2 }
      })
      await page.touchscreen.tap(point.x, point.y)
      await expect(notice).toBeVisible()
      expect(await context.cookies()).toEqual([])
      expect(await page.evaluate(() => sessionStorage.getItem('cookieNoticeDismissed'))).toBeNull()
      expect(await notice.locator('p').evaluate((el, point) =>
        el.contains(document.elementFromPoint(point.x, point.y)), point)).toBe(true)
    } finally {
      await context.close()
    }
  })
}
