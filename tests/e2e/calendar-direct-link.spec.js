const { test, expect } = require('@playwright/test')

for (const scenario of [
  {
    locale: 'pt-BR',
    width: 320,
    height: 568,
    id: 'roam-30min',
    path: '',
    error: 'A agenda não carregou'
  },
  {
    locale: 'en-US',
    width: 390,
    height: 844,
    id: 'roam-1hora',
    path: '1-hora',
    error: 'The calendar couldn’t load'
  }
]) {
  const { locale, width, height, id, path, error } = scenario
  test.describe(`Link direto da agenda em ${locale}`, () => {
    test.use({ locale, viewport: { width, height }, serviceWorkers: 'block' })

    for (const result of ['falha', 'tempo esgotado', 'sucesso']) {
      test(`Enter abre a duração escolhida após ${result}`, async ({
        page,
        context,
        baseURL
      }) => {
        const destination = 'https://ro.am/ovictoraurelio/' + path
        const visits = []
        const script = Promise.withResolvers()
        await context.routeWebSocket('**/*', (socket) => socket.close())
        await context.route('**/*', (route) => {
          const request = route.request()
          if (request.url() === 'https://ro.am/lobbylinks/embed.js') {
            script.resolve(route)
            return
          }
          if (request.url() === destination) {
            visits.push(request.url())
            return route.fulfill({ contentType: 'text/html', body: 'Mock' })
          }
          return new URL(request.url()).origin === new URL(baseURL).origin &&
            request.method() === 'GET'
            ? route.continue()
            : route.abort()
        })
        await page.goto('/calendar')
        await expect(page.locator('.cookie-consent-banner')).toBeVisible()
        const duration = page.locator('#' + id)
        for (
          let i = 0;
          i < 15 && !(await duration.evaluate((el) => el.matches(':focus')));
          i++
        ) {
          await page.keyboard.press('Tab')
        }
        await expect(duration).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(page.locator('.calendar-panel-heading h2')).toBeFocused()
        await page.keyboard.press('Tab')
        await page.keyboard.press('Tab')
        const link = page.locator('.calendar-panel a')
        const checkFocus = async () => {
          await expect(link).toBeFocused()
          expect(
            await link.evaluate((el) => {
              const rect = el.getBoundingClientRect()
              const notice = document.querySelector('.cookie-consent-banner')
              return (
                el.matches(':focus-visible') &&
                rect.top >
                  document.querySelector('header').getBoundingClientRect()
                    .bottom &&
                rect.bottom < notice.getBoundingClientRect().top
              )
            })
          ).toBe(true)
        }
        await checkFocus()
        await expect(page.locator('#roam-booking')).toHaveAttribute(
          'aria-busy',
          'true'
        )
        const route = await script.promise
        if (result === 'sucesso') {
          await route.fulfill({
            contentType: 'application/javascript',
            body: 'window.Roam = { initLobbyEmbed: ({ onSizeChange }) => onSizeChange(300, 640) }'
          })
          await expect(page.locator('#roam-booking')).toHaveAttribute(
            'aria-busy',
            'false'
          )
          await expect(page.getByRole('status')).toHaveCount(0)
        } else {
          if (result === 'falha') await route.abort()
          await expect(page.getByRole('status')).toContainText(error)
          if (result === 'tempo esgotado') await route.abort()
        }
        await checkFocus()
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
        const popup = context.waitForEvent('page')
        await page.keyboard.press('Enter')
        const tab = await popup
        await expect(tab).toHaveURL(destination)
        expect(
          await tab.evaluate(() => !window.opener && !document.referrer)
        ).toBe(true)
        expect(visits).toEqual([destination])
        expect(context.pages()).toHaveLength(2)
      })
    }
  })
}
