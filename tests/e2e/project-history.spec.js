const { test, expect } = require('@playwright/test')

const project = '#project-energia-consumida'

test.beforeEach(async ({ context, baseURL }) => {
  await context.routeWebSocket('**/*', socket => socket.close())
  await context.route('**/*', route => {
    const request = route.request()
    return new URL(request.url()).origin === new URL(baseURL).origin &&
      request.method() === 'GET' ? route.continue() : route.abort()
  })
})

const visit = async (page, path) => {
  await page.goto(path)
  await page.locator('.cookie-close').click()
}

const activate = async (page, selector, touch) => {
  const control = page.locator(selector)
  if (touch) return control.tap()
  await control.evaluate(element => element.focus({ preventScroll: true }))
  await page.keyboard.press('Enter')
}

const contact = async (page, touch = false) => {
  if (touch) await activate(page, '.menu-toggle', touch)
  await activate(page, touch ? '.mobile-contact' : '.header-contact', touch)
  await expect(page).toHaveURL(/\/contact$/)
}

const position = locator => locator.evaluate(async element => {
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  return element.getBoundingClientRect().top
})

for (const locale of ['pt-BR', 'en-US']) {
  for (const [width, height] of [[320, 568], [390, 844], [1366, 900]]) {
    const touch = width < 600
    test.describe(`${locale} ${width}px`, () => {
      test.use({ locale, viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' })
      test('voltar retoma o trecho e o teclado no projeto aberto', async ({ page }) => {
        await visit(page, '/')
        await expect(page.locator('.site-header')).toHaveClass(/is-enhanced/)
        if (touch) await activate(page, '.menu-toggle', touch)
        await activate(page, '.main-nav [href="/#projects"]', touch)
        await activate(page, '.projects-more button', touch)
        const toggle = project + ' .project-details-toggle'
        await activate(page, toggle, touch)
        const details = page.locator(project + '-details')
        await expect(details).toContainText('MATLAB')
        await details.evaluate(el => scrollBy(0, el.getBoundingClientRect().top - innerHeight * 0.38))
        const top = await position(details)
        expect(Math.abs(top - height * 0.38)).toBeLessThan(1)
        const url = page.url()
        await contact(page, touch)
        await page.goBack()
        await expect(page).toHaveURL(url)
        await expect(page.locator('.project-card')).toHaveCount(11, { timeout: 2000 })
        await expect(page.locator(toggle)).toHaveAttribute('aria-expanded', 'true')
        await expect(details).toBeVisible()
        expect(Math.abs(await position(details) - top)).toBeLessThan(2)
        await expect(page.locator(toggle)).toBeFocused()
        await page.keyboard.press('Tab')
        await expect(page.locator(project + ' .project-copy')).toBeFocused()
        await page.goForward()
        await expect(page).toHaveURL(/\/contact$/)
        await page.goBack()
        await expect(details).toBeVisible()
        await activate(page, toggle, touch)
        await contact(page, touch)
        await page.goBack()
        await expect(page.locator(toggle)).toHaveAttribute('aria-expanded', 'false')
        await activate(page, '.projects-more button', touch)
        await contact(page, touch)
        await page.goBack()
        await expect(page.locator('.project-card')).toHaveCount(3)
      })
    })
  }
}

test('entradas com a mesma URL mantêm escolhas independentes', async ({ page }) => {
  await visit(page, '/')
  await page.locator('#project-absens .project-details-toggle').click()
  await contact(page)
  await page.locator('header .brand').click()
  const first = page.locator('#project-absens-details')
  await expect(first).toBeHidden()
  await page.locator('.projects-more button').click()
  await page.locator(project + ' .project-details-toggle').click()
  await page.goBack()
  await page.goBack()
  await expect(first).toBeVisible({ timeout: 2000 })
  await expect(page.locator('.project-card')).toHaveCount(3)
  await page.goForward()
  await page.goForward()
  await expect(first).toBeHidden()
  await expect(page.locator(project + '-details')).toBeVisible()
})

test('preserva busca e respeita fechamento posterior de um link direto', async ({ page }) => {
  await visit(page, '/#projects')
  await page.getByRole('searchbox').fill('MATLAB')
  const toggle = page.locator(project + ' .project-details-toggle')
  await toggle.click()
  const url = page.url()
  await contact(page)
  await page.goBack()
  await expect(page).toHaveURL(url)
  await expect(page.getByRole('searchbox')).toHaveValue('MATLAB')
  await expect(toggle).toHaveAttribute('aria-expanded', 'true', { timeout: 2000 })
  await page.goto('/home' + project)
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await toggle.click()
  await contact(page)
  await page.goBack()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await page.reload()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
})

test('retoma o meio da descrição com foco visível e Tab no mesmo projeto', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await visit(page, '/#projects')
  await page.locator('.projects-more button').click()
  const toggle = page.locator(project + ' .project-details-toggle')
  await toggle.click()
  const details = page.locator(project + '-details')
  await details.evaluate(el => scrollBy(0, el.getBoundingClientRect().top - innerHeight * 0.38 + 250))
  const paragraph = details.locator('p').nth(1)
  const before = await position(paragraph)
  await page.locator('.menu-toggle').click()
  await page.locator('.mobile-contact').click()
  await expect(page).toHaveURL(/\/contact$/)
  await page.goBack()
  expect(Math.abs(await position(paragraph) - before)).toBeLessThan(2)
  const visibleFocus = await page.evaluate(() => {
    const rect = document.activeElement.getBoundingClientRect()
    const header = document.querySelector('.site-header').getBoundingClientRect()
    return Math.min(rect.bottom, innerHeight) - Math.max(rect.top, header.bottom)
  })
  expect(visibleFocus).toBeGreaterThan(0)
  await expect(details).toBeFocused()
  await expect(details).toHaveCSS('outline-style', 'solid')
  await page.keyboard.press('Tab')
  await expect(page.locator(project + ' .project-copy')).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(toggle).toBeFocused()
  expect(await position(toggle)).toBeGreaterThan(69)
  await page.getByRole('searchbox').click()
  await position(details)
  await expect(page.getByRole('searchbox')).toBeFocused()
})

test('voltar do salto nativo respeita o fechamento do link direto', async ({ page }) => {
  await visit(page, '/home' + project)
  const toggle = page.locator(project + ' .project-details-toggle')
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await toggle.click()
  const skip = page.locator('.skip-link')
  for (let i = 0; i < 60; i++) {
    if (await skip.evaluate(el => el === document.activeElement)) break
    await page.keyboard.press('Shift+Tab')
  }
  await expect(skip).toBeFocused()
  const before = await page.evaluate(() => scrollY)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/home#main-content$/)
  await page.goBack()
  await expect(page).toHaveURL(/\/home#project-energia-consumida$/)
  await position(toggle)
  await expect(toggle).toHaveAttribute('aria-expanded', 'false', { timeout: 1500 })
  await expect(skip).toBeFocused()
  await expect(skip).toBeInViewport()
  expect(await page.evaluate(() => scrollY)).toBe(before)
  await page.reload()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
})

test.describe('aviso aberto em inglês', () => {
  test.use({ locale: 'en-US', viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true })
  const checkControls = async page => {
    await page.goto('/#projects')
    const tap = async locator => {
      await locator.evaluate(el => scrollBy(0, el.getBoundingClientRect().top - 135))
      await locator.tap()
    }
    const toggle = page.locator(project + ' .project-details-toggle')
    await tap(page.locator('.projects-more button'))
    await tap(toggle)
    const details = page.locator(project + '-details')
    await details.evaluate(el => scrollBy(0, el.getBoundingClientRect().top + 34))
    const before = await position(details)
    await contact(page, true)
    await page.goBack()
    expect(Math.abs(await position(details) - before)).toBeLessThan(2)
    await page.keyboard.press('Tab')
    const copy = page.locator(project + ' .project-copy')
    await expect(copy).toBeFocused()
    const banner = page.locator('.cookie-consent-banner')
    await expect(banner).toBeVisible()
    expect(await copy.evaluate(el => el.getBoundingClientRect().bottom)).toBeLessThan(await position(banner))
    await page.keyboard.press('Shift+Tab')
    await expect(toggle).toBeFocused()
    expect(await position(toggle)).toBeGreaterThan(69)
  }

  test('Tab e Shift+Tab mantêm os controles fora das sobreposições', async ({ page }) => {
    await checkControls(page)
  })

  test('revela os botões mesmo sem suporte a :focus-visible', async ({ page }) => {
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => {
      if (message.type() === 'error' && message.text().includes('SyntaxError'))
        errors.push(message.text())
    })
    await page.addInitScript(() => {
      const matches = Element.prototype.matches
      window.rejectedSelectors = 0
      Element.prototype.matches = function (selector) {
        if (this.closest('#project-energia-consumida') &&
          [':focus-visible', 'button:focus-visible'].includes(selector)) {
          window.rejectedSelectors++
          throw new DOMException('Unsupported selector', 'SyntaxError')
        }
        return matches.call(this, selector)
      }
    })
    await checkControls(page)
    expect(await page.evaluate(() => window.rejectedSelectors)).toBeGreaterThanOrEqual(2)
    expect(errors).toEqual([])
  })
})

test.describe('salto nativo sem Navigation API', () => {
  test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true })
  for (const action of ['novo salto', 'avançar']) {
    test(action + ' após reabrir o projeto', async ({ page }) => {
      await page.addInitScript(() => Object.defineProperty(window, 'navigation', { value: undefined }))
      await visit(page, '/home' + project)
      const toggle = page.locator(project + ' .project-details-toggle')
      const activateWithKeys = async (locator, key) => {
        for (let i = 0; i < 60; i++) {
          if (await locator.evaluate(el => el === document.activeElement)) break
          await page.keyboard.press(key)
        }
        await expect(locator).toBeFocused()
        await page.keyboard.press('Enter')
      }
      const skip = () => activateWithKeys(page.locator('.skip-link'), 'Shift+Tab')
      await activateWithKeys(toggle, 'Tab')
      await expect(toggle).toHaveAttribute('aria-expanded', 'false')
      await skip()
      await expect(page).toHaveURL(/\/home#main-content$/)
      const length = await page.evaluate(() => history.length)
      await page.goBack()
      await expect(toggle).toHaveAttribute('aria-expanded', 'false')
      await activateWithKeys(toggle, 'Tab')
      await expect(toggle).toHaveAttribute('aria-expanded', 'true')
      if (action === 'novo salto') await skip()
      else await page.goForward()
      await expect(page).toHaveURL(/\/home#main-content$/)
      await position(toggle)
      await expect(toggle).toHaveAttribute('aria-expanded', String(action === 'novo salto'), { timeout: 1500 })
      expect(await page.evaluate(() => history.length)).toBe(length)
      await page.goBack()
      await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    })
  }
})

for (const [locale, width, height] of [['pt-BR', 1280, 900], ['en-US', 320, 568]]) {
  const touch = width === 320
  test.describe(`retorno à busca em ${locale}, ${width}px`, () => {
    test.use({ locale, viewport: { width, height }, hasTouch: touch, isMobile: touch })

    for (const term of ['', 'MAT']) {
      test(`continua a edição após Contato com busca ${term || 'vazia'}`, async ({ page }) => {
        await page.goto('/#history')
        await expect(page.locator('.site-header')).toHaveClass(/is-enhanced/)
        const search = page.getByRole('searchbox')
        await search.evaluate(el => el.scrollIntoView({ block: 'center' }))
        if (touch) await search.tap()
        else await search.click()
        await page.keyboard.type(term)
        const url = page.url()
        const top = await position(search)
        const results = await page.locator('.project-card h3').allTextContents()
        if (touch) await page.locator('.menu-toggle').tap()
        if (touch) await page.locator('.mobile-contact').tap()
        else await page.locator('.header-contact').click()
        await expect(page).toHaveURL(/\/contact$/)
        await page.goBack()
        await expect(page).toHaveURL(url)
        expect(Math.abs(await position(search) - top)).toBeLessThan(2)
        await expect(search).toHaveValue(term)
        await expect(page.locator('.project-card h3')).toHaveText(results)
        if (touch) {
          await expect(search).not.toBeFocused()
          await page.keyboard.press('Tab')
          expect(await search.evaluate(el => document.activeElement === el)).toBe(true)
          await page.keyboard.press('ArrowRight')
        }
        await page.keyboard.type(term ? 'LAB' : 'MATLAB')
        expect(await search.inputValue()).toBe('MATLAB')
        await expect(search).toBeFocused()
        await expect(page.locator('.project-card h3')).toHaveText('Energia Consumida')
        expect(new URL(page.url()).hash).toBe('#history')
        await page.keyboard.press('Tab')
        const name = locale === 'en-US' ? 'Clear search' : 'Limpar busca'
        await expect(page.getByRole('button', { name, exact: true })).toBeFocused()
      })
    }
  })
}

test('a última ação da busca prevalece sobre o campo ao voltar', async ({ page }) => {
  await page.goto('/#history')
  const search = page.getByRole('searchbox')
  await search.evaluate(el => el.scrollIntoView({ block: 'center' }))
  await search.click()
  await page.keyboard.type('MAT')
  await page.keyboard.press('Tab')
  const clear = page.getByRole('button', { name: 'Limpar busca', exact: true })
  await expect(clear).toBeFocused()
  await page.locator('.header-contact').click()
  await expect(page).toHaveURL(/\/contact$/)
  await page.goBack()
  await position(search)
  await expect(clear).toBeFocused({ timeout: 1500 })
  await page.keyboard.press('Shift+Tab')
  await expect(search).toBeFocused()
})

test('a busca continua visível quando muda a altura antes de Projetos', async ({ page }) => {
  await page.goto('/#history')
  await page.locator('.timeline button').click()
  const search = page.getByRole('searchbox')
  await search.evaluate(el => el.scrollIntoView({ block: 'center' }))
  await search.click()
  await page.keyboard.type('MAT')
  await page.locator('.header-contact').click()
  await expect(page).toHaveURL(/\/contact$/)
  await page.goBack()
  await position(search)
  await expect(search).toBeFocused({ timeout: 1500 })
  expect(await search.evaluate(el => {
    const r = el.getBoundingClientRect()
    return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el
  })).toBe(true)
  await page.keyboard.type('LAB')
  await expect(search).toHaveValue('MATLAB')
})

for (const [locale, action, expected, language] of [
  ['pt-BR', 'Limpar busca', 'Clear search', 'English'],
  ['en-US', 'Copy search link', 'Copiar link da busca', 'Português'],
  ['en-US', 'Clear search', 'Limpar busca', 'Português'],
  ['pt-BR', 'Copiar link da busca', 'Copy search link', 'English'],
  ['en-US', 'Clear search', 'Clear search', null]
]) {
  test.describe(`ação da busca em ${locale}: ${action} → ${expected}`, () => {
    test.use({ locale, viewport: { width: 1280, height: 900 } })
    test('Enter executa apenas a ação escolhida antes de Contato', async ({ page }) => {
      await page.addInitScript(() => {
        window.writes = 0
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: async () => { window.writes++ } }
        })
      })
      await page.goto('/#history')
      await expect(page.locator('.site-header')).toHaveClass(/is-enhanced/)
      const search = page.getByRole('searchbox')
      const button = name => page.getByRole('button', { name, exact: true })
      await search.evaluate(el => el.scrollIntoView({ block: 'center' }))
      await search.click()
      await page.keyboard.type('tarifação')
      await page.keyboard.press('Tab')
      if (action === 'Clear search' || action === 'Copiar link da busca')
        await page.keyboard.press('Tab')
      await expect(button(action)).toBeFocused()
      const url = page.url()
      await page.locator('.header-contact').click()
      await expect(page).toHaveURL(/\/contact$/)
      if (language) await button(language).click()
      await page.goBack()
      await expect(page).toHaveURL(url)
      await expect(search).toHaveValue('tarifação')
      await expect(page.locator('.project-card')).toHaveCount(language === 'Português' ? 1 : 0)
      await expect(button(expected)).toBeFocused({ timeout: 1500 })
      expect(await page.evaluate(() => window.writes)).toBe(0)
      await page.keyboard.press('Enter')
      const copy = expected === 'Copy search link' || expected === 'Copiar link da busca'
      await expect(search).toHaveValue(copy ? 'tarifação' : '')
      expect(await page.evaluate(() => window.writes)).toBe(copy ? 1 : 0)
      if (!copy) await expect(search).toBeFocused()
    })
  })
}
