const { test, expect } = require('@playwright/test')

const tapText = async (page, link) => {
  const { x, y, exposed } = await link.evaluate((element) => {
    const range = document.createRange()
    range.selectNodeContents(element)
    const rect = range.getBoundingClientRect()
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    return { x, y, exposed: element.contains(document.elementFromPoint(x, y)) }
  })
  expect(exposed).toBe(true)
  await page.touchscreen.tap(x, y)
}

const swipeMenu = async (page) => {
  const session = await page.context().newCDPSession(page)
  const y = page.viewportSize().height - 32
  for (let i = 0; i <= 10; i++) {
    await session.send('Input.dispatchTouchEvent', {
      type: i ? 'touchMove' : 'touchStart',
      touchPoints: [{ x: 60, y: y - i * 12 }]
    })
    await page.waitForTimeout(18)
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await session.detach()
}

const checkFocus = async (link) => {
  await expect(link).toBeFocused()
  await expect.poll(() => link.evaluate((element) => {
    const style = getComputedStyle(element)
    const edge = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth)
    const rect = element.getBoundingClientRect()
    const panel = element.parentElement.getBoundingClientRect()
    return element.matches(':focus-visible') && style.outlineStyle !== 'none' &&
      edge > 0 && rect.top - edge >= panel.top &&
      rect.bottom + edge <= Math.min(panel.bottom, innerHeight) &&
      element.contains(document.elementFromPoint(rect.left + 20, rect.top + rect.height / 2))
  })).toBe(true)
}

for (const [width, height] of [[568, 320], [640, 280]]) {
  for (const locale of ['pt-BR', 'en-US']) {
    for (const dismiss of [false, true]) {
      test.describe(`menu ${width}×${height} ${locale} ${dismiss ? 'sem aviso' : 'com aviso'}`, () => {
        test.use({ viewport: { width, height }, locale, hasTouch: true, serviceWorkers: 'block' })

        test.beforeEach(async ({ page, baseURL }) => {
          await page.routeWebSocket('**/*', socket => socket.close())
          await page.route('**/*', route => {
            const request = route.request()
            return request.method() === 'GET' && new URL(request.url()).origin === new URL(baseURL).origin
              ? route.continue() : route.abort()
          })
          await page.goto('/')
          await expect(page.locator('.cookie-close')).toBeVisible()
          if (dismiss) await page.locator('.cookie-close').tap()
          await expect(page.locator('.mobile-contact')).toHaveText(locale === 'pt-BR' ? 'Vamos conversar' : 'Let’s talk')
        })

        for (const path of ['/#projects', '/contact']) {
          test(`toque em ${path}`, async ({ page }) => {
            const toggle = page.locator('.menu-toggle')
            await toggle.tap()
            await swipeMenu(page)
            await expect.poll(() => page.locator('.main-nav').evaluate(nav => nav.scrollTop + nav.clientHeight >= nav.scrollHeight - 1)).toBe(true)
            await tapText(page, page.locator(`.main-nav a[href="${path}"]`))
            await expect(page).toHaveURL(path)
            await expect(toggle).toHaveAttribute('aria-expanded', 'false')
            await expect(page.locator(path === '/contact' ? '.contact-page h1' : '#projects')).toBeInViewport()
          })
        }

        test('foco, retorno e reabertura', async ({ page }) => {
          const toggle = page.locator('.menu-toggle')
          const projects = page.locator('.main-nav a[href="/#projects"]')
          const contact = page.locator('.mobile-contact')
          for (let i = 0; i < 8 && !(await page.locator('.menu-toggle:focus').count()); i++) {
            await page.keyboard.press('Tab')
          }
          await expect(toggle).toBeFocused()
          for (const reopen of [false, true]) {
            await page.keyboard.press('Enter')
            await expect(page.locator('.main-nav a').first()).toBeFocused()
            for (let i = 0; i < 3; i++) await page.keyboard.press('Tab')
            await checkFocus(projects)
            await page.keyboard.press('Tab')
            await checkFocus(contact)
            await page.keyboard.press('Shift+Tab')
            await checkFocus(projects)
            if (!reopen) {
              await page.keyboard.press('Escape')
              await expect(toggle).toBeFocused()
              await expect(toggle).toHaveAttribute('aria-expanded', 'false')
              if (!dismiss) await page.locator('.cookie-close').tap({ trial: true })
            } else {
              await page.keyboard.press('Enter')
              await expect(page).toHaveURL('/#projects')
              await expect(projects).toBeHidden()
              await expect(page.locator('#projects')).toBeFocused()
            }
          }
          expect(await page.context().cookies()).toEqual([])
        })
      })
    }
  }
}
