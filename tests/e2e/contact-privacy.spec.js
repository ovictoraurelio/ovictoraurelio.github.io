const { test, expect } = require('@playwright/test')

const tabTo = async (page, control, key) => {
  for (let step = 0; step < 20 && !await control.evaluate(el => el.matches(':focus')); step++) {
    await page.keyboard.press(key)
  }
  await expect(control).toBeFocused()
}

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

      const paths = ['formulário', 'aviso', 'rodapé']
      for (const { source, blocked } of paths.flatMap(source =>
        [false, true].map(blocked => ({ source, blocked }))
      )) {
        const storage = blocked ? 'sem armazenamento' : 'com armazenamento'
        test(`${source} preserva o idioma escolhido e o rascunho ${storage}`, async ({ page, context, baseURL }) => {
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
          const footer = page.locator('.footer-bottom a').last()
          const cookieLink = notice.getByRole('link')
          const link = {
            formulário: form.getByRole('link'),
            aviso: cookieLink,
            rodapé: footer
          }[source]
          const dismiss = source === 'rodapé' && touch
          if (dismiss) await notice.locator('.cookie-close').tap()
          await expect(footer).toHaveAttribute('href', '/privacy')
          const submit = form.locator('button[type="submit"]')
          for (const [name, value] of Object.entries(draft)) {
            await form.locator('#' + name).fill(value)
          }
          const policyTitle = pt ? 'Política de Privacidade' : 'Privacy Policy'
          const warning = pt ? 'abre em nova aba' : 'opens in a new tab'
          const label = source === 'aviso' ? (pt ? 'Saiba mais' : 'Learn more') : policyTitle
          await expect(link).toHaveAccessibleName(`${label} (${warning})`)
          await expect(link).toHaveAttribute('target', '_blank')
          await expect(link).toHaveAttribute('rel', /\bnoopener\b/)
          await expect(link).toHaveAttribute('rel', /\bnoreferrer\b/)
          if (touch) {
            await link.evaluate(el => el.scrollIntoView({ block: 'center' }))
          } else {
            await page.keyboard.press('Tab')
            await expect(submit).toBeFocused()
            await page.keyboard.press('Tab')
            await expect(form.getByRole('link')).toBeFocused()
            if (source !== 'formulário') await tabTo(page, link, 'Tab')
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
          await expect(notice).toHaveCount(dismiss ? 0 : 1)
          if (!dismiss) await expect(notice).toBeVisible()
          expect(await context.cookies()).toEqual([])
          expect(posts).toHaveLength(0)
          for (const [name, value] of Object.entries(draft)) {
            await expect(form.locator('#' + name)).toHaveValue(value)
          }
          if (touch) {
            await submit.evaluate(el => el.scrollIntoView({ block: 'center' }))
            await submit.tap()
          } else {
            if (source !== 'formulário') await tabTo(page, form.getByRole('link'), 'Shift+Tab')
            await page.keyboard.press('Shift+Tab')
            await expect(submit).toBeFocused()
            await page.keyboard.press('Enter')
          }
          await expect(form.locator('.form-status.success')).toBeVisible()
          expect(posts).toHaveLength(1)
          expect(posts[0]).toMatchObject(draft)
          await expect(footer).toHaveAttribute('href', '/privacy')
          if (!dismiss) await expect(cookieLink).toHaveAttribute('href', '/privacy')
          for (const name of Object.keys(draft)) {
            await expect(form.locator('#' + name)).toHaveValue('')
          }
        })
      }
    })
  }
}

test('aviso e rodapé usam a mesma aba sem rascunho e ao sair do contato', async ({ page, context, baseURL }) => {
  await context.routeWebSocket('**/*', socket => socket.close())
  await context.route('**/*', route =>
    new URL(route.request().url()).origin === new URL(baseURL).origin && route.request().method() === 'GET'
      ? route.continue()
      : route.abort()
  )
  await page.goto('/contact')
  const notice = page.locator('.cookie-actions a')
  const footer = page.locator('.footer-bottom a').last()
  await expect(notice).toBeVisible()
  await page.locator('#message').fill(draft.message)
  for (const link of [notice, footer]) await expect(link).toHaveAttribute('target', '_blank')
  await page.locator('#message').clear()
  for (const link of [notice, footer]) await expect(link).toHaveAttribute('href', '/privacy')
  await page.locator('#email').fill(draft.email)
  await expect(notice).toHaveAttribute('target', '_blank')
  await page.locator('.site-header .brand').click()
  await expect(page).toHaveURL('/')
  for (const link of [notice, footer]) {
    await expect(link).toHaveAttribute('href', '/privacy')
    await expect(link).not.toHaveAttribute('target', '_blank')
    await link.click()
    await expect(page).toHaveURL('/privacy')
    await expect(page.locator('.privacy-page h1')).toBeVisible()
    expect(context.pages()).toHaveLength(1)
    await page.goBack()
    await expect(page).toHaveURL('/')
  }
  expect(await context.cookies()).toEqual([])
})
