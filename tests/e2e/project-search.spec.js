const { expect, test } = require('@playwright/test')
const path = require('node:path')

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173'
const copy = {
  pt: {
    search: 'Buscar projetos', clear: 'Limpar busca',
    more: 'Ver todos os projetos', less: 'Mostrar seleção',
    one: '1 projeto encontrado.', zero: 'Nenhum projeto encontrado.',
    summary: 'Gregor', details: 'MATLAB', cep: 'Encontrar CEP'
  },
  en: {
    search: 'Search projects', clear: 'Clear search',
    more: 'View all projects', less: 'Show selection',
    one: '1 project found.', zero: 'No projects found.',
    summary: 'Gregor', details: 'MATLAB', cep: 'Find my CEP'
  }
}

test.beforeEach(async ({ context }) => {
  // Installed before the first page navigation, also covers link popups.
  await context.routeWebSocket('**/*', (socket) => socket.close())
  await context.route('**/*', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin === new URL(baseURL).origin && request.method() === 'GET')
      return route.continue()
    if (request.isNavigationRequest())
      return route.fulfill({ contentType: 'text/html', body: '<p>External project stub</p>' })
    if (url.hostname === 'fonts.googleapis.com')
      return route.fulfill({ contentType: 'text/css', body: '' })
    return route.abort()
  })
})

const visit = async (page, locale, route = '/#projects') => {
  await page.addInitScript((value) => {
    localStorage.setItem('preferredLocale', value)
    document.cookie = 'cookiesAccepted=true; path=/; SameSite=Lax'
    window.searchHistoryWrites = 0
    for (const method of ['pushState', 'replaceState']) {
      const original = history[method].bind(history)
      history[method] = (...args) => {
        window.searchHistoryWrites += 1
        return original(...args)
      }
    }
  }, locale)
  await page.goto(route)
  await expect(page.getByRole('button', {
    name: locale === 'pt' ? 'Português' : 'English', exact: true
  })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.project-card')).toHaveCount(3)
}

const historyState = (page) => page.evaluate(() => ({
  url: location.href, length: history.length, writes: window.searchHistoryWrites
}))

const selection = ['project-absens', 'project-nutricao-total', 'project-neural-network-js']
const catalog = [
  'project-absens', 'project-nutricao-total', 'project-energia-consumida',
  'project-indica-filme', 'project-mais-sangue', 'project-neural-network-js',
  'project-ouvido-absoluto', 'project-boutique-app', 'project-boletim-ifal',
  'project-apiobject', 'project-cep'
]

async function checkDestination(target) {
  const state = await target.evaluate(async el => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const rect = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
    const header = document.querySelector('header').getBoundingClientRect()
    const notice = document.querySelector('.cookie-consent-banner')?.getBoundingClientRect()
    const points = [[0.5, 0.5], [0.15, 0.5], [0.85, 0.5], [0.5, 0.2], [0.5, 0.8]]
    return {
      focused: document.activeElement === el && el.matches(':focus-visible'),
      outlined: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0,
      inView: rect.top - ring >= header.bottom && rect.bottom + ring <= innerHeight &&
        rect.left - ring >= 0 && rect.right + ring <= innerWidth,
      clear: !notice || rect.bottom + ring <= notice.top || rect.top - ring >= notice.bottom ||
        rect.right + ring <= notice.left || rect.left - ring >= notice.right,
      hits: points.every(([x, y]) => el.contains(document.elementFromPoint(
        rect.left + rect.width * x, rect.top + rect.height * y
      )))
    }
  })
  expect(state, target.toString()).toEqual({
    focused: true, outlined: true, inView: true, clear: true, hits: true
  })
}

for (const locale of ['pt', 'en']) {
  const labels = copy[locale]

  for (const [width, height] of [[320, 568], [390, 844], [1366, 900]]) {
    for (const open of [true, false]) {
      test(`expansão por teclado (${locale}, ${width}px, aviso ${open ? 'aberto' : 'dispensado'})`, async ({ page }) => {
        await page.setViewportSize({ width, height })
        await page.addInitScript(value => localStorage.setItem('preferredLocale', value), locale)
        if (!open) {
          await page.goto('/')
          await page.locator('.cookie-close').click()
        }
        await page.goto('/home#projects')
        const url = page.url()
        const key = value => page.keyboard.press(value)
        const notice = page.locator('.cookie-consent-banner')
        const more = page.getByRole('button', { name: labels.more, exact: true })
        const less = page.getByRole('button', { name: labels.less, exact: true })
        const energy = page.locator('#project-energia-consumida')
        const firstLink = energy.locator('.project-actions a')
        const ids = () => page.locator('#project-results article').evaluateAll(cards => cards.map(card => card.id))
        const check = async (target, expanded) => {
          await checkDestination(target)
          await expect(expanded ? less : more).toHaveAttribute('aria-expanded', String(expanded))
          expect(page.url()).toBe(url)
          await expect(notice).toHaveCount(open ? 1 : 0)
        }

        await expect(page.getByRole('searchbox', { name: labels.search })).toBeVisible()
        await expect(notice).toHaveCount(open ? 1 : 0)
        expect(await ids()).toEqual(selection)
        await key('Tab')
        await expect(page.getByRole('searchbox')).toBeFocused()
        for (const id of selection) {
          await key('Tab')
          await expect(page.locator('#' + id + ' .project-actions a')).toBeFocused()
          await key('Tab')
          await expect(page.locator('#' + id + ' .project-details-toggle')).toBeFocused()
        }
        await key('Tab')
        await expect(more).toBeFocused()
        await expect(more).toHaveAttribute('aria-expanded', 'false')
        await key(open ? 'Enter' : 'Space')
        await check(firstLink, true)
        expect(await ids()).toEqual(catalog)
        for (const id of catalog.slice(2)) {
          const card = page.locator('#' + id)
          await expect(card.locator('.project-actions a')).toBeFocused()
          await key('Tab')
          await expect(card.locator('.project-details-toggle')).toBeFocused()
          if (!selection.includes(id)) {
            await key('Enter')
            await expect(card.locator('.project-description')).toBeVisible()
            await key('Space')
            await expect(card.locator('.project-description')).toBeHidden()
          }
          await key('Tab')
        }
        await expect(less).toBeFocused()
        await key('Space')
        await check(more, false)
        expect(await ids()).toEqual(selection)
        await key('Tab')
        await expect(page.locator('.tools-details summary')).toBeFocused()
        await key('Shift+Tab')
        await expect(more).toBeFocused()
        await key('Enter')
        await check(firstLink, true)
        expect(await ids()).toEqual(catalog)
        await key('Tab')
        await check(energy.locator('.project-details-toggle'), true)
        await key('Shift+Tab')
        await check(firstLink, true)
      })
    }
  }

  test(`busca título, resumo e detalhes de todo o acervo (${locale})`, async ({ page }) => {
    await visit(page, locale, '/home?ref=project-search#projects')
    const before = await historyState(page)
    const search = page.getByRole('searchbox', { name: labels.search, exact: true })
    const cards = page.locator('.project-card')
    await expect(cards.filter({ hasText: 'Energia Consumida' })).toHaveCount(0)
    for (const query of ['  ENERGIA   CONSUMIDA  ', labels.summary, labels.details]) {
      await search.fill(query)
      await expect(cards).toHaveCount(1)
      await expect(cards.locator('h3')).toHaveText('Energia Consumida')
      await expect(page.getByRole('status')).toHaveText(labels.one)
      await expect(search).toBeFocused()
    }
    await cards.locator('.project-details-toggle').click()
    await expect(cards.locator('.project-description')).toBeVisible()
    await expect(cards.locator('.project-description')).toContainText('MATLAB')
    await expect(cards.locator('.project-details-toggle')).toHaveAttribute('aria-controls', 'project-energia-consumida-details')
    await search.fill('  nUtRiCaO   tOtAl  ')
    await expect(cards.locator('h3')).toHaveText('Nutrição Total')
    await search.fill('Cordova')
    await expect(cards.locator('h3')).toHaveText('Ouvido Absoluto')
    await search.fill('javascript')
    await expect(cards).toHaveCount(3)
    await expect(page.getByRole('status')).toHaveText(
      locale === 'pt' ? '3 projetos encontrados.' : '3 projects found.'
    )
    await search.fill('strong')
    await expect(cards).toHaveCount(0)
    await search.fill('<img src=x onerror="window.searchInjected=true">')
    await expect(page.getByRole('status')).toHaveText(labels.zero)
    await expect(page.locator('.project-search-empty')).toBeVisible()
    expect(await page.evaluate(() => window.searchInjected)).toBeUndefined()
    await page.getByRole('button', { name: labels.clear, exact: true }).click()
    await expect(cards).toHaveCount(3)
    await expect(search).toHaveValue('')
    await expect(search).toBeFocused()
    await expect(page.getByRole('button', { name: labels.more })).toBeVisible()
    await search.fill('   ')
    await expect(cards).toHaveCount(3)
    const after = await historyState(page)
    expect({ ...after, writes: before.writes }).toEqual(before)
    expect(after.writes).toBeGreaterThan(before.writes)
  })

  test(`restaura acervo, ordem e detalhes ao limpar e trocar idioma (${locale})`, async ({ page }) => {
    await visit(page, locale)
    const before = await historyState(page)
    const search = page.getByRole('searchbox')
    const cards = page.locator('.project-card')
    await page.getByRole('button', { name: labels.more }).click()
    await expect(cards).toHaveCount(11)
    const authoredOrder = await cards.locator('h3').allTextContents()
    const energia = cards.filter({ has: page.getByRole('heading', { name: 'Energia Consumida', exact: true }) })
    await energia.locator('.project-details-toggle').click()
    await search.fill('MATLAB')
    await expect(page.getByRole('button', { name: labels.less })).toHaveCount(0)
    await expect(page.locator('#project-energia-consumida-details')).toBeVisible()
    const other = locale === 'pt' ? 'en' : 'pt'
    await page.getByRole('button', { name: other === 'pt' ? 'Português' : 'English', exact: true }).click()
    await expect(search).toHaveAccessibleName(copy[other].search)
    await expect(search).toHaveValue('MATLAB')
    await expect(page.getByRole('status')).toHaveText(copy[other].one)
    await expect(page.locator('#project-energia-consumida-details')).toBeVisible()
    await expect(page.locator('#project-energia-consumida-details')).toContainText(other === 'pt' ? 'consumo mensal' : 'monthly energy')
    await search.fill('CEP')
    await expect(cards.locator('h3')).toHaveText(copy[other].cep)
    await cards.locator('.project-details-toggle').click()
    const detailLink = cards.locator('.project-description a')
    await expect(detailLink).toHaveAttribute('href', 'https://github.com/ovictoraurelio/my-postal-code')
    const projectLink = cards.locator('.project-actions a')
    await expect(projectLink).toHaveAttribute('href', 'http://victoraurelio.com/cep')
    await expect(projectLink).toHaveAttribute('rel', 'noopener noreferrer')
    const popupEvent = page.waitForEvent('popup')
    await projectLink.click()
    const popup = await popupEvent
    await expect(popup).toHaveURL('http://victoraurelio.com/cep')
    await expect(popup.locator('body')).toHaveText('External project stub')
    await popup.close()
    await search.fill('MATLAB')
    await expect(page.locator('#project-energia-consumida-details')).toBeVisible()
    await page.getByRole('button', { name: copy[other].clear, exact: true }).click()
    await expect(cards).toHaveCount(11)
    await page.getByRole('button', { name: locale === 'pt' ? 'Português' : 'English', exact: true }).click()
    await expect(cards.locator('h3')).toHaveText(authoredOrder)
    await expect(page.locator('#project-energia-consumida-details')).toBeVisible()
    await page.getByRole('button', { name: labels.less }).click()
    await expect(cards).toHaveCount(3)
    await expect(cards.locator('h3')).toHaveText([
      authoredOrder[0], authoredOrder[1], authoredOrder[5]
    ])
    const after = await historyState(page)
    expect({ ...after, writes: before.writes }).toEqual(before)
    expect(after.writes).toBeGreaterThan(before.writes)
  })

  for (const width of [320, 390, 1440]) {
    test(`teclado, toque e layout em ${width}px (${locale})`, async ({ browser }) => {
      const context = await browser.newContext({
        viewport: { width, height: 900 }, locale: 'pt-BR',
        hasTouch: width < 800, isMobile: width < 800, serviceWorkers: 'block'
      })
      // This separate touch context also needs isolation before navigation.
      await context.route('**/*', (route) => {
        const url = new URL(route.request().url())
        return url.origin === new URL(baseURL).origin
          ? route.continue()
          : route.fulfill({ contentType: url.hostname === 'fonts.googleapis.com' ? 'text/css' : 'text/plain', body: '' })
      })
      await context.routeWebSocket('**/*', (socket) => socket.close())
      const page = await context.newPage()
      try {
        await visit(page, locale)
        const search = page.getByRole('searchbox', { name: labels.search })
        await search.focus()
        await page.keyboard.type('Cordova')
        await expect(page.locator('.project-card h3')).toHaveText('Ouvido Absoluto')
        await expect(search).toBeFocused()
        const focus = await search.evaluate((element) => ({
          visible: element.matches(':focus-visible'),
          outline: getComputedStyle(element).outlineStyle,
          width: parseFloat(getComputedStyle(element).outlineWidth),
          label: element.labels[0].textContent
        }))
        expect(focus.visible).toBe(true)
        expect(focus.outline).toBe('solid')
        expect(focus.width).toBeGreaterThanOrEqual(2)
        expect(focus.label).toBe(labels.search)
        await page.keyboard.press('Tab')
        const clear = page.getByRole('button', { name: labels.clear })
        await expect(clear).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(search).toBeFocused()
        await expect(page.locator('.project-card')).toHaveCount(3)
        const more = page.getByRole('button', { name: labels.more })
        if (width < 800) await more.tap()
        else await more.click()
        await expect(page.locator('.project-card')).toHaveCount(11)
        await search.fill('  nUtRiCaO   tOtAl ')
        await expect(page.getByRole('status')).toHaveText(labels.one)
        const checkLayout = async () => {
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
          for (const control of [search, page.getByRole('button', { name: labels.clear })]) {
            const box = await control.boundingBox()
            expect(box.x).toBeGreaterThanOrEqual(0)
            expect(box.x + box.width).toBeLessThanOrEqual(width)
            expect(box.height).toBeGreaterThanOrEqual(44)
          }
        }
        const capture = async (state) => {
          // A viewport capture preserves the real position of the sticky header.
          await page.locator('.project-search').evaluate((element) => {
            const header = document.querySelector('.site-header').getBoundingClientRect()
            window.scrollTo(0, scrollY + element.getBoundingClientRect().top - header.height - 24)
          })
          const geometry = await search.evaluate((element) => {
            const rect = (node) => {
              const box = node.getBoundingClientRect()
              return { top: box.top, bottom: box.bottom, left: box.left, right: box.right }
            }
            return {
              field: rect(element), label: rect(element.labels[0]),
              header: rect(document.querySelector('.site-header')),
              viewport: { width: innerWidth, height: innerHeight }
            }
          })
          for (const box of [geometry.field, geometry.label]) {
            expect(box.top).toBeGreaterThanOrEqual(geometry.header.bottom)
            expect(box.bottom).toBeLessThanOrEqual(geometry.viewport.height)
            expect(box.left).toBeGreaterThanOrEqual(0)
            expect(box.right).toBeLessThanOrEqual(geometry.viewport.width)
          }
          if (!process.env.PROJECT_SEARCH_SCREENSHOTS) return
          await page.screenshot({
            path: path.join(process.env.PROJECT_SEARCH_SCREENSHOTS, `${locale}-${width}-${state}.png`)
          })
        }
        await checkLayout()
        await capture('search')
        await search.fill('sem-resultados-xyz')
        await expect(page.getByRole('status')).toHaveText(labels.zero)
        await expect(search).toBeFocused()
        await checkLayout()
        await capture('empty')
        if (width < 800) await page.getByRole('button', { name: labels.clear }).tap()
        else await page.getByRole('button', { name: labels.clear }).click()
        await expect(search).toBeFocused()
        await expect(page.locator('.project-card')).toHaveCount(11)
      } finally {
        await context.close()
      }
    })
  }
}
