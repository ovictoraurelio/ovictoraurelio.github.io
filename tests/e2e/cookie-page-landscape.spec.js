const { test, expect } = require('@playwright/test')

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173'

const seek = async (page, selector, key = 'Tab') => {
  for (let i = 0; i < 120; i++) {
    if (await page.evaluate(s => document.activeElement.matches(s), selector)) return
    await page.keyboard.press(key)
  }
  throw new Error('Keyboard target not reached: ' + selector)
}

const readable = async page => page.evaluate(() => {
  const active = document.activeElement
  const rect = active.getBoundingClientRect()
  const top = document.querySelector('header').getBoundingClientRect().bottom
  const bottom = document.querySelector('.cookie-consent-banner').getBoundingClientRect().top
  const style = getComputedStyle(active)
  const ring = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth)
  const lines = []
  if (active.tagName === 'A') {
    for (const child of active.childNodes) {
      if (child.nodeType !== 3) continue
      const range = new Range()
      range.selectNodeContents(child)
      for (const line of range.getClientRects()) {
        lines.push(line.top >= top && line.bottom <= bottom &&
          active.contains(document.elementFromPoint(line.x + line.width / 2, line.y + line.height / 2)))
      }
    }
  }
  return {
    id: active.closest('article')?.id,
    tag: active.tagName,
    top: rect.top, bottom: rect.bottom, available: bottom - top,
    complete: rect.top - ring >= top && rect.bottom + ring <= bottom,
    center: active.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)),
    lines, visibleFocus: active.matches(':focus-visible') && style.outlineStyle === 'solid',
    overflow: document.documentElement.scrollWidth - innerWidth,
    writes: window.cookieLandscapeWrites
  }
})

for (const locale of ['pt-BR', 'en-US']) {
  for (const height of [280, 300, 320]) {
    test(`site utilizável com aviso aberto em ${locale}, 620x${height}`, async ({ browser }, testInfo) => {
      const context = await browser.newContext({ locale, viewport: { width: 620, height }, hasTouch: true, serviceWorkers: 'block' })
      try {
        await context.routeWebSocket('**/*', socket => socket.close())
        await context.route('**/*', route => {
          const url = new URL(route.request().url())
          if (url.hostname === 'fonts.googleapis.com')
            return route.fulfill({ contentType: 'text/css', body: '' })
          return url.origin === new URL(baseURL).origin ? route.continue() : route.abort()
        })
        await context.addInitScript(() => {
          window.cookieLandscapeWrites = 0
          Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText: () => {
              window.cookieLandscapeWrites++
              return new Promise((_resolve, reject) => {
                window.rejectCookieLandscapeCopy = () => reject(new DOMException('Synthetic rejection', 'NotAllowedError'))
              })
            } }
          })
        })
        const page = await context.newPage()
        await page.goto(baseURL)
        await expect(page.locator('.cookie-consent-banner')).toBeVisible()
        await seek(page, '.projects-more button')
        await page.keyboard.press('Enter')
        await seek(page, '#project-energia-consumida .project-details-toggle', 'Shift+Tab')
        await page.keyboard.press('Enter')
        await expect(page.locator('#project-energia-consumida .project-details-toggle')).toHaveAttribute('aria-expanded', 'true')
        await seek(page, '#project-energia-consumida .project-copy')
        await page.keyboard.press('Enter')
        await expect.poll(() => page.evaluate(() => window.cookieLandscapeWrites)).toBe(1)
        await page.keyboard.press('Tab')
        const link = page.locator('#project-indica-filme .project-actions a')
        await expect(link).toBeFocused()
        for (const phase of ['pending', 'rejected']) {
          if (phase === 'rejected') {
            await page.evaluate(() => window.rejectCookieLandscapeCopy())
            await expect(page.locator('#project-energia-consumida .project-link-input')).toBeVisible()
          }
          const state = await readable(page)
          await testInfo.attach(phase, { body: JSON.stringify(state), contentType: 'application/json' })
          expect(state.id).toBe('project-indica-filme')
          expect(state.complete).toBe(true)
          expect(state.center).toBe(true)
          expect(state.lines.length).toBeGreaterThan(0)
          expect(state.lines.every(Boolean)).toBe(true)
          expect(state.visibleFocus).toBe(true)
          expect(state.overflow).toBe(0)
          expect(state.writes).toBe(1)
        }
        await page.keyboard.press('Tab')
        const details = page.locator('#project-indica-filme .project-details-toggle')
        await expect(details).toBeFocused()
        const state = await readable(page)
        expect(state.complete).toBe(true)
        expect(state.center).toBe(true)
        // A raw touch uses the page's current position and does not scroll a target into view.
        const rect = await details.boundingBox()
        await page.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2)
        await expect(details).toHaveAttribute('aria-expanded', 'true')
        await page.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2)
        await expect(details).toHaveAttribute('aria-expanded', 'false')
        await page.keyboard.press('Shift+Tab')
        await page.keyboard.press('Tab')
        await expect(details).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(details).toHaveAttribute('aria-expanded', 'true')
        await page.keyboard.press('Enter')
        await page.keyboard.press('Shift+Tab')
        await expect(link).toBeFocused()
        await page.keyboard.press('Shift+Tab')
        await expect(page.locator('#project-energia-consumida .project-link-input')).toBeFocused()
        await expect(page.locator('.cookie-consent-banner')).toBeVisible()
        expect((await context.cookies()).find(c => c.name === 'cookiesAccepted')).toBeUndefined()
        expect(await page.evaluate(() => sessionStorage.getItem('cookieNoticeDismissed'))).toBeNull()
      } finally { await context.close() }
    })
  }
}
