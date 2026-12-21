const { expect, test } = require('@playwright/test')
const path = require('node:path')
const { readFileSync } = require('node:fs')
const vm = require('node:vm')

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173'
const labels = {
  pt: { copy: 'Copiar link da busca', manual: 'Link da busca para cópia manual', success: 'Link copiado.' },
  en: { copy: 'Copy search link', manual: 'Search link for manual copying', success: 'Link copied.' }
}

const trackingSource = () => readFileSync(path.resolve('src/services/tracking.js'), 'utf8')
    .replace(/import \{ PROJECT_SEARCH_PARAM \} from '[^']+'/, "const PROJECT_SEARCH_PARAM = 'projectSearch'")
    .replace(/import \{ PROJECT_IDS \} from '[^']+'/, () =>
      readFileSync(path.resolve('src/utils/project-ids.js'), 'utf8').replace('export const', 'const'))
    .replace('import.meta.env.VITE_TRACKING_WEBHOOK', 'undefined')
    .replace(/export (async )?function/g, '$1function')
    .replace('export default {', 'globalThis.tracking = {')

test('tracking exige aceite antes de preparar ou enviar a visita', async () => {
  let reads = 0
  let posts = 0
  const sandbox = {
    window: { location: { hostname: 'visit.invalid', href: 'https://visit.invalid/' } },
    navigator: { get userAgent() { reads++; return 'Chrome/124' } },
    document: {},
    URL, AbortController, setTimeout, clearTimeout,
    fetch: async () => { posts++; return { ok: true } }
  }
  vm.runInNewContext(trackingSource(), sandbox)
  const visit = () => sandbox.tracking.trackPageView({ path: '/' })

  for (const cookie of ['', 'cookiesAccepted=false', 'xcookiesAccepted=true', 'cookiesAccepted=true1', 'cookiesAccepted=false; cookiesAccepted=true']) {
    sandbox.document.cookie = cookie
    expect(await visit()).toBe(false)
  }
  Object.defineProperty(sandbox.document, 'cookie', {
    configurable: true,
    get() { throw new Error('Cookies indisponíveis') }
  })
  expect(await visit()).toBe(false)
  expect({ reads, posts }).toEqual({ reads: 0, posts: 0 })

  sandbox.document = { cookie: 'other=1; cookiesAccepted=TrUe' }
  expect(await visit()).toBe(true)
  expect({ reads, posts }).toEqual({ reads: 1, posts: 1 })

  sandbox.window.location.hostname = 'localhost'
  expect(await visit()).toBe(false)
  expect({ reads, posts }).toEqual({ reads: 1, posts: 1 })
})

test('tracking descarta fragmentos sem destino só na visita e preserva âncoras públicas', async () => {
  const captured = []
  const location = { hostname: 'visit.invalid' }
  const sandbox = {
    window: { location },
    navigator: { userAgent: 'Chrome/124' },
    document: {
      cookie: 'cookiesAccepted=true',
      referrer: '',
      getElementById: id => id === 'projects' ? {} : null
    },
    URL, AbortController, setTimeout, clearTimeout,
    fetch: async (_, options) => { captured.push(JSON.parse(options.body)); return { ok: true } }
  }
  vm.runInNewContext(trackingSource(), sandbox)
  for (const [hash, expected] of [
    ['#private-marker', ''],
    ['#%70rivate%3Amarker', ''],
    ['#projects%2Fprivate', ''],
    ['#project-inexistente', ''],
    ['#invalid%ZZ', ''],
    ['#%70rojects', '#%70rojects'],
    ['#project-energia-consumida', '#project-energia-consumida']
  ]) {
    const fullPath = '/home?ref=a&ref=b&project%53earch=private&projectSearch=other' + hash
    location.href = 'https://visit.invalid' + fullPath
    const route = { fullPath, query: { ref: ['a', 'b'], projectSearch: ['private', 'other'] } }
    const original = JSON.stringify({ route, location })
    expect(await sandbox.tracking.trackPageView(route)).toBe(true)
    expect(captured).toHaveLength(1)
    const body = captured.shift()
    expect(body.currentPage).toBe('/home?ref=a&ref=b' + expected)
    expect(body.referrer).toBe('https://visit.invalid/home?ref=a&ref=b' + expected)
    expect(JSON.parse(body.routeDetails).query).toEqual({ ref: ['a', 'b'] })
    expect(JSON.stringify({ route, location })).toBe(original)
  }

  const fullPath = '/#%2570rojects'
  location.href = 'https://visit.invalid' + fullPath
  sandbox.document.referrer = 'https://source.invalid/other#%2570rojects'
  expect(await sandbox.tracking.trackPageView({ fullPath, hash: '#projects' })).toBe(true)
  expect(captured.shift()).toMatchObject({ currentPage: fullPath, referrer: 'https://source.invalid/other' })

  location.origin = 'https://visit.invalid'
  sandbox.document.referrer = ''
  const path = '/home?ref=a%20b&x&ref=c&ref=c#%2570rojects'
  for (const [address, same] of [
    ['https://visit.invalid/home?ref=a+b&x=&ref=c&ref=c#%2570rojects', true],
    ['https://other.invalid/home?ref=a+b&x=&ref=c&ref=c#%2570rojects', false],
    ['https://visit.invalid/other?ref=a+b&x=&ref=c&ref=c#%2570rojects', false],
    ['https://visit.invalid/home?x=&ref=a+b&ref=c&ref=c#%2570rojects', false],
    ['https://visit.invalid/home?ref=a+b&x=&ref=c#%2570rojects', false],
    ['https://visit.invalid/home?ref=a+b&x=&ref=c&ref=c#unknown', false]
  ]) {
    location.href = address
    expect(await sandbox.tracking.trackPageView({ fullPath: path, hash: '#projects' })).toBe(true)
    expect.soft(captured.shift()).toMatchObject({ currentPage: path, referrer: same ? address : address.split('#')[0] })
  }
})

test('visita preserva a grafia das âncoras resolvidas pelo roteador', async ({ browser }) => {
  const origin = 'https://visit.invalid'
  const context = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce' })
  const visits = []
  try {
    await context.addCookies([{ url: origin, name: 'cookiesAccepted', value: 'true' }])
    await context.routeWebSocket('**/*', socket => socket.close())
    await context.route('**/*', async route => {
      const request = route.request()
      const url = new URL(request.url())
      if (request.method() === 'GET' && url.origin === origin) {
        const response = await context.request.get(baseURL + url.pathname + url.search, { maxRedirects: 0 })
        return route.fulfill({ response })
      }
      if (request.method() === 'POST' && url.pathname === '/webhooks/site-access') {
        visits.push(request.postDataJSON())
        return route.fulfill({ json: { ok: true }, headers: { 'access-control-allow-origin': origin } })
      }
      return route.abort()
    })

    for (const ref of ['a%20b', 'a+b']) {
      const page = await context.newPage()
      const path = '/home?ref=' + ref + '#%2577ork'
      const address = origin + '/home?ref=a+b#%2577ork'
      await Promise.all([page.waitForResponse('**/webhooks/site-access'), page.goto(origin + path)])
      expect(page.url()).toBe(address)
      expect(await page.evaluate(() => document.referrer)).toBe('')
      await expect(page.locator('#work')).toBeInViewport()
      expect(visits).toHaveLength(1)
      expect.soft(visits.shift()).toMatchObject({ currentPage: path, referrer: address })
      await page.close()
    }

    for (const [path, hash, expected] of [
      ['/#%77ork', '#work', '/#%77ork'],
      ['/#%2577ork', '#work', '/#%2577ork'],
      ['/#project-%63ep', '#project-cep', '/#project-%63ep'],
      ['/#project-%2563ep', '#project-cep', '/#project-%2563ep'],
      ['/?projectSearch=zzz#project-%2563ep', '#project-cep', '/#project-%2563ep'],
      ['/home?ref=a&project%53earch=zzz&projectSearch=CEP#project-%2563ep', '#project-cep', '/home?ref=a#project-%2563ep'],
      ['/#project-%252563ep', '#project-%63ep', '/'],
      ['/#project-%2563ep-extra', '#project-cep-extra', '/'],
      ['/#invalid%ZZ', '#invalid%ZZ', '/']
    ]) {
      const page = await context.newPage()
      await Promise.all([page.waitForResponse('**/webhooks/site-access'), page.goto(origin + path)])
      const address = path.replace('project%53earch=zzz&projectSearch=CEP', 'projectSearch=zzz')
      expect(page.url()).toBe(origin + address)
      expect(await page.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$route.hash)).toBe(hash)
      if (path.includes('projectSearch')) {
        await expect(page.getByRole('searchbox')).toHaveValue('zzz')
        await expect(page.locator('#project-cep')).toHaveCount(0)
      } else if (hash === '#project-cep') {
        await expect(page.locator('#project-cep [aria-expanded]')).toHaveAttribute('aria-expanded', 'true')
      } else if (hash === '#work') {
        await expect(page.locator('#work')).toBeInViewport()
      }
      expect(visits).toHaveLength(1)
      expect.soft(visits.shift()).toMatchObject({ currentPage: expected, referrer: origin + expected })
      await page.close()
    }
  } finally {
    await context.close()
  }
})

test('tracking remove somente o termo em entrada/reload sem alterar URL ou rota', async ({ page }) => {
  await prepare(page, 'pt')
  const source = trackingSource()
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
    const targets = await page.locator('[id]').evaluateAll(nodes => nodes.map(node => node.id))
    const untouched = JSON.stringify(snapshot)
    const captured = []
    // Exercise the real tracking module in an isolated browser-like VM. A local
    // fetch interceptor captures the body; the webhook never receives a request.
    const sandbox = {
      window: { location: { href: snapshot.href, hostname: 'tracking-test.invalid' }, screen: { width: 1280, height: 900 } },
      navigator: { userAgent: 'Chrome/124' }, document: { cookie: 'cookiesAccepted=true', referrer: snapshot.referrer, getElementById: id => targets.includes(id) ? {} : null },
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
