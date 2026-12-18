const { test, expect } = require('@playwright/test')

async function checkFocus(control, label) {
  await expect(control).toBeFocused()
  await expect.poll(() => control.evaluate(el => {
    const rect = el.getBoundingClientRect()
    const css = getComputedStyle(el)
    const ring = parseFloat(css.outlineWidth) + parseFloat(css.outlineOffset)
    const header = document.querySelector('header').getBoundingClientRect()
    const banner = document.querySelector('.cookie-consent-banner').getBoundingClientRect()
    return el.matches(':focus-visible') && css.outlineStyle !== 'none' &&
      rect.top - ring >= header.bottom && rect.bottom + ring <= banner.top &&
      rect.left - ring >= 0 && rect.right + ring <= innerWidth &&
      el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
  })).toBe(true)
  if (label) {
    expect(await label.evaluate(el => {
      const rect = el.getBoundingClientRect()
      return rect.top >= document.querySelector('header').getBoundingClientRect().bottom &&
        rect.bottom <= document.querySelector('.cookie-consent-banner').getBoundingClientRect().top
    })).toBe(true)
  }
}

for (const locale of ['pt-BR', 'en-US']) {
  for (const [width, height] of [[320, 568], [390, 844]]) {
    test(`busca e retorno por teclado com aviso aberto em ${locale}, ${width}x${height}`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({
        locale, viewport: { width, height }, hasTouch: true, serviceWorkers: 'block'
      })
      try {
        await context.routeWebSocket('**/*', socket => socket.close())
        await context.route('**/*', route => {
          const request = route.request()
          if (new URL(request.url()).origin === new URL(baseURL).origin && request.method() === 'GET')
            return route.continue()
          if (request.isNavigationRequest()) return route.fulfill({ contentType: 'text/html', body: 'stub' })
          return route.abort()
        })
        const page = await context.newPage()
        const key = value => page.keyboard.press(value)
        await page.goto(baseURL)
        await expect(page.locator('.cookie-consent-banner')).toBeVisible()
        await expect(page.locator('html')).toHaveAttribute('lang', locale === 'pt-BR' ? 'pt-BR' : 'en')
        for (let i = 0; i < 8 && !await page.locator('.menu-toggle:focus').count(); i++) await key('Tab')
        await expect(page.locator('.menu-toggle')).toBeFocused()
        await key('Enter')
        for (let i = 0; i < 3; i++) await key('Tab')
        await expect(page.locator('nav a[href="/#projects"]')).toBeFocused()
        await key('Enter')
        await expect(page.locator('#projects')).toBeFocused()
        await key('Tab')
        const search = page.getByRole('searchbox')
        const label = page.locator('label[for="project-search"]')
        await checkFocus(search, label)
        await page.keyboard.type('a')
        const buttons = page.locator('.project-search-controls button')
        const first = page.locator('#project-absens')
        const second = page.locator('#project-nutricao-total')
        await expect(second.locator('h3')).toHaveText('Nutrição Total')
        const steps = [
          [buttons.first()], [buttons.last()],
          [first.locator('.project-actions a'), first.locator('h3')],
          [first.locator('.project-details-toggle'), first.locator('h3')],
          [second.locator('.project-actions a'), second.locator('h3')]
        ]
        for (const [control, title] of steps) {
          await key('Tab')
          await checkFocus(control, title)
        }
        const [popup] = await Promise.all([page.waitForEvent('popup'), key('Enter')])
        await expect(popup).toHaveURL('http://septomobile.com.br/nutricaototal/')
        await popup.close()
        await key('Tab')
        await checkFocus(second.locator('.project-details-toggle'), second.locator('h3'))
        for (const [control, title] of steps.reverse()) {
          await key('Shift+Tab')
          await checkFocus(control, title)
        }
        await key('Shift+Tab')
        await checkFocus(search, label)
        await expect(search).toHaveValue('a')
        await expect(page).toHaveURL(/projectSearch=a#projects$/)
        await expect(page.locator('.cookie-consent-banner')).toBeVisible()
      } finally {
        await context.close()
      }
    })
  }
}
