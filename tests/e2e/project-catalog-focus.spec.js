const { test, expect } = require('@playwright/test')

async function checkFocus(control) {
  await expect(control).toBeFocused()
  const visible = await control.evaluate(async el => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const rect = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    const ring = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth)
    const banner = document.querySelector('.cookie-consent-banner')?.getBoundingClientRect()
    const header = document.querySelector('header').getBoundingClientRect()
    const clear = !banner || rect.bottom + ring <= banner.top ||
      rect.right + ring <= banner.left || rect.left - ring >= banner.right
    return document.activeElement === el && el.matches(':focus-visible') &&
      style.outlineStyle !== 'none' && rect.top - ring >= header.bottom &&
      rect.bottom + ring <= innerHeight && rect.left - ring >= 0 &&
      rect.right + ring <= innerWidth && clear &&
      [0.15, 0.5, 0.85].every(x => el.contains(document.elementFromPoint(
        rect.left + rect.width * x, rect.top + rect.height / 2
      )))
  })
  expect(visible, control.toString()).toBe(true)
}

for (const locale of ['pt-BR', 'en-US']) {
  for (const [width, height] of [[320, 568], [390, 844], [1366, 900]]) {
    for (const open of [true, false]) {
      test(`catálogo sem filtro em ${locale}, ${width}px, aviso ${open ? 'aberto' : 'fechado'}`, async ({ browser, baseURL }) => {
        const context = await browser.newContext({
          locale, viewport: { width, height }, serviceWorkers: 'block'
        })
        try {
          await context.routeWebSocket('**/*', socket => socket.close())
          await context.route('**/*', route => {
            const req = route.request()
            return new URL(req.url()).origin === new URL(baseURL).origin && req.method() === 'GET'
              ? route.continue() : route.abort()
          })
          const page = await context.newPage()
          const key = button => page.keyboard.press(button)
          await page.goto(baseURL)
          const notice = page.locator('.cookie-consent-banner')
          await expect(notice).toBeVisible()
          if (!open) await notice.locator('.cookie-close').click()
          const search = page.getByRole('searchbox')
          for (let i = 0; i < 80 && !await page.locator('#project-search:focus').count(); i++)
            await key('Tab')
          await checkFocus(search)
          const actions = page.locator('.project-actions > *')
          const more = page.locator('.projects-more button')
          const walk = async (count, reverse = false) => {
            await expect(actions).toHaveCount(count)
            for (let i = 0; i < count; i++) {
              await key(reverse ? 'Shift+Tab' : 'Tab')
              await checkFocus(actions.nth(reverse ? count - 1 - i : i))
            }
          }
          await walk(6)
          await key('Tab')
          await checkFocus(more)
          await key('Enter')
          await expect(more).toHaveAttribute('aria-expanded', 'true')
          // Reach the same starting point whether expansion kept focus or moved it.
          for (let i = 0; i < 23 && !await page.locator('.projects-more button:focus').count(); i++)
            await key('Tab')
          await expect(more).toBeFocused()
          await walk(22, true)
          await key('Shift+Tab')
          await checkFocus(search)
          await walk(22)
          await key('Tab')
          await checkFocus(more)
          await key('Space')
          await expect(more).toHaveAttribute('aria-expanded', 'false')
          await key('Tab')
          await checkFocus(page.locator('.tools-details summary'))
          await key('Shift+Tab')
          await checkFocus(more)
          await key('Enter')
          await expect(actions).toHaveCount(22)
          await expect(notice).toHaveCount(open ? 1 : 0)
        } finally {
          await context.close()
        }
      })
    }
  }
}

for (const locale of ['pt-BR', 'en-US']) {
  for (const [width, height] of [[568, 320], [640, 440]]) {
    test.describe(`busca após a trajetória em ${locale}, ${width}x${height}`, () => {
      test.use({ locale, viewport: { width, height }, serviceWorkers: 'block' })

      test('mantém o foco visível na ida e na volta com o aviso aberto', async ({ page, context, baseURL }) => {
        await context.routeWebSocket('**/*', socket => socket.close())
        await context.route('**/*', route => {
          const req = route.request()
          return new URL(req.url()).origin === new URL(baseURL).origin && req.method() === 'GET'
            ? route.continue() : route.abort()
        })
        await page.goto(baseURL)
        await expect(page.locator('.cookie-consent-banner')).toBeVisible()
        const key = value => page.keyboard.press(value)
        const toggle = page.locator('.timeline button')
        const search = page.getByRole('searchbox')
        for (const expanded of [false, true]) {
          if (expanded) await key('Enter')
          await expect(toggle).toHaveAttribute('aria-expanded', String(expanded))
          for (let i = 0; i < 40 && !await page.locator('.timeline button:focus').count(); i++)
            await key('Tab')
          await expect(toggle).toBeFocused()
          await key('Tab')
          await checkFocus(search)
          await key('Shift+Tab')
          await expect(toggle).toBeFocused()
        }
        await key('Tab')
        await page.keyboard.type('Energia Consumida')
        await checkFocus(search)
        const buttons = page.locator('.project-search-controls button')
        const card = page.locator('#project-energia-consumida')
        const path = [search, buttons.first(), buttons.last(), card.locator('.project-actions a'), card.locator('.project-details-toggle')]
        for (const control of path.slice(1)) {
          await key('Tab')
          await checkFocus(control)
        }
        for (const control of path.slice(0, -1).reverse()) {
          await key('Shift+Tab')
          await checkFocus(control)
        }
        await expect(search).toHaveValue('Energia Consumida')
        await expect(page.locator('.cookie-consent-banner')).toBeVisible()
      })
    })
  }
}

for (const locale of ['pt-BR', 'en-US']) {
  for (const shared of [false, true]) {
    test.describe(`edição em paisagem, ${locale}, ${shared ? 'link' : 'trajetória'}`, () => {
      test.use({ locale, viewport: { width: 568, height: 320 }, hasTouch: true, serviceWorkers: 'block' })

      test('mantém rótulo, área de edição e ações ao alcance', async ({ page, context, baseURL }) => {
        await context.routeWebSocket('**/*', socket => socket.close())
        await context.route('**/*', route => {
          const request = route.request()
          return new URL(request.url()).origin === new URL(baseURL).origin && request.method() === 'GET'
            ? route.continue() : route.abort()
        })
        await context.addInitScript(() => {
          window.searchWrites = []
          window.recordSearchCopy = async text => { window.searchWrites.push(text) }
          Object.defineProperty(navigator, 'clipboard', {
            value: Object.freeze({ writeText: window.recordSearchCopy })
          })
        })
        await page.goto(shared ? '/?projectSearch=Nutri%C3%A7%C3%A3o+Total#projects' : '/')
        await expect(page.locator('.cookie-consent-banner')).toBeVisible()
        const key = value => page.keyboard.press(value)
        const pt = locale === 'pt-BR'
        const field = page.getByRole('searchbox', { name: pt ? 'Buscar projetos' : 'Search projects' })
        const buttons = page.locator('.project-search-controls button')
        const editor = async () => {
          await checkFocus(field)
          const { readable, width } = await field.evaluate(input => {
            const label = input.labels[0]
            const text = document.createRange()
            text.selectNodeContents(label)
            const r = text.getBoundingClientRect()
            const css = getComputedStyle(input)
            return {
              readable: r.top >= document.querySelector('header').getBoundingClientRect().bottom &&
                r.bottom <= document.querySelector('.cookie-consent-banner').getBoundingClientRect().top &&
                label.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
              width: input.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)
            }
          })
          expect.soft(readable, 'rótulo visível').toBe(true)
          // Both original buttons now share the row in both languages.
          expect.soft(width).toBeGreaterThanOrEqual(await field.inputValue() ? (pt ? 214 : 240) : 518)
        }
        if (!shared) {
          for (let i = 0; i < 40 && !await page.locator('.timeline button:focus').count(); i++)
            await key('Tab')
          await expect(page.locator('.timeline button')).toBeFocused()
        }
        await key('Tab')
        await editor()
        await expect(field).toHaveValue(shared ? 'Nutrição Total' : '')
        await page.keyboard.type('CEP')
        await expect(field).toHaveValue('CEP')
        await editor()
        await key('Tab')
        await checkFocus(buttons.first())
        await key('Shift+Tab')
        await editor()
        const tapCenter = async button => {
          const point = await button.evaluate(el => {
            const r = el.getBoundingClientRect()
            const x = r.x + r.width / 2
            const y = r.y + r.height / 2
            return { x, y, hit: el.contains(document.elementFromPoint(x, y)) }
          })
          expect(point.hit, 'centro da ação livre para toque').toBe(true)
          await page.touchscreen.tap(point.x, point.y)
        }
        const writes = () => page.evaluate(() => window.searchWrites)
        expect(await page.evaluate(() => typeof window.recordSearchCopy === 'function' &&
          navigator.clipboard.writeText === window.recordSearchCopy)).toBe(true)
        expect(await writes()).toEqual([])
        const url = 'https://victoraurelio.com/?projectSearch=CEP' + (shared ? '#projects' : '')
        // Exercise Clear without a prior copy in Portuguese.
        if (!pt) {
          await tapCenter(buttons.last())
          expect(await writes()).toEqual([url])
        }
        await tapCenter(buttons.first())
        await expect(field).toHaveValue('')
        await expect(field).toBeFocused()
        expect(await writes()).toEqual(pt ? [] : [url])
        await page.keyboard.type('CEP')
        await expect(field).toHaveValue('CEP')
        await editor()
        const before = await field.boundingBox()
        await tapCenter(page.locator('.cookie-close'))
        await expect(page.locator('.cookie-consent-banner')).toHaveCount(0)
        expect(await field.boundingBox()).toEqual(before)
        await expect(field).toHaveValue('CEP')
        expect(await writes()).toEqual(pt ? [] : [url])
      })
    })
  }
}

for (const locale of ['pt-BR', 'en-US']) {
  test.describe(`busca na borda da trajetória em ${locale}`, () => {
    test.use({ locale, viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' })

    test.beforeEach(async ({ page, context, baseURL }) => {
      await context.routeWebSocket('**/*', socket => socket.close())
      await context.route('**/*', route => {
        const req = route.request()
        return new URL(req.url()).origin === new URL(baseURL).origin && req.method() === 'GET'
          ? route.continue() : route.abort()
      })
      await page.goto('/#history')
      await expect(page.locator('.cookie-consent-banner')).toBeVisible()
      await page.locator('.timeline button').click()
      await expect(page.locator('.timeline-row')).toHaveCount(13)
      // Set up a partially covered field. Only user input can scroll from here.
      await page.getByRole('searchbox').evaluate(el => {
        const notice = document.querySelector('.cookie-consent-banner').getBoundingClientRect()
        window.scrollBy(0, el.getBoundingClientRect().top - notice.top - 24)
      })
    })

    test('expõe a digitação ao clicar no trecho livre do campo', async ({ page }) => {
      const field = page.getByRole('searchbox')
      const point = await field.evaluate(el => {
        const r = el.getBoundingClientRect()
        const x = r.x + r.width / 2
        const y = r.y + r.height / 2
        return { x, y, free: document.elementFromPoint(x, y) === el,
          covered: !!document.elementFromPoint(r.left + 16, y)?.closest('.cookie-consent-banner') }
      })
      expect(point.covered && point.free).toBe(true)
      await page.mouse.click(point.x, point.y)
      await checkFocus(field)
      await page.keyboard.type('MAT')
      await expect(field).toHaveValue('MAT')
      await page.keyboard.type('LAB')
      await expect(field).toHaveValue('MATLAB')
      await expect(page.locator('.project-card h3')).toHaveText('Energia Consumida')
      await checkFocus(field)
      await expect(page.locator('.cookie-consent-banner')).toBeVisible()
    })

    test('expõe IFAL ao voltar dois passos pelo teclado', async ({ page }) => {
      const ifal = page.locator('.timeline-row').last().locator('a')
      const toggle = page.locator('.timeline button')
      await expect(ifal).toHaveText('IFAL')
      await expect(toggle).toBeFocused()
      await page.keyboard.press('Shift+Tab')
      await checkFocus(ifal)
      await page.keyboard.press('Tab')
      await checkFocus(toggle)
      await page.keyboard.press('Tab')
      await checkFocus(page.getByRole('searchbox'))
      await page.keyboard.press('Shift+Tab')
      await checkFocus(toggle)
      await page.keyboard.press('Shift+Tab')
      await checkFocus(ifal)
      await expect(page.locator('.cookie-consent-banner')).toBeVisible()
    })
  })
}

for (const locale of ['pt-BR', 'en-US']) {
  test.describe(`cópia direta em paisagem, ${locale}`, () => {
    test.use({ locale, viewport: { width: 568, height: 320 }, hasTouch: true, serviceWorkers: 'block' })

    for (const deny of [false, true]) {
      test(deny ? 'revela o link manual após a recusa' : 'copia sem rolar nem apagar o termo', async ({ page, context, baseURL }) => {
        await context.routeWebSocket('**/*', socket => socket.close())
        await context.route('**/*', route => {
          const req = route.request()
          return new URL(req.url()).origin === new URL(baseURL).origin && req.method() === 'GET'
            ? route.continue() : route.abort()
        })
        await context.addInitScript(reject => {
          window.calls = []
          Object.defineProperty(navigator, 'clipboard', {
            value: {
              async writeText(url) {
                window.calls.push(url)
                if (reject) throw new DOMException('Denied', 'NotAllowedError')
              }
            }
          })
        }, deny)
        await page.goto('/?keep=a&keep=b#projects')
        const notice = page.locator('.cookie-consent-banner')
        await expect(notice).toBeVisible()
        await page.keyboard.press('Tab')
        const field = page.getByRole('searchbox')
        await checkFocus(field)
        await page.keyboard.type('MATLAB')
        await expect(page.locator('.project-card h3')).toHaveText('Energia Consumida')
        await checkFocus(field)
        const copy = page.locator('.project-search-controls button').last()
        const before = await page.evaluate(() => scrollY)
        const target = await copy.evaluate(el => {
          const r = el.getBoundingClientRect()
          const x = r.x + r.width / 2
          const y = r.y + r.height / 2
          return { x, y, width: r.width, height: r.height,
            free: el.contains(document.elementFromPoint(x, y)) &&
              r.top >= document.querySelector('header').getBoundingClientRect().bottom &&
              r.bottom <= document.querySelector('.cookie-consent-banner').getBoundingClientRect().top }
        })
        expect(target.free).toBe(true)
        expect(target.width).toBeGreaterThanOrEqual(locale === 'pt-BR' ? 163 : 142)
        expect(target.height).toBeGreaterThanOrEqual(52)
        expect(await page.evaluate(() => window.calls)).toEqual([])
        await page.touchscreen.tap(target.x, target.y)
        const url = 'https://victoraurelio.com/?keep=a&keep=b&projectSearch=MATLAB#projects'
        await expect(page.locator('.search-copy-status')).toBeVisible()
        expect(await page.evaluate(() => scrollY)).toBe(before)
        await expect(field).toHaveValue('MATLAB')
        await expect(notice).toBeVisible()
        const manual = page.locator('#project-search-link')
        if (deny) {
          await page.keyboard.press('Tab')
          await checkFocus(manual)
          expect(await manual.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(url)
          await page.keyboard.press('Shift+Tab')
          await checkFocus(copy)
        } else await expect(manual).toHaveCount(0)
        expect(await page.evaluate(() => window.calls)).toEqual([url])
      })
    }
  })
}

for (const locale of ['pt-BR', 'en-US']) {
  for (const open of [true, false]) {
    test(`retoma a edição após rolar em ${locale}, aviso ${open ? 'aberto' : 'fechado'}`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({
        locale, viewport: { width: 568, height: 320 }, serviceWorkers: 'block'
      })
      try {
        await context.routeWebSocket('**/*', socket => socket.close())
        await context.route('**/*', route => {
          const req = route.request()
          return new URL(req.url()).origin === new URL(baseURL).origin && req.method() === 'GET'
            ? route.continue() : route.abort()
        })
        if (!open) await context.addInitScript(() => sessionStorage.setItem('cookieNoticeDismissed', 'true'))
        const page = await context.newPage()
        await page.goto(baseURL + '/?projectSearch=CEP#projects')
        await page.waitForSelector('header.is-enhanced')
        const field = page.getByRole('searchbox')
        await page.keyboard.press('Tab')
        await checkFocus(field)
        await page.keyboard.press('ArrowRight')
        const historyLength = await page.evaluate(() => history.length)
        await page.mouse.move(5, 100)
        const covered = () => field.evaluate(el => {
          const rect = el.getBoundingClientRect()
          return document.elementFromPoint(rect.left + 30, rect.bottom - 16) !== el
        })
        // Scrolling alone must leave the reader in control, even with focus.
        await page.mouse.wheel(0, 160)
        await expect.poll(covered).toBe(true)
        await expect(field).toBeFocused()
        await page.keyboard.type('X')
        await expect(field).toHaveValue('CEPX')
        await checkFocus(field)
        if (open) {
          await page.mouse.wheel(0, -100)
          await expect.poll(covered).toBe(true)
          await page.keyboard.press('Backspace')
          await checkFocus(field)
          await expect(field).toHaveValue('CEP')
        }
        const value = open ? 'CEP' : 'CEPX'
        expect(await field.evaluate(el => [el.selectionStart, el.selectionEnd])).toEqual([value.length, value.length])
        expect(new URL(page.url()).searchParams.get('projectSearch')).toBe(value)
        expect(await page.evaluate(() => history.length)).toBe(historyLength)
      } finally {
        await context.close()
      }
    })
  }
}

for (const locale of ['pt-BR', 'en-US']) {
  test.describe(`retorno a Copiar em janela baixa, ${locale}`, () => {
    test.use({ locale, viewport: { width: 620, height: 320 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })

    test('mostra o endereço e o contorno ao voltar e permite repetir a cópia', async ({ page, context, baseURL }) => {
      await context.routeWebSocket('**/*', socket => socket.close())
      await context.route('**/*', route => {
        const req = route.request()
        return new URL(req.url()).origin === new URL(baseURL).origin && req.method() === 'GET'
          ? route.continue() : route.abort()
      })
      await context.addInitScript(() => {
        window.calls = []
        Object.defineProperty(navigator, 'clipboard', {
          value: { async writeText(url) {
            window.calls.push(url)
            if (window.calls.length === 1) throw new DOMException('Denied', 'NotAllowedError')
          } }
        })
      })
      const path = '/?keep=a&projectSearch=CEP&keep=b'
      await page.goto(path)
      const copy = page.locator('.project-search-controls button').last()
      await expect(page.locator('.cookie-consent-banner')).toBeVisible()
      // Match the starting position of a touch just between the two fixed layers.
      const point = await copy.evaluate(el => {
        const top = document.querySelector('header').getBoundingClientRect().bottom
        const bottom = document.querySelector('.cookie-consent-banner').getBoundingClientRect().top
        const r = el.getBoundingClientRect()
        window.scrollBy(0, r.top + r.height / 2 - (top + bottom) / 2)
        const x = r.left + r.width / 2
        const y = (top + bottom) / 2
        return { x, y, free: el.contains(document.elementFromPoint(x, y)) }
      })
      expect(point.free).toBe(true)
      await page.touchscreen.tap(point.x, point.y)
      const manual = page.locator('#project-search-link')
      await expect(manual).toBeVisible()
      await page.keyboard.press('Tab')
      const url = 'https://victoraurelio.com' + path
      expect(await manual.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(url)
      await checkFocus(manual)
      await page.keyboard.press('Shift+Tab')
      await checkFocus(copy)
      expect(await page.evaluate(() => window.calls)).toEqual([url])
      await page.keyboard.press('Enter')
      await expect(manual).toHaveCount(0)
      expect(await page.evaluate(() => window.calls)).toEqual([url, url])
      await expect(page).toHaveURL(path)
      await expect(page.getByRole('searchbox')).toHaveValue('CEP')
    })
  })
}

for (const locale of ['pt-BR', 'en-US']) {
  for (const width of [844, 1094]) {
    test(`Limpar sem resultados acima do aviso em ${locale}, ${width}px`, async ({ page, baseURL }) => {
      await page.setViewportSize({ width, height: 390 })
      await page.routeWebSocket('**/*', socket => socket.close())
      await page.route('**/*', route => {
        const req = route.request()
        return new URL(req.url()).origin === new URL(baseURL).origin && req.method() === 'GET'
          ? route.continue() : route.abort()
      })
      await page.addInitScript(lang => localStorage.setItem('preferredLocale', lang), locale.slice(0, 2))
      const path = '/?keep=a&keep=b'
      await page.goto(path)
      await page.waitForSelector('header.is-enhanced')
      await expect(page.locator('html')).toHaveAttribute('lang', locale === 'en-US' ? 'en' : 'pt-BR')
      const field = page.getByRole('searchbox')
      const notice = page.locator('.cookie-consent-banner')
      await expect(notice).toBeVisible()
      const length = await page.evaluate(() => history.length)
      for (let i = 0; i < 80 && !await page.locator('#project-search:focus').count(); i++)
        await page.keyboard.press('Tab')
      await expect(field).toBeFocused()
      await page.keyboard.type('ZZZZX')
      await page.keyboard.press('Tab')
      const copy = page.locator('.project-search-controls button')
      const clear = page.locator('.project-search-empty > button')
      await expect(copy).toBeFocused()
      await page.keyboard.press('Tab')
      await checkFocus(clear)
      await page.keyboard.press('Shift+Tab')
      await expect(copy).toBeFocused()
      await page.keyboard.press('Tab')
      await checkFocus(clear)
      await expect(field).toHaveValue('ZZZZX')
      await page.keyboard.press('Enter')
      await checkFocus(field)
      await expect(field).toHaveValue('')
      await page.keyboard.type('CEP')
      await expect(field).toHaveValue('CEP')
      await expect(clear).toHaveCount(0)
      await expect(notice).toBeVisible()
      expect(new URL(page.url()).search).toBe('?keep=a&keep=b&projectSearch=CEP')
      expect(await page.evaluate(() => history.length)).toBe(length)
    })
  }
}
