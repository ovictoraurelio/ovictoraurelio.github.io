const { test: base, expect } = require('@playwright/test')
const { createServer } = require('node:http')
const { readFileSync, existsSync, readdirSync, statSync } = require('node:fs')
const path = require('node:path')

// Simulate Pages' static file/custom 404 contract, without a Vite SPA fallback.
// This proves the built document locally, not a remote hosting response.
const test = base.extend({
  staticOrigin: [async ({}, use) => {
    const root = path.resolve('dist')
    const server = createServer((request, response) => {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
      const candidate = path.resolve(root, '.' + pathname)
      const files = pathname.endsWith('/')
        ? [path.join(candidate, 'index.html')]
        : [candidate, candidate + '.html']
      const file = files.find(file => file.startsWith(root + path.sep) && existsSync(file) && statSync(file).isFile())
      const status = file ? 200 : 404
      const target = file || path.join(root, '404.html')
      const body = existsSync(target) ? readFileSync(target) : Buffer.from('No custom 404 document')
      const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.xml': 'application/xml', '.txt': 'text/plain' }
      response.writeHead(status, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream', 'Cache-Control': 'no-store' })
      response.end(body)
    })
    await new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', resolve)
    })
    try {
      await use(`http://127.0.0.1:${server.address().port}`)
    } finally {
      await new Promise(resolve => server.close(resolve))
    }
  }, { scope: 'worker' }]
})

const validPages = ['index', 'home', 'agenda', 'calendar', 'calendario', 'terms', 'termos', 'privacy', 'privacidade', 'contact', 'contato', 'mensagem']
const cases = [
  ['/pagina-inexistente', 'pt-BR', 320],
  ['/en/missing-page', 'en-US', 390],
  ['/projetos/arquivo/inexistente', 'pt-BR', 1440]
]

const blockExternal = async (context, origin) => {
  await context.routeWebSocket('**/*', socket => socket.close())
  await context.route('**/*', route => {
    const request = route.request()
    return new URL(request.url()).origin === origin && request.method() === 'GET'
      ? route.continue()
      : route.abort()
  })
}

const expectRecovery = async page => {
  await expect(page.getByRole('heading', { name: 'Página não encontrada', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Page not found', exact: true })).toBeVisible()
  await expect(page.locator('meta[name="robots"]')).toHaveCount(1)
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, follow')
  await expect(page.locator('link[rel~="canonical"]')).toHaveCount(0)
  await expect(page.locator('.not-found [lang="en"]')).toContainText('Page not found')
  await expect(page.locator('.not-found [lang="pt-BR"]')).toContainText('Página não encontrada')
  const links = page.locator('.not-found a')
  expect(await links.evaluateAll(links => links.map(link => link.getAttribute('href')))).toEqual(['/', '/#projects', '/', '/#projects'])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}

const tabTo = async (page, name) => {
  for (let count = 0; count < 40; count++) {
    if (await page.getByRole('link', { name, exact: true }).evaluate(element => element === document.activeElement)) return
    await page.keyboard.press('Tab')
  }
  throw new Error(`Keyboard did not reach ${name}`)
}

test('SSG: documento de erro recuperável, sem indexação, junto aos 12 caminhos válidos', async ({ page }) => {
  expect(existsSync('dist/404.html'), 'the static build must supply a recoverable 404 document').toBe(true)
  const html = readFileSync('dist/404.html', 'utf8')
  const parsed = await page.evaluate(source => {
    const document = new DOMParser().parseFromString(source, 'text/html')
    return {
      text: document.querySelector('main')?.textContent,
      robots: [...document.querySelectorAll('meta[name="robots"]')].map(tag => tag.content),
      canonical: document.querySelectorAll('link[rel~="canonical"]').length,
      refresh: document.querySelectorAll('meta[http-equiv="refresh"]').length,
      scripts: [...document.scripts].map(script => script.textContent).join('\n')
    }
  }, html)
  expect(parsed.text).toContain('Página não encontrada')
  expect(parsed.text).toContain('Page not found')
  expect(parsed.robots).toEqual(['noindex, follow'])
  expect(parsed.canonical).toBe(0)
  expect(parsed.refresh).toBe(0)
  expect(parsed.scripts).not.toMatch(/location\.(?:href|replace|assign)|sessionStorage\.(?:getItem|setItem)\(['"]redirect/)
  expect(readdirSync('dist').filter(file => file.endsWith('.html')).sort()).toEqual([...validPages, '404'].map(page => page + '.html').sort())
  expect(readFileSync('dist/sitemap.xml', 'utf8')).not.toContain('/404')
})

for (const [pathname, locale, width] of cases) {
  for (const javaScriptEnabled of [false, true]) {
    test(`404 estático: ${pathname}, ${width}px, JS ${javaScriptEnabled}`, async ({ browser, staticOrigin }, testInfo) => {
      const context = await browser.newContext({ viewport: { width, height: 900 }, locale, javaScriptEnabled, reducedMotion: 'reduce', serviceWorkers: 'block' })
      await blockExternal(context, staticOrigin)
      try {
        const page = await context.newPage()
        const errors = [], assets = [], documents = []
        page.on('pageerror', error => errors.push(error.message))
        page.on('response', response => {
          if (response.request().isNavigationRequest()) documents.push({ url: response.url(), status: response.status() })
          else if (new URL(response.url()).origin === staticOrigin) assets.push({ url: response.url(), status: response.status() })
        })
        const suffix = '?ref=%3Ctest-input%3E#rejected-fragment'
        const response = await page.goto(staticOrigin + pathname + suffix)
        expect(response.status()).toBe(404)
        await expectRecovery(page)
        await expect(page).toHaveURL(staticOrigin + pathname + suffix)
        expect(documents).toEqual([{ url: staticOrigin + pathname + '?ref=%3Ctest-input%3E', status: 404 }])
        expect(await page.locator('.not-found').textContent()).not.toMatch(/test-input|rejected-fragment|pagina-inexistente|missing-page|arquivo/)
        const name = locale === 'en-US' ? 'Back to home' : 'Voltar ao início'
        await tabTo(page, name)
        const focus = await page.getByRole('link', { name, exact: true }).evaluate(element => {
          const style = getComputedStyle(element)
          return { visible: element.matches(':focus-visible'), width: parseFloat(style.outlineWidth), style: style.outlineStyle }
        })
        expect(focus.visible).toBe(true)
        expect(focus.width).toBeGreaterThanOrEqual(2)
        expect(focus.style).toBe('solid')
        if (process.env.NOT_FOUND_SCREENSHOTS) {
          await page.screenshot({ path: path.join(process.env.NOT_FOUND_SCREENSHOTS, `${width}-${javaScriptEnabled ? 'js' : 'no-js'}.png`), fullPage: true })
        }
        await page.keyboard.press('Enter')
        await expect(page).toHaveURL(staticOrigin + '/')
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await expect(page.locator('head link[rel~="canonical"]')).toHaveAttribute('href', 'https://victoraurelio.com/')
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'index, follow')
        if (javaScriptEnabled) await expect(page.locator('html')).toHaveAttribute('lang', locale === 'en-US' ? 'en' : 'pt-BR')
        expect((await page.reload()).status()).toBe(200)
        await testInfo.attach('static-contract-observation', { body: JSON.stringify({ pathname, locale, width, javaScriptEnabled, documents, assets, errors, focus }, null, 2), contentType: 'application/json' })
        expect(errors).toEqual([])
        expect(assets.filter(asset => asset.status !== 200)).toEqual([])
      } finally { await context.close() }
    })
  }
}

test('navegação client-side desconhecida recupera projetos e restaura metadata válida', async ({ page, context, staticOrigin }) => {
  await blockExternal(context, staticOrigin)
  await page.goto(staticOrigin + '/')
  await page.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/client-missing?ref=%3Cignored%3E#unknown'))
  await expectRecovery(page)
  await expect(page.locator('#main-content')).toBeFocused()
  await expect(page).toHaveTitle('Página não encontrada / Page not found | Victor Aurélio')
  await page.getByRole('link', { name: 'Ver projetos', exact: true }).click()
  await expect(page).toHaveURL(staticOrigin + '/#projects')
  await expect(page.locator('#projects')).toBeFocused()
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'index, follow')
  await expect(page.locator('head link[rel~="canonical"]')).toHaveAttribute('href', 'https://victoraurelio.com/')
})

test('12 caminhos SSG: acesso direto e reload preservam idioma, query/hash e indexação', async ({ browser, staticOrigin }, testInfo) => {
  const canonical = {
    index: '/', home: '/', agenda: '/calendar', calendar: '/calendar', calendario: '/calendar',
    terms: '/terms', termos: '/terms', privacy: '/privacy', privacidade: '/privacy',
    contact: '/contact', contato: '/contact', mensagem: '/contact'
  }
  const matrix = []
  for (const locale of ['pt', 'en']) {
    const context = await browser.newContext({ locale: locale === 'pt' ? 'pt-BR' : 'en-US', serviceWorkers: 'block' })
    await blockExternal(context, staticOrigin)
    try {
      const page = await context.newPage()
      for (const artifact of validPages) {
        const pathname = artifact === 'index' ? '/' : '/' + artifact
        const url = staticOrigin + pathname + '?ref=404-regression#main-content'
        for (const action of ['direct', 'reload']) {
          const response = action === 'direct' ? await page.goto(url) : await page.reload()
          expect(response.status(), `${locale} ${pathname} ${action}`).toBe(200)
          await page.waitForFunction(() => document.querySelector('#app')?.__vue_app__)
          await expect(page).toHaveURL(url)
          await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
          await expect(page.locator('html')).toHaveAttribute('lang', locale === 'pt' ? 'pt-BR' : 'en')
          await expect(page.locator('meta[name="robots"]')).toHaveCount(1)
          await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'index, follow')
          await expect(page.locator('link[rel~="canonical"]')).toHaveCount(1)
          await expect(page.locator('head link[rel~="canonical"]')).toHaveAttribute('href', 'https://victoraurelio.com' + canonical[artifact])
          await expect(page.locator('.not-found')).toHaveCount(0)
          matrix.push({ locale, pathname, action, status: response.status(), title: await page.title(), url: page.url() })
        }
      }
    } finally { await context.close() }
  }
  await testInfo.attach('valid-routes-direct-reload', { body: JSON.stringify(matrix, null, 2), contentType: 'application/json' })
})

test('visita 404 com aceite registra apenas a rota genérica', async ({ browser, staticOrigin }) => {
  const origin = 'https://pages.invalid'
  const context = await browser.newContext({ serviceWorkers: 'block' })
  const visits = []
  try {
    await context.addCookies([{ url: origin, name: 'cookiesAccepted', value: 'true' }])
    await context.routeWebSocket('**/*', socket => socket.close())
    await context.route('**/*', async route => {
      const request = route.request()
      const url = new URL(request.url())
      if (request.method() === 'GET' && url.origin === origin) {
        const response = await context.request.get(staticOrigin + url.pathname + url.search, { maxRedirects: 0 })
        return route.fulfill({ response })
      }
      if (request.method() === 'POST' && url.pathname === '/webhooks/site-access') {
        visits.push({ url: url.href, referer: await request.headerValue('referer'), body: request.postDataJSON() })
        return route.fulfill({ json: { ok: true }, headers: { 'access-control-allow-origin': origin } })
      }
      return route.abort()
    })

    for (const referer of [undefined, origin + '/from/marker%3Asource']) {
      const page = await context.newPage()
      const address = origin + '/lost/marker%3Apath?ref=marker%3Aquery#marker%3Ahash'
      const [response] = await Promise.all([
        page.goto(address, { referer }),
        page.waitForResponse('**/webhooks/site-access')
      ])
      expect(response.status()).toBe(404)
      await expect(page).toHaveURL(address)
      expect(visits).toHaveLength(1)
      const visit = visits.shift()
      expect(visit.body).toEqual({
        currentPage: '/404',
        referrer: '',
        routeDetails: JSON.stringify({ name: '404', params: {}, query: {} }),
        device: expect.any(String),
        screen: expect.any(String),
        timestamp: expect.any(String)
      })
      expect(visit.referer).toBeNull()
      expect(JSON.stringify(visit)).not.toMatch(/marker(%3A|:)/i)
      await page.close()
    }
  } finally {
    await context.close()
  }
})

test('abrir uma nova aba não leva o endereço da 404 e preserva referências válidas', async ({ browser, staticOrigin }) => {
  const context = await browser.newContext({ serviceWorkers: 'block' })
  try {
    await blockExternal(context, staticOrigin)
    const page = await context.newPage()
    const address = staticOrigin + '/lost/marker%3Apath?ref=marker%3Aquery#marker%3Ahash'
    expect((await page.goto(address)).status()).toBe(404)
    await page.waitForFunction(() => document.querySelector('#app')?.__vue_app__)

    const checkTab = async (link, destination, referrer) => {
      const [tab, request] = await Promise.all([
        context.waitForEvent('page'),
        context.waitForEvent('request', request => request.isNavigationRequest()),
        link.click({ button: 'middle' })
      ])
      await expect(tab).toHaveURL(staticOrigin + destination)
      expect(await request.headerValue('referer')).toBe(referrer || null)
      expect(await tab.evaluate(() => document.referrer)).toBe(referrer)
      await tab.close()
    }
    await checkTab(page.locator('.cookie-actions a'), '/privacy', '')
    await page.locator('.cookie-close').click()
    const links = page.locator('.not-found a, header .brand, footer a[href="/privacy"]')
    await expect(links).toHaveCount(6)
    for (const link of await links.all()) {
      await checkTab(link, await link.getAttribute('href'), '')
    }
    await page.getByRole('link', { name: 'Ver projetos', exact: true }).click()
    await expect(page).toHaveURL(staticOrigin + '/#projects')
    await checkTab(page.locator('footer a[href="/privacy"]'), '/privacy', staticOrigin + '/')
    await page.goBack()
    await expect(page).toHaveURL(address)
    await checkTab(page.locator('header .brand'), '/', '')
  } finally {
    await context.close()
  }
})
