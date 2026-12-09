const { expect, test } = require('@playwright/test')
const { readFileSync } = require('node:fs')
const path = require('node:path')

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173'
const publicOrigin = 'https://victoraurelio.com'
const pages = [
  ['/', '/', 'home'],
  ['/home', '/', 'home'],
  ['/agenda', '/calendar', 'calendar'],
  ['/calendar', '/calendar', 'calendar'],
  ['/calendario', '/calendar', 'calendar'],
  ['/terms', '/terms', 'terms'],
  ['/termos', '/terms', 'terms'],
  ['/privacy', '/privacy', 'privacy'],
  ['/privacidade', '/privacy', 'privacy'],
  ['/contact', '/contact', 'contact'],
  ['/contato', '/contact', 'contact'],
  ['/mensagem', '/contact', 'contact']
]
const titles = {
  pt: {
    home: 'Victor Aurélio | Chief of AI no Extreme Group',
    calendar: 'Agenda | Victor Aurélio',
    contact: 'Contato | Victor Aurélio',
    privacy: 'Política de Privacidade | Victor Aurélio',
    terms: 'Termos de Serviço | Victor Aurélio'
  },
  en: {
    home: 'Victor Aurélio | Chief of AI at Extreme Group',
    calendar: 'Calendar | Victor Aurélio',
    contact: 'Contact | Victor Aurélio',
    privacy: 'Privacy Policy | Victor Aurélio',
    terms: 'Terms of Service | Victor Aurélio'
  }
}

test.beforeEach(async ({ context }) => {
  // Block integrations before any navigation, including the calendar embed.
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
})

const expectSharing = async (page, representative) => {
  const canonical = page.locator('link[rel~="canonical"]')
  await expect(canonical).toHaveCount(representative ? 1 : 0)
  await expect(page.locator('head link[rel~="canonical"]')).toHaveCount(representative ? 1 : 0)
  if (representative)
    await expect(canonical).toHaveAttribute('href', publicOrigin + representative)
  for (const [key, namespace] of [['og:url', 'property'], ['twitter:url', 'name']]) {
    const tags = page.locator(`head meta[property="${key}"], head meta[name="${key}"]`)
    await expect(tags).toHaveCount(representative ? 1 : 0)
    if (representative) {
      await expect(tags).toHaveAttribute(namespace, key)
      await expect(tags).toHaveAttribute('content', publicOrigin + representative)
      await expect(tags).not.toHaveAttribute(namespace === 'name' ? 'property' : 'name')
    }
  }
  await test.info().attach('browser-page-identity', {
    body: JSON.stringify(await page.evaluate(() => ({
      url: location.href,
      lang: document.documentElement.lang,
      title: document.title,
      canonical: [...document.querySelectorAll('link[rel~="canonical"]')].map((tag) => tag.outerHTML),
      sharing: [...document.querySelectorAll('meta[property="og:url"], meta[name="twitter:url"]')].map((tag) => tag.outerHTML)
    })), null, 2), contentType: 'application/json'
  })
}

const expectLocalizedHead = async (page, locale, pageKey) => {
  await expect(page).toHaveTitle(titles[locale][pageKey])
  await expect(page.locator('head title')).toHaveCount(1)
  await expect(page.locator('html')).toHaveAttribute('lang', locale === 'pt' ? 'pt-BR' : 'en')
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', locale === 'pt' ? 'pt_BR' : 'en_US')
  for (const selector of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
    await expect(page.locator(selector)).toHaveCount(1)
    await expect(page.locator(selector)).toHaveAttribute('content', `${publicOrigin}/social-card-${locale}.png`)
  }
  await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute('content', '1200')
  await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute('content', '630')
  for (const key of ['og:title', 'twitter:title']) {
    const tags = page.locator(`head meta[property="${key}"], head meta[name="${key}"]`)
    await expect(tags).toHaveCount(1)
    await expect(tags).toHaveAttribute('content', titles[locale][pageKey])
  }
}

test('SSG: os 12 HTMLs já contêm canonical e identidades públicas antes da hidratação', async ({ page }) => {
  const matrix = []
  for (const [route, representative, pageKey] of pages) {
    const artifact = path.resolve('dist', route === '/' ? 'index.html' : `${route.slice(1)}.html`)
    const html = readFileSync(artifact, 'utf8')
    // DOMParser only parses a string: scripts, hydration and requests never run.
    const head = await page.evaluate((source) => {
      const doc = new DOMParser().parseFromString(source, 'text/html')
      const sharing = [...doc.head.querySelectorAll('meta')]
        .filter((tag) => [tag.name, tag.getAttribute('property')].some((key) => ['og:url', 'twitter:url'].includes(key)))
        .map((tag) => ({ property: tag.getAttribute('property'), name: tag.getAttribute('name'), content: tag.content }))
      return {
        sharing,
        canonical: [...doc.querySelectorAll('link[rel~="canonical"]')]
          .map((tag) => ({ href: tag.getAttribute('href'), parent: tag.parentElement.tagName })),
        title: doc.title,
        titleCount: doc.head.querySelectorAll('title').length,
        lang: doc.documentElement.lang,
        images: [...doc.head.querySelectorAll('meta[property="og:image"], meta[name="twitter:image"]')].map((tag) => tag.content),
        otherMeta: [...doc.head.querySelectorAll('meta')]
          .filter((tag) => ![tag.name, tag.getAttribute('property')].some((key) => ['og:url', 'twitter:url'].includes(key)))
          .map((tag) => tag.outerHTML)
      }
    }, html)
    matrix.push({ route, artifact, representative: publicOrigin + representative, ...head })
    expect.soft(head.canonical, route).toEqual([
      { href: publicOrigin + representative, parent: 'HEAD' }
    ])
    expect.soft(head.sharing, route).toEqual([
      { property: 'og:url', name: null, content: publicOrigin + representative },
      { property: null, name: 'twitter:url', content: publicOrigin + representative }
    ])
    expect.soft(head.title, route).toBe(titles.pt[pageKey])
    expect.soft(head.titleCount, route).toBe(1)
    expect.soft(head.lang, route).toBe('pt-BR')
    expect.soft(head.images, route).toEqual(Array(2).fill(`${publicOrigin}/social-card-pt.png`))
  }
  await test.info().attach('ssg-sharing-matrix', {
    body: JSON.stringify(matrix, null, 2), contentType: 'application/json'
  })
})

test('navegador: páginas e aliases mantêm a identidade em PT/EN e query/hash', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('preferredLocale', 'pt')
    document.cookie = 'cookiesAccepted=true; path=/; SameSite=Lax'
  })
  for (const [index, [route, representative, pageKey]] of pages.entries()) {
    const suffix = index % 3 === 1 ? '?ref=sharing&lang=en#main-content' : ''
    await page.goto(route + suffix)
    const locale = index % 2 === 0 ? 'pt' : 'en'
    await page.getByRole('button', { name: locale === 'pt' ? 'Português' : 'English', exact: true }).click()
    await expect(page).toHaveURL(new URL(route + suffix, baseURL).href)
    await expectLocalizedHead(page, locale, pageKey)
    await expectSharing(page, representative)
  }
})

test('navegador: transições, histórico, idioma, reload e retirada em página não mapeada', async ({ page }) => {
  await page.addInitScript(() => {
    document.cookie = 'cookiesAccepted=true; path=/; SameSite=Lax'
  })
  await page.goto('/home?ref=sharing#projects')
  await page.getByRole('button', { name: 'English', exact: true }).click()
  await expectSharing(page, '/')
  await expectLocalizedHead(page, 'en', 'home')
  await page.locator('.header-contact').click()
  await expectSharing(page, '/contact')
  await expectLocalizedHead(page, 'en', 'contact')
  for (const alias of ['/contato?lang=pt#main-content', '/mensagem?lang=en#main-content']) {
    await page.evaluate((url) => document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(url), alias)
    await expectSharing(page, '/contact')
    await expectLocalizedHead(page, 'en', 'contact')
  }
  await page.locator('.meeting-note a[href="/calendar"]').click()
  await expectSharing(page, '/calendar')
  await page.goBack()
  await expectSharing(page, '/contact')
  await page.goForward()
  await expectSharing(page, '/calendar')
  for (const alias of ['/agenda?lang=pt#main-content', '/calendario?lang=en#main-content']) {
    await page.evaluate((url) => document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(url), alias)
    await expectSharing(page, '/calendar')
    await expectLocalizedHead(page, 'en', 'calendar')
  }
  await page.getByRole('button', { name: 'Português', exact: true }).click()
  await expectLocalizedHead(page, 'pt', 'calendar')
  await expectSharing(page, '/calendar')
  await page.reload()
  await expectLocalizedHead(page, 'pt', 'calendar')
  await expectSharing(page, '/calendar')
  for (const destination of ['privacy', 'terms']) {
    await page.locator(`footer a[href="/${destination}"]`).click()
    await expectSharing(page, `/${destination}`)
    await expectLocalizedHead(page, 'pt', destination)
  }
  // A local router fixture exercises a matched component absent from the map.
  // It never adds an application route or an SSG artifact.
  await page.evaluate(async () => {
    const router = document.querySelector('#app').__vue_app__.config.globalProperties.$router
    router.addRoute({ path: '/__sharing-unmapped', component: { render: () => null } })
    await router.push('/__sharing-unmapped?ref=fixture#main-content')
  })
  await expect(page).toHaveURL(/\/__sharing-unmapped\?ref=fixture#main-content$/)
  await expectSharing(page, null)
  await page.goBack()
  await expectSharing(page, '/terms')
  await page.goForward()
  await expectSharing(page, null)
  await page.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/__canonical-unmatched?lang=en#main-content'))
  await expectSharing(page, null)
  await page.goBack()
  await expectSharing(page, null)
  await page.locator('.site-header .brand').click()
  await expectSharing(page, '/')
  await expectLocalizedHead(page, 'pt', 'home')
})
