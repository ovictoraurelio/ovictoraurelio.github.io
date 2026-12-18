const { test, expect } = require('@playwright/test')

const destinations = ['https://extreme.digital', 'https://beyondcompany.com.br', 'http://quoti.com.br']

const unobstructed = target => target.evaluate(el => {
  const rect = el.getBoundingClientRect()
  const style = getComputedStyle(el)
  const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
  const header = document.querySelector('header').getBoundingClientRect()
  const notice = document.querySelector('.cookie-consent-banner')?.getBoundingClientRect()
  return el.matches(':focus-visible') && style.outlineStyle !== 'none' &&
    parseFloat(style.outlineWidth) >= 2 &&
    rect.top - ring >= header.bottom && rect.bottom + ring <= (notice?.top ?? innerHeight) &&
    rect.left >= ring && rect.right + ring <= innerWidth &&
    [[.5, .5], [.15, .25], [.85, .25], [.15, .75], [.85, .75]].every(([x, y]) =>
      el.contains(document.elementFromPoint(rect.left + x * rect.width, rect.top + y * rect.height)))
})

for (const locale of ['pt', 'en']) {
  for (const [width, height] of [[320, 568], [390, 844]]) {
    for (const dismissed of [false, true]) {
      test(`trajetória após recarregar a busca em ${locale}, ${width}px, ${dismissed ? 'sem' : 'com'} aviso`, async ({ page, context, baseURL }) => {
        await context.routeWebSocket('**/*', socket => socket.close())
        await context.route('**/*', route => {
          const request = route.request()
          return request.method() === 'GET' && new URL(request.url()).origin === new URL(baseURL).origin
            ? route.continue()
            : route.abort()
        })
        await page.setViewportSize({ width, height })
        await page.addInitScript(lang => localStorage.setItem('preferredLocale', lang), locale)
        if (dismissed) {
          await page.goto('/')
          await page.locator('.cookie-close').click()
        }
        const term = locale === 'pt' ? 'monthly energy' : 'consumo mensal'
        const path = '/home?ref=share&keep=a&keep=b&projectSearch=' + term.replace(' ', '+') + '#projects'
        const search = page.locator('#project-search')
        await page.goto(path)
        await expect(search).toHaveValue(term)
        await page.reload()
        await expect(search).toHaveValue(term)
        await expect(page.locator('html')).toHaveAttribute('lang', locale === 'pt' ? 'pt-BR' : 'en')
        const notice = page.locator('.cookie-consent-banner')
        await expect(notice).toBeVisible({ visible: !dismissed })

        const links = page.locator('.timeline a')
        await expect(links).toHaveCount(destinations.length)
        const targets = [links.nth(0), links.nth(1), links.nth(2), page.locator('.timeline button')]
        for (const [i, href] of destinations.entries()) await expect(links.nth(i)).toHaveAttribute('href', href)
        await page.keyboard.press('Tab')
        await expect(page.locator('.skip-link')).toBeFocused()
        for (let i = 0; i < 20 && !await page.locator('.timeline :focus').count(); i++) {
          await page.keyboard.press('Tab')
        }
        const blocked = []
        for (const [i, target] of targets.entries()) {
          await expect(target).toBeFocused()
          if (!await unobstructed(target)) blocked.push('Tab ' + i)
          await page.keyboard.press('Tab')
        }
        await expect(search).toBeFocused()
        for (let i = targets.length - 1; i >= 0; i--) {
          await page.keyboard.press('Shift+Tab')
          await expect(targets[i]).toBeFocused()
          if (!await unobstructed(targets[i])) blocked.push('Shift+Tab ' + i)
        }
        await expect(notice).toBeVisible({ visible: !dismissed })
        await expect(page).toHaveURL(new URL(path, baseURL).href)
        expect(blocked).toEqual([])
      })
    }
  }
}
