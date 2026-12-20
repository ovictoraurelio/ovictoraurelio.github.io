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

for (const failure of ['HTTP 400', 'network']) {
  test(`preserva o texto local e normaliza só o pedido após ${failure}`, async ({ page, context, baseURL }) => {
    const requests = []
    let release
    const pending = new Promise(resolve => { release = resolve })
    await context.routeWebSocket('**/*', socket => socket.close())
    await context.route('**/*', async route => {
      const request = route.request()
      if (new URL(request.url()).origin === new URL(baseURL).origin && request.method() === 'GET') return route.continue()
      if (request.url() !== endpoint || request.method() !== 'POST') return route.abort()
      const ordinal = requests.push(request)
      if (ordinal === 1) {
        await pending
        if (failure === 'network') return route.abort('failed')
        return route.fulfill({ status: 400, json: {} })
      }
      return route.fulfill({ status: 200, json: {} })
    })
    await page.goto('/contact')
    const draft = ['  Teste   Local ', ' 555  0100 ', 'test@example.invalid', '  Olá!\n\n    Reunião   às 10h\n\tPlano  B  ']
    const payload = {
      name: 'Teste Local',
      phone: '555 0100',
      email: 'test@example.invalid',
      message: 'Olá!\n\n Reunião às 10h\n Plano B'
    }
    const fields = page.locator('.contact-form input, .contact-form textarea')
    const values = () => fields.evaluateAll(elements => elements.map(el => el.value))
    for (const [i, value] of draft.entries()) await fields.nth(i).fill(value)
    expect(await values()).toEqual(draft)
    const button = page.locator('.form-submit button')
    await page.keyboard.press('Tab')
    await expect(button).toBeFocused()
    await page.keyboard.press('Enter')
    try {
      await expect(button).toBeDisabled()
      await expect.poll(() => requests.length).toBe(1)
      expect(requests[0].postDataJSON()).toMatchObject(payload)
      expect.soft(await values()).toEqual(draft)
    } finally {
      release()
    }
    const status = page.locator('.form-status')
    await expect(status).toHaveAttribute('role', 'alert')
    const response = await requests[0].response()
    if (failure === 'network') expect(requests[0].failure()).toBeTruthy()
    else expect(response.status()).toBe(400)
    expect(await values()).toEqual(draft)
    await expect(button).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(page.locator('#message')).toBeFocused()
    await page.keyboard.press('Control+End')
    await page.keyboard.insertText('  amanhã')
    expect(await values()).toEqual([...draft.slice(0, 3), draft[3] + '  amanhã'])
    await page.keyboard.press('Tab')
    expect(requests).toHaveLength(1)
    await page.keyboard.press('Space')
    await expect(status).toHaveAttribute('role', 'status')
    expect(requests).toHaveLength(2)
    expect((await requests[1].response()).status()).toBe(200)
    expect(requests[1].postDataJSON()).toMatchObject({ ...payload, message: payload.message + ' amanhã' })
    expect(await values()).toEqual(['', '', '', ''])
  })
}

test.describe('reenvio por toque com o aviso aberto', () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true })

  for (const code of [200, 400]) {
    test(`mostra a resposta HTTP ${code} após editar o rascunho`, async ({ page, context, baseURL }) => {
      const requests = []
      let release
      const pending = new Promise(resolve => { release = resolve })
      await context.routeWebSocket('**/*', socket => socket.close())
      await context.route('**/*', async route => {
        const request = route.request()
        if (request.method() === 'GET' && new URL(request.url()).origin === new URL(baseURL).origin) return route.continue()
        if (request.method() !== 'POST' || request.url() !== endpoint) return route.abort()
        const ordinal = requests.push(request)
        if (ordinal === 2) await pending
        return route.fulfill({ status: ordinal === 1 ? 400 : code, json: {} })
      })
      await page.goto('/contact')
      const fields = page.locator('form input, form textarea')
      for (const [i, value] of ['Test', '5550100', 'test@example.invalid', 'Olá!'].entries()) {
        await fields.nth(i).fill(value)
      }
      const button = page.locator('.form-submit button')
      const status = page.locator('.form-status')
      const tap = async locator => {
        const { x, y, width, height } = await locator.boundingBox()
        const point = { x: x + width / 2, y: y + height / 2 }
        expect(await locator.evaluate((el, p) => el.contains(document.elementFromPoint(p.x, p.y)), point)).toBe(true)
        await page.touchscreen.tap(point.x, point.y)
      }
      await button.evaluate(el => el.scrollIntoView({ block: 'center' }))
      await tap(button)
      await expect(status).toHaveAttribute('role', 'alert')
      const message = page.locator('#message')
      await button.evaluate(el => el.scrollIntoView({ block: 'center' }))
      await tap(message)
      await expect(message).toBeFocused()
      await page.keyboard.insertText('  revisão')
      await page.evaluate(() => new Promise(requestAnimationFrame))
      await tap(button)
      try {
        await expect(button).toBeDisabled()
        await expect(status).toHaveCount(0)
        await page.evaluate(() => new Promise(requestAnimationFrame))
      } finally {
        release()
      }
      await expect(status).toHaveAttribute('role', code === 200 ? 'status' : 'alert')
      expect(requests).toHaveLength(2)
      expect((await requests[1].response()).status()).toBe(code)
      await expect(button).not.toBeFocused()
      expect(await status.evaluate(async el => {
        await new Promise(requestAnimationFrame)
        const range = document.createRange()
        range.selectNodeContents(el)
        const text = range.getBoundingClientRect()
        return text.height > 0 &&
          text.top >= document.querySelector('.site-header').getBoundingClientRect().bottom &&
          text.bottom <= document.querySelector('.cookie-consent-banner').getBoundingClientRect().top
      })).toBe(true)
    })
  }
})

for (const code of [200, 400, 'network']) {
  test(`atualiza o idioma do resultado sem reenviar após ${code}`, async ({ page, context, baseURL }) => {
    const requests = []
    await context.routeWebSocket('**/*', socket => socket.close())
    await context.route('**/*', route => {
      const request = route.request()
      if (request.method() === 'GET' && new URL(request.url()).origin === new URL(baseURL).origin) return route.continue()
      if (request.method() !== 'POST' || request.url() !== endpoint) return route.abort()
      requests.push(request)
      if (code === 'network') return route.abort('failed')
      return route.fulfill({ status: code, json: { message: 'Untrusted fixture' } })
    })
    await page.goto('/contact')
    const draft = ['Teste', '5550100', 'test@example.invalid', 'Olá!\n  Revisão  técnica']
    const fields = page.locator('form input, form textarea')
    for (const [i, value] of draft.entries()) await fields.nth(i).fill(value)
    await page.keyboard.press('Tab')
    await expect(page.locator('form button')).toBeFocused()
    await page.keyboard.press('Enter')

    const success = code === 200
    const result = page.locator('form').getByRole(success ? 'status' : 'alert')
    const pt = success
      ? 'Sua mensagem foi enviada com sucesso! Entrarei em contato em breve.'
      : 'Ocorreu um erro ao enviar sua mensagem. Por favor, tente novamente mais tarde.'
    const en = success
      ? 'Your message has been sent successfully! I will get back to you soon.'
      : 'There was an error sending your message. Please try again later.'
    await expect(result).toHaveText(pt)
    for (const [name, lang, text] of [['English', 'en', en], ['Português', 'pt-BR', pt]]) {
      const choice = page.getByRole('button', { name, exact: true })
      await choice.press('Enter')
      await expect(page.locator('html')).toHaveAttribute('lang', lang)
      await expect(result).toHaveText(text)
      await expect(choice).toBeFocused()
      expect(await fields.evaluateAll(els => els.map(el => el.value))).toEqual(success ? ['', '', '', ''] : draft)
      expect(requests).toHaveLength(1)
    }
  })
}
