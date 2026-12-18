const { test, expect } = require('@playwright/test')

const draft = {
  name: 'Teste Sintético',
  phone: '00000000000',
  email: 'draft@example.invalid',
  message: 'Ação fictícia\nSegunda linha com café.'
}

for (const locale of ['pt-BR', 'en-US']) {
  for (const touch of [false, true]) {
    test.describe(`consulta da política em ${locale} por ${touch ? 'toque' : 'teclado'}`, () => {
      test.use({
        locale, hasTouch: touch, isMobile: touch, serviceWorkers: 'block',
        viewport: touch ? { width: 390, height: 844 } : { width: 1366, height: 900 }
      })

      test('preserva o rascunho e só envia quando solicitado', async ({ page, context, baseURL }) => {
        const posts = []
        await context.routeWebSocket('**/*', socket => socket.close())
        await context.route('**/*', route => {
          const request = route.request()
          const url = new URL(request.url())
          if (request.method() === 'POST' && url.pathname === '/webhooks/contact-message') {
            posts.push(request.postDataJSON())
            return route.fulfill({ json: { ok: true } })
          }
          return url.origin === new URL(baseURL).origin && request.method() === 'GET'
            ? route.continue()
            : route.abort()
        })

        await page.goto('/contact')
        const notice = page.locator('.cookie-consent-banner')
        await expect(notice).toBeVisible()
        const form = page.locator('.contact-form')
        const link = form.locator('a[href="/privacy"]')
        const submit = form.locator('button[type="submit"]')
        for (const [name, value] of Object.entries(draft)) {
          await form.locator('#' + name).fill(value)
        }

        if (touch) {
          await link.evaluate(el => el.scrollIntoView({ block: 'center' }))
        } else {
          await page.keyboard.press('Tab')
          await expect(submit).toBeFocused()
          await page.keyboard.press('Tab')
          await expect(link).toBeFocused()
        }
        const opensTab = await link.getAttribute('target') === '_blank'
        const pending = opensTab && context.waitForEvent('page')
        if (touch) await link.tap()
        else await page.keyboard.press('Enter')

        const policy = opensTab ? await pending : page
        await expect(policy).toHaveURL('/privacy')
        await expect(policy.locator('.privacy-page h1')).toHaveText(
          locale === 'pt-BR' ? 'Política de Privacidade' : 'Privacy Policy'
        )
        if (opensTab) {
          await expect(link).toHaveAccessibleName(
            locale === 'pt-BR' ? /abre em nova aba/ : /opens in a new tab/
          )
          expect(await policy.evaluate(() => !window.opener && !document.referrer)).toBe(true)
          await policy.close()
        } else {
          await page.goBack()
        }

        await expect(page).toHaveURL('/contact')
        await expect(notice).toBeVisible()
        expect(await context.cookies()).toEqual([])
        expect(posts).toHaveLength(0)
        for (const [name, value] of Object.entries(draft)) {
          await expect(form.locator('#' + name)).toHaveValue(value)
        }
        if (touch) {
          await submit.evaluate(el => el.scrollIntoView({ block: 'center' }))
          await submit.tap()
        } else {
          await page.keyboard.press('Shift+Tab')
          await expect(submit).toBeFocused()
          await page.keyboard.press('Enter')
        }
        await expect(form.locator('.form-status.success')).toBeVisible()
        expect(posts).toHaveLength(1)
        expect(posts[0]).toMatchObject(draft)
        for (const name of Object.keys(draft)) {
          await expect(form.locator('#' + name)).toHaveValue('')
        }
      })
    })
  }
}
