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
    error: 'Não foi possível copiar. Selecione o link abaixo e copie manualmente.',
    manual: 'Link do projeto para cópia manual'
  },
  en: {
    copy: 'Copy project link: Energia Consumida',
    success: 'Link copied.',
    error: 'Could not copy. Select the link below and copy it manually.',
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

for (const [path, id, locale] of [
  ['/', 'project-energia-consumida', 'pt'],
  ['/home', 'project-cep', 'en'],
  ['/', 'project-absens', 'en']
]) {
  test(`Tab continua no projeto ao abrir e recarregar ${path}#${id}`, async ({ page }) => {
    await prepare(page, locale)
    await page.goto(path + '#' + id)
    const card = page.locator('#' + id)
    for (const reload of [false, true]) {
      if (reload) await page.reload()
      await expect(card.locator('.project-description')).toBeVisible()
      await expect(card).toBeInViewport()
      await page.keyboard.press('Tab')
      const action = card.locator('.project-actions a')
      await expect(action).toBeFocused()
      expect(await action.evaluate((link) => link.matches(':focus-visible'))).toBe(true)
      await page.keyboard.press('Tab')
      await expect(card.locator('.project-details-toggle')).toBeFocused()
    }
  })
}

test('rolagem durante a carga tem prioridade sobre o link do projeto', async ({ page }) => {
  await prepare(page)
  let release
  const gate = new Promise((resolve) => { release = resolve })
  await page.route(/\/assets\/app\.[^/]+\.js$|\/src\/main\.js$/, async (route) => {
    await gate
    await route.fallback()
  })
  await page.goto('/#project-cep', { waitUntil: 'commit' })
  try {
    await expect(page.locator('.site-header')).toBeVisible()
    await page.mouse.wheel(0, 500)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  } finally {
    release()
  }
  await expect(page.locator('#project-cep-details')).toBeVisible()
  await page.evaluate(() => new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  ))
  await expect(page.locator('#project-cep')).not.toBeInViewport()
  await expect(page.locator('#project-cep')).not.toBeFocused()
})

const settle = (page) => page.evaluate(() => new Promise((resolve) =>
  requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
))

const duringStaticPage = async (page, interact) => {
  await prepare(page)
  await page.setViewportSize({ width: 390, height: 844 })
  let release
  const gate = new Promise((resolve) => { release = resolve })
  await page.route(/\/assets\/app\.[^/]+\.js$|\/src\/main\.js$/, async (route) => {
    await gate
    await route.fallback()
  })
  await page.goto('/#project-cep', { waitUntil: 'commit' })
  try {
    await expect(page.locator('.site-header')).toBeVisible()
    await expect(page.locator('.site-header')).not.toHaveClass(/is-enhanced/)
    await interact()
  } finally {
    release()
  }
  await page.waitForLoadState()
  await expect(page.locator('.site-header')).toHaveClass(/is-enhanced/)
  await settle(page)
}

const returnToCep = async (page, repeat = false) => {
  await page.locator('.main-nav a[href="/#projects"]').click({ noWaitAfter: true })
  await expect(page).toHaveURL(/#projects$/)
  const travel = async (delta) => {
    await page.evaluate((step) => new Promise((resolve) => {
      window.addEventListener('hashchange', () => resolve(), { once: true })
      history.go(step)
    }), delta)
    await settle(page)
  }
  await travel(-1)
  if (repeat) {
    await travel(1)
    await travel(-1)
  }
  await expect(page).toHaveURL(/#project-cep$/)
}

const checkArrival = async (page) => {
  const card = page.locator('#project-cep')
  await expect(card).toHaveCount(1)
  await expect(card.locator('.project-description')).toBeVisible()
  const top = await card.evaluate((element) => element.getBoundingClientRect().top)
  expect(Math.abs(top - 110)).toBeLessThan(2)
  await page.keyboard.press('Tab')
  await expect(card.locator('.project-actions a')).toBeFocused()
}

for (const key of ['Shift', 'Control', 'Alt', 'Meta']) {
  test(`modificador isolado durante a carga mantém o projeto: ${key}`, async ({ page }) => {
    await duringStaticPage(page, () => page.keyboard.press(key))
    await checkArrival(page)
  })
}

for (const repeat of [false, true]) {
  test(`retorno ao projeto antes da montagem com ${repeat ? 'duas travessias' : 'uma travessia'} de volta`, async ({ page }) => {
    await duringStaticPage(page, () => returnToCep(page, repeat))
    await checkArrival(page)
  })
}

for (const id of ['project-absens', 'project-cep']) {
  test(`roda após nova chegada durante a carga prevalece em ${id}`, async ({ page }) => {
    let position
    await duringStaticPage(page, async () => {
      if (id === 'project-cep') await returnToCep(page)
      else await page.evaluate(() => { location.hash = 'project-absens' })
      await settle(page)
      const before = await page.evaluate(() => scrollY)
      await page.mouse.wheel(0, 650)
      await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 100)
      await settle(page)
      position = await page.evaluate(() => scrollY)
    })
    const card = page.locator('#' + id)
    await expect(card).toHaveCount(1)
    await expect(card.locator('.project-description')).toBeVisible()
    await expect(card).not.toBeFocused()
    expect(await page.evaluate(() => scrollY)).toBe(position)
  })
}

test('Tab durante a carga mantém a escolha de navegação', async ({ page }) => {
  await duringStaticPage(page, async () => {
    for (let i = 0; i < 3; i++) await page.keyboard.press('Tab')
    await expect(page.locator('.main-nav a[href="/#about"]')).toBeFocused()
  })
  await expect(page.locator('.main-nav a[href="/#about"]')).toBeFocused()
  await expect(page.locator('.menu-toggle')).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('#project-cep')).not.toBeInViewport()
})

test('remontagem antes de load não reutiliza a chegada inicial', async ({ page }) => {
  await prepare(page)
  let release
  const gate = new Promise((resolve) => { release = resolve })
  await page.route(/\/victor-aurelio\.(webp|jpg)$/, async (route) => {
    await gate
    await route.fallback()
  })
  try {
    await page.goto('/#project-cep', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('#project-cep-details')).toBeVisible()
    await settle(page)
    const visit = (url) => page.evaluate((path) =>
      document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(path), url)
    await visit('/contact')
    await expect(page.locator('#projects')).toHaveCount(0)
    await visit('/#project-cep')
    await settle(page)
    expect(await page.evaluate(() => document.readyState)).toBe('interactive')
    await checkArrival(page)
  } finally {
    release()
  }
})
