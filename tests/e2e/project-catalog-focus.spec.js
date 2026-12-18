const { test, expect } = require('@playwright/test')

async function checkFocus(control) {
  await expect(control).toBeFocused()
  const visible = await control.evaluate(async el => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const rect = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    const ring = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth)
    const banner = document.querySelector('.cookie-consent-banner')?.getBoundingClientRect()
    const header = document.querySelector('header').getBoundingClientRect()
    const clear = !banner || rect.bottom + ring <= banner.top ||
      rect.right + ring <= banner.left || rect.left - ring >= banner.right
    return document.activeElement === el && el.matches(':focus-visible') &&
      style.outlineStyle !== 'none' && rect.top - ring >= header.bottom &&
      rect.bottom + ring <= innerHeight && rect.left - ring >= 0 &&
      rect.right + ring <= innerWidth && clear &&
      [0.15, 0.5, 0.85].every(x => el.contains(document.elementFromPoint(
        rect.left + rect.width * x, rect.top + rect.height / 2
      )))
  })
  expect(visible, control.toString()).toBe(true)
}

for (const locale of ['pt-BR', 'en-US']) {
  for (const [width, height] of [[320, 568], [390, 844], [1366, 900]]) {
    for (const open of [true, false]) {
      test(`catálogo sem filtro em ${locale}, ${width}px, aviso ${open ? 'aberto' : 'fechado'}`, async ({ browser, baseURL }) => {
        const context = await browser.newContext({
          locale, viewport: { width, height }, serviceWorkers: 'block'
        })
        try {
          await context.routeWebSocket('**/*', socket => socket.close())
          await context.route('**/*', route => {
            const req = route.request()
            return new URL(req.url()).origin === new URL(baseURL).origin && req.method() === 'GET'
              ? route.continue() : route.abort()
          })
          const page = await context.newPage()
          const key = button => page.keyboard.press(button)
          await page.goto(baseURL)
          const notice = page.locator('.cookie-consent-banner')
          await expect(notice).toBeVisible()
          if (!open) await notice.locator('.cookie-close').click()
          const search = page.getByRole('searchbox')
          for (let i = 0; i < 80 && !await page.locator('#project-search:focus').count(); i++)
            await key('Tab')
          await checkFocus(search)
          const actions = page.locator('.project-actions > *')
          const more = page.locator('.projects-more button')
          const walk = async (count, reverse = false) => {
            await expect(actions).toHaveCount(count)
            for (let i = 0; i < count; i++) {
              await key(reverse ? 'Shift+Tab' : 'Tab')
              await checkFocus(actions.nth(reverse ? count - 1 - i : i))
            }
          }
          await walk(6)
          await key('Tab')
          await checkFocus(more)
          await key('Enter')
          await expect(more).toHaveAttribute('aria-expanded', 'true')
          // Reach the same starting point whether expansion kept focus or moved it.
          for (let i = 0; i < 23 && !await page.locator('.projects-more button:focus').count(); i++)
            await key('Tab')
          await expect(more).toBeFocused()
          await walk(22, true)
          await key('Shift+Tab')
          await checkFocus(search)
          await walk(22)
          await key('Tab')
          await checkFocus(more)
          await key('Space')
          await expect(more).toHaveAttribute('aria-expanded', 'false')
          await key('Tab')
          await checkFocus(page.locator('.tools-details summary'))
          await key('Shift+Tab')
          await checkFocus(more)
          await key('Enter')
          await expect(actions).toHaveCount(22)
          await expect(notice).toHaveCount(open ? 1 : 0)
        } finally {
          await context.close()
        }
      })
    }
  }
}

for (const locale of ['pt-BR', 'en-US']) {
  for (const [width, height] of [[568, 320], [640, 440]]) {
    test.describe(`busca após a trajetória em ${locale}, ${width}x${height}`, () => {
      test.use({ locale, viewport: { width, height }, serviceWorkers: 'block' })

      test('mantém o foco visível na ida e na volta com o aviso aberto', async ({ page, context, baseURL }) => {
        await context.routeWebSocket('**/*', socket => socket.close())
        await context.route('**/*', route => {
          const req = route.request()
          return new URL(req.url()).origin === new URL(baseURL).origin && req.method() === 'GET'
            ? route.continue() : route.abort()
        })
        await page.goto(baseURL)
        await expect(page.locator('.cookie-consent-banner')).toBeVisible()
        const key = value => page.keyboard.press(value)
        const toggle = page.locator('.timeline button')
        const search = page.getByRole('searchbox')
        for (const expanded of [false, true]) {
          if (expanded) await key('Enter')
          await expect(toggle).toHaveAttribute('aria-expanded', String(expanded))
          for (let i = 0; i < 40 && !await page.locator('.timeline button:focus').count(); i++)
            await key('Tab')
          await expect(toggle).toBeFocused()
          await key('Tab')
          await checkFocus(search)
          await key('Shift+Tab')
          await expect(toggle).toBeFocused()
        }
        await key('Tab')
        await page.keyboard.type('Energia Consumida')
        await checkFocus(search)
        const buttons = page.locator('.project-search-controls button')
        const card = page.locator('#project-energia-consumida')
        const path = [search, buttons.first(), buttons.last(), card.locator('.project-actions a'), card.locator('.project-details-toggle')]
        for (const control of path.slice(1)) {
          await key('Tab')
          await checkFocus(control)
        }
        for (const control of path.slice(0, -1).reverse()) {
          await key('Shift+Tab')
          await checkFocus(control)
        }
        await expect(search).toHaveValue('Energia Consumida')
        await expect(page.locator('.cookie-consent-banner')).toBeVisible()
      })
    })
  }
}
