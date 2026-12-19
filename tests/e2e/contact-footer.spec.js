const { test, expect } = require('@playwright/test')

for (const [width, height] of [[320, 568], [390, 844]]) {
  for (const locale of ['pt-BR', 'en-US']) {
    test.describe(`rodapé do contato em ${width}px e ${locale}`, () => {
      test.use({ locale, viewport: { width, height }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })

      test('a política fica acima do aviso ao avançar, voltar e tocar no fim da página', async ({ page, context, baseURL }) => {
        const posts = []
        await context.routeWebSocket('**/*', socket => socket.close())
        await context.route('**/*', route => {
          const request = route.request()
          if (request.method() === 'POST') posts.push(request.url())
          return request.method() === 'GET' && new URL(request.url()).origin === new URL(baseURL).origin
            ? route.continue()
            : route.abort()
        })
        await page.goto('/contact')
        const close = page.locator('.cookie-close')
        await expect(close).toBeVisible()
        const message = page.locator('#message')
        const link = page.locator('.footer-bottom a[href^="/privacy"]')
        const tabTo = async target => {
          for (let i = 0; i < 30 && !await target.evaluate(el => el.matches(':focus')); i++) {
            await page.keyboard.press('Tab')
          }
          await expect(target).toBeFocused()
        }
        const visible = () => link.evaluate(el => {
          const r = el.getBoundingClientRect()
          const top = document.querySelector('.site-header').getBoundingClientRect().bottom
          const bottom = document.querySelector('.cookie-consent-banner').getBoundingClientRect().top
          const x = r.left + r.width / 2
          const y = r.top + r.height / 2
          return el.matches(':focus-visible') && r.top - 7 >= top && r.bottom + 7 <= bottom &&
            el.contains(document.elementFromPoint(x, y))
        })
        await tabTo(message)
        await page.keyboard.insertText('Ação fictícia\nCafé')
        await tabTo(link)
        await expect.poll(visible).toBe(true)
        await page.keyboard.press('Tab')
        await expect(close).toBeFocused()
        await page.keyboard.press('Shift+Tab')
        await expect(link).toBeFocused()
        await expect.poll(visible).toBe(true)
        await page.keyboard.press('End')
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - innerHeight - scrollY)).toBeLessThan(1)
        expect(await visible()).toBe(true)
        const box = await link.boundingBox()
        const opened = context.waitForEvent('page')
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
        const policy = await opened
        await expect(policy).toHaveURL('/privacy?lang=' + locale.slice(0, 2))
        await expect(policy.locator('.privacy-page h1')).toBeVisible()
        await policy.close()
        await expect(message).toHaveValue('Ação fictícia\nCafé')
        await expect(close).toBeVisible()
        expect(posts).toEqual([])
        expect(await context.cookies()).toEqual([])
      })
    })
  }
}
