const { test, expect } = require('@playwright/test')

for (const width of [320, 1280]) {
  const mobile = width === 320
  test.describe(`history return at ${width}px`, () => {
    test.use({ viewport: { width, height: mobile ? 568 : 900 }, hasTouch: mobile })
    for (const lang of ['pt', 'en']) for (const hash of ['', '#history']) {
      test(`${lang} /${hash} restores the reading position only on Back`, async ({ page, context, baseURL }) => {
        const origin = new URL(baseURL).origin
        await context.routeWebSocket('**/*', socket => socket.close())
        await context.route('**/*', route =>
          route.request().method() === 'GET' && new URL(route.request().url()).origin === origin
            ? route.continue() : route.abort())
        const activate = locator => mobile ? locator.tap() : locator.click()
        const contact = async () => {
          if (mobile) await activate(page.locator('.menu-toggle'))
          await activate(page.locator(mobile ? '.mobile-contact' : '.header-contact'))
          await expect(page).toHaveURL(origin + '/contact')
          await expect(page.locator('.timeline')).toHaveCount(0)
        }
        const center = locator => locator.evaluate(el => {
          const top = document.querySelector('header').getBoundingClientRect().bottom
          const bottom = document.querySelector('.cookie-consent-banner').getBoundingClientRect().top
          const rect = el.getBoundingClientRect()
          window.scrollBy(0, rect.top + rect.height / 2 - (top + bottom) / 2)
        })
        const url = origin + '/' + hash
        await page.goto(url)
        await expect(page.locator('.site-header.is-enhanced')).toBeVisible()
        await page.locator('.language-selector button').nth(lang === 'pt' ? 0 : 1).click()
        await expect(page.locator('.cookie-consent-banner')).toBeVisible()
        const rows = page.locator('.timeline-row')
        const button = page.locator('.timeline button')
        await expect(rows).toHaveCount(3)
        await center(button)
        await activate(button)
        const link = rows.nth(7).locator('a')
        const next = rows.nth(8).locator('a')
        await center(link)
        await link.focus()
        await page.keyboard.press('Tab')
        await expect(next).toBeFocused()
        await page.keyboard.press('Shift+Tab')
        await expect(link).toBeFocused()
        await center(link)
        if (!mobile) await page.mouse.wheel(0, 100)
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
        const role = rows.nth(7).locator('p')
        const before = await role.boundingBox()
        await contact()
        await page.goBack()
        await expect(page).toHaveURL(url)
        await expect(button).toHaveAttribute('aria-expanded', 'true')
        await expect(link).toBeFocused()
        expect(Math.abs((await role.boundingBox()).y - before.y)).toBeLessThan(2)
        expect(await exposed(link)).toBe(true)
        await link[mobile ? 'tap' : 'click']({ trial: true })
        await page.keyboard.press('Tab')
        await expect(next).toBeFocused()
        expect(await exposed(next)).toBe(true)
        await next[mobile ? 'tap' : 'click']({ trial: true })
        await center(button)
        await activate(button)
        await expect(rows).toHaveCount(3)
        await page.goForward()
        await expect(page).toHaveURL(origin + '/contact')
        await page.goBack()
        await expect(rows).toHaveCount(3)
        await center(button)
        await activate(button)
        await center(link)
        await contact()
        await activate(page.locator('header .brand'))
        await expect(rows).toHaveCount(3)
        await page.goBack()
        await expect(page).toHaveURL(origin + '/contact')
        await page.goBack()
        await expect(link).toBeFocused()
        await expect(page.locator('.cookie-consent-banner')).toBeVisible()
      })
    }
  })
}

// Hit-test the link and its outline without scrolling it into view.
async function exposed(link) {
  return link.evaluate(el => {
    const r = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    const gap = Math.max(7, parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset))
    return [r.left - gap, r.left + 1, r.right - 1, r.right + gap].every(x =>
      [r.top - gap, r.top + 1, r.bottom - 1, r.bottom + gap].every(y => {
        const hit = document.elementFromPoint(x, y)
        return hit && !hit.closest('header, .cookie-consent-banner') &&
          (x < r.left || x > r.right || y < r.top || y > r.bottom || el.contains(hit))
      }))
  })
}

test.describe('timeline focus and browser branches', () => {
  test.use({ viewport: { width: 1280, height: 900 }, locale: 'pt-BR' })
  test.beforeEach(async ({ context, baseURL }) => {
    const origin = new URL(baseURL).origin
    await context.routeWebSocket('**/*', socket => socket.close())
    await context.route('**/*', route =>
      route.request().method() === 'GET' && new URL(route.request().url()).origin === origin
        ? route.continue() : route.abort())
  })

  async function expand(page) {
    await page.goto('/#history')
    await expect(page.locator('.cookie-consent-banner')).toBeVisible()
    const button = page.locator('.timeline button')
    await button.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top - 180))
    await button.click()
    await expect(page.locator('.timeline-row')).toHaveCount(13)
  }

  async function contact(page) {
    await page.locator('.header-contact').click()
    await expect(page).toHaveURL(/\/contact$/)
    await expect(page.locator('.timeline')).toHaveCount(0)
  }

  test('returns to +Sangue beside the notice and continues to IFAL', async ({ page }) => {
    await expand(page)
    const rows = page.locator('.timeline-row')
    const link = rows.nth(10).locator('a')
    await expect(link).toHaveText('+Sangue')
    await rows.nth(7).locator('a').focus()
    await page.evaluate(() => scrollTo(0, 3061))
    for (let i = 0; i < 3; i++) await page.keyboard.press('Tab')
    await expect(link).toBeFocused()
    const before = await link.boundingBox()
    expect(await page.evaluate(() => scrollY)).toBe(3061)
    expect(await exposed(link)).toBe(true)
    await contact(page)
    await page.goBack()
    await expect(link).toBeFocused()
    expect(await link.boundingBox()).toEqual(before)
    expect(await exposed(link)).toBe(true)
    await page.keyboard.press('Tab')
    const next = rows.nth(12).locator('a')
    await expect(next).toHaveText('IFAL')
    await expect(next).toBeFocused()
    expect(await exposed(next)).toBe(true)
  })

  test('skips a link actually covered by the notice on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await expand(page)
    const rows = page.locator('.timeline-row')
    const covered = rows.nth(10).locator('a')
    await covered.focus()
    await page.evaluate(() => scrollTo(0, 5440))
    expect(await covered.evaluate(el => {
      const r = el.getBoundingClientRect()
      return !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        ?.closest('.cookie-consent-banner')
    })).toBe(true)
    await page.locator('.menu-toggle').click()
    await page.locator('.mobile-contact').click()
    await expect(page).toHaveURL('/contact')
    await page.goBack()
    const fallback = rows.nth(8).locator('a')
    await expect(fallback).toBeFocused()
    expect(await exposed(fallback)).toBe(true)
  })

  test('a single two-entry jump followed by a fresh branch keeps the list collapsed', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('.site-header.is-enhanced')).toBeVisible()
    const history = page.locator('header a[href="/#history"]')
    const rows = page.locator('.timeline-row')
    await history.click()
    await page.locator('.timeline button').click()
    await expect(rows).toHaveCount(13)
    await contact(page)
    await page.evaluate(() => window.history.go(-2))
    await expect(page).toHaveURL('/')
    await expect(rows).toHaveCount(3)
    await history.click()
    await expect(page).toHaveURL('/#history')
    await expect(rows).toHaveCount(3)
    await contact(page)
    await page.goBack()
    await expect(page).toHaveURL('/#history')
    await expect(rows).toHaveCount(3)
  })

  test('does not redirect the fragment focus to the last row above Projects', async ({ page }) => {
    await expand(page)
    await page.evaluate(() => scrollTo(0, 3950))
    const search = page.locator('#project-search')
    await search.click()
    await expect(search).toBeFocused()
    const before = await search.boundingBox()
    await contact(page)
    await page.goBack()
    await expect(page.locator('.timeline-row')).toHaveCount(13)
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
    expect(await search.boundingBox()).toEqual(before)
    await expect(page.locator('#history')).toBeFocused()
  })

  for (const searchLast of [false, true]) {
    test(`last content focus at the timeline boundary: ${searchLast ? 'search after IFAL' : 'IFAL'}`, async ({ page }) => {
      await expand(page)
      const rows = page.locator('.timeline-row')
      const ifal = rows.nth(12).locator('a')
      const toggle = page.locator('.timeline button')
      await rows.nth(7).locator('a').focus()
      await page.evaluate(() => scrollTo(0, 3061))
      for (let i = 0; i < 4; i++) await page.keyboard.press('Tab')
      await expect(ifal).toBeFocused()
      await page.evaluate(() => scrollTo(0, 3955))
      expect(await exposed(ifal)).toBe(true)
      await page.keyboard.press('Tab')
      await expect(toggle).toBeFocused()
      await page.keyboard.press('Shift+Tab')
      await expect(ifal).toBeFocused()
      if (searchLast) {
        const search = page.locator('#project-search')
        await search.click()
        await expect(search).toBeFocused()
      }
      expect(await page.evaluate(() => scrollY)).toBe(3955)
      const before = await ifal.boundingBox()
      await contact(page)
      await page.goBack()
      await expect(rows).toHaveCount(13)
      // Observe after route focus and the reading frame, before any scrolling action.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
      expect(await page.evaluate(() => scrollY)).toBe(3955)
      expect(await ifal.boundingBox()).toEqual(before)
      expect(await exposed(ifal)).toBe(true)
      await expect(searchLast ? page.locator('#history') : ifal).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(searchLast ? rows.first().locator('a') : toggle).toBeFocused()
    })
  }
})
