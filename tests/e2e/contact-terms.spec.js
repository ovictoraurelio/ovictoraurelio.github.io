const { test, expect } = require('@playwright/test')

const draft = {
  name: 'Teste Sintético',
  phone: '00000000000',
  email: 'terms@example.invalid',
  message: 'Ação fictícia\nSegunda linha com café.'
}
const tabTo = async (page, target, key = 'Tab') => {
  for (let n = 0; n < 35 && !await target.evaluate(el => el.matches(':focus')); n++) {
    await page.keyboard.press(key)
  }
  await expect(target).toBeFocused()
}

for (const lang of ['pt', 'en']) {
  for (const touch of [false, true]) {
    const pt = lang === 'pt'
    test.describe(`Termos no contato em ${lang} por ${touch ? 'toque' : 'teclado'}`, () => {
      test.use({
        locale: pt ? 'en-US' : 'pt-BR', serviceWorkers: 'block',
        viewport: touch ? { width: 390, height: 844 } : { width: 1366, height: 900 },
        isMobile: touch, hasTouch: touch
      })

      test('mantém idioma e mensagem sem armazenamento até o envio manual', async ({ page, context, baseURL }) => {
        const posts = []
        await context.addInitScript(() => {
          for (const key of ['localStorage', 'sessionStorage']) {
            Object.defineProperty(window, key, {
              get() { throw new DOMException('Unavailable', 'SecurityError') }
            })
          }
        })
        await context.routeWebSocket('**/*', socket => socket.close())
        await context.route('**/*', route => {
          const request = route.request()
          const url = new URL(request.url())
          if (request.method() === 'POST' && url.pathname === '/webhooks/contact-message') {
            posts.push(request.postDataJSON())
            return route.fulfill({ json: { ok: true } })
          }
          return request.method() === 'GET' && url.origin === new URL(baseURL).origin
            ? route.continue() : route.abort()
        })
        await page.goto('/contact')
        const close = page.locator('.cookie-close')
        await expect(close).toBeVisible()
        const language = page.getByRole('button', { name: pt ? 'Português' : 'English', exact: true })
        await tabTo(page, language)
        await page.keyboard.press('Enter')
        const terms = page.locator('.footer-bottom a[href^="/terms"]')
        await expect(terms).toHaveAttribute('href', '/terms')
        await expect(terms).not.toHaveAttribute('target', '_blank')
        for (const [key, value] of Object.entries(draft)) {
          await tabTo(page, page.locator('#' + key))
          await page.keyboard.insertText(value)
        }
        const title = pt ? 'Termos de Serviço' : 'Terms of Service'
        const warning = pt ? 'abre em nova aba' : 'opens in a new tab'
        await expect(terms).toHaveAccessibleName(`${title} (${warning})`)
        await expect(terms).toHaveAttribute('target', '_blank')
        await expect(terms).toHaveAttribute('rel', /\bnoopener\b/)
        await expect(terms).toHaveAttribute('rel', /\bnoreferrer\b/)
        await tabTo(page, terms)
        const box = await terms.boundingBox()
        const opened = context.waitForEvent('page')
        if (touch) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
        else await page.keyboard.press('Enter')
        const legal = await opened
        await expect(legal).toHaveURL('/terms?lang=' + lang)
        await expect(legal.locator('.terms-page h1')).toHaveText(title)
        await expect(legal.locator('.terms-page h2').first()).toContainText(pt ? 'Uso Aceitável' : 'Acceptable Use')
        expect(await legal.evaluate(() => !window.opener && !document.referrer)).toBe(true)
        await legal.close()
        await expect(terms).toBeFocused()
        await expect(close).toBeVisible()
        await expect(language).toHaveAttribute('aria-pressed', 'true')
        for (const [key, value] of Object.entries(draft)) await expect(page.locator('#' + key)).toHaveValue(value)
        expect(posts).toHaveLength(0)
        await tabTo(page, page.locator('.form-submit button'), 'Shift+Tab')
        await page.keyboard.press('Enter')
        await expect(page.locator('.form-status.success')).toBeVisible()
        expect(posts).toHaveLength(1)
        expect(posts[0]).toMatchObject(draft)
        await expect(terms).toHaveAttribute('href', '/terms')
        await expect(terms).not.toHaveAttribute('target', '_blank')
        expect(await context.cookies()).toEqual([])
      })
    })
  }
}

for (const [width, height] of [[320, 568], [1366, 900]]) {
  test.describe(`Termos durante o envio em ${width}px`, () => {
    test.use({ locale: 'pt-BR', viewport: { width, height }, isMobile: width === 320, serviceWorkers: 'block' })
    for (const status of [200, 400]) {
      test(`mantém o foco visível após retorno e HTTP ${status}`, async ({ context, page, baseURL }) => {
        let release
        const pending = new Promise(resolve => { release = resolve })
        let posts = 0
        await context.routeWebSocket('**/*', socket => socket.close())
        await context.route('**/*', async route => {
          const request = route.request()
          const url = new URL(request.url())
          if (request.method() === 'POST' && url.pathname === '/webhooks/contact-message') {
            posts++
            await pending
            return route.fulfill({ status, json: { ok: status === 200 } })
          }
          return request.method() === 'GET' && url.origin === new URL(baseURL).origin
            ? route.continue() : route.abort()
        })
        await page.goto('/contact')
        await expect(page.locator('.cookie-close')).toBeVisible()
        for (const [key, value] of Object.entries(draft)) {
          await tabTo(page, page.locator('#' + key))
          await page.keyboard.insertText(value)
        }
        const terms = page.locator('.footer-bottom a[href^="/terms"]')
        const clear = () => terms.evaluate(el => {
          const r = el.getBoundingClientRect()
          const notice = document.querySelector('.cookie-consent-banner').getBoundingClientRect()
          const limit = r.left < notice.right && r.right > notice.left ? notice.top : innerHeight
          return el.matches(':focus-visible') && r.bottom + 7 <= limit &&
            r.top - 7 >= document.querySelector('.site-header').getBoundingClientRect().bottom &&
            el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        })
        try {
          await tabTo(page, page.locator('.form-submit button'))
          await page.keyboard.press('Enter')
          await expect(page.locator('fieldset')).toHaveAttribute('disabled', '')
          await tabTo(page, terms)
          await expect.poll(clear).toBe(true)
          const opened = context.waitForEvent('page')
          await page.keyboard.press('Enter')
          const legal = await opened
          await expect(legal.locator('.terms-page h1')).toBeVisible()
          await legal.close()
          await expect(terms).toBeFocused()
        } finally {
          release()
        }
        await expect(page.locator(status === 200 ? '.form-status.success' : '.form-status.error')).toBeVisible()
        await expect(terms).toBeFocused()
        await expect.poll(clear, { timeout: 2000 }).toBe(true)
        expect(posts).toBe(1)
      })
    }
  })
}
