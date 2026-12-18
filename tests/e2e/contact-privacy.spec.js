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

      for (const blocked of [false, true]) {
        const storage = blocked ? 'sem armazenamento' : 'com armazenamento'
        test(`preserva o idioma escolhido e o rascunho ${storage}`, async ({ page, context, baseURL }) => {
          if (blocked) {
            await context.addInitScript(() => {
              for (const key of ['localStorage', 'sessionStorage']) {
                Object.defineProperty(window, key, {
                  get() { throw new DOMException('Storage unavailable', 'SecurityError') }
                })
              }
            })
          }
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
          const pt = locale === 'en-US'
          const choice = page.getByRole('button', { name: pt ? 'Português' : 'English', exact: true })
          await expect(choice).toHaveAttribute('aria-pressed', 'false')
          if (touch) await choice.tap()
          else {
            await choice.focus()
            await page.keyboard.press('Enter')
          }
          const heading = page.locator('.contact-page h1')
          const title = pt ? 'Qual é o próximo desafio?' : 'What’s the next challenge?'
          await expect(heading).toHaveText(title)
          const link = form.getByRole('link')
          const policyTitle = pt ? 'Política de Privacidade' : 'Privacy Policy'
          const warning = pt ? 'abre em nova aba' : 'opens in a new tab'
          await expect(link).toHaveAccessibleName(`${policyTitle} (${warning})`)
          await expect(link).toHaveAttribute('target', '_blank')
          await expect(link).toHaveAttribute('rel', /\bnoopener\b/)
          await expect(link).toHaveAttribute('rel', /\bnoreferrer\b/)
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
          const pending = context.waitForEvent('page')
          if (touch) await link.tap()
          else await page.keyboard.press('Enter')

          const policy = await pending
          await expect(policy.locator('.site-header.is-enhanced')).toBeVisible()
          await expect(policy.locator('.privacy-page h1')).toHaveText(policyTitle)
          await expect(policy.locator('.privacy-page h2').first()).toContainText(
            pt ? 'Coleta de Informações' : 'Information Collection'
          )
          await expect(policy).toHaveTitle(`${policyTitle} | Victor Aurélio`)
          await expect(policy).toHaveURL(pt ? '/privacy?lang=pt' : '/privacy?lang=en')
          expect(await policy.evaluate(() => !window.opener && !document.referrer)).toBe(true)
          await policy.close()

          if (!touch) await expect(link).toBeFocused()
          await expect(heading).toHaveText(title)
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
      }
    })
  }
}
