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

test.beforeEach(async ({ page, baseURL }) => {
  await page.routeWebSocket('**/*', socket => socket.close())
  await page.route('**/*', route => {
    const request = route.request()
    return request.method() === 'GET' && new URL(request.url()).origin === new URL(baseURL).origin
      ? route.continue() : route.abort()
  })
  await page.goto('/')
  await expect(page.locator('.cookie-close')).toBeVisible()
})

for (const [width, height] of [[568, 320], [640, 280]]) {
  for (const locale of ['pt-BR', 'en-US']) {
    for (const dismiss of [false, true]) {
      test.describe(`menu ${width}×${height} ${locale} ${dismiss ? 'sem aviso' : 'com aviso'}`, () => {
        test.use({ viewport: { width, height }, locale, hasTouch: true, serviceWorkers: 'block' })

        test.beforeEach(async ({ page }) => {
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

for (const locale of ['pt-BR', 'en-US']) {
  test.describe(`aviso e menu em ${locale}`, () => {
    test.use({ viewport: { width: 640, height: 440 }, locale, hasTouch: true, serviceWorkers: 'block' })

    test('preserva o aviso inteiro ao girar e fechar o menu', async ({ page }) => {
      const notice = page.locator('.cookie-consent-banner')
      const toggle = page.locator('.menu-toggle')
      const original = await notice.elementHandle()
      await toggle.tap()
      for (const [width, height, overlaps] of [
        [640, 440, true], [390, 844, false], [568, 320, true],
        [640, 280, true], [640, 560, false], [640, 440, true]
      ]) {
        await page.setViewportSize({ width, height })
        await expect(toggle).toHaveAttribute('aria-expanded', 'true')
        await expect(notice).toBeVisible({ visible: !overlaps })
        await expect(page.getByRole('complementary', { name: /cookies?/i })).toHaveCount(overlaps ? 0 : 1)
        for (const child of ['h2', 'p', '.cookie-close', '.cookie-actions button', '.cookie-actions a']) {
          expect(await notice.locator(child).evaluate(element => {
            const rect = element.getBoundingClientRect()
            return element.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
          })).toBe(!overlaps)
        }
      }
      await toggle.tap()
      await expect(notice).toBeVisible()
      expect(await original.evaluate(element => element.isConnected)).toBe(true)
      expect(await page.evaluate(() => sessionStorage.getItem('cookieNoticeDismissed'))).toBeNull()
      expect(await page.context().cookies()).toEqual([])
    })

    test('sai nos dois sentidos e devolve acesso ao aviso', async ({ page }) => {
      const toggle = page.locator('.menu-toggle')
      const press = key => page.keyboard.press(key)
      const check = async (selector, expanded) => {
        await expect(toggle).toHaveAttribute('aria-expanded', String(expanded))
        const target = page.locator(selector).first()
        await expect(target).toBeFocused()
        await expect.poll(() => target.evaluate(element => {
          const rect = element.getBoundingClientRect()
          return element.matches(':focus-visible') && getComputedStyle(element).outlineStyle !== 'none' &&
            element.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
        })).toBe(true)
      }
      for (let i = 0; i < 8 && !(await page.locator('.menu-toggle:focus').count()); i++) await press('Tab')
      await check('.menu-toggle', false)
      await press('Enter')
      await check('.main-nav a', true)
      await press('Shift+Tab')
      await check('.brand', true)
      await press('Shift+Tab')
      await check('.skip-link', false)
      for (let i = 0; i < 4; i++) await press('Tab')
      await check('.menu-toggle', false)
      await press('Enter')
      await press('Escape')
      await check('.menu-toggle', false)
      await press('Enter')
      for (let i = 0; i < 7; i++) await press('Tab')
      await check('.menu-toggle', true)
      await press('Tab')
      await check('.hero-actions a', false)
      for (let i = 0; i < 100 && !(await page.locator('.cookie-close:focus').count()); i++) await press('Tab')
      await check('.cookie-close', false)
      expect(await page.evaluate(() => sessionStorage.getItem('cookieNoticeDismissed'))).toBeNull()
      expect(await page.context().cookies()).toEqual([])
    })
  })
}
