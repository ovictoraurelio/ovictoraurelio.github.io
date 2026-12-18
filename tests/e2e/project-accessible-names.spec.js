const { expect, test } = require('@playwright/test')
const { readFileSync, writeFileSync } = require('node:fs')
const { runInNewContext } = require('node:vm')
const path = require('node:path')

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173'
const catalog = Object.fromEntries(['pt', 'en'].map(locale => {
  const source = readFileSync(path.resolve(__dirname, `../../src/locales/${locale}.js`), 'utf8')
  const sandbox = { module: { exports: {} }, ui: {} }
  runInNewContext(source.replace(`import ui from './ui-${locale}'`, '').replace('export default', 'module.exports ='), sandbox)
  return [locale, sandbox.module.exports.projects.items.filter(item => item.title)]
}))
const labels = {
  pt: { open: 'Explorar projeto', details: 'Detalhes do projeto', more: 'Ver todos os projetos', clear: 'Limpar busca' },
  en: { open: 'Explore project', details: 'Project details', more: 'View all projects', clear: 'Clear search' }
}
const featuredUrls = ['https://absens.com.br', 'http://septomobile.com.br/nutricaototal/', 'https://github.com/ovictoraurelio/neuralnetworkjs']
const primary = card => card.locator('.project-body > a, .project-actions > a')
const openName = (locale, project) => `${labels[locale].open}: ${project.title}`

const prepare = async context => {
  await context.addCookies([{ name: 'cookiesAccepted', value: 'true', url: baseURL }])
  await context.routeWebSocket('**/*', socket => socket.close())
  await context.route('**/*', route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin === new URL(baseURL).origin && request.method() === 'GET') return route.continue()
    if (request.isNavigationRequest()) return route.fulfill({ contentType: 'text/html', body: '<p>External project stub</p>' })
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    return route.abort()
  })
}
const record = async (page, name) => {
  const file = test.info().outputPath(name + '.aria.txt')
  writeFileSync(file, await page.locator('#projects').ariaSnapshot())
  await test.info().attach(name, { path: file, contentType: 'text/plain' })
}
const checkCards = async (page, locale, complete) => {
  const expected = complete ? catalog[locale] : featuredUrls.map(url => catalog[locale].find(item => item.url === url))
  const cards = page.locator('#projects article:visible')
  await expect(cards).toHaveCount(expected.length)
  for (const [index, project] of expected.entries()) {
    const card = cards.nth(index)
    const link = primary(card)
    await expect(card.getByRole('heading', { level: 3 })).toHaveText(project.title)
    await expect(link).toHaveText(labels[locale].open)
    await expect(link).toHaveAccessibleName(openName(locale, project))
    await expect(card.getByRole('link', { name: openName(locale, project), exact: true })).toHaveAttribute('href', project.url)
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  }
}
const activateStub = async (page, card, locale, project) => {
  const link = card.getByRole('link', { name: openName(locale, project), exact: true })
  await link.focus()
  await expect(link).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(link).toBeFocused()
  expect(await link.evaluate(element => element.matches(':focus-visible'))).toBe(true)
  const opened = page.waitForEvent('popup')
  await page.keyboard.press('Enter')
  const popup = await opened
  try {
    await expect(popup).toHaveURL(project.url)
    await expect(popup.locator('body')).toHaveText('External project stub')
  } finally { await popup.close() }
}

for (const width of [320, 1440]) {
  test(`nomes dos onze projetos e detalhes sem JavaScript em ${width}px`, async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, locale: 'en-US', viewport: { width, height: 900 }, serviceWorkers: 'block' })
    try {
      await prepare(context)
      const page = await context.newPage()
      await page.goto(baseURL + '/#projects')
      await record(page, 'native-before-assert')
      await checkCards(page, 'pt', true)
      for (const [index, project] of catalog.pt.entries()) {
        const summary = page.locator('#projects article').nth(index).locator('summary')
        await expect(summary).toHaveText(labels.pt.details)
        await expect(summary).toHaveAccessibleName(`${labels.pt.details}: ${project.title}`)
      }
      for (const index of [0, 10]) await activateStub(page, page.locator('#projects article').nth(index), 'pt', catalog.pt[index])
      const summary = page.locator('#project-energia-consumida summary')
      await summary.focus()
      await page.keyboard.press('Enter')
      await expect(page.locator('#project-energia-consumida details')).toHaveAttribute('open', '')
      await expect(summary).toBeFocused()
      await expect(summary).toHaveAccessibleName(`${labels.pt.details}: ${catalog.pt[2].title}`)
      await page.locator('#project-energia-consumida').screenshot({ path: test.info().outputPath('native-energy.png') })
      await page.keyboard.press('Space')
      await expect(page.locator('#project-energia-consumida details')).not.toHaveAttribute('open', '')
    } finally { await context.close() }
  })

  test(`nomes localizados na seleção, catálogo e filtro em ${width}px`, async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width, height: 900 }, serviceWorkers: 'block' })
    try {
      await prepare(context)
      const page = await context.newPage()
      await page.goto(baseURL + '/#projects')
      await record(page, 'enhanced-before-assert')
      await checkCards(page, 'pt', false)
      await page.getByRole('button', { name: labels.pt.more, exact: true }).click()
      let previous
      for (const locale of ['pt', 'en', 'pt']) {
        if (previous) {
          await page.getByRole('button', { name: locale === 'pt' ? 'Português' : 'English', exact: true }).click()
          const selected = catalog[locale][10]
          await expect(primary(page.locator('#project-cep'))).toHaveAccessibleName(openName(locale, selected))
          await expect(page.getByRole('link', { name: openName(previous, catalog[previous][10]), exact: true })).toHaveCount(0)
          await page.getByRole('button', { name: labels[locale].clear, exact: true }).click()
        }
        await checkCards(page, locale, true)
        await page.locator('#project-search').fill('CEP')
        const card = page.locator('#project-cep')
        await expect(page.locator('#projects article')).toHaveCount(1)
        await expect(primary(card)).toHaveText(labels[locale].open)
        await expect(primary(card)).toHaveAccessibleName(openName(locale, catalog[locale][10]))
        const toggle = card.locator('.project-details-toggle')
        if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click()
        const editorial = card.locator('.project-description a')
        await expect(editorial).toHaveAttribute('href', 'https://github.com/ovictoraurelio/my-postal-code')
        await expect(editorial).toHaveAccessibleName('https://github.com/ovictoraurelio/my-postal-code')
        await activateStub(page, card, locale, catalog[locale][10])
        await record(page, 'filtered-' + locale + (previous ? '-changed' : ''))
        await card.screenshot({ path: test.info().outputPath('filtered-' + locale + '.png') })
        previous = locale
      }
    } finally { await context.close() }
  })

  test(`nomes antes da montagem tardia e depois em inglês em ${width}px`, async ({ browser }) => {
    const context = await browser.newContext({ locale: 'en-US', viewport: { width, height: 900 }, serviceWorkers: 'block' })
    let release, requested
    const gate = new Promise(resolve => { release = resolve })
    const held = new Promise(resolve => { requested = resolve })
    try {
      await prepare(context)
      await context.route('**/assets/app.*.js', async route => { requested(); await gate; return route.continue() })
      const page = await context.newPage()
      await page.goto(baseURL, { waitUntil: 'commit' })
      await held
      await record(page, 'premount-before-assert')
      await checkCards(page, 'pt', false)
      for (let step = 0; step < 6; step += 1) await page.keyboard.press('Tab')
      const navigation = page.locator('header a[href="/#projects"]')
      await expect(navigation).toBeFocused()
      release()
      await expect(page.locator('header')).toHaveClass(/is-enhanced/)
      await expect(navigation).toBeFocused()
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')
      await checkCards(page, 'en', false)
      await expect(page.locator('#projects summary')).toHaveCount(0)
      await page.getByRole('button', { name: 'Português', exact: true }).click()
      await checkCards(page, 'pt', false)
      await record(page, 'premount-after-release')
    } finally { release(); await context.close() }
  })
}
