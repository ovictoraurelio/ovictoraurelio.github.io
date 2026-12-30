const { test, expect } = require('@playwright/test')

test.use({ viewport: { width: 801, height: 441 }, serviceWorkers: 'block' })

async function tabToCalendar(page) {
  const calendar = page.locator('.meeting-note a')
  for (let i = 0; i < 20 && !await calendar.evaluate(el => el === document.activeElement); i++) {
    await page.keyboard.press('Tab')
  }
  await expect(calendar).toBeFocused()
}

for (const locale of ['pt-BR', 'en-US']) {
  test.describe(locale, () => {
    test.use({ locale })

    test.beforeEach(async ({ page, context, baseURL }) => {
      await context.routeWebSocket('**/*', socket => socket.close())
      await context.route('**/*', route => {
        const request = route.request()
        return request.method() === 'GET' && new URL(request.url()).origin === new URL(baseURL).origin
          ? route.continue()
          : route.abort()
      })
      await page.goto('/contact')
      await expect(page.locator('.cookie-close')).toBeVisible()
    })

    for (const width of [720, 800, 801]) {
      test(`preserva a área de escrita com o aviso aberto a ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 441 })
        await page.addStyleTag({
          content: '.contact-layout *, .cookie-consent-banner * { font-size: 28px !important }'
        })
        const notice = page.locator('.cookie-consent-banner')
        const right = await notice.evaluate(el => el.getBoundingClientRect().right)
        const checkWriting = async selector => {
          const control = page.locator(selector)
          await expect(control).toBeFocused()
          expect.soft(await control.evaluate(el => {
            const rect = el.getBoundingClientRect()
            const style = getComputedStyle(el)
            const x = rect.left + el.clientLeft + parseFloat(style.paddingLeft)
            const y = rect.top + el.clientTop + parseFloat(style.paddingTop) + parseFloat(style.lineHeight) / 2
            return document.elementFromPoint(x + 1, y) === el
          }), selector).toBe(true)
        }
        expect.soft(await page.locator('.contact-layout').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
        await tabToCalendar(page)
        for (const [selector, value] of [['#name', 'Demo'], ['#phone', '  '], ['#email', 'a@example.invalid'], ['#message', 'I']]) {
          await page.keyboard.press('Tab')
          await page.keyboard.insertText(value)
          await checkWriting(selector)
        }
        await page.keyboard.press('Tab')
        await page.keyboard.press('Enter')
        await expect(page.locator('#field-error')).toBeVisible()
        await checkWriting('#phone')
        await page.keyboard.press('Backspace')
        await page.keyboard.press('Backspace')
        await page.keyboard.insertText('5550100')
        await page.keyboard.press('Tab')
        await page.keyboard.press('Tab')
        await page.keyboard.insertText('i')
        await expect(page.locator('#message')).toHaveValue('Ii')
        await checkWriting('#message')
        await page.keyboard.press('Tab')
        await page.keyboard.press('Tab')
        await expect(page.locator('.form-submit a')).toBeFocused()
        expect(await page.locator('.form-submit p').evaluate(el => el.getBoundingClientRect().left)).toBeGreaterThanOrEqual(right)
        await expect(notice).toBeVisible()
        expect(await page.evaluate(() => scrollX)).toBe(0)
      })
    }

    test('mantém os campos ampliados dentro da página de contato', async ({ page }) => {
      await page.locator('.cookie-close').click()
      await page.addStyleTag({
        content: '.contact-layout, .contact-layout * { font-size: 28px !important }'
      })
      const form = page.locator('.contact-form')
      await expect(page.locator('html')).toHaveAttribute('lang', new RegExp('^' + locale.slice(0, 2)))
      expect(await page.locator('.contact-layout').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      await tabToCalendar(page)
      for (const selector of ['#name', '#phone', '#email', '#message', 'button', 'a']) {
        await page.keyboard.press('Tab')
        const control = form.locator(selector)
        await expect(control).toBeFocused()
        expect(await control.evaluate(el => {
          const { left, right } = el.getBoundingClientRect()
          const style = getComputedStyle(el)
          const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
          return scrollX === 0 && left >= ring && right + ring <= innerWidth
        })).toBe(true)
      }
      await page.keyboard.press('Shift+Tab')
      await expect(form.locator('button')).toBeFocused()
      expect(await page.evaluate(() => scrollX)).toBe(0)
    })
  })
}
