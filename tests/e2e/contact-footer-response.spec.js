const { test, expect } = require('@playwright/test')

const tabTo = async (page, target) => {
  for (let i = 0; i < 35 && !await target.evaluate(el => el.matches(':focus')); i++) {
    await page.keyboard.press('Tab')
  }
  await expect(target).toBeFocused()
}

const position = link => link.evaluate(el => {
  const rect = el.getBoundingClientRect()
  const banner = document.querySelector('.cookie-consent-banner').getBoundingClientRect()
  const limit = rect.right > banner.left && rect.left < banner.right ? banner.top : innerHeight
  const style = getComputedStyle(el)
  const gap = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
  return {
    scroll: scrollY,
    message: document.querySelector('#message').getBoundingClientRect().top,
    link: rect.top,
    visible: el.matches(':focus-visible') && gap > 0 && rect.bottom + gap <= limit &&
      rect.top - gap >= document.querySelector('.site-header').getBoundingClientRect().bottom &&
      el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
  }
})

for (const locale of ['pt-BR', 'en-US']) {
  test.describe(`leitura no rodapé em ${locale}`, () => {
    test.use({ locale, viewport: { width: 1366, height: 900 }, serviceWorkers: 'block' })

    for (const path of ['terms', 'privacy']) {
      for (const status of [200, 400]) {
        test(`preserva a leitura e o foco em ${path} após rolar e receber HTTP ${status}`, async ({ page, context, baseURL }) => {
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
          const fields = { name: 'Teste Local', phone: '00000000000', email: 'teste@example.invalid', message: 'Ação\nCafé' }
          for (const [key, value] of Object.entries(fields)) {
            await tabTo(page, page.locator('#' + key))
            await page.keyboard.insertText(value)
          }

          const link = page.locator(`.footer-bottom a[href^="/${path}"]`)
          let reading
          let legal
          try {
            await tabTo(page, page.locator('.form-submit button'))
            const before = await position(link)
            await page.keyboard.press('Enter')
            await expect(page.locator('fieldset')).toHaveAttribute('disabled', '')
            expect(await position(link)).toEqual(before)
            await tabTo(page, link)
            const start = await page.evaluate(() => scrollY)
            await page.mouse.move(200, 360)
            await page.mouse.wheel(0, -10)
            await expect.poll(() => page.evaluate(() => scrollY)).toBe(start - 10)
            reading = await position(link)
            expect(reading.visible).toBe(true)
            const opened = context.waitForEvent('page')
            await page.keyboard.press('Enter')
            legal = await opened
            await expect(legal.locator(`.${path}-page h1`)).toBeVisible()
          } finally {
            release()
          }
          await expect(page.locator(status === 200 ? '.form-status.success' : '.form-status.error')).toBeAttached()
          await legal.close()
          await expect(link).toBeFocused()
          expect(await position(link)).toEqual(reading)
          expect(posts).toBe(1)
        })
      }
    }
  })
}

for (const locale of ['pt-BR', 'en-US']) {
  test.describe(`resposta ampliada em ${locale}`, () => {
    test.use({ locale, viewport: { width: 1101, height: 900 }, serviceWorkers: 'block' })

    test('separa as linhas do erro e do sucesso com texto a 24px', async ({ page, context, baseURL }) => {
      let posts = 0
      await context.routeWebSocket('**/*', socket => socket.close())
      await context.route('**/*', route => {
        const request = route.request()
        const url = new URL(request.url())
        if (request.method() === 'POST' && url.pathname === '/webhooks/contact-message') {
          posts++
          return route.fulfill({ status: posts === 1 ? 400 : 200, json: { ok: posts === 2 } })
        }
        return request.method() === 'GET' && url.origin === new URL(baseURL).origin
          ? route.continue() : route.abort()
      })
      await page.goto('/contact')
      await expect(page.locator('.cookie-close')).toBeVisible()
      // Enlarge only the text. Keep the layout and line height under test.
      await page.addStyleTag({ content: '.contact-form .form-status { font-size: 24px }' })
      const fields = { name: 'Teste Local', phone: '00000000000', email: 'teste@example.invalid', message: 'Ação\nCafé' }
      for (const [key, value] of Object.entries(fields)) await page.locator('#' + key).fill(value)

      for (const role of ['alert', 'status']) {
        await page.locator('.form-submit button').click()
        const result = page.locator(`.form-status[role="${role}"]`)
        await expect(result).toBeVisible()
        const lines = await result.evaluate(el => {
          const range = document.createRange()
          range.selectNodeContents(el)
          return [...range.getClientRects()].map(({ top, bottom }) => ({ top, bottom }))
        })
        expect(lines.length).toBeGreaterThan(1)
        for (let i = 1; i < lines.length; i++) {
          expect.soft(lines[i].top - lines[i - 1].bottom, role).toBeGreaterThan(0)
        }
      }
      expect(posts).toBe(2)
    })
  })
}

function footerTouch(width, height) {
  test.use({ locale: 'pt-BR', viewport: { width, height }, hasTouch: true, isMobile: true, serviceWorkers: 'block' })

  const center = link => link.evaluate(el => {
    const rect = el.getBoundingClientRect()
    const x = rect.x + rect.width / 2
    const y = rect.y + rect.height / 2
    const header = document.querySelector('.site-header').getBoundingClientRect()
    const notice = document.querySelector('.cookie-consent-banner').getBoundingClientRect()
    const limit = rect.right > notice.left && rect.left < notice.right ? notice.top : innerHeight
    const gap = el.matches(':focus-visible') ? 7 : 0
    return { x, y, free: rect.top - gap >= header.bottom && rect.bottom + gap <= limit && el.contains(document.elementFromPoint(x, y)) }
  })

  for (const path of ['terms', 'privacy']) {
    for (const status of [200, 400]) {
      test(`permite tocar em ${path} novamente após HTTP ${status} sem dispensar o aviso`, async ({ page, context, baseURL }) => {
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
        const fields = { name: 'Teste Local', phone: '00000000000', email: 'teste@example.invalid', message: 'Ação\nCafé' }
        for (const [key, value] of Object.entries(fields)) {
          await tabTo(page, page.locator('#' + key))
          await page.keyboard.insertText(value)
        }
        const link = page.locator(`.footer-bottom a[href^="/${path}"]`)
        let legal
        try {
          await tabTo(page, page.locator('.form-submit button'))
          const footer = page.locator('.site-footer')
          const top = () => footer.evaluate(el => el.getBoundingClientRect().top + scrollY)
          const initial = await top()
          await page.keyboard.press('Enter')
          await expect(page.locator('fieldset')).toHaveAttribute('disabled', '')
          if (width > 600) expect(await top()).toBe(initial)
          await tabTo(page, link)
          const before = await center(link)
          expect(before.free).toBe(true)
          const opened = context.waitForEvent('page')
          await page.touchscreen.tap(before.x, before.y)
          legal = await opened
          await expect(legal.locator(`.${path}-page h1`)).toBeVisible()
        } finally {
          release()
        }
        await expect(page.locator(status === 200 ? '.form-status.success' : '.form-status.error')).toBeAttached()
        await legal.close()
        await expect(page.locator('.cookie-close')).toBeVisible()
        for (const [key, value] of Object.entries(fields)) {
          await expect(page.locator('#' + key)).toHaveValue(status === 200 ? '' : value)
        }
        const after = await center(link)
        expect(after.free).toBe(true)
        const next = status === 400 ? context.waitForEvent('page') : page
        await page.touchscreen.tap(after.x, after.y)
        const destination = await next
        await expect(destination.locator(`.${path}-page h1`)).toBeVisible()
        await expect(page.locator('.cookie-close')).toBeVisible()
        expect(posts).toBe(1)
      })
    }
  }
}

test.describe('toque no rodapé durante o envio', () => footerTouch(320, 568))
for (const width of [601, 801, 1100]) {
  test.describe(`toque no rodapé em ${width}px`, () => footerTouch(width, 800))
}

for (const height of [240, 260]) {
  test.describe(`rodapé sem rascunho em 601 × ${height}`, () => {
    test.use({ locale: 'pt-BR', viewport: { width: 601, height }, serviceWorkers: 'block' })

    test('mantém Contato e Termos livres ao avançar e voltar com o aviso aberto', async ({ page, context, baseURL }) => {
      await context.routeWebSocket('**/*', socket => socket.close())
      await context.route('**/*', route => {
        const request = route.request()
        return request.method() === 'GET' && new URL(request.url()).origin === new URL(baseURL).origin
          ? route.continue() : route.abort()
      })
      await page.goto('/contact')
      const close = page.locator('.cookie-close')
      await expect(close).toBeVisible()
      const contact = page.locator('.footer-bottom a[href="/contact"]')
      const terms = page.locator('.footer-bottom a[href="/terms"]')
      await tabTo(page, contact)
      expect((await position(contact)).visible).toBe(true)
      await page.keyboard.press('Tab')
      expect((await position(terms)).visible).toBe(true)
      await page.keyboard.press('Shift+Tab')
      expect((await position(contact)).visible).toBe(true)
      await tabTo(page, close)
      await page.keyboard.press('Enter')
      await expect(close).toHaveCount(0)
      expect(await context.cookies()).toEqual([])
    })
  })
}

for (const height of [320, 360, 390]) {
  test.describe(`toque no rodapé em 601 × ${height}`, () => footerTouch(601, height))
}

for (const height of [441, 800]) {
  test.describe(`aviso ampliado em 801 × ${height}`, () => {
    test.use({ locale: 'pt-BR', viewport: { width: 801, height }, serviceWorkers: 'block' })

    test('mantém Termos e a dispensa acessíveis com rascunho e texto a 28px', async ({ page, context, baseURL }) => {
      await context.routeWebSocket('**/*', socket => socket.close())
      await context.route('**/*', route => {
        const request = route.request()
        return request.method() === 'GET' && new URL(request.url()).origin === new URL(baseURL).origin
          ? route.continue() : route.abort()
      })
      await page.goto('/contact')
      const close = page.locator('.cookie-close')
      await expect(close).toBeVisible()
      await page.addStyleTag({ content: '.cookie-consent-banner :is(h2, p, button, a), .footer-bottom { font-size: 28px !important }' })
      await expect(page.locator('.cookie-consent-banner p')).toHaveCSS('font-size', '28px')
      await tabTo(page, page.locator('#message'))
      await page.keyboard.insertText('Rascunho local')
      const terms = page.locator('.footer-bottom a[href^="/terms"]')
      await tabTo(page, terms)
      expect((await position(terms)).visible).toBe(true)
      await tabTo(page, close)
      expect(await close.evaluate(el => {
        const rect = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
      })).toBe(true)
      await page.keyboard.press('Enter')
      await expect(close).toHaveCount(0)
      await expect(page.locator('#message')).toHaveValue('Rascunho local')
      expect(await context.cookies()).toEqual([])
    })
  })
}
