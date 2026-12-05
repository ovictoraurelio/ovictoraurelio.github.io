const { expect, test } = require('@playwright/test')
const { existsSync, readFileSync } = require('node:fs')
const path = require('node:path')
const { TextDecoder } = require('node:util')

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173'
const robots = 'User-agent: *\nAllow: /\n\nSitemap: https://victoraurelio.com/sitemap.xml\n'
const namespace = 'http://www.sitemaps.org/schemas/sitemap/0.9'
const entries = [
  { loc: 'https://victoraurelio.com/', changefreq: 'monthly', priority: '1.0' },
  { loc: 'https://victoraurelio.com/calendar', changefreq: 'monthly', priority: '0.8' },
  { loc: 'https://victoraurelio.com/contact', changefreq: 'monthly', priority: '0.8' },
  { loc: 'https://victoraurelio.com/privacy', changefreq: 'yearly', priority: '0.5' },
  { loc: 'https://victoraurelio.com/terms', changefreq: 'yearly', priority: '0.5' }
]
const canonicalPages = [
  ['index.html', 'https://victoraurelio.com/'],
  ['home.html', 'https://victoraurelio.com/'],
  ['agenda.html', 'https://victoraurelio.com/calendar'],
  ['calendar.html', 'https://victoraurelio.com/calendar'],
  ['calendario.html', 'https://victoraurelio.com/calendar'],
  ['contact.html', 'https://victoraurelio.com/contact'],
  ['contato.html', 'https://victoraurelio.com/contact'],
  ['mensagem.html', 'https://victoraurelio.com/contact'],
  ['privacy.html', 'https://victoraurelio.com/privacy'],
  ['privacidade.html', 'https://victoraurelio.com/privacy'],
  ['terms.html', 'https://victoraurelio.com/terms'],
  ['termos.html', 'https://victoraurelio.com/terms']
]
const utf8 = (bytes) => new TextDecoder('utf-8', { fatal: true }).decode(bytes)

test.beforeEach(async ({ context }) => {
  await context.routeWebSocket('**/*', (socket) => socket.close())
  await context.route('**/*', (route) => {
    const request = route.request()
    return new URL(request.url()).origin === new URL(baseURL).origin && request.method() === 'GET'
      ? route.continue()
      : route.abort()
  })
})

const expectSitemap = async (page, xml) => {
  expect(xml).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>/)
  const parsed = await page.evaluate((source) => {
    const doc = new DOMParser().parseFromString(source, 'application/xml')
    return {
      errors: doc.querySelectorAll('parsererror').length,
      root: doc.documentElement.localName,
      namespaces: [...new Set([...doc.querySelectorAll('*')].map((tag) => tag.namespaceURI))],
      children: [...doc.documentElement.children].map((tag) => tag.localName),
      entries: [...doc.documentElement.children].map((tag) =>
        [...tag.children].map((field) => [field.localName, field.textContent]))
    }
  }, xml)
  expect(parsed.errors).toBe(0)
  expect(parsed.root).toBe('urlset')
  expect(parsed.namespaces).toEqual([namespace])
  expect(parsed.children).toEqual(Array(5).fill('url'))
  expect(parsed.entries.map((fields) => fields.map(([name]) => name)))
    .toEqual(Array.from({ length: 5 }, () => ['loc', 'changefreq', 'priority']))
  const actual = parsed.entries.map((fields) => Object.fromEntries(fields))
    .sort((a, b) => a.loc.localeCompare(b.loc))
  expect(actual).toEqual(entries)
}

test('SSG: distribui robots e sitemap com as cinco identidades canônicas dos 12 HTMLs', async ({ page }) => {
  for (const file of ['robots.txt', 'sitemap.xml'])
    expect.soft(existsSync(path.resolve('dist', file)), `dist/${file}`).toBe(true)
  expect(readFileSync(path.resolve('dist/robots.txt'))).toEqual(Buffer.from(robots))
  await expectSitemap(page, utf8(readFileSync(path.resolve('dist/sitemap.xml'))))
  const canonicals = []
  for (const [file, expected] of canonicalPages) {
    const actual = await page.evaluate((source) => {
      const doc = new DOMParser().parseFromString(source, 'text/html')
      return [...doc.querySelectorAll('link[rel~="canonical"]')]
        .map((tag) => ({ href: tag.getAttribute('href'), parent: tag.parentElement.tagName }))
    }, utf8(readFileSync(path.resolve('dist', file))))
    expect(actual, file).toEqual([{ href: expected, parent: 'HEAD' }])
    canonicals.push(actual[0].href)
  }
  expect([...new Set(canonicals)].sort()).toEqual(entries.map(({ loc }) => loc))
})

for (const [file, mime] of [
  ['robots.txt', /^text\/plain(?:;|$)/i],
  ['sitemap.xml', /^(?:application|text)\/xml(?:;|$)/i]
]) {
  test(`HTTP: /${file} entrega o arquivo real com tipo e corpo corretos`, async ({ request, page }) => {
    const response = await request.get(new URL(`/${file}`, baseURL).href, { maxRedirects: 0 })
    const body = await response.body()
    await test.info().attach(`${file}-http`, {
      body: JSON.stringify({ url: response.url(), status: response.status(), headers: response.headers(), body: utf8(body) }, null, 2),
      contentType: 'application/json'
    })
    expect(response.status()).toBe(200)
    expect(response.headers()['content-type']).toMatch(mime)
    if (file === 'robots.txt') expect(body).toEqual(Buffer.from(robots))
    else await expectSitemap(page, utf8(body))
    expect(body).toEqual(readFileSync(path.resolve('dist', file)))
  })
}
