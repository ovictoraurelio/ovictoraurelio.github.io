const { test, expect } = require('@playwright/test')

for (const locale of ['pt-BR', 'en-US']) {
  for (const [width, height] of [
    [320, 568], [390, 844], [568, 280], [600, 280], [601, 280],
    [640, 280], [568, 320], [640, 440], [640, 800]
  ]) {
    test(`foco livre do aviso na home em ${locale}, ${width}x${height}`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({
        locale, viewport: { width, height }, hasTouch: true, serviceWorkers: 'block'
      })
      try {
        await context.routeWebSocket('**/*', socket => socket.close())
        await context.route('**/*', route => {
          const request = route.request()
          return new URL(request.url()).origin === new URL(baseURL).origin && request.method() === 'GET'
            ? route.continue()
            : route.abort()
        })
        const page = await context.newPage()
        await page.goto(baseURL)
        const notice = page.locator('.cookie-consent-banner')
        await expect(notice).toBeVisible()
        await expect(page.locator('html')).toHaveAttribute('lang', locale === 'pt-BR' ? 'pt-BR' : 'en')
        const links = page.locator('.hero-copy a')
        await expect(links.first()).toHaveAttribute('href', '/calendar')
        const toggle = page.locator('.menu-toggle')
        for (let i = 0; i < 12 && !await toggle.evaluate(el => el === document.activeElement); i++) {
          await page.keyboard.press('Tab')
        }
        await expect(toggle).toBeFocused()
        await page.keyboard.press('Tab')

        const focusIsClear = async index => {
          const link = links.nth(index)
          await expect(link).toBeFocused()
          await expect(notice).toBeVisible()
          return link.evaluate(el => {
            const rect = el.getBoundingClientRect()
            const banner = document.querySelector('.cookie-consent-banner').getBoundingClientRect()
            const style = getComputedStyle(el)
            const ring = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth)
            const range = document.createRange()
            range.selectNodeContents([...el.childNodes].find(node =>
              node.nodeType === Node.TEXT_NODE && node.textContent.trim()))
            const lines = [...range.getClientRects()]
            return lines.length > 0 && lines.every(line =>
              line.left >= rect.left && line.right <= rect.right &&
              line.top >= rect.top && line.bottom <= rect.bottom &&
              el.contains(document.elementFromPoint(line.x + line.width / 2, line.y + line.height / 2))) &&
              el.matches(':focus-visible') && style.outlineStyle !== 'none' &&
              rect.top - ring >= document.querySelector('header').getBoundingClientRect().bottom &&
              rect.bottom + ring <= innerHeight &&
              (rect.bottom + ring <= banner.top || rect.left - ring >= banner.right) &&
              rect.left - ring >= 0 && rect.right + ring <= innerWidth &&
              [[.5, .5], [.1, .1], [.9, .9], [.5, .95], [.5, .05]].every(([x, y]) =>
                el.contains(document.elementFromPoint(rect.x + rect.width * x, rect.y + rect.height * y)))
          })
        }
        const forward = await focusIsClear(0)
        await page.keyboard.press('Tab')
        await expect(links.nth(1)).toBeFocused()
        await page.keyboard.press('Shift+Tab')
        const backward = await focusIsClear(0)
        expect({ forward, backward }).toEqual({ forward: true, backward: true })
        await page.keyboard.press('Shift+Tab')
        await expect(toggle).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(page.locator('.main-nav a').first()).toBeFocused()
        await page.keyboard.press('Escape')
        await expect(toggle).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(page.locator('.main-nav a').first()).toBeFocused()
        for (let i = 0; i < 7; i++) await page.keyboard.press('Tab')
        await expect(toggle).toBeFocused()
        await page.keyboard.press('Tab')
        await expect(toggle).toHaveAttribute('aria-expanded', 'false')
        for (const [step, index] of [0, 1, 2, 3, 2, 1, 0].entries()) {
          if (step) await page.keyboard.press(step <= 3 ? 'Tab' : 'Shift+Tab')
          expect(await focusIsClear(index), `link ${index}`).toBe(true)
        }
        await page.keyboard.press('Enter')
        await expect(page).toHaveURL(new URL('/calendar', baseURL).href)
        await expect(page.locator('.calendar-page h1')).toBeVisible()
        await page.goBack()
        await expect(page).toHaveURL(new URL('/', baseURL).href)
        await expect(page.locator('#hero-title')).toBeVisible()
        await expect(notice).toBeVisible()
        expect(await page.evaluate(() => sessionStorage.getItem('cookieNoticeDismissed'))).toBeNull()
        expect(await page.evaluate(() => document.cookie.includes('cookiesAccepted='))).toBe(false)
      } finally {
        await context.close()
      }
    })
  }
}
