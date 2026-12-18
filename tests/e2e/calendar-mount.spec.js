const { test, expect } = require('@playwright/test')

const durations = [
  { id: '#roam-30min', pt: '30 minutos', en: '30 minutes', url: 'https://ro.am/ovictoraurelio/' },
  { id: '#roam-1hora', pt: '1 hora', en: '1 hour', url: 'https://ro.am/ovictoraurelio/1-hora' }
]

async function tabTo(page, selector) {
  for (let i = 0; i < 24 && !await page.locator(selector + ':focus').count(); i++) {
    await page.keyboard.press('Tab')
  }
  await expect(page.locator(selector)).toBeFocused()
}

for (const mobile of [true, false]) {
  const lang = mobile ? 'en' : 'pt'
  for (const [path, focus] of [
    ['/agenda', durations[0].id],
    ['/calendar', durations[1].id],
    ['/calendario', '.calendar-alternative'],
    ['/agenda', 'moved'],
    ['/calendar', null]
  ]) {
    const delayed = Boolean(focus)
    test(`agenda ${path} ${mobile ? 'touch' : 'Enter'} · ${focus || 'no JS'}`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({
        baseURL, javaScriptEnabled: delayed, locale: mobile ? 'en-US' : 'pt-BR',
        viewport: { width: mobile ? 390 : 1366, height: 844 },
        isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block'
      })
      let release
      const gate = new Promise(resolve => { release = resolve })
      let held = false
      const visits = []
      let scripts = 0
      await context.routeWebSocket('**/*', socket => socket.close())
      await context.route('**/*', async route => {
        const request = route.request()
        const url = new URL(request.url())
        if (url.href === 'https://ro.am/lobbylinks/embed.js') {
          scripts++
          if (path === '/calendar') return route.abort()
          return route.fulfill({
            contentType: 'application/javascript',
            body: `window.Roam = { initLobbyEmbed({ url, parentElement, onSizeChange }) {
              parentElement.append(url)
              onSizeChange(320, 300)
            }}`
          })
        }
        if (url.origin === 'https://ro.am' && request.isNavigationRequest()) {
          visits.push(url.href)
          return route.fulfill({ contentType: 'text/html', body: 'Mock' })
        }
        if (url.origin !== new URL(baseURL).origin || request.method() !== 'GET') return route.abort()
        if (/^\/assets\/app\.[^/]+\.js$/.test(url.pathname)) {
          held = true
          await gate
        }
        return route.continue()
      })
      try {
        const page = await context.newPage()
        await page.goto(path, { waitUntil: 'commit' })
        await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
        if (delayed) await expect.poll(() => held).toBe(true)
        const contact = page.locator('.calendar-alternative')
        await expect(contact).toHaveAttribute('href', '/contact')
        for (const duration of durations) {
          const link = page.getByRole('link', { name: duration.pt, exact: true })
          await expect(link).toHaveAttribute('href', duration.url)
          await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
          await expect(link).toBeInViewport()
          if (!mobile) await tabTo(page, duration.id)
          const opened = context.waitForEvent('page')
          if (mobile) await link.tap()
          else await page.keyboard.press('Enter')
          const tab = await opened
          await expect(tab).toHaveURL(duration.url)
          await tab.close()
          await page.bringToFront()
        }
        expect(visits).toEqual(durations.map(d => d.url))
        expect(scripts).toBe(0)
        expect(context.pages()).toHaveLength(1)
        if (!delayed) return

        // Keep the same document after the native visits. The last link may still have focus.
        if (await page.locator('#roam-1hora:focus').count()) await page.keyboard.press('Shift+Tab')
        const moved = focus === 'moved'
        await tabTo(page, moved ? durations[0].id : focus)
        if (moved) {
          // Move focus after Vue replaces the links but before the next animation frame.
          await page.evaluate(() => {
            const observer = new MutationObserver(() => {
              if (!document.querySelector('button#roam-30min')) return
              observer.disconnect()
              document.querySelector('.calendar-alternative').focus()
            })
            observer.observe(document.body, { childList: true, subtree: true })
          })
        }
        release()
        await expect(page.locator('button#roam-30min')).toBeVisible()
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
        const current = moved ? contact : page.locator(focus)
        await expect(current).toBeFocused()
        await expect(current).toBeInViewport()
        await expect(contact).toHaveAttribute('href', '/contact')
        await expect(page.locator('.calendar-panel')).toHaveCount(0)
        expect(scripts).toBe(0)
        expect(visits).toEqual(durations.map(d => d.url))
        if (moved) return
        if (focus === '.calendar-alternative') {
          await page.keyboard.press('Enter')
          await expect(page).toHaveURL(new URL('/contact', baseURL).href)
          return
        }
        const duration = durations.find(d => d.id === focus)
        const button = page.getByRole('button', { name: duration[lang], exact: true })
        await expect(button).toBeFocused()
        if (mobile) await button.tap()
        else await page.keyboard.press('Enter')
        await expect(button).toHaveAttribute('aria-pressed', 'true')
        const heading = page.locator('.calendar-panel h2')
        await expect(heading).toBeFocused()
        await expect(heading).toHaveText(duration[lang])
        if (path === '/calendar') {
          const fallback = page.getByRole('status').getByRole('link', {
            name: mobile ? 'Open calendar' : 'Abrir agenda'
          })
          await expect(fallback).toHaveAttribute('href', duration.url)
        } else {
          await expect(page.locator('#roam-booking')).toHaveText(duration.url)
        }
        expect(scripts).toBe(1)
        expect(visits).toEqual(durations.map(d => d.url))
        await page.keyboard.press('Tab')
        await expect(page.locator('.calendar-panel-heading button')).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(button).toBeFocused()
        await expect(page.locator('.calendar-panel')).toHaveCount(0)
      } finally {
        release()
        await context.close()
      }
    })
  }
}
