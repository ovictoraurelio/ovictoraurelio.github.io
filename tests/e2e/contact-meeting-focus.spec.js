const { test, expect } = require('@playwright/test')

for (const [width, height, locale] of [
  [320, 568, 'pt-BR'],
  [568, 320, 'en-US'],
  [844, 390, 'pt-BR']
]) {
  test.describe(`agenda com o aviso aberto em ${width}×${height}`, () => {
    test.use({
      viewport: { width, height }, locale, isMobile: true,
      hasTouch: true, serviceWorkers: 'block'
    })

    test('mostra o contorno ao chegar pelo e-mail e ao voltar de Nome', async ({ page, context, baseURL }) => {
      await context.routeWebSocket('**/*', socket => socket.close())
      await context.route('**/*', route => {
        const request = route.request()
        return request.method() === 'GET' && new URL(request.url()).origin === new URL(baseURL).origin
          ? route.continue() : route.abort()
      })
      await page.goto('/contact')
      await expect(page.locator('.cookie-consent-banner')).toBeVisible()
      const direct = page.locator('.contact-direct')
      const meeting = page.locator('.meeting-note a')
      for (let i = 0; i < 15 && !await direct.evaluate(el => el.matches(':focus')); i++) {
        await page.keyboard.press('Tab')
      }
      await expect(direct).toBeFocused()

      const checkFocus = async () => {
        await expect(meeting).toBeFocused()
        const state = await meeting.evaluate(async link => {
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          const box = link.getBoundingClientRect()
          const header = document.querySelector('.site-header').getBoundingClientRect()
          const notice = document.querySelector('.cookie-consent-banner').getBoundingClientRect()
          const style = getComputedStyle(link)
          const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
          return {
            visible: link.matches(':focus-visible') && style.outlineStyle !== 'none',
            above: box.bottom + ring <= notice.top,
            below: box.top - ring >= header.bottom,
            hit: link.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
          }
        })
        expect(state).toEqual({ visible: true, above: true, below: true, hit: true })
      }

      await page.keyboard.press('Tab')
      await checkFocus()
      await page.keyboard.press('Tab')
      await expect(page.locator('#name')).toBeFocused()
      await page.keyboard.type('Fixture 202')
      await page.keyboard.press('Shift+Tab')
      await expect(meeting).toHaveAttribute('target', '_blank')
      await checkFocus()
      await page.keyboard.press('Shift+Tab')
      await expect(direct).toBeFocused()
    })
  })
}
