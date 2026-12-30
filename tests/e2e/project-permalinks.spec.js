const { expect, test } = require('@playwright/test')
const path = require('node:path')

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173'
const publicOrigin = 'https://victoraurelio.com'
const target = '#project-energia-consumida'
const identities = [
  ['project-absens', /^Absens/],
  ['project-nutricao-total', 'Nutrição Total'],
  ['project-energia-consumida', 'Energia Consumida'],
  ['project-indica-filme', 'Indica filme'],
  ['project-mais-sangue', '+Sangue'],
  ['project-neural-network-js', 'Neural Network JS'],
  ['project-ouvido-absoluto', 'Ouvido Absoluto'],
  ['project-boutique-app', 'Boutique App'],
  ['project-boletim-ifal', 'Boletim Ifal - Paralelo'],
  ['project-apiobject', 'ApiObject'],
  ['project-cep', /Encontrar CEP|Find my CEP/]
]
const labels = {
  pt: {
    copy: 'Copiar link do projeto: Energia Consumida',
    success: 'Link copiado.',
    error: 'Não foi possível copiar. Selecione o link e copie manualmente.',
    manual: 'Link do projeto para cópia manual'
  },
  en: {
    copy: 'Copy project link: Energia Consumida',
    success: 'Link copied.',
    error: 'Could not copy. Select the link and copy it manually.',
    manual: 'Project link for manual copying'
  }
}

const blockExternalServices = async (context) => {
  await context.routeWebSocket('**/*', (socket) => socket.close())
  await context.route('**/*', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin === new URL(baseURL).origin && request.method() === 'GET')
      return route.continue()
    if (url.hostname === 'fonts.googleapis.com')
      return route.fulfill({ contentType: 'text/css', body: '' })
    return route.abort()
  })
}

test.beforeEach(async ({ context }) => blockExternalServices(context))

const prepare = async (page, locale = 'pt') => {
  await page.addInitScript((value) => {
    localStorage.setItem('preferredLocale', value)
    document.cookie = 'cookiesAccepted=true; path=/; SameSite=Lax'
    window.permalinkHistoryWrites = 0
    for (const method of ['pushState', 'replaceState']) {
      const original = history[method].bind(history)
      history[method] = (...args) => {
        window.permalinkHistoryWrites += 1
        return original(...args)
      }
    }
  }, locale)
}

const expectTarget = async (page, fragment = target, title = 'Energia Consumida') => {
  const card = page.locator(fragment)
  await expect(card.getByRole('heading', { name: title, exact: true })).toBeVisible()
  await expect(card.locator('.project-description')).toBeVisible()
  if (fragment === target)
    await expect(card.locator('.project-description')).toContainText('MATLAB')
  await expect.poll(() => card.evaluate((element) => {
    const heading = element.querySelector('h3').getBoundingClientRect()
    const header = document.querySelector('.site-header').getBoundingClientRect()
    return heading.top >= header.bottom && heading.bottom < innerHeight
  })).toBe(true)
}

test('link direto abre projeto fora dos destaques com detalhes no celular', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await prepare(page)
  await page.goto('/' + target)
  await expect(page.getByRole('heading', { name: 'Energia Consumida', exact: true })).toBeVisible({ timeout: 2500 })
  await expectTarget(page)
})

const navigate = (page, hash) => page.evaluate((value) =>
  document.querySelector('#app').__vue_app__.config.globalProperties.$router.push({ hash: value }), hash)

const historyState = (page) => page.evaluate(() => ({
  url: location.href, length: history.length, writes: window.permalinkHistoryWrites
}))

const expectPageIdentity = async (page) => {
  await expect(page.locator('link[rel~="canonical"]')).toHaveCount(1)
  await expect(page.locator('head link[rel~="canonical"]')).toHaveAttribute('href', publicOrigin + '/')
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', publicOrigin + '/')
  await expect(page.locator('meta[name="twitter:url"]')).toHaveAttribute('content', publicOrigin + '/')
}

const simulateCopy = (page, locale) => page.addInitScript(lang => {
  localStorage.setItem('preferredLocale', lang)
  window.writes = []
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: url => new Promise((resolve, reject) => {
      window.writes.push(url)
      window.finish = ok => ok ? resolve() : reject(new DOMException('Denied', 'NotAllowedError'))
    }) }
  })
}, locale)

for (const [name, path, selector, key] of [
  ['projeto', '/#project-energia-consumida', target + ' .project-copy', 'Enter'],
  ['busca', '/?projectSearch=MATLAB#projects', '.project-search-controls button:last-child', 'Space']
]) {
  for (const held of ['Space', 'Enter']) {
    test(`soltar ${held} depois da resposta não repete a cópia de ${name}`, async ({ page }) => {
      await page.setViewportSize(name === 'projeto' ? { width: 320, height: 568 } : { width: 620, height: 320 })
      await simulateCopy(page, 'pt')
      await page.goto(path)
      const copy = page.locator(selector)
      await copy.focus()
      await page.keyboard.down('Enter')
      if (held === 'Space') await page.keyboard.up('Enter')
      await expect(copy).toHaveAttribute('aria-busy', 'true')
      await page.keyboard.down(held)
      await page.evaluate(() => window.finish(false))
      const status = page.locator('.project-copy-status')
      await expect(status).toHaveText(labels.pt.error)
      // Auto-repeat after settlement still belongs to the same physical press.
      await page.keyboard.down(held)
      await page.keyboard.up(held)
      expect(await page.evaluate(() => window.writes)).toEqual([publicOrigin + path])
      await expect(copy).toBeFocused()
      await expect(copy).toHaveAttribute('aria-busy', 'false')
      await expect(status).toHaveText(labels.pt.error)
      await page.keyboard.press('Tab')
      const manual = page.locator('.project-link-input')
      await expect(manual).toBeFocused()
      expect(await manual.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(publicOrigin + path)
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.press('Space')
      await expect(copy).toHaveAttribute('aria-busy', 'true')
      await page.evaluate(() => window.finish(true))
      await expect(status).toHaveText(labels.pt.success)
      expect(await page.evaluate(() => window.writes)).toEqual([publicOrigin + path, publicOrigin + path])
    })
  }

  test(`cópia de ${name} mantém foco e bloqueia repetição até a recusa tardia`, async ({ page }) => {
    await prepare(page)
    await page.addInitScript(() => {
      window.writes = []
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: url => new Promise((resolve, reject) => {
            window.writes.push(url)
            window.deny = () => reject(new DOMException('Denied', 'NotAllowedError'))
          })
        }
      })
    })
    await page.goto(path)
    const copy = page.locator(selector)
    await copy.focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(copy).toBeFocused()
    const indicator = () => copy.evaluate(button => {
      const { outline, outlineOffset, opacity } = getComputedStyle(button)
      return { outline, outlineOffset, opacity }
    })
    const normal = await indicator()
    await page.keyboard.press(key)
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await expect(copy).toBeDisabled()
    expect(await indicator()).toEqual(normal)
    expect(await copy.evaluate(button => button.matches(':focus-visible'))).toBe(true)
    await expect(copy).toBeFocused()
    await expect(page.locator('.project-copy-status')).toHaveCount(0)
    await page.keyboard.press('Enter')
    await page.keyboard.press('Space')
    await copy.evaluate(button => button.click())
    expect(await page.evaluate(() => window.writes)).toEqual([publicOrigin + path])
    await page.evaluate(() => window.deny())
    await expect(page.locator('.project-copy-status')).toHaveText(labels.pt.error)
    await expect(copy).toBeEnabled()
    await expect(copy).toBeFocused()
    await page.keyboard.press('Tab')
    const manual = page.locator('.project-link-input')
    await expect(manual).toBeFocused()
    expect(await manual.evaluate(input => input.value.slice(input.selectionStart, input.selectionEnd))).toBe(publicOrigin + path)
  })
}

test('campo manual da busca e contorno ficam acima do aviso após Tab e retorno', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    localStorage.setItem('preferredLocale', 'en')
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => new Promise((resolve, reject) => { window.deny = reject }) }
    })
  })
  await page.goto('/?projectSearch=MATLAB#projects')
  const copy = page.getByRole('button', { name: 'Copy search link' })
  await expect(copy).toBeVisible()
  for (let i = 0; i < 60 && !await copy.evaluate(el => el === document.activeElement); i++) {
    await page.keyboard.press('Tab')
  }
  await expect(copy).toBeFocused()
  await page.keyboard.press('Space')
  await expect(copy).toBeDisabled()
  const y = await page.evaluate(() => scrollY)
  await page.evaluate(() => window.deny(new DOMException('Denied', 'NotAllowedError')))
  const manual = page.locator('#project-search-link')
  await expect(manual).toBeVisible()
  expect(await page.evaluate(() => scrollY)).toBe(y)
  for (const control of [manual, copy, manual]) {
    await page.keyboard.press(control === copy ? 'Shift+Tab' : 'Tab')
    await expect(control).toBeFocused()
    const fits = await control.evaluate(el => {
      const rect = el.getBoundingClientRect()
      const style = getComputedStyle(el)
      const edge = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
      const header = document.querySelector('.site-header').getBoundingClientRect()
      const notice = document.querySelector('.cookie-consent-banner').getBoundingClientRect()
      return el.matches(':focus-visible') && rect.top - edge >= header.bottom &&
        rect.bottom + edge <= notice.top && rect.left >= edge && rect.right + edge <= innerWidth
    })
    expect(fits).toBe(true)
  }
})

for (const locale of ['pt', 'en']) {
  test(`onze identidades, aliases e ordem independentes do idioma (${locale})`, async ({ page }) => {
    await prepare(page, locale)
    await page.goto('/home?ref=ids#projects')
    await expect(page.locator('.project-card')).toHaveCount(3)
    for (const [id, title] of identities) {
      await navigate(page, '#' + id)
      await expectTarget(page, '#' + id, title)
      await expect(page.locator('#' + id + ' .project-details-toggle')).toHaveAttribute('aria-expanded', 'true')
      await expectPageIdentity(page)
    }
    await expect(page.locator('.project-card')).toHaveCount(11)
    expect(await page.locator('.project-card').evaluateAll((cards) => cards.map((card) => card.id))).toEqual(identities.map(([id]) => id))
    // Reorder the bundled messages in the browser only: identity must follow URL.
    await page.evaluate(() => {
      const app = document.querySelector('#app').__vue_app__
      const i18n = app._context.provides[app.__VUE_I18N_SYMBOL__].global
      const locale = typeof i18n.locale === 'string' ? i18n.locale : i18n.locale.value
      const messages = i18n.getLocaleMessage(locale)
      i18n.setLocaleMessage(locale, {
        ...messages,
        projects: { ...messages.projects, items: [...messages.projects.items].reverse() }
      })
    })
    for (const [id, title] of identities)
      await expect(page.locator('#' + id).getByRole('heading', { name: title, exact: typeof title === 'string' })).toBeVisible()
    expect(await page.locator('.project-card').evaluateAll((cards) => cards.map((card) => card.id))).toEqual(identities.map(([id]) => id).reverse())
  })

  test(`busca, navegação repetida, back/forward, idioma e reload (${locale})`, async ({ page }) => {
    await prepare(page, locale)
    await page.goto('/#projects')
    const initial = await historyState(page)
    await page.locator('#project-absens .project-details-toggle').click()
    const search = page.getByRole('searchbox')
    await search.fill('Nutrição')
    const focusBefore = await search.evaluate((element) => element === document.activeElement)
    await navigate(page, target)
    await expectTarget(page)
    await expect(search).toHaveValue('')
    expect(focusBefore).toBe(true)
    // App.vue already focuses the hash target on explicit route navigation.
    await expect(page.locator(target)).toBeFocused()
    await expect(page.locator('#project-absens-details')).toBeVisible()
    await search.fill('Nutrição')
    await expect(page.locator(target)).toHaveCount(0)
    const beforeDuplicate = await historyState(page)
    await navigate(page, target)
    await expectTarget(page)
    const afterDuplicate = await historyState(page)
    const clearedUrl = new URL(beforeDuplicate.url)
    clearedUrl.searchParams.delete('projectSearch')
    expect(afterDuplicate).toEqual({
      ...beforeDuplicate, url: clearedUrl.href, writes: beforeDuplicate.writes + 1
    })
    await navigate(page, '#project-cep')
    await expectTarget(page, '#project-cep', /Encontrar CEP|Find my CEP/)
    await page.goBack()
    await expectTarget(page)
    await page.goForward()
    await expectTarget(page, '#project-cep', /Encontrar CEP|Find my CEP/)
    await page.goBack()
    const beforeLanguage = await historyState(page)
    await page.getByRole('button', { name: locale === 'pt' ? 'English' : 'Português', exact: true }).click()
    await expect(page.locator(target + '-details')).toContainText(locale === 'pt' ? 'monthly energy' : 'consumo mensal')
    expect(await historyState(page)).toEqual(beforeLanguage)
    await page.reload()
    await expectTarget(page)
    const afterReload = await historyState(page)
    expect(afterReload.length).toBe(initial.length + 2)
    // Only the router's initial replaceState is allowed on load.
    expect(afterReload.writes).toBe(1)
    await expectPageIdentity(page)
  })

  test(`#projects e fragmentos desconhecidos preservam busca e expansões (${locale})`, async ({ page }) => {
    await prepare(page, locale)
    await page.goto('/#projects')
    await expect(page.locator('.project-card')).toHaveCount(3)
    await page.locator('#project-absens .project-details-toggle').click()
    await page.getByRole('searchbox').fill('Nutrição')
    await navigate(page, '#project-inexistente')
    await expect(page.getByRole('searchbox')).toHaveValue('Nutrição')
    await expect(page.locator('.project-card')).toHaveCount(1)
    await expect(page.locator('.project-details-toggle')).toHaveAttribute('aria-expanded', 'false')
    await navigate(page, '#projects')
    await expect(page.getByRole('searchbox')).toHaveValue('Nutrição')
    await page.getByRole('searchbox').fill('')
    await expect(page.locator('#project-absens-details')).toBeVisible()
    await expect(page.locator('.project-card')).toHaveCount(3)
    await page.goto('/home#project-inexistente')
    await expect(page.locator('.project-card')).toHaveCount(3)
    await expect(page.locator('.project-details-toggle[aria-expanded="true"]')).toHaveCount(0)
    expect(new URL(page.url()).hash).toBe('#project-inexistente')
  })

  for (const width of [320, 390, 1440]) {
    test.describe(`${locale} ${width}px`, () => {
      test.use({ viewport: { width, height: width < 800 ? 844 : 1000 }, hasTouch: width < 800, isMobile: width < 800 })

      test('cópia real, teclado/toque e alternativa selecionável', async ({ page, context, browser }) => {
        await prepare(page, locale)
        await context.grantPermissions(['clipboard-read', 'clipboard-write'])
        await page.goto('/home?ref=permalink' + target)
        await expectTarget(page)
        const before = await historyState(page)
        const screenshotDir = process.env.PROJECT_PERMALINK_SCREENSHOTS
        const shot = async (state) => {
          if (screenshotDir) await page.screenshot({ path: path.join(screenshotDir, `${locale}-${width}-${state}.png`) })
        }
        await shot('target')
        const copy = page.getByRole('button', { name: labels[locale].copy, exact: true })
        await copy.focus()
        await page.keyboard.press('Shift+Tab')
        await page.keyboard.press('Tab')
        await expect(copy).toBeFocused()
        expect(await copy.evaluate((element) => {
          const style = getComputedStyle(element)
          return element.matches(':focus-visible') && style.outlineStyle === 'solid' && parseFloat(style.outlineWidth) >= 2
        })).toBe(true)
        if (width < 800) await copy.tap()
        else await page.keyboard.press('Enter')
        await expect(page.locator('.project-copy-status')).toHaveText(labels[locale].success)
        expect(await page.locator('.project-copy-status').evaluate((element) => {
          const box = element.getBoundingClientRect()
          return box.top >= document.querySelector('.site-header').getBoundingClientRect().bottom && box.bottom <= innerHeight
        })).toBe(true)
        const copied = await page.evaluate(() => navigator.clipboard.readText())
        expect(copied).toBe(publicOrigin + '/' + target)
        expect(await historyState(page)).toEqual(before)
        await shot('copied')
        await expectPageIdentity(page)
        // A clean page has no in-memory project/filter state. Only the origin is
        // mapped to the local build; the copied public path and fragment are used.
        const cleanContext = await browser.newContext({ locale: locale === 'pt' ? 'en-US' : 'pt-BR', viewport: { width, height: 844 } })
        try {
          await blockExternalServices(cleanContext)
          const clean = await cleanContext.newPage()
          await clean.goto(new URL(copied).pathname + new URL(copied).hash)
          await expectTarget(clean)
          await expect(clean.locator('html')).toHaveAttribute('lang', locale === 'pt' ? 'en' : 'pt-BR')
          await expectPageIdentity(clean)
        } finally {
          await cleanContext.close()
        }
        await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
          configurable: true, value: { writeText: () => Promise.reject(new DOMException('Denied', 'NotAllowedError')) }
        }))
        await copy.click()
        await expect(page.locator('.project-copy-status')).toHaveText(labels[locale].error)
        await expect(page.locator('.project-copy-status')).not.toContainText(labels[locale].success)
        const manual = page.getByRole('textbox', { name: labels[locale].manual, exact: true })
        await expect(manual).toHaveValue(copied)
        await expect(copy).toBeFocused()
        await page.keyboard.press('Tab')
        await expect(manual).toBeFocused()
        expect(await manual.evaluate((element) => [element.selectionStart, element.selectionEnd])).toEqual([0, copied.length])
        await shot('manual')
        expect(await historyState(page)).toEqual(before)
        for (const control of [copy, manual]) {
          const box = await control.boundingBox()
          expect(box.height).toBeGreaterThanOrEqual(44)
          expect(box.x).toBeGreaterThanOrEqual(0)
          expect(box.x + box.width).toBeLessThanOrEqual(width)
        }
        expect(await manual.evaluate((element) => {
          const box = element.getBoundingClientRect()
          const style = getComputedStyle(element)
          const outset = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
          return box.top - outset >= document.querySelector('.site-header').getBoundingClientRect().bottom && box.bottom + outset <= innerHeight
        })).toBe(true)
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
      })
    })
  }

  test(`clipboard indisponível oferece cópia manual sem sucesso (${locale})`, async ({ page }) => {
    await prepare(page, locale)
    await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }))
    await page.goto('/' + target)
    await expectTarget(page)
    await page.getByRole('button', { name: labels[locale].copy }).click()
    await expect(page.locator('.project-copy-status')).toHaveText(labels[locale].error)
    await expect(page.getByRole('textbox', { name: labels[locale].manual })).toHaveValue(publicOrigin + '/' + target)
  })
}

test.describe('saída do cartão enquanto a cópia está pendente', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })

  const advanceWhileCopying = async page => {
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    const reach = async (selector, key) => {
      for (let i = 0; i < 100; i++) {
        if (await page.evaluate(s => document.activeElement.matches(s), selector)) return
        await page.keyboard.press(key)
      }
      throw new Error(`Não alcançou ${selector}`)
    }
    await reach('.projects-more button', 'Tab')
    await page.keyboard.press('Enter')
    await reach(target + ' .project-details-toggle', 'Shift+Tab')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Tab')
    const copy = page.locator(target + ' .project-copy')
    await expect(copy).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(copy).toHaveAttribute('aria-busy', 'true')
    await page.keyboard.press('Tab')
    return page.locator('#project-indica-filme .project-actions a')
  }

  for (const locale of ['pt', 'en']) {
    test(`recusa preserva o próximo link visível (${locale})`, async ({ page }) => {
      await prepare(page, locale)
      await simulateCopy(page, locale)
      const next = await advanceWhileCopying(page)
      const expectLink = async () => {
        await expect(next).toBeFocused()
        const free = await next.evaluate(el => {
          const box = el.getBoundingClientRect()
          const style = getComputedStyle(el)
          const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
          return ring > 0 && box.top - ring >= document.querySelector('header').getBoundingClientRect().bottom &&
            box.bottom + ring <= innerHeight && el.contains(document.elementFromPoint(
              box.left + box.width / 2, box.top + box.height / 2
            ))
        })
        expect(free).toBe(true)
      }
      await expectLink()
      await page.evaluate(() => window.finish(false))
      await expect(page.locator('.project-copy-status')).toHaveText(labels[locale].error)
      await expectLink()
      await page.keyboard.press('Shift+Tab')
      await expect(page.locator('.project-link-input')).toBeFocused()
      expect(await page.evaluate(() => window.writes)).toEqual([publicOrigin + '/' + target])
    })

    test(`sem aviso, Detalhes mantém o contorno inteiro durante a cópia (${locale})`, async ({ page }) => {
      await page.setViewportSize({ width: 620, height: 300 })
      await prepare(page, locale)
      await simulateCopy(page, locale)
      const next = await advanceWhileCopying(page)
      await expect(next).toBeFocused()
      await page.keyboard.press('Tab')
      const details = page.locator('#project-indica-filme .project-details-toggle')
      const expectOutline = async () => {
        await expect(details).toBeFocused()
        const free = await details.evaluate(el => {
          const box = el.getBoundingClientRect()
          const style = getComputedStyle(el)
          const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
          return el.matches(':focus-visible') && ring > 0 &&
            box.top - ring >= document.querySelector('header').getBoundingClientRect().bottom &&
            box.bottom + ring <= innerHeight
        })
        expect(free).toBe(true)
      }
      await expectOutline()
      await page.evaluate(() => window.finish(false))
      await expect(page.locator('.project-copy-status')).toHaveText(labels[locale].error)
      await expectOutline()
    })

    test(`aviso não cobre o próximo link durante a cópia em paisagem (${locale})`, async ({ page }) => {
      await page.setViewportSize({ width: 620, height: 320 })
      await simulateCopy(page, locale)
      const next = await advanceWhileCopying(page)
      await expect(page.locator('.cookie-consent-banner')).toBeVisible()
      const expectReadable = async () => {
        await expect(next).toBeFocused()
        const readable = await next.evaluate(el => {
          const box = el.getBoundingClientRect()
          const top = document.querySelector('header').getBoundingClientRect().bottom
          const bottom = document.querySelector('.cookie-consent-banner').getBoundingClientRect().top
          return box.top >= top && box.bottom <= bottom &&
            el.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))
        })
        expect(readable).toBe(true)
      }
      await expectReadable()
      await page.evaluate(() => window.finish(false))
      await expect(page.locator('.project-copy-status')).toHaveText(labels[locale].error)
      await expectReadable()
    })
  }
})

test.describe('resultado por toque no cartão', () => {
  test.use({ hasTouch: true, isMobile: true })

  for (const drag of [true, false]) {
    test(`resposta durante ${drag ? 'arrasto antes da rolagem' : 'contato ainda apoiado'} em Copiar`, async ({ page, context }) => {
      await page.setViewportSize({ width: 320, height: 568 })
      await simulateCopy(page, 'pt')
      await page.goto('/' + target)
      await expectTarget(page)
      const copy = page.locator(target + ' .project-copy')
      const [x, y] = await copy.evaluate(el => {
        const bottom = document.querySelector('.cookie-consent-banner').getBoundingClientRect().top
        scrollBy(0, Math.ceil(el.getBoundingClientRect().bottom - bottom + 2))
        const r = el.getBoundingClientRect()
        return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]
      })
      const touch = await context.newCDPSession(page)
      const send = (type, top) => touch.send('Input.dispatchTouchEvent', {
        type, touchPoints: top ? [{ x, y: top }] : []
      })
      await page.touchscreen.tap(x, y)
      await expect(copy).toBeDisabled()
      const before = await page.evaluate(() => scrollY)
      if (drag) await copy.evaluate(el => {
        window.moved = new Promise(resolve => el.addEventListener('pointermove', () => resolve(), { once: true }))
      })
      await send('touchStart', y)
      if (drag) {
        await send('touchMove', y + 12)
        await page.evaluate(() => window.moved)
      }
      expect(await page.evaluate(() => scrollY)).toBe(before)
      await page.evaluate(() => window.finish(false))
      await expect(page.locator(target + ' .project-copy-status')).toHaveText(labels.pt.error)
      expect(await page.evaluate(() => scrollY)).toBe(before)
      if (drag) {
        await send('touchMove', y + 40)
        await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(before)
      }
      await send('touchEnd')
      await expect(copy).toBeEnabled()
      expect(await page.evaluate(() => window.writes)).toEqual([publicOrigin + '/' + target])
    })
  }

  test('recolher durante a espera descarta a resposta sem liberar outra escrita', async ({ page }) => {
    await simulateCopy(page, 'pt')
    await page.goto('/' + target)
    await expectTarget(page)
    const copy = page.locator(target + ' .project-copy')
    const toggle = page.locator(target + ' .project-details-toggle')
    await toggle.press('Tab')
    await expect(copy).toBeFocused()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Shift+Tab')
    await expect(toggle).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(copy).toHaveCount(0)
    await page.keyboard.press('Enter')
    await expect(copy).toBeDisabled()
    await page.evaluate(() => window.finish(false))
    await expect(copy).toBeEnabled()
    await expect(toggle).toBeFocused()
    await expect(page.locator(target + ' .project-copy-status')).toHaveCount(0)
    expect(await page.evaluate(() => window.writes)).toEqual([publicOrigin + '/' + target])
  })

  for (const locale of ['pt', 'en']) {
    for (const width of [320, 390]) {
      for (const success of [true, false]) {
        test(`resposta junto ao aviso (${locale}, ${width}, ${success ? 'sucesso' : 'recusa'})`, async ({ page }) => {
          await page.setViewportSize({ width, height: width === 320 ? 568 : 844 })
          await simulateCopy(page, locale)
          await page.goto('/?keep=a&keep=b' + target)
          await expectTarget(page)
          const copy = page.locator(target + ' .project-copy')
          const exposed = locator => locator.evaluate(el => {
            const r = el.getBoundingClientRect()
            const top = document.querySelector('header').getBoundingClientRect().bottom
            const bottom = document.querySelector('.cookie-consent-banner').getBoundingClientRect().top
            const x = r.left + r.width / 2
            const y = r.top + r.height / 2
            return r.top >= top && r.bottom <= bottom && r.left >= 0 && r.right <= innerWidth &&
              el.contains(document.elementFromPoint(x, y)) ? [x, y] : null
          })
          // Only prepare the initial view. Coordinate taps cannot rescue hidden controls.
          await copy.evaluate(el => {
            const bottom = document.querySelector('.cookie-consent-banner').getBoundingClientRect().top
            scrollBy(0, el.getBoundingClientRect().bottom - bottom + 2)
          })
          const point = await exposed(copy)
          expect(point).not.toBeNull()
          const before = await historyState(page)
          await page.touchscreen.tap(...point)
          await expect(copy).toBeDisabled()
          await page.touchscreen.tap(...point)
          await page.evaluate(async ok => {
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
            window.finish(ok)
          }, success)
          const status = page.locator(target + ' .project-copy-status')
          await expect(status).toHaveText(success ? labels[locale].success : labels[locale].error)
          expect(await exposed(status)).not.toBeNull()
          expect(await exposed(copy)).not.toBeNull()
          await expect(copy).toBeFocused()
          if (!success) {
            const manual = page.getByRole('textbox', { name: labels[locale].manual, exact: true })
            const address = await exposed(manual)
            expect(address).not.toBeNull()
            await page.touchscreen.tap(...address)
            expect(await manual.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(publicOrigin + '/' + target)
          }
          expect(await page.evaluate(() => window.writes)).toEqual([publicOrigin + '/' + target])
          expect(await historyState(page)).toEqual(before)
        })
      }
    }
  }
})
