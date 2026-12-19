const { test, expect } = require('@playwright/test')

const profiles = [
  'https://www.linkedin.com/in/ovictoraurelio/',
  'https://github.com/ovictoraurelio',
  'https://instagram.com/ovictoraurelio'
]

async function checkLink(link) {
  await expect(link).toBeFocused()
  const visible = await link.evaluate((a) => {
    const rect = a.getBoundingClientRect()
    const style = getComputedStyle(a)
    const ring =
      parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
    const header = document.querySelector('header').getBoundingClientRect()
    const notice = document
      .querySelector('.cookie-consent-banner')
      .getBoundingClientRect()
    return (
      a.matches(':focus-visible') &&
      style.outlineStyle !== 'none' &&
      parseFloat(style.outlineWidth) >= 2 &&
      parseFloat(style.outlineOffset) >= 5 &&
      rect.left - ring >= 0 &&
      rect.right + ring <= innerWidth &&
      rect.top - ring >= header.bottom &&
      rect.bottom + ring <= innerHeight &&
      (rect.left - ring >= notice.right || rect.bottom + ring <= notice.top) &&
      a.contains(
        document.elementFromPoint(
          rect.x + rect.width / 2,
          rect.y + rect.height / 2
        )
      )
    )
  })
  expect(visible).toBe(true)
}

for (const [width, height, locale] of [
  [320, 568, 'pt-BR'],
  [390, 844, 'en-US'],
  [1440, 900, 'pt-BR']
]) {
  test.describe(`Rodapé da agenda em ${width}px`, () => {
    test.use({ locale, viewport: { width, height }, serviceWorkers: 'block' })

    for (const mode of [
      'sem seleção',
      'expansão',
      'perfil em foco',
      'leitura',
      ...(width === 320 ? ['perfil no fim da página', 'rolagem em etapas'] : [])
    ]) {
      test(`Marca e perfis com aviso aberto e ${mode}`, async ({
        page,
        context,
        baseURL
      }) => {
        const script = Promise.withResolvers()
        await context.routeWebSocket('**/*', (socket) => socket.close())
        await context.route('**/*', (route) => {
          const req = route.request()
          if (req.url() === 'https://ro.am/lobbylinks/embed.js') {
            script.resolve(route)
            return
          }
          if (profiles.includes(req.url()))
            return route.fulfill({ contentType: 'text/html', body: 'Mock' })
          return new URL(req.url()).origin === new URL(baseURL).origin &&
            req.method() === 'GET'
            ? route.continue()
            : route.abort()
        })
        await page.goto('/calendar')
        await expect(page.locator('.cookie-consent-banner')).toBeVisible()
        const tab = () => page.keyboard.press('Tab')
        const duration = page.locator('#roam-30min')
        for (
          let i = 0;
          i < 15 && !(await duration.evaluate((el) => el.matches(':focus')));
          i++
        )
          await tab()
        await expect(duration).toBeFocused()
        if (mode !== 'sem seleção') await page.keyboard.press('Enter')
        await tab()
        await tab()
        await tab()
        const brand = page.locator('footer .brand')
        const links = page.locator('.footer-links a')
        await checkLink(brand)
        if (mode !== 'sem seleção') {
          const reading = mode === 'leitura'
          const gradual = mode === 'rolagem em etapas'
          const atEnd = gradual || mode === 'perfil no fim da página'
          const profile = mode === 'perfil em foco' || atEnd
          if (reading || profile) {
            await tab()
            await checkLink(links.first())
          }
          if (atEnd) {
            let start = await page.evaluate(() => scrollY)
            await page.mouse.move(100, 180)
            if (gradual) {
              const end = await page.evaluate(
                () => document.documentElement.scrollHeight - innerHeight
              )
              await page.mouse.wheel(0, Math.floor((end - start) / 2))
              await page.waitForFunction((y) => scrollY > y, start)
              start = await page.evaluate(() => scrollY)
              expect(start).toBeLessThan(end)
              await checkLink(links.first())
            }
            await page.mouse.wheel(0, 430)
            await page.waitForFunction(
              (y) =>
                scrollY > y &&
                scrollY + innerHeight === document.documentElement.scrollHeight,
              start
            )
            await checkLink(links.first())
          }
          if (profile && width === 1440) {
            // At the bottom, a wheel event can fire without moving the page.
            const limit = await page.evaluate(() => scrollY)
            await page.mouse.move(100, 180)
            await page.mouse.wheel(0, 430)
            await page.evaluate(
              () =>
                new Promise((resolve) =>
                  requestAnimationFrame(() =>
                    requestAnimationFrame(() => resolve())
                  )
                )
            )
            expect(await page.evaluate(() => scrollY)).toBe(limit)
          }
          if (reading) {
            await page.mouse.move(100, 180)
            const start = await page.evaluate(() => scrollY)
            await page.mouse.wheel(0, -430)
            await page.waitForFunction((y) => scrollY < y, start)
          }
          const before = await page.evaluate(() => scrollY)
          const provider = await script.promise
          await provider.fulfill({
            contentType: 'application/javascript',
            body: `window.Roam = { initLobbyEmbed({ parentElement, onSizeChange }) {
              const frame = document.createElement('iframe')
              frame.srcdoc = '<p>Mock</p>'
              parentElement.append(frame)
              window.grow = () => onSizeChange(300, 1540)
            } }`
          })
          await expect(page.locator('#roam-booking')).toHaveAttribute(
            'aria-busy',
            'false'
          )
          if (!reading) await checkLink(profile ? links.first() : brand)
          if (atEnd) {
            // The iframe load can be the last event from the provider.
            await tab()
            await checkLink(links.nth(1))
            return
          }
          await page.evaluate(() => {
            window.grow()
            return new Promise((resolve) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve())
              )
            )
          })
          if (reading) {
            await expect(links.first()).toBeFocused()
            expect(await page.evaluate(() => scrollY)).toBe(before)
            await tab()
            await checkLink(links.nth(1))
            return
          }
          if (profile) {
            await checkLink(links.first())
            await page.keyboard.press('Shift+Tab')
          }
          await checkLink(brand)
        }
        for (const [i, url] of profiles.entries()) {
          await tab()
          await checkLink(links.nth(i))
          const opened = context.waitForEvent('page')
          await page.keyboard.press('Enter')
          const popup = await opened
          await expect(popup).toHaveURL(url)
          expect(
            await popup.evaluate(() => !window.opener && !document.referrer)
          ).toBe(true)
          await popup.close()
        }
        await tab()
        await expect(links.last()).toBeFocused()
        for (const link of [links.nth(2), links.nth(1), links.first(), brand]) {
          await page.keyboard.press('Shift+Tab')
          await checkLink(link)
        }
      })
    }
  })
}
