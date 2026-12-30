const { expect, test } = require('@playwright/test')

test.use({ viewport: { width: 801, height: 441 }, hasTouch: true, serviceWorkers: 'block' })

for (const locale of ['pt-BR', 'en-US']) {
  test.describe(locale, () => {
    test.use({ locale })

    test('mantém o cabeçalho ampliado acessível acima do aviso', async ({ page, context, baseURL }) => {
      await context.routeWebSocket('**/*', socket => socket.close())
      await context.route('**/*', route => {
        const request = route.request()
        return request.method() === 'GET' && new URL(request.url()).origin === new URL(baseURL).origin
          ? route.continue()
          : route.abort()
      })
      await page.goto('/')
      await expect(page.locator('.cookie-close')).toBeVisible()
      await page.addStyleTag({
        content: `
          .main-nav a, .header-contact, .language-selector button, .language-selector button span,
          .cookie-consent-banner :is(h2, p, a, button) { font-size: 28px !important; }
        `
      })
      const controls = page.locator('header :is(a, button):visible')
      await expect(controls).toHaveCount(8)
      for (const path of ['/', '/contact']) {
        await expect(page).toHaveURL(new URL(path, baseURL).href)
        const boxes = await controls.evaluateAll(elements => elements.map(element => {
          const { left, right, top, bottom } = element.getBoundingClientRect()
          return left >= 7 && right <= innerWidth - 7 && top >= 7 &&
            bottom + 7 <= document.querySelector('.cookie-consent-banner').getBoundingClientRect().top &&
            element.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2))
        }))
        expect(boxes).toEqual(Array(8).fill(true))
        expect(await page.evaluate(() => scrollX)).toBe(0)
        if (path === '/') {
          const box = await page.locator('.header-contact').boundingBox()
          await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
        }
      }
      await expect(page.locator('form')).toBeVisible()
    })
  })
}
