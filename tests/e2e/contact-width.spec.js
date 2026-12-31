const { test, expect } = require('@playwright/test')

test.use({ viewport: { width: 801, height: 441 }, serviceWorkers: 'block' })

async function tabToCalendar(page) {
  const calendar = page.locator('.meeting-note a')
  for (let i = 0; i < 20 && !await calendar.evaluate(el => el === document.activeElement); i++) {
    await page.keyboard.press('Tab')
  }
  await expect(calendar).toBeFocused()
}

for (const locale of ['pt-BR', 'en-US']) {
  test.describe(locale, () => {
    test.use({ locale })

    test.beforeEach(async ({ page, context, baseURL }) => {
      await context.routeWebSocket('**/*', socket => socket.close())
      await context.route('**/*', route => {
        const request = route.request()
        return request.method() === 'GET' && new URL(request.url()).origin === new URL(baseURL).origin
          ? route.continue()
          : route.abort()
      })
      await page.goto('/contact')
      await expect(page.locator('.cookie-close')).toBeVisible()
    })

    for (const width of [601, 689]) {
      for (const open of [true, false]) {
        test(`mantém a digitação visível a ${width}px com aviso ${open ? 'aberto' : 'dispensado'}`, async ({ page }) => {
          await page.setViewportSize({ width, height: 441 })
          if (!open) await page.locator('.cookie-close').click()
          await tabToCalendar(page)
          const tab = (back = false) => page.keyboard.press(back ? 'Shift+Tab' : 'Tab')
          const type = text => page.keyboard.insertText(text)
          const check = async id => {
            const field = page.locator('#' + id)
            await expect(field).toBeFocused()
            const visible = await field.evaluate(async el => {
              await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
              const box = el.getBoundingClientRect()
              const style = getComputedStyle(el)
              const ctx = document.createElement('canvas').getContext('2d')
              ctx.font = style.font
              const x = box.left + el.clientLeft + parseFloat(style.paddingLeft) - el.scrollLeft
              const y = box.top + el.clientTop + parseFloat(style.paddingTop) +
                parseFloat(style.lineHeight) / 2 - el.scrollTop
              const at = i => x + ctx.measureText(el.value.slice(0, i)).width
              const hit = left => document.elementFromPoint(left, y) === el
              return scrollX === 0 && hit(at(el.selectionStart ?? el.value.length)) &&
                [...el.value].every((_, i) => hit((at(i) + at(i + 1)) / 2))
            })
            expect.soft(visible, id).toBe(true)
          }
          await tab()
          await type('Demo')
          await tab()
          await type('55501')
          await check('phone')
          for (let i = 0; i < 5; i++) await page.keyboard.press('Backspace')
          await type('  ')
          await tab()
          await type('a@b.co')
          await check('email')
          await tab()
          await type('I')
          await check('message')
          await tab()
          await page.keyboard.press('Enter')
          await expect(page.locator('#field-error')).toBeVisible()
          await check('phone')
          await page.keyboard.press('Backspace')
          await page.keyboard.press('Backspace')
          await type('55501')
          await check('phone')
          await tab()
          await check('email')
          await tab()
          await type('i')
          await check('message')
          const checkButton = async () => {
            const button = page.locator('.form-submit button')
            await expect(button).toBeFocused()
            expect.soft(await button.evaluate(async el => {
              await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
              const box = el.getBoundingClientRect()
              const style = getComputedStyle(el)
              const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
              const header = document.querySelector('header').getBoundingClientRect()
              const notice = document.querySelector('.cookie-consent-banner')?.getBoundingClientRect()
              return scrollX === 0 && ring > 0 && box.top - ring >= header.bottom &&
                box.bottom + ring <= innerHeight && (!notice || box.left - ring >= notice.right ||
                  box.bottom + ring <= notice.top) &&
                el.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))
            })).toBe(true)
          }
          await tab()
          await checkButton()
          await tab()
          const privacy = page.locator('.form-submit a')
          await expect(privacy).toBeFocused()
          expect.soft(await privacy.evaluate(el => {
            const text = document.createRange()
            text.selectNodeContents(el.parentElement.firstChild)
            const style = getComputedStyle(el)
            return text.getBoundingClientRect().bottom <= el.getBoundingClientRect().top -
              parseFloat(style.outlineWidth) - parseFloat(style.outlineOffset)
          })).toBe(true)
          await tab(true)
          await checkButton()
          await tab(true)
          await check('message')
          await tab(true)
          await check('email')
          await tab(true)
          await check('phone')
          expect(await page.context().cookies()).toEqual([])
        })
      }
    }

    test('mantém o foco nos links do rodapé ao ir e voltar com o aviso aberto', async ({ page }) => {
      await page.setViewportSize({ width: 601, height: 441 })
      await page.addStyleTag({
        content: '.contact-layout *, .cookie-consent-banner *, .site-footer * { font-size: 28px !important }'
      })
      await tabToCalendar(page)
      for (let i = 0; i < 6; i++) await page.keyboard.press('Tab')
      await expect(page.locator('.form-submit a')).toBeFocused()

      const links = [
        '.brand', '[href*="linkedin.com"]', '[href*="github.com"]', '[href*="instagram.com"]',
        '[href^="mailto:"]', '[href="/contact"]', '[href="/terms"]', '[href="/privacy"]'
      ]
      const checkLink = async (selector, key) => {
        await page.keyboard.press(key)
        const link = page.locator(`.site-footer ${selector}`)
        await expect(link).toBeFocused()
        const visible = await link.evaluate(async el => {
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          const box = el.getBoundingClientRect()
          const notice = document.querySelector('.cookie-consent-banner').getBoundingClientRect()
          const style = getComputedStyle(el)
          const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
          const header = document.querySelector('header').getBoundingClientRect()
          const y = box.top + box.height / 2
          return scrollX === 0 && el.matches(':focus-visible') && ring > 0 &&
            box.top - ring >= header.bottom && box.bottom + ring <= innerHeight &&
            box.left - ring >= notice.right && box.right + ring <= innerWidth &&
            [box.left + 1, box.left + box.width / 2, box.right - 1].every(x =>
              el.contains(document.elementFromPoint(x, y)))
        })
        expect.soft(visible, `${key} ${selector}`).toBe(true)
      }
      for (const selector of links) await checkLink(selector, 'Tab')
      await page.keyboard.press('Tab')
      await expect(page.locator('.cookie-close')).toBeFocused()
      for (const selector of links.reverse()) await checkLink(selector, 'Shift+Tab')
      await expect(page.locator('.cookie-consent-banner')).toBeVisible()
      expect(await page.context().cookies()).toEqual([])
    })

    for (const [width, enlarged] of [[601, false], [601, true], [689, true]]) {
      test(`volta do rodapé à privacidade do formulário a ${width}px com fonte ${enlarged ? 'ampliada' : 'padrão'}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 441 })
        const privacy = page.locator('.form-submit a[href^="/privacy"]')
        for (const name of ['', 'Demo']) {
          if (name) await page.reload()
          await expect(page.locator('.cookie-close')).toBeVisible()
          if (enlarged) {
            await page.addStyleTag({
              content: '.contact-layout *, .cookie-consent-banner *, .site-footer * { font-size: 28px !important }'
            })
          }
          await tabToCalendar(page)
          await page.keyboard.press('Tab')
          await expect(page.locator('#name')).toBeFocused()
          if (name) await page.keyboard.insertText(name)
          for (let i = 0; i < 5; i++) await page.keyboard.press('Tab')
          await expect(privacy).toBeFocused()
          for (let i = 0; i < 9; i++) await page.keyboard.press('Tab')
          await expect(page.locator('.cookie-close')).toBeFocused()
          for (let i = 0; i < 8; i++) await page.keyboard.press('Shift+Tab')
          await expect(page.locator('.site-footer .brand')).toBeFocused()
          await page.keyboard.press('Shift+Tab')
          await expect(privacy).toBeFocused()
          const visible = await privacy.evaluate(async el => {
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
            const style = getComputedStyle(el)
            const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
            const header = document.querySelector('header').getBoundingClientRect()
            const notice = document.querySelector('.cookie-consent-banner').getBoundingClientRect()
            const box = el.getBoundingClientRect()
            const range = document.createRange()
            range.selectNodeContents(el)
            const lines = [...range.getClientRects()].filter(rect => rect.width)
            return scrollX === 0 && el.matches(':focus-visible') && ring > 0 && lines.length > 0 &&
              box.top - ring >= header.bottom && box.bottom + ring <= innerHeight &&
              box.left - ring >= notice.right && box.right + ring <= innerWidth &&
              lines.every(rect => rect.top - ring >= header.bottom && rect.bottom + ring <= innerHeight &&
                rect.left - ring >= notice.right && rect.right + ring <= innerWidth &&
                [rect.left + 1, rect.left + rect.width / 2, rect.right - 1].every(x =>
                  el.contains(document.elementFromPoint(x, rect.top + rect.height / 2))))
          })
          expect.soft(visible, name || 'vazio').toBe(true)
          await page.keyboard.press('Tab')
          await expect(page.locator('.site-footer .brand')).toBeFocused()
        }
      })
    }

    for (const width of [601, 640, 689, 720, 800, 801]) {
      test(`preserva a área de escrita com o aviso aberto a ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 441 })
        await page.addStyleTag({
          content: '.contact-layout *, .cookie-consent-banner *, .footer-top * { font-size: 28px !important }'
        })
        const notice = page.locator('.cookie-consent-banner')
        const right = await notice.evaluate(el => el.getBoundingClientRect().right)
        const checkWriting = async selector => {
          const control = page.locator(selector)
          await expect(control).toBeFocused()
          expect.soft(await control.evaluate(el => {
            const rect = el.getBoundingClientRect()
            const style = getComputedStyle(el)
            const x = rect.left + el.clientLeft + parseFloat(style.paddingLeft)
            const y = rect.top + el.clientTop + parseFloat(style.paddingTop) + parseFloat(style.lineHeight) / 2
            return document.elementFromPoint(x + 1, y) === el
          }), selector).toBe(true)
        }
        expect.soft(await page.locator('.contact-layout').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
        await tabToCalendar(page)
        for (const [selector, value] of [['#name', 'Demo'], ['#phone', '  '], ['#email', 'a@example.invalid'], ['#message', 'I']]) {
          await page.keyboard.press('Tab')
          await page.keyboard.insertText(value)
          await checkWriting(selector)
        }
        await page.keyboard.press('Tab')
        await page.keyboard.press('Enter')
        await expect(page.locator('#field-error')).toBeVisible()
        await checkWriting('#phone')
        await page.keyboard.press('Backspace')
        await page.keyboard.press('Backspace')
        await page.keyboard.insertText('5550100')
        await page.keyboard.press('Tab')
        await page.keyboard.press('Tab')
        await page.keyboard.insertText('i')
        await expect(page.locator('#message')).toHaveValue('Ii')
        await checkWriting('#message')
        await page.keyboard.press('Tab')
        await page.keyboard.press('Tab')
        await expect(page.locator('.form-submit a')).toBeFocused()
        expect(await page.locator('.form-submit p').evaluate(el => el.getBoundingClientRect().left)).toBeGreaterThanOrEqual(right)
        expect.soft(await page.evaluate(() => scrollX)).toBe(0)
        await expect(notice).toBeVisible()
        const close = page.locator('.cookie-close')
        for (let i = 0; i < 15 && !await close.evaluate(el => el === document.activeElement); i++) {
          await page.keyboard.press('Tab')
        }
        await expect(close).toBeFocused()
        expect(await page.evaluate(() => scrollX)).toBe(0)
        await page.keyboard.press('Enter')
        await expect(notice).toHaveCount(0)
        await expect(page.locator('#message')).toHaveValue('Ii')
        expect(await page.context().cookies()).toEqual([])
      })
    }

    test('mantém os campos ampliados dentro da página de contato', async ({ page }) => {
      await page.locator('.cookie-close').click()
      await page.addStyleTag({
        content: '.contact-layout, .contact-layout * { font-size: 28px !important }'
      })
      const form = page.locator('.contact-form')
      await expect(page.locator('html')).toHaveAttribute('lang', new RegExp('^' + locale.slice(0, 2)))
      expect(await page.locator('.contact-layout').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      await tabToCalendar(page)
      for (const selector of ['#name', '#phone', '#email', '#message', 'button', 'a']) {
        await page.keyboard.press('Tab')
        const control = form.locator(selector)
        await expect(control).toBeFocused()
        expect(await control.evaluate(el => {
          const { left, right } = el.getBoundingClientRect()
          const style = getComputedStyle(el)
          const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
          return scrollX === 0 && left >= ring && right + ring <= innerWidth
        })).toBe(true)
      }
      await page.keyboard.press('Shift+Tab')
      await expect(form.locator('button')).toBeFocused()
      expect(await page.evaluate(() => scrollX)).toBe(0)
    })
  })
}
