const { expect, test } = require('@playwright/test')

const tabTo = async (page, target) => {
  for (let i = 0; i < 30 && !await target.evaluate(el => el.matches(':focus')); i++) {
    await page.keyboard.press('Tab')
  }
  await expect(target).toBeFocused()
}

for (const [locale, width, height] of [['pt-BR', 1366, 900], ['en-US', 390, 844]]) {
  test.describe(`resposta do contato em ${locale}`, () => {
    test.use({ locale, viewport: { width, height }, serviceWorkers: 'block' })

    const cases = [['aviso', 0], ['rodapé', 0]]
    if (width === 1366) cases.push(['rodapé', 10], ['rodapé', 180])
    if (width === 1366) {
      cases.push(['rodapé', 0, 'clique'], ['rodapé', 0, 'clique e Tab'], ['rodapé', 10, 'clique e Tab'])
    }
    for (const [source, distance, interaction] of cases) {
      for (const status of [200, 400]) {
        test(`mantém o foco na política do ${source} após HTTP ${status} (rolagem de ${distance}px)${interaction ? ' após ' + interaction : ''}`, async ({ page, context, baseURL }) => {
          let reading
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
              ? route.continue()
              : route.abort()
          })

          await page.goto('/contact')
          const close = page.locator('.cookie-close')
          await expect(close).toBeVisible()
          if (width === 390 && source === 'rodapé') {
            await tabTo(page, close)
            await page.keyboard.press('Enter')
          }
          await tabTo(page, page.locator('#name'))
          for (const value of ['Teste Sintético', '00000000000', 'test@example.invalid', 'Café\nAção']) {
            await page.keyboard.insertText(value)
            await page.keyboard.press('Tab')
          }
          await expect(page.locator('.form-submit button')).toBeFocused()
          const link = page.locator(source === 'aviso' ? '.cookie-actions a' : '.footer-bottom a[href^="/privacy"]')
          try {
            await page.keyboard.press('Enter')
            await expect(page.locator('fieldset')).toHaveAttribute('disabled', '')
            if (interaction) {
              const terms = page.locator(`.footer-bottom a[href="/terms?lang=${locale.slice(0, 2)}"]`)
              await tabTo(page, terms)
              const box = await link.boundingBox()
              const opened = context.waitForEvent('page')
              await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
              const policy = await opened
              await expect(policy.locator('.privacy-page h1')).toBeVisible()
              await policy.close()
              await expect(link).toBeFocused()
              if (interaction === 'clique e Tab') {
                await page.keyboard.press('Shift+Tab')
                await expect(terms).toBeFocused()
                await page.keyboard.press('Tab')
                await expect(link).toBeFocused()
              } else {
                reading = await page.locator('#message').boundingBox()
              }
            } else {
              await tabTo(page, link)
            }
            await expect(link).toHaveAttribute('target', '_blank')
            if (distance) {
              const start = await page.evaluate(() => scrollY)
              await page.mouse.move(200, 360)
              await page.mouse.wheel(0, -distance)
              await expect.poll(() => page.evaluate(() => scrollY)).toBe(start - distance)
              await expect(link).toBeFocused()
              const box = await link.boundingBox()
              if (distance === 10) expect(box.y + box.height + 7).toBeLessThanOrEqual(height)
              else expect(box.y).toBeGreaterThan(height)
              reading = await page.locator('#message').boundingBox()
              expect(reading.y).toBeGreaterThan(0)
              expect(reading.y + reading.height).toBeLessThan(height)
            }
          } finally {
            release()
          }

          await expect(page.locator(status === 200 ? '.form-status.success' : '.form-status.error')).toBeVisible()
          await expect(link).toBeFocused()
          if (reading) {
            expect((await page.locator('#message').boundingBox()).y).toBe(reading.y)
          } else {
            expect(await link.evaluate(el => {
              const rect = el.getBoundingClientRect()
              const style = getComputedStyle(el)
              const gap = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
              return el.matches(':focus-visible') && rect.bottom + gap <= innerHeight &&
                el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
            })).toBe(true)
          }
          await expect(link).toHaveAttribute('href', status === 200 ? '/privacy' : '/privacy?lang=' + locale.slice(0, 2))
          await page.keyboard.press('Shift+Tab')
          const termsHref = status === 200 ? '/terms' : '/terms?lang=' + locale.slice(0, 2)
          await expect(page.locator(source === 'aviso' ? '.cookie-actions button' : `.footer-bottom a[href="${termsHref}"]`)).toBeFocused()
          expect(posts).toBe(1)
          expect(await context.cookies()).toEqual([])
        })
      }
    }
  })
}
