const { test, expect } = require('@playwright/test')

async function visibleFocus(target) {
  const visible = await target.evaluate(el => {
    const rect = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    const pad = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
    return document.activeElement === el && el.matches(':focus-visible') &&
      style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2 &&
      rect.top >= pad && rect.left >= pad &&
      rect.bottom + pad <= innerHeight && rect.right + pad <= innerWidth &&
      [...document.querySelectorAll('header, .cookie-consent-banner')].every(node => {
        const box = node.getBoundingClientRect()
        return rect.left - pad >= box.right || rect.right + pad <= box.left ||
          rect.top - pad >= box.bottom || rect.bottom + pad <= box.top
      }) && [[.5, .5], [.15, .25], [.85, .25], [.15, .75], [.85, .75]].every(([x, y]) =>
        el.contains(document.elementFromPoint(rect.left + x * rect.width, rect.top + y * rect.height)))
  })
  expect(visible, target.toString()).toBe(true)
}

for (const [width, height] of [[320, 568], [568, 320], [800, 800], [801, 800], [1280, 900]]) {
  for (const lang of ['pt', 'en']) {
    for (const dismissed of [false, true]) {
      test(`ativar trajetória em ${lang}, ${width}px, ${dismissed ? 'sem' : 'com'} aviso`, async ({ page, context, baseURL }) => {
        const origin = new URL(baseURL).origin
        await context.routeWebSocket('**/*', socket => socket.close())
        await context.route('**/*', route => {
          const request = route.request()
          return request.method() === 'GET' && new URL(request.url()).origin === origin
            ? route.continue() : route.abort()
        })
        await page.setViewportSize({ width, height })
        await page.addInitScript(locale => localStorage.setItem('preferredLocale', locale), lang)
        const url = origin + '/home?ref=share&keep=a&keep=b&projectSearch=energy#projects'
        await page.goto(url)
        if (dismissed) await page.locator('.cookie-close').click()
        await page.reload()
        const button = page.locator('.timeline button')
        const links = page.locator('.timeline a')
        const search = page.locator('#project-search')
        await expect(button).toHaveAccessibleName(lang === 'pt' ? 'Ver trajetória completa' : 'View the full journey')
        await expect(search).toHaveValue('energy')
        const press = key => page.keyboard.press(key)
        for (let i = 0; i < 30 && !await page.locator('.timeline button:focus').count(); i++) await press('Tab')
        await expect(button).toBeFocused()
        await expect(links).toHaveCount(3)
        for (const key of ['Enter', 'Space']) {
          await press(key)
          await visibleFocus(page.locator('.timeline-row').nth(3).locator('a'))
          await expect(button).toHaveAttribute('aria-expanded', 'true')
          await press('Shift+Tab')
          await visibleFocus(links.nth(2))
          const count = await links.count()
          expect(count).toBeGreaterThan(4)
          for (let i = 3; i < count; i++) {
            await press('Tab')
            await visibleFocus(links.nth(i))
          }
          await press('Tab')
          await visibleFocus(button)
          await press(key)
          await visibleFocus(button)
          await expect(button).toHaveAttribute('aria-expanded', 'false')
          await expect(links).toHaveCount(3)
          await press('Tab')
          await expect(search).toBeFocused()
          if (width >= 800) await visibleFocus(search)
          await press('Shift+Tab')
          await visibleFocus(button)
        }
        await expect(page.locator('.cookie-consent-banner')).toBeVisible({ visible: !dismissed })
        await expect(search).toHaveValue('energy')
        await expect(page).toHaveURL(url)
      })
    }
  }
}

test.describe('teclado após abrir a trajetória por ponteiro', () => {
  test.use({ hasTouch: true })

  for (const [action, width, height] of [['tap', 390, 844], ['click', 1280, 900]]) {
    for (const key of ['Tab', 'Shift+Tab', 'Space']) {
      test(`${action} seguido de ${key}`, async ({ page, context, baseURL }) => {
        const origin = new URL(baseURL).origin
        await context.routeWebSocket('**/*', socket => socket.close())
        await context.route('**/*', route => {
          const request = route.request()
          return request.method() === 'GET' && new URL(request.url()).origin === origin
            ? route.continue() : route.abort()
        })
        await page.setViewportSize({ width, height })
        await page.goto('/')
        await expect(page.locator('.cookie-consent-banner')).toBeVisible()
        const button = page.locator('.timeline button')
        for (let i = 0; i < 30 && !await page.locator('.timeline button:focus').count(); i++) {
          await page.keyboard.press('Tab')
        }
        await visibleFocus(button)
        const box = await button.boundingBox()
        const pointer = action === 'tap' ? page.touchscreen : page.mouse
        await pointer[action](box.x + box.width / 2, box.y + box.height / 2)
        const first = page.locator('.timeline-row').nth(3)
        await expect(button).toHaveAttribute('aria-expanded', 'true')
        expect(await first.locator(':focus-visible').count()).toBe(0)
        await page.keyboard.press(key)
        await expect(button).toHaveAttribute('aria-expanded', 'true')
        if (key === 'Tab') await visibleFocus(first.locator('a'))
        if (key === 'Shift+Tab') await visibleFocus(page.locator('.timeline a').nth(2))
      })
    }
  }
})
