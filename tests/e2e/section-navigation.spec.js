const { expect, test } = require('@playwright/test')

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173'
const sections = ['about', 'work', 'history', 'projects']

for (const width of [320, 390, 1440]) {
  test(`navega pelas seções pré-renderizadas sem JavaScript em ${width}px`, async ({ browser }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width, height: 900 },
      locale: 'en-US',
      serviceWorkers: 'block'
    })
    try {
      await context.routeWebSocket('**/*', (socket) => socket.close())
      await context.route('**/*', (route) => {
        const request = route.request()
        return new URL(request.url()).origin === new URL(baseURL).origin &&
          request.method() === 'GET'
          ? route.continue()
          : route.abort()
      })
      const page = await context.newPage()
      for (const [index, id] of sections.entries()) {
        await page.goto(baseURL)
        await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
        await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toHaveCount(1)
        await expect(page.locator('.menu-toggle')).toBeHidden()
        await expect(page.locator('.language-selector')).toBeHidden()
        const link = page.locator(`header a[href="/#${id}"]`)
        await expect(link).toBeVisible()
        for (const input of ['click', 'keyboard']) {
          if (input === 'click') {
            await link.click()
          } else {
            await page.goto(baseURL)
            for (let step = 0; step < index + 3; step += 1) {
              await page.keyboard.press('Tab')
            }
            await expect(link).toBeFocused()
            await page.keyboard.press('Enter')
          }
          await expect(page).toHaveURL(`${baseURL}/#${id}`)
          const section = page.locator(`#${id}`)
          await expect(section.getByRole('heading').first()).toBeInViewport()
          expect(await section.evaluate((element) => {
            const heading = element.querySelector('h2').getBoundingClientRect()
            const header = document.querySelector('header').getBoundingClientRect()
            return heading.top >= Math.max(0, header.bottom)
          })).toBe(true)
          await page.keyboard.press('Tab')
          expect(await section.evaluate((element) => element.contains(document.activeElement))).toBe(true)
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
        }
      }
    } finally {
      await context.close()
    }
  })
}
