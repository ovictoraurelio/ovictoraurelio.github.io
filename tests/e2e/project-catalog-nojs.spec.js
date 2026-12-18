const { expect, test } = require('@playwright/test')
const { readFileSync } = require('node:fs')
const { runInNewContext } = require('node:vm')
const path = require('node:path')

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173'
const source = readFileSync(
  path.resolve(__dirname, '../../src/locales/pt.js'),
  'utf8'
)
const sandbox = { module: { exports: {} }, ui: {} }
runInNewContext(
  source
    .replace("import ui from './ui-pt'", '')
    .replace('export default', 'module.exports ='),
  sandbox
)
const projects = sandbox.module.exports.projects.items.filter(
  (item) => item.title
)

for (const width of [320, 390, 1440]) {
  test(`catálogo integral e detalhes por teclado sem JavaScript em ${width}px`, async ({
    browser
  }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width, height: 900 },
      locale: 'en-US',
      serviceWorkers: 'block'
    })
    try {
      await context.routeWebSocket('**/*', (socket) => socket.close())
      await context.route('**/*', (route) => {
        const request = route.request()
        return new URL(request.url()).origin === new URL(baseURL).origin &&
          request.method() === 'GET'
          ? route.continue()
          : route.abort()
      })
      const page = await context.newPage()
      await page.goto(baseURL + '/#projects')
      await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
      const cards = page.locator('#projects article:visible')
      await expect(cards).toHaveCount(projects.length)
      await expect(
        page.locator('#projects input:visible, #projects button:visible')
      ).toHaveCount(0)
      await page.locator('header a[href="/#projects"]').focus()
      await page.keyboard.press('Enter')
      await page.keyboard.press('Tab')
      for (const [index, project] of projects.entries()) {
        const card = cards.nth(index)
        await expect(card.getByRole('heading', { level: 3 })).toHaveText(
          project.title
        )
        if (project.date)
          await expect(card.locator('time')).toHaveText(project.date)
        await expect(card).toContainText(project.subtitle)
        const link = card.getByRole('link', {
          name: 'Explorar projeto: ' + project.title,
          exact: true
        })
        await expect(link).toHaveText('Explorar projeto')
        await expect(link).toHaveAccessibleName('Explorar projeto: ' + project.title)
        await expect(link).toHaveAttribute('href', project.url)
        await expect(link).toBeFocused()
        await page.keyboard.press('Tab')
        const summary = card.locator('summary')
        await expect(summary).toHaveText('Detalhes do projeto')
        await expect(summary).toHaveAccessibleName('Detalhes do projeto: ' + project.title)
        await expect(summary).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(card.locator('details')).toHaveAttribute('open', '')
        const expected = await page.evaluate((html) => {
          const template = document.createElement('template')
          template.innerHTML = html
          return template.content.textContent.replace(/\s+/g, ' ').trim()
        }, project.content)
        await expect(card.locator('.project-description')).toHaveText(expected)
        await expect(card.locator('.project-description')).toBeVisible()
        const markupLinks = await card
          .locator('.project-description a')
          .evaluateAll((links) =>
            links.map((link) => link.getAttribute('href'))
          )
        const expectedLinks = await page.evaluate((html) => {
          const template = document.createElement('template')
          template.innerHTML = html
          return [...template.content.querySelectorAll('a')].map((link) =>
            link.getAttribute('href')
          )
        }, project.content)
        expect(markupLinks).toEqual(expectedLinks)
        expect(
          await summary.evaluate((element) => element.matches(':focus-visible'))
        ).toBe(true)
        await page.keyboard.press('Space')
        await expect(card.locator('details')).not.toHaveAttribute('open', '')
        await page.keyboard.press('Tab')
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth
        )
      ).toBe(true)
    } finally {
      await context.close()
    }
  })
}

for (const width of [320, 390, 1440]) {
  test(`preserva três destaques antes e depois de montar com JavaScript em ${width}px`, async ({
    browser
  }) => {
    const context = await browser.newContext({
      locale: 'pt-BR',
      viewport: { width, height: 900 },
      serviceWorkers: 'block'
    })
    let release
    let requested
    const gate = new Promise((resolve) => {
      release = resolve
    })
    const held = new Promise((resolve) => {
      requested = resolve
    })
    try {
      await context.addCookies([
        { name: 'cookiesAccepted', value: 'true', url: baseURL }
      ])
      await context.routeWebSocket('**/*', (socket) => socket.close())
      await context.route('**/*', async (route) => {
        const request = route.request()
        const url = new URL(request.url())
        if (
          url.origin !== new URL(baseURL).origin ||
          request.method() !== 'GET'
        )
          return route.abort()
        if (
          /^\/assets\/app\.[^/]+\.js$/.test(url.pathname) ||
          url.pathname === '/src/main.js'
        ) {
          requested()
          await gate
        }
        return route.continue()
      })
      const page = await context.newPage()
      await page.goto(baseURL, { waitUntil: 'commit' })
      await held
      const featuredUrls = [
        'https://absens.com.br',
        'http://septomobile.com.br/nutricaototal/',
        'https://github.com/ovictoraurelio/neuralnetworkjs'
      ]
      const featured = featuredUrls.map((url) =>
        projects.find((project) => project.url === url)
      )
      const initialCards = page.locator('#projects article:visible')
      await expect(initialCards).toHaveCount(3)
      for (const [index, project] of featured.entries()) {
        const card = initialCards.nth(index)
        await expect(card.getByRole('heading', { level: 3 })).toHaveText(
          project.title
        )
        await expect(card).toContainText(project.subtitle)
        await expect(
          card.getByRole('link', { name: 'Explorar projeto: ' + project.title, exact: true })
        ).toHaveAttribute('href', project.url)
        await expect(
          card.getByRole('link', { name: 'Explorar projeto: ' + project.title, exact: true })
        ).toBeVisible()
        await expect(card.getByRole('link', { name: 'Explorar projeto: ' + project.title, exact: true })).toHaveText('Explorar projeto')
      }
      await expect(page.locator('#projects summary:visible')).toHaveCount(0)
      const navigation = page.locator('header a[href="/#projects"]')
      for (let step = 0; step < 6; step += 1) await page.keyboard.press('Tab')
      await expect(navigation).toBeFocused()
      release()
      await expect(page.locator('header')).toHaveClass(/is-enhanced/)
      await expect(navigation).toBeFocused()
      await expect(page.locator('#projects article')).toHaveCount(3)
      await expect(page.locator('#projects summary')).toHaveCount(0)
      await expect(page.locator('#project-search')).toBeVisible()
      if (width < 768) {
        await page.keyboard.press('Escape')
        await expect(page.locator('.menu-toggle')).toBeFocused()
      } else {
        await page.keyboard.press('Tab')
        await expect(
          page.getByRole('button', { name: 'Português', exact: true })
        ).toBeFocused()
      }
    } finally {
      release()
      await context.close()
    }
  })
}
