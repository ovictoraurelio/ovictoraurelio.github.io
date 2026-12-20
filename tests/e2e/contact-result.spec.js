const { test, expect } = require('@playwright/test')

const endpoint = process.env.VITE_CONTACT_WEBHOOK ||
  'https://victoraurelio-736449130143.us-central1.run.app/webhooks/contact-message'

test.use({ serviceWorkers: 'block' })

for (const [width, height, locale, code, action] of [
  [390, 844, 'pt-BR', 400, 'sem suporte'],
  [390, 844, 'en-US', 200, 'sem suporte'],
  [390, 844, 'pt-BR', 400, 'Enter'],
  [320, 568, 'en-US', 400, 'Space'],
  [390, 844, 'pt-BR', 200, 'aguardar'],
  [320, 568, 'en-US', 400, 'aguardar'],
  [390, 844, 'pt-BR', 400, 'avançar'],
  [390, 844, 'en-US', 200, 'rolar'],
  [390, 844, 'pt-BR', 200, 'ler agenda'],
  [390, 844, 'pt-BR', 400, 'ler agenda'],
  [390, 844, 'en-US', 200, 'ler agenda'],
  [390, 844, 'en-US', 400, 'ler agenda']
]) {
  test.describe(`resposta do contato em ${locale}, ${width}px, HTTP ${code}, ${action}`, () => {
    test.use({ viewport: { width, height }, locale })

    test('mostra o resultado sem interromper outra ação', async ({ page, context, baseURL }) => {
      const requests = []
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      if (action === 'sem suporte') {
        await page.addInitScript(() => {
          const matches = Element.prototype.matches
          window.unsupportedFocus = 0
          Element.prototype.matches = function (selector) {
            if (selector !== ':focus-visible') return matches.call(this, selector)
            window.unsupportedFocus++
            throw new DOMException('Unsupported :focus-visible', 'SyntaxError')
          }
        })
      }
      let release
      const pending = new Promise(resolve => { release = resolve })
      await context.routeWebSocket('**/*', socket => socket.close())
      await context.route('**/*', async route => {
        const request = route.request()
        const url = new URL(request.url())
        if (url.origin === new URL(baseURL).origin && request.method() === 'GET') return route.continue()
        if (request.url() !== endpoint || request.method() !== 'POST') return route.abort()
        const ordinal = requests.push(request)
        await pending
        const status = ordinal === 3 ? 200 : code
        return route.fulfill({ status, json: {} })
      })
      await page.goto('/contact')
      const notice = page.locator('.cookie-consent-banner')
      await expect(notice).toBeVisible()
      for (let i = 0; i < 15 && !await page.locator('#name:focus').count(); i++) {
        await page.keyboard.press('Tab')
      }
      await expect(page.locator('#name')).toBeFocused()
      for (const value of ['Test', '5550100', 'test@example.invalid', 'Test message']) {
        await page.evaluate(() => new Promise(requestAnimationFrame))
        await page.keyboard.type(value)
        await page.keyboard.press('Tab')
      }
      const button = page.locator('.form-submit button')
      await expect(button).toBeFocused()
      await page.evaluate(() => new Promise(requestAnimationFrame))
      const before = await page.evaluate(() => window.unsupportedFocus)
      const retry = action === 'Enter' || action === 'Space'
      if (action === 'Enter') await page.keyboard.down('Enter')
      else if (action === 'Space') {
        const y = await page.evaluate(() => scrollY)
        await page.keyboard.down('Space')
        await page.keyboard.down('Space')
        await page.keyboard.down('Space')
        await page.evaluate(() => new Promise(requestAnimationFrame))
        expect(requests).toHaveLength(0)
        expect(await page.evaluate(() => scrollY)).toBe(y)
        await page.keyboard.up('Space')
      } else await page.keyboard.press('Enter')
      const reading = action === 'ler agenda'
      const notePosition = () => page.locator('.meeting-note p').evaluate(el => {
        const range = document.createRange()
        range.selectNodeContents(el)
        const rect = range.getBoundingClientRect()
        return {
          top: rect.top,
          visible: rect.height > 0 &&
            rect.top >= document.querySelector('.site-header').getBoundingClientRect().bottom &&
            rect.bottom <= document.querySelector('.cookie-consent-banner').getBoundingClientRect().top &&
            el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
        }
      })
      let note
      let position
      try {
        if (action === 'sem suporte') {
          expect(before).toBeGreaterThan(0)
          expect(await page.evaluate(() => window.unsupportedFocus)).toBeGreaterThan(before)
          expect(errors).toEqual([])
        }
        await expect(button).toBeDisabled()
        await expect.poll(() => requests.length).toBe(1)
        if (action === 'avançar' || reading) {
          await page.keyboard.press('Tab')
          await expect(page.locator('.form-submit a')).toBeFocused()
          if (reading) {
            await page.evaluate(() => new Promise(requestAnimationFrame))
            await page.mouse.move(200, 180)
            await page.mouse.wheel(0, 300)
            await expect.poll(async () => (await notePosition()).visible).toBe(true)
            note = await notePosition()
          }
        } else if (action === 'rolar') {
          const initial = await page.evaluate(() => scrollY)
          await page.mouse.move(150, 160)
          await page.mouse.wheel(0, -150)
          await page.waitForFunction(y => scrollY < y, initial)
        }
        position = await page.evaluate(async () => {
          await new Promise(requestAnimationFrame)
          return scrollY
        })
      } finally {
        release()
      }
      const status = page.locator('.form-status')
      await expect(status).toHaveAttribute('role', code === 200 ? 'status' : 'alert')
      expect(requests).toHaveLength(1)
      expect((await requests[0].response()).status()).toBe(code)
      await expect(notice).toBeVisible()
      const result = await status.evaluate(async el => {
        await new Promise(requestAnimationFrame)
        const range = document.createRange()
        range.selectNodeContents(el)
        const text = range.getBoundingClientRect()
        return {
          y: scrollY,
          visible: text.height > 0 &&
            text.top >= document.querySelector('.site-header').getBoundingClientRect().bottom &&
            text.bottom <= document.querySelector('.cookie-consent-banner').getBoundingClientRect().top
        }
      })
      if (action === 'sem suporte') {
        expect(errors).toEqual([])
        await expect(button).not.toBeFocused()
        await expect(page.locator('#message')).toHaveValue(code === 200 ? '' : 'Test message')
        return
      }
      if (reading) {
        const after = await notePosition()
        expect(after.visible).toBe(true)
        expect(Math.abs(after.top - note.top)).toBeLessThan(1)
        await expect(page.locator('.form-submit a')).toBeFocused()
        return
      }
      if (retry) {
        expect(result.visible).toBe(true)
        expect(await button.evaluate(el => el.matches(':focus-visible'))).toBe(true)
        if (action === 'Enter') {
          // Auto-repeat after a fast error must not send a second message.
          await page.keyboard.down('Enter')
          await page.keyboard.up('Enter')
          await expect(button).toBeEnabled()
          await expect(status).toHaveAttribute('role', 'alert')
        }
        const failedAgain = page.waitForResponse(response =>
          response.request() === requests[1] && response.status() === 400
        )
        await page.keyboard.press(action)
        await failedAgain
        await expect(button).toBeFocused()
        await expect(status).toHaveAttribute('role', 'alert')
        expect(requests).toHaveLength(2)
        await page.keyboard.press(action)
        await expect(status).toHaveAttribute('role', 'status')
        expect(requests).toHaveLength(3)
        expect((await requests[2].response()).status()).toBe(200)
        return
      }
      if (action === 'aguardar') expect(result.visible).toBe(true)
      else expect(result.y).toBe(position)
      if (action !== 'avançar') await page.keyboard.press('Tab')
      await expect(page.locator('.form-submit a')).toBeFocused()
    })
  })
}
