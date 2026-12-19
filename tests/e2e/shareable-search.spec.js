const { expect, test } = require('@playwright/test')
const path = require('node:path')
const { readFileSync } = require('node:fs')
const vm = require('node:vm')

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173'
const labels = {
  pt: { copy: 'Copiar link da busca', manual: 'Link da busca para cópia manual', success: 'Link copiado.' },
  en: { copy: 'Copy search link', manual: 'Search link for manual copying', success: 'Link copied.' }
}

test('tracking remove somente o termo em entrada/reload sem alterar URL ou rota', async ({ page }) => {
  await prepare(page, 'pt')
  const source = readFileSync(path.resolve('src/services/tracking.js'), 'utf8')
    .replace(/import \{ PROJECT_SEARCH_PARAM \} from '[^']+'/, "const PROJECT_SEARCH_PARAM = 'projectSearch'")
    .replace('import.meta.env.VITE_TRACKING_WEBHOOK', 'undefined')
    .replace(/export (async )?function/g, '$1function')
    .replace('export default {', 'globalThis.tracking = {')
  await page.goto('/home?ref=keep&nested=projectSearch%3Dretained&project%53earch=MATLAB&projectSearch=CEP#projects', {
    referer: baseURL + '/?ref=source&project%53earch=private&projectSearch=other'
  })
  for (const phase of ['entry', 'reload']) {
    if (phase === 'reload') await page.reload()
    await expect(page.getByRole('searchbox')).toHaveValue('MATLAB')
    const snapshot = await page.evaluate(() => {
      const route = document.querySelector('#app').__vue_app__.config.globalProperties.$route
      return { href: location.href, referrer: document.referrer, route: { fullPath: route.fullPath, path: route.path, name: route.name, query: route.query, params: route.params } }
    })
    const untouched = JSON.stringify(snapshot)
    const captured = []
    // Exercise the real tracking module in an isolated browser-like VM. A local
    // fetch interceptor captures the body; the webhook never receives a request.
    const sandbox = {
      window: { location: { href: snapshot.href, hostname: 'tracking-test.invalid' }, screen: { width: 1280, height: 900 } },
      navigator: { userAgent: 'Chrome/124' }, document: { referrer: snapshot.referrer },
      URL, AbortController, setTimeout, clearTimeout, console,
      fetch: async (url, options) => { captured.push({ url, body: JSON.parse(options.body) }); return { ok: true } }
    }
    vm.createContext(sandbox)
    vm.runInContext(source, sandbox)
    await sandbox.tracking.trackPageView(snapshot.route)
    expect(captured).toHaveLength(1)
    expect(captured[0].url).toBe('https://victoraurelio-736449130143.us-central1.run.app/webhooks/site-access')
    const payload = captured[0].body
    const current = new URL(payload.currentPage, baseURL)
    expect(current.searchParams.has('projectSearch')).toBe(false)
    expect(current.searchParams.get('nested')).toBe('projectSearch=retained')
    expect(current.searchParams.get('ref')).toBe('keep')
    expect(current.hash).toBe('#projects')
    expect(JSON.parse(payload.routeDetails).query).toEqual({ ref: 'keep', nested: 'projectSearch=retained' })
    expect(new URL(payload.referrer).searchParams.has('projectSearch')).toBe(false)
    expect(JSON.stringify(snapshot)).toBe(untouched)
    expect(new URL(page.url()).searchParams.get('projectSearch')).toBe('MATLAB')
    await test.info().attach(`tracking-${phase}`, { body: JSON.stringify({ snapshot, captured }, null, 2), contentType: 'application/json' })
    // Empty referrer uses the current URL fallback, sanitized in the same way.
    sandbox.document.referrer = ''
    await sandbox.tracking.trackPageView(snapshot.route)
    const fallback = new URL(captured[1].body.referrer)
    expect(fallback.searchParams.has('projectSearch')).toBe(false)
    expect(fallback.searchParams.get('nested')).toBe('projectSearch=retained')
  }
})

const blockExternal = async (context) => {
  await context.routeWebSocket('**/*', socket => socket.close())
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin === new URL(baseURL).origin && route.request().method() === 'GET') return route.continue()
    return route.fulfill({ contentType: url.hostname === 'fonts.googleapis.com' ? 'text/css' : 'text/plain', body: '' })
  })
}
test.beforeEach(async ({ context }) => blockExternal(context))

const prepare = (page, locale) => page.addInitScript(value => {
  localStorage.setItem('preferredLocale', value)
  document.cookie = 'cookiesAccepted=true; path=/; SameSite=Lax'
}, locale)

for (const locale of ['pt', 'en']) {
  test(`busca compartilhada restaura termo e resultados em abertura e reload (${locale})`, async ({ page, context, browser }) => {
    await prepare(page, locale)
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.goto('/home?ref=share&keep=one&keep=two#projects')
    const search = page.getByRole('searchbox')
    await search.fill('  nUtRiÇãO   tOtAl  ')
    await expect(page.locator('.project-card h3')).toHaveText('Nutrição Total')
    await page.getByRole('button', { name: labels[locale].copy, exact: true }).click()
    await expect(page.locator('.search-copy-status')).toHaveText(labels[locale].success)
    const copied = await page.evaluate(() => navigator.clipboard.readText())
    const url = new URL(copied)
    expect(url.origin).toBe('https://victoraurelio.com')
    expect(url.pathname).toBe('/home')
    expect(url.searchParams.get('projectSearch')).toBe('  nUtRiÇãO   tOtAl  ')
    expect(url.searchParams.getAll('keep')).toEqual(['one', 'two'])
    expect(url.searchParams.get('ref')).toBe('share')
    expect(url.hash).toBe('#projects')
    const cleanContext = await browser.newContext({ serviceWorkers: 'block' })
    try {
      await blockExternal(cleanContext)
      const clean = await cleanContext.newPage()
      await prepare(clean, locale)
      await clean.goto(url.pathname + url.search + url.hash)
      await expect(clean.getByRole('searchbox')).toHaveValue('  nUtRiÇãO   tOtAl  ')
      await expect(clean.locator('.project-card h3')).toHaveText('Nutrição Total')
      await clean.reload()
      await expect(clean.getByRole('searchbox')).toHaveValue('  nUtRiÇãO   tOtAl  ')
      await expect(clean.locator('.project-card h3')).toHaveText('Nutrição Total')
    } finally { await cleanContext.close() }
  })

  test(`parâmetros, texto literal, limite e limpeza isolada (${locale})`, async ({ page }) => {
    await prepare(page, locale)
    for (const route of ['/', '/home']) {
      await page.goto(route + '?ref=%3Ckeep%3E&keep=one&keep=two&project%53earch=MATLAB&projectSearch=CEP#projects')
      await expect(page.getByRole('searchbox')).toHaveValue('MATLAB')
      await expect(page.locator('.project-card h3')).toHaveText('Energia Consumida')
      expect(new URL(page.url()).searchParams.getAll('projectSearch')).toEqual(['MATLAB'])
      const search = page.getByRole('searchbox')
      const literal = '<img src=x onerror="window.searchInjected=true"> & + # ? é'
      await search.fill(literal)
      await expect(page).toHaveURL(url => url.searchParams.get('projectSearch') === literal)
      await page.reload()
      await expect(page.getByRole('searchbox')).toHaveValue(literal)
      await expect(page.locator('.project-card')).toHaveCount(0)
      expect(await page.evaluate(() => window.searchInjected)).toBeUndefined()
      await page.getByRole('button', { name: locale === 'pt' ? 'Limpar busca' : 'Clear search', exact: true }).click()
      await expect(search).toBeFocused()
      await expect(page.locator('.project-card')).toHaveCount(3)
      const url = new URL(page.url())
      expect(url.searchParams.has('projectSearch')).toBe(false)
      expect(url.searchParams.get('ref')).toBe('<keep>')
      expect(url.searchParams.getAll('keep')).toEqual(['one', 'two'])
      expect(url.hash).toBe('#projects')
    }
    for (const value of ['', '   ', null]) {
      await page.goto('/?ref=empty&projectSearch' + (value === null ? '' : '=' + encodeURIComponent(value)) + '&projectSearch=MATLAB#unknown')
      await expect(page.locator('.project-card')).toHaveCount(3)
      expect(new URL(page.url()).searchParams.has('projectSearch')).toBe(false)
      expect(new URL(page.url()).hash).toBe('#unknown')
      await expect(page.getByRole('button', { name: labels[locale].copy })).toHaveCount(0)
    }
    await page.goto('/?projectSearch=' + 'é'.repeat(220) + '#projects')
    await expect(page.getByRole('searchbox')).toHaveValue('é'.repeat(200))
    expect(new URL(page.url()).searchParams.get('projectSearch')).toBe('é'.repeat(200))
    await page.goto('/?projectSearch=%E0%A4%A#projects')
    await expect(page.getByRole('searchbox')).toHaveValue(new URLSearchParams('projectSearch=%E0%A4%A').get('projectSearch'))
    await expect(page.locator('.project-card')).toHaveCount(0)
  })

  test(`link composto, idioma e precedência do link individual (${locale})`, async ({ page }) => {
    await prepare(page, locale)
    await page.goto('/home?ref=composed&projectSearch=MATLAB#project-energia-consumida')
    await expect(page.getByRole('searchbox')).toHaveValue('MATLAB')
    await expect(page.locator('.project-card h3')).toHaveText('Energia Consumida')
    await expect(page.locator('#project-energia-consumida-details')).toBeVisible()
    await page.getByRole('button', { name: locale === 'pt' ? 'English' : 'Português', exact: true }).click()
    await expect(page.locator('#project-energia-consumida-details')).toContainText(locale === 'pt' ? 'monthly energy' : 'consumo mensal')
    await expect(page.getByRole('searchbox')).toHaveValue('MATLAB')
    await page.reload()
    await expect(page.locator('#project-energia-consumida-details')).toBeVisible()
    await expect(page.getByRole('searchbox')).toHaveValue('MATLAB')
    await page.goto('/?ref=composed&projectSearch=MATLAB#project-cep')
    await expect(page.locator('.project-card h3')).toHaveText('Energia Consumida')
    await expect(page.locator('.project-details-toggle[aria-expanded="true"]')).toHaveCount(0)
    await page.evaluate(() => {
      const router = document.querySelector('#app').__vue_app__.config.globalProperties.$router
      return router.push({ query: router.currentRoute.value.query, hash: '#project-cep' })
    })
    await expect(page.getByRole('searchbox')).toHaveValue('')
    await expect(page.locator('#project-cep .project-details-toggle')).toHaveAttribute('aria-expanded', 'true')
    expect(new URL(page.url()).searchParams.get('ref')).toBe('composed')
    expect(new URL(page.url()).searchParams.has('projectSearch')).toBe(false)
    await page.reload()
    await expect(page.locator('#project-cep-details')).toBeVisible()
  })

  test(`digitação preserva estado, foco e histórico; voltar/avançar restaura a busca (${locale})`, async ({ page }) => {
    await prepare(page, locale)
    await page.goto('/?ref=history#projects')
    await expect(page.locator('.project-card')).toHaveCount(3)
    const before = await page.evaluate(() => {
      history.replaceState({ ...history.state, searchSentinel: { retained: true } }, '', location.href)
      window.searchWrites = { push: 0, replace: 0, navigation: 0 }
      for (const [method, key] of [['pushState', 'push'], ['replaceState', 'replace']]) {
        const original = history[method].bind(history)
        history[method] = (...args) => { window.searchWrites[key]++; return original(...args) }
      }
      document.querySelector('#app').__vue_app__.config.globalProperties.$router.afterEach(() => window.searchWrites.navigation++)
      return { state: history.state, length: history.length }
    })
    await page.getByRole('searchbox').focus()
    await page.keyboard.type('MATLAB')
    await expect(page.locator('.project-card h3')).toHaveText('Energia Consumida')
    await expect(page.getByRole('searchbox')).toBeFocused()
    const after = await page.evaluate(() => ({ state: history.state, length: history.length, writes: window.searchWrites }))
    expect(after.state).toEqual(before.state)
    expect(after.length).toBe(before.length)
    expect(after.writes).toEqual({ push: 0, replace: 6, navigation: 0 })
    await page.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$router.push({ hash: '#project-cep' }))
    await expect(page.getByRole('searchbox')).toHaveValue('')
    await expect(page.locator('#project-cep-details')).toBeVisible()
    await page.goBack()
    await expect(page.getByRole('searchbox')).toHaveValue('MATLAB')
    await expect(page.locator('.project-card h3')).toHaveText('Energia Consumida')
    await page.goForward()
    await expect(page.getByRole('searchbox')).toHaveValue('')
    await expect(page.locator('#project-cep-details')).toBeVisible()
    await page.goBack()
    await expect(page.getByRole('searchbox')).toHaveValue('MATLAB')
    await page.reload()
    await expect(page.getByRole('searchbox')).toHaveValue('MATLAB')
    await expect(page.locator('.project-card h3')).toHaveText('Energia Consumida')
    for (const hash of ['#project-inexistente', '#projects']) {
      await page.evaluate(hash => document.querySelector('#app').__vue_app__.config.globalProperties.$router.push({ hash }), hash)
      await expect(page.getByRole('searchbox')).toHaveValue('MATLAB')
      await expect(page.locator('.project-card h3')).toHaveText('Energia Consumida')
      expect(new URL(page.url()).searchParams.get('projectSearch')).toBe('MATLAB')
    }
  })

  for (const order of ['before', 'after']) {
    for (const recentOutcome of ['success', 'denied']) {
      test(`tentativa recente de cópia prevalece em A/B/A: antiga ${order}, recente ${recentOutcome} (${locale})`, async ({ page }) => {
        await prepare(page, locale)
        await page.addInitScript(() => {
          window.copyAttempts = []
          Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText: url => new Promise((resolve, reject) => window.copyAttempts.push({ url, resolve, reject })) }
          })
        })
        await page.goto('/?projectSearch=MATLAB#projects')
        const search = page.getByRole('searchbox')
        const copy = page.getByRole('button', { name: labels[locale].copy, exact: true })
        const link = 'https://victoraurelio.com/?projectSearch=MATLAB#projects'
        const error = locale === 'pt'
          ? 'Não foi possível copiar. Selecione o link abaixo e copie manualmente.'
          : 'Could not copy. Select the link below and copy it manually.'
        await copy.focus()
        await page.keyboard.press('Enter')
        await expect(copy).toBeDisabled()
        await search.fill('CEP')
        await expect(page.locator('.project-card h3')).toHaveText(locale === 'pt' ? 'Encontrar CEP' : 'Find my CEP')
        await expect(copy).toBeEnabled()
        await search.fill('MATLAB')
        await expect(page.locator('.project-card h3')).toHaveText('Energia Consumida')
        await copy.focus()
        await page.keyboard.press('Enter')
        await expect(copy).toBeDisabled()
        await search.focus()
        expect(await page.evaluate(() => window.copyAttempts.map(attempt => attempt.url))).toEqual([link, link])
        const settle = (index, outcome) => page.evaluate(async ({ index, outcome }) => {
          const attempt = window.copyAttempts[index]
          if (outcome === 'success') attempt.resolve()
          else attempt.reject(new DOMException('Denied', 'NotAllowedError'))
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        }, { index, outcome })
        const snapshot = () => page.evaluate(() => ({
          disabled: document.querySelector('.project-search-controls button:last-child').disabled,
          feedback: document.querySelector('.search-copy-status')?.textContent.trim() || null,
          manual: document.querySelector('#project-search-link')?.value || null,
          focused: document.activeElement.id
        }))
        const pending = { disabled: true, feedback: null, manual: null, focused: 'project-search' }
        const completed = {
          disabled: false,
          feedback: recentOutcome === 'success' ? labels[locale].success : error,
          manual: recentOutcome === 'success' ? null : link,
          focused: 'project-search'
        }
        const oldOutcome = recentOutcome === 'success' ? 'denied' : 'success'
        if (order === 'before') {
          await settle(0, oldOutcome)
          const observed = await snapshot()
          await test.info().attach('old-settled-while-recent-pending', { body: JSON.stringify(observed), contentType: 'application/json' })
          expect(observed).toEqual(pending)
          await settle(1, recentOutcome)
        } else {
          await settle(1, recentOutcome)
          expect(await snapshot()).toEqual(completed)
          await settle(0, oldOutcome)
        }
        const observed = await snapshot()
        await test.info().attach('recent-copy-final-feedback', { body: JSON.stringify(observed), contentType: 'application/json' })
        expect(observed).toEqual(completed)
        await expect(search).toHaveValue('MATLAB')
        await copy.focus()
        await expect(copy).toBeFocused()
        if (recentOutcome === 'denied') {
          await page.keyboard.press('Tab')
          const manual = page.getByRole('textbox', { name: labels[locale].manual, exact: true })
          await expect(manual).toBeFocused()
          expect(await manual.evaluate(element => [element.selectionStart, element.selectionEnd])).toEqual([0, link.length])
        }
        if (process.env.COPY_FEEDBACK_SCREENSHOTS && locale === 'pt' && order === 'after') {
          await page.locator('.project-search').evaluate(element => window.scrollTo(0, scrollY + element.getBoundingClientRect().top - document.querySelector('.site-header').getBoundingClientRect().height - 24))
          await page.screenshot({ path: path.join(process.env.COPY_FEEDBACK_SCREENSHOTS, `recent-${recentOutcome}.png`) })
        }
      })
    }
  }

  for (const width of [320, 390, 1440]) {
    test(`copiar busca com teclado, foco, fallback e layout em ${width}px (${locale})`, async ({ page, context }) => {
      await page.setViewportSize({ width, height: 900 })
      await prepare(page, locale)
      await context.grantPermissions(['clipboard-read', 'clipboard-write'])
      await page.goto('/?projectSearch=MATLAB#projects')
      const copy = page.getByRole('button', { name: labels[locale].copy, exact: true })
      await copy.focus()
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.press('Tab')
      await expect(copy).toBeFocused()
      expect(await copy.evaluate(element => {
        const style = getComputedStyle(element)
        return element.matches(':focus-visible') && style.outlineStyle === 'solid' && parseFloat(style.outlineWidth) >= 2
      })).toBe(true)
      await page.keyboard.press('Enter')
      await expect(page.locator('.search-copy-status')).toHaveText(labels[locale].success)
      const copied = await page.evaluate(() => navigator.clipboard.readText())
      expect(copied).toBe('https://victoraurelio.com/?projectSearch=MATLAB#projects')
      const capture = async state => {
        await page.locator('.project-search').evaluate(element => window.scrollTo(0, scrollY + element.getBoundingClientRect().top - document.querySelector('.site-header').getBoundingClientRect().height - 24))
        if (process.env.SHAREABLE_SEARCH_SCREENSHOTS)
          await page.screenshot({ path: path.join(process.env.SHAREABLE_SEARCH_SCREENSHOTS, `${locale}-${width}-${state}.png`) })
      }
      await capture('copied')
      await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new DOMException('Denied', 'NotAllowedError')) } }))
      await copy.click()
      const manual = page.getByRole('textbox', { name: labels[locale].manual, exact: true })
      await expect(manual).toHaveValue(copied)
      await expect(page.locator('.search-copy-status')).not.toHaveText(labels[locale].success)
      await expect(copy).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(manual).toBeFocused()
      expect(await manual.evaluate(element => [element.selectionStart, element.selectionEnd])).toEqual([0, copied.length])
      await capture('manual')
      for (const control of [page.getByRole('searchbox'), copy, manual]) {
        const box = await control.boundingBox()
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(width)
        expect(box.height).toBeGreaterThanOrEqual(44)
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      await page.getByRole('searchbox').fill('CEP')
      await expect(page.locator('.search-copy-status')).toHaveCount(0)
      await expect(manual).toHaveCount(0)
      await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }))
      await copy.click()
      await expect(page.getByRole('textbox', { name: labels[locale].manual })).toHaveValue('https://victoraurelio.com/?projectSearch=CEP#projects')
    })
  }
}

const settleCatalog = async (page) => {
  await expect(page.locator('.site-header')).toHaveClass(/is-enhanced/)
  await page.evaluate(() => new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  ))
}

for (const [path, locale, width, height] of [
  ['/', 'pt', 390, 844],
  ['/home', 'en', 1366, 900]
]) {
  test(`Tab retoma a busca compartilhada visível após recarga em ${path}`, async ({ page }) => {
    await prepare(page, locale)
    await page.setViewportSize({ width, height })
    const url = path + '?keep=a&projectSearch=MATLAB&keep=b#projects'
    await page.goto(url)
    const search = page.getByRole('searchbox')
    for (const reload of [false, true]) {
      if (reload) await page.reload()
      await settleCatalog(page)
      await expect(search).toBeInViewport()
      await expect(search).not.toBeFocused()
      await expect(search).toHaveValue('MATLAB')
      await page.keyboard.press('Tab')
      expect(await search.evaluate((el) => el.matches(':focus-visible'))).toBe(true)
      await page.keyboard.press('Tab')
      await expect(page.locator('.project-search-controls button').first()).toBeFocused()
      await page.keyboard.press('Shift+Tab')
      await expect(search).toBeFocused()
      expect(page.url()).toBe(baseURL + url)
    }
  })
}

test('recarga longe da busca compartilhada preserva o início da página', async ({ page }) => {
  await prepare(page, 'pt')
  await page.goto('/?projectSearch=MATLAB#projects')
  await settleCatalog(page)
  await expect(page.getByRole('searchbox')).toBeInViewport()
  await page.mouse.wheel(0, -12000)
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
  await page.reload()
  await settleCatalog(page)
  expect(await page.evaluate(() => scrollY)).toBe(0)
  await page.keyboard.press('Tab')
  await expect(page.locator('.skip-link')).toBeFocused()
})

for (const phase of ['entrada', 'recarga']) {
  test(`roda durante a ${phase} da busca tem prioridade sobre a âncora`, async ({ page }) => {
    await prepare(page, 'pt')
    await page.setViewportSize({ width: 390, height: 844 })
    const url = '/?projectSearch=MATLAB#projects'
    if (phase === 'recarga') {
      await page.goto(url)
      await settleCatalog(page)
      await expect(page.getByRole('searchbox')).toBeInViewport()
    }
    let release
    const gate = new Promise((resolve) => { release = resolve })
    await page.route(/\/assets\/app\.[^/]+\.js$|\/src\/main\.js$/, async (route) => {
      await gate
      await route.fallback()
    })
    let position
    try {
      if (phase === 'recarga') await page.reload({ waitUntil: 'commit' })
      else await page.goto(url, { waitUntil: 'commit' })
      await expect(page.locator('header')).toBeVisible()
      const start = await page.evaluate(() => scrollY)
      await page.mouse.wheel(0, start > 800 ? -650 : 650)
      await expect.poll(() => page.evaluate(() => scrollY)).not.toBe(start)
      position = await page.evaluate(() => scrollY)
    } finally {
      release()
    }
    await page.waitForLoadState()
    await settleCatalog(page)
    expect(await page.evaluate(() => scrollY)).toBe(position)
    await expect(page.locator('#projects')).toHaveCount(1)
    await expect(page.locator('#projects')).not.toBeFocused()
  })
}

for (const action of ['Tab', 'wheel']) {
  test(`Tab continua na busca visível após ${action} no catálogo estático`, async ({ page }) => {
    await prepare(page, 'pt')
    await page.setViewportSize({ width: 390, height: 844 })
    let release
    const gate = new Promise((resolve) => { release = resolve })
    await page.route(/\/assets\/app\.[^/]+\.js$|\/src\/main\.js$/, async (route) => {
      await gate
      await route.fallback()
    })
    const url = '/?projectSearch=Absens&projectSearch=CEP#projects'
    let position
    try {
      await page.goto(url, { waitUntil: 'commit' })
      const link = page.locator('#project-absens a.text-link')
      await expect(link).toBeVisible()
      if (action === 'Tab') {
        for (let n = 0; n < 40 && !(await link.evaluate(el => el.matches(':focus'))); n++)
          await page.keyboard.press('Tab')
        await expect(link).toBeFocused()
      } else {
        const distance = await page.locator('#projects').evaluate(el => el.getBoundingClientRect().top - 100)
        await page.mouse.wheel(0, Math.round(distance))
        await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0)
      }
      position = await page.evaluate(() => scrollY)
    } finally {
      release()
    }
    await page.waitForLoadState()
    await settleCatalog(page)
    const search = page.getByRole('searchbox')
    await expect(search).toBeInViewport()
    await expect(search).toHaveValue('Absens')
    await expect(search).not.toBeFocused()
    expect(page.url()).toBe(baseURL + '/?projectSearch=Absens#projects')
    expect(await page.evaluate(() => scrollY)).toBe(position)
    await page.keyboard.press('Tab')
    await expect(search).toBeFocused({ timeout: 1000 })
  })
}

test.describe('toque durante a montagem da busca compartilhada', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  for (const action of ['dica', 'arraste fora da seção']) {
    test(action, async ({ page }) => {
      let release
      const gate = new Promise(resolve => { release = resolve })
      await page.route(/\/assets\/app\.[^/]+\.js$|\/src\/main\.js$/, async route => {
        await gate
        await route.fallback()
      })
      const search = page.getByRole('searchbox')
      let position
      try {
        await page.goto('/?projectSearch=MATLAB#projects', { waitUntil: 'commit' })
        const distance = await page.locator('#projects').evaluate(el => el.getBoundingClientRect().top - 150)
        await page.mouse.wheel(0, Math.round(distance))
        await expect(search).toBeInViewport()
        if (action === 'dica') {
          await page.locator('#project-search-hint').tap()
        } else {
          await search.tap()
          await expect(search).toBeFocused()
          const start = await page.evaluate(() => scrollY)
          expect(await page.evaluate(() => document.elementFromPoint(190, 95).closest('#projects') === null)).toBe(true)
          // Native touch scrolling cancels the pointer without a trailing click.
          // Arm before the drag, after the tap. The wheel has its own scrollend.
          const drag = await page.evaluateHandle(() => {
            const finished = new Promise(resolve => {
              document.addEventListener('touchend', () => {
                document.addEventListener('scrollend', () => resolve(), { once: true })
              }, { once: true })
            })
            return { finished }
          })
          const client = await page.context().newCDPSession(page)
          await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 190, y: 95 }] })
          for (let y = 102; y <= 179; y += 7) {
            await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 190, y }] })
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
          }
          await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
          await client.detach()
          await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(start)
          await drag.evaluate(({ finished }) => finished)
        }
        position = await page.evaluate(() => scrollY)
      } finally {
        release()
      }
      await page.waitForLoadState()
      await settleCatalog(page)
      expect(await page.evaluate(() => scrollY)).toBe(position)
      await expect(search).toHaveValue('MATLAB')
      await expect(search).not.toBeFocused()
      if (action === 'dica') {
        await page.keyboard.press('Tab')
        await expect(search).toBeFocused({ timeout: 1000 })
      } else {
        await expect(page.locator('#projects')).not.toBeFocused({ timeout: 1000 })
      }
    })
  }
})

test.describe('continuidade após mudança de posição da busca durante a montagem', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  for (const filtered of [true, false]) {
    test(filtered ? 'filtro remove o link escolhido' : 'Shift+Tab devolve a escolha à busca', async ({ page }) => {
      await prepare(page, 'en')
      const term = filtered ? 'MATLAB' : 'Absens'
      let release
      const gate = new Promise(resolve => { release = resolve })
      await page.route(/\/assets\/app\.[^/]+\.js$|\/src\/main\.js$/, async route => {
        await gate
        await route.fallback()
      })
      const search = page.getByRole('searchbox')
      const link = page.locator('#project-absens a.text-link')
      let position
      try {
        await page.goto('/?projectSearch=' + term + '&projectSearch=CEP#projects', { waitUntil: 'commit' })
        await expect(link).toBeVisible()
        for (let n = 0; n < 42 && !(await link.evaluate(el => el.matches(':focus'))); n++)
          await page.keyboard.press('Tab')
        await expect(link).toBeFocused()
        if (!filtered) {
          await page.keyboard.press('Shift+Tab')
          await expect(search).toBeFocused()
        }
        position = await page.evaluate(() => scrollY)
      } finally {
        release()
      }
      await page.waitForLoadState()
      await settleCatalog(page)
      const restored = await page.evaluate(() => scrollY)
      await expect(search).not.toBeFocused()
      await page.keyboard.press('Tab')
      await expect(search).toBeFocused({ timeout: 1000 })
      expect(restored).toBe(position)
      expect(page.url()).toBe(baseURL + '/?projectSearch=' + term + '#projects')
      await expect(search).toHaveValue(term)
      await expect(page.locator('.project-card')).toHaveCount(1)
      await expect(page.locator(filtered ? '#project-energia-consumida' : '#project-absens')).toBeVisible()
    })
  }
})

test('menu Projetos continua disponível antes do quadro de retomada da busca', async ({ page }) => {
  await prepare(page, 'pt')
  await page.setViewportSize({ width: 1366, height: 900 })
  let release
  const gate = new Promise(resolve => { release = resolve })
  await page.route(/\/assets\/app\.[^/]+\.js$|\/src\/main\.js$/, async route => {
    await gate
    await route.fallback()
  })
  try {
    await page.goto('/?projectSearch=MATLAB&projectSearch=CEP#projects', { waitUntil: 'commit' })
    const link = page.locator('#project-absens a.text-link')
    await expect(link).toBeVisible()
    for (let n = 0; n < 42 && !(await link.evaluate(el => el.matches(':focus'))); n++)
      await page.keyboard.press('Tab')
    await expect(link).toBeFocused()
    // Keep the next paint pending while the user selects the menu destination.
    await page.evaluate(() => {
      const frame = window.requestAnimationFrame.bind(window)
      const cancel = window.cancelAnimationFrame.bind(window)
      const pending = new Map()
      let id = 0
      window.requestAnimationFrame = callback => {
        pending.set(--id, callback)
        return id
      }
      window.cancelAnimationFrame = key => { if (!pending.delete(key)) cancel(key) }
      window.resumeFrames = () => {
        window.requestAnimationFrame = frame
        window.cancelAnimationFrame = cancel
        for (const callback of pending.values()) frame(callback)
      }
    })
  } finally {
    release()
  }
  await page.waitForLoadState()
  const menu = await page.locator('.main-nav a[href="/#projects"]').boundingBox()
  await page.mouse.click(menu.x + menu.width / 2, menu.y + menu.height / 2)
  await page.evaluate(() => window.resumeFrames())
  await settleCatalog(page)
  const section = page.locator('#projects')
  await expect(section).toHaveCount(1)
  await expect(section).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('searchbox')).toBeFocused()
})
