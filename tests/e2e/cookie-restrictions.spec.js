const { test, expect } = require('@playwright/test')

test.use({ serviceWorkers: 'block' })

for (const restriction of ['read', 'write', 'ignored', 'bothWithoutSession']) {
  test(`aviso funciona com armazenamento restrito (${restriction})`, async ({ page, baseURL }) => {
    const errors = []
    page.on('pageerror', error => errors.push(error.name))
    page.on('console', message => {
      if (message.type() === 'error' && message.text().includes('SecurityError')) {
        errors.push('SecurityError')
      }
    })
    await page.context().routeWebSocket('**/*', socket => socket.close())
    await page.route('**/*', route => {
      const request = route.request()
      if (request.method() === 'GET' && new URL(request.url()).origin === new URL(baseURL).origin) {
        return route.continue()
      }
      return route.fulfill({ body: '' })
    })
    await page.addInitScript(mode => {
      const denied = () => { throw new DOMException('Storage blocked', 'SecurityError') }
      const cookie = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie')
      const both = mode === 'bothWithoutSession'
      Object.defineProperty(document, 'cookie', {
        get: both || mode === 'read' ? denied : cookie.get,
        set: both || mode === 'write' ? denied : mode === 'ignored' ? () => {} : cookie.set
      })
      if (both) Object.defineProperty(window, 'sessionStorage', { get: denied })
    }, restriction)

    await page.goto('/home')
    const banner = page.locator('.cookie-consent-banner')
    await expect(page.getByRole('searchbox')).toBeVisible()
    expect(errors).toEqual([])
    await banner.locator('a').click()
    await expect(page.locator('.privacy-page h1')).toBeVisible()
    await page.goBack()
    await banner.locator('.cookie-actions button').click()
    expect(errors).toEqual([])
    await expect(banner).toBeHidden()
    const cookies = await page.context().cookies()
    expect(cookies.some(cookie => cookie.name === 'cookiesAccepted')).toBe(restriction === 'read')

    await page.reload()
    await expect(banner).toBeVisible()
    await banner.locator('.cookie-close').click()
    await expect(banner).toBeHidden()
    await page.reload()
    await page.waitForFunction(() => document.querySelector('#app').__vue_app__)
    await expect(banner).toBeVisible({ visible: restriction === 'bothWithoutSession' })
    expect(errors).toEqual([])
  })
}
