const { test, expect } = require('@playwright/test')

for (const mobile of [true, false]) {
  for (const javaScriptEnabled of [false, true]) {
    const mode = javaScriptEnabled ? 'delayed startup' : 'no JavaScript'
    test(`contact with ${mode} on ${mobile ? 'mobile' : 'desktop'}`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({
        baseURL,
        javaScriptEnabled,
        locale: mobile ? 'en-US' : 'pt-BR',
        viewport: { width: mobile ? 390 : 1366, height: 844 },
        isMobile: mobile,
        hasTouch: mobile,
        serviceWorkers: 'block'
      })
      let release
      const gate = new Promise(resolve => { release = resolve })
      let held = false
      let submissions = 0
      let navigations = 0
      await context.routeWebSocket('**/*', socket => socket.close())
      await context.route('**/*', async route => {
        const request = route.request()
        const url = new URL(request.url())
        if (url.pathname === '/webhooks/contact-message' && request.method() === 'POST') {
          submissions++
          return route.fulfill({ json: { success: true } })
        }
        if (url.origin !== new URL(baseURL).origin || request.method() !== 'GET') return route.abort()
        if (request.isNavigationRequest() && ++navigations > 1) return route.abort()
        if (javaScriptEnabled && /^\/assets\/app\.[^/]+\.js$/.test(url.pathname)) {
          held = true
          await gate
        }
        return route.continue()
      })
      try {
        const page = await context.newPage()
        await page.goto('/contact', { waitUntil: 'commit' })
        const form = page.locator('.contact-form')
        const direct = page.locator('.contact-direct')
        const fields = form.locator('input, textarea')
        const submit = form.locator('button[type=submit]')
        await expect(direct).toBeVisible()
        await expect(direct).toHaveAttribute('href', 'mailto:' + (await direct.innerText()).trim())
        await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
        if (javaScriptEnabled) await expect.poll(() => held).toBe(true)
        expect(await fields.count()).toBe(4)
        for (const field of await fields.all()) expect(await field.isEditable()).toBe(false)
        await expect(submit).toBeDisabled()
        await expect(form).toContainText('formulário ainda não está disponível')
        const email = form.locator('a[href^="mailto:"]')
        await expect(email).toHaveAttribute('href', await direct.getAttribute('href'))
        await expect(email).toBeVisible()
        for (let i = 0; i < 24 && !(await direct.evaluate(el => el.matches(':focus'))); i++) {
          await page.keyboard.press('Tab')
        }
        await expect(direct).toBeFocused()
        await page.keyboard.press('Tab')
        await page.keyboard.press('Tab')
        await expect(email).toBeFocused()
        await page.keyboard.press('Tab')
        const privacy = form.locator('a[href^="/privacy"]')
        await expect(privacy).toBeFocused()
        expect(await privacy.evaluate(link => link.pathname)).toBe('/privacy')
        await page.keyboard.press('Shift+Tab')
        await expect(email).toBeFocused()
        expect(navigations).toBe(1)
        expect(submissions).toBe(0)
        if (!javaScriptEnabled) return

        release()
        await expect(submit).toBeEnabled()
        await expect(direct).toBeFocused()
        await expect(direct).toBeInViewport()
        await expect.poll(() => direct.evaluate(link => {
          const rect = link.getBoundingClientRect()
          return link.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
        })).toBe(true)
        await expect(email).toHaveCount(0)
        await expect(page.locator('html')).toHaveAttribute('lang', mobile ? 'en' : 'pt-BR')
        await expect(form).toContainText(mobile ? 'All fields are required' : 'Todos os campos são obrigatórios')
        for (const field of await fields.all()) await expect(field).toBeEditable()
        expect(submissions).toBe(0)
        await form.locator('#name').fill('Local Fixture')
        await form.locator('#phone').fill('5550100')
        await form.locator('#email').fill('local@example.invalid')
        await form.locator('#message').fill('Local test')
        if (mobile) await submit.tap()
        else await form.locator('#email').press('Enter')
        await expect(form.locator('.form-status.success')).toBeVisible()
        expect(submissions).toBe(1)
        expect(navigations).toBe(1)
      } finally {
        release()
        await context.close()
      }
    })
  }
}
