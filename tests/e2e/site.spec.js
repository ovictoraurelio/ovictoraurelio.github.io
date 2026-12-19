const { expect, test } = require('@playwright/test')

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173'
const MOBILE_USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1'
const DESKTOP_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

const blockExternalServices = async (context) => {
  await context.routeWebSocket('**/*', (socket) => socket.close())
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.hostname === 'fonts.googleapis.com')
      return route.fulfill({ contentType: 'text/css', body: '' })
    return url.origin === new URL(BASE_URL).origin
      ? route.continue()
      : route.abort()
  })
}

const enableConsentByDefault = async (page) => {
  await page.addInitScript(() => {
    document.cookie =
      'cookiesAccepted=true; path=/; max-age=31536000; SameSite=Lax'
  })
}

const collectErrors = (page) => {
  const logs = []
  page.on('console', (message) => {
    if (message.type() === 'error') {
      logs.push(message.text())
    }
  })
  page.on('pageerror', (error) => {
    logs.push(error.message)
  })

  return logs
}

const getFocusIndicator = (locator) =>
  locator.evaluate((element) => {
    const style = getComputedStyle(element)
    let background = 'rgb(255, 255, 255)'
    for (
      let parent = element.parentElement;
      parent;
      parent = parent.parentElement
    ) {
      const color = getComputedStyle(parent).backgroundColor
      if (color !== 'rgba(0, 0, 0, 0)') {
        background = color
        break
      }
    }
    const luminance = (color) => {
      const channels = color
        .match(/[\d.]+/g)
        .slice(0, 3)
        .map(Number)
        .map((channel) => channel / 255)
        .map((channel) =>
          channel <= 0.04045
            ? channel / 12.92
            : ((channel + 0.055) / 1.055) ** 2.4
        )
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
    }
    const values = [luminance(style.outlineColor), luminance(background)]
    return {
      visible: element.matches(':focus-visible'),
      style: style.outlineStyle,
      width: parseFloat(style.outlineWidth),
      contrast: (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05)
    }
  })

const fillContactForm = async (page, data) => {
  await page.getByRole('textbox', { name: /Nome|Name/i }).fill(data.name)
  await page.getByRole('textbox', { name: /Telefone|Phone/i }).fill(data.phone)
  await page.getByRole('textbox', { name: /Email|E-mail/i }).fill(data.email)
  await page
    .getByRole('textbox', { name: /Mensagem|Message/i })
    .fill(data.message)
}

const tabTo = async (page, selector) => {
  for (let count = 0; count < 40; count += 1) {
    if (await page.evaluate((value) => document.activeElement.matches(value), selector)) return
    await page.keyboard.press('Tab')
  }
  throw new Error(`Keyboard did not reach ${selector}`)
}

const settledContactFocus = async (page) => {
  await page.evaluate(() => new Promise((resolve, reject) => {
    const start = performance.now()
    let previous = ''
    let stable = 0
    const frame = () => {
      const field = document.activeElement.getBoundingClientRect()
      const current = JSON.stringify([scrollX, scrollY, field.x, field.y, field.width, field.height])
      stable = current === previous ? stable + 1 : 0
      previous = current
      if (stable >= 12 && performance.now() - start >= 500) return resolve()
      if (performance.now() - start > 5000) return reject(new Error('Contact focus scroll did not settle'))
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }))
  return page.evaluate(() => {
    const field = document.activeElement
    const label = field.labels[0]
    const rect = (element) => {
      const r = element.getBoundingClientRect()
      return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
    }
    const r = rect(field)
    const l = rect(label)
    const style = getComputedStyle(field)
    const outset = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
    const indicator = { x: r.x - outset, y: r.y - outset, right: r.right + outset, bottom: r.bottom + outset }
    const hit = (element, box) => document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === element
    let clipped = false
    for (let parent = field.parentElement; parent; parent = parent.parentElement) {
      const css = getComputedStyle(parent)
      const box = rect(parent)
      if (/(hidden|clip|auto|scroll)/.test(css.overflowX) && (indicator.x < box.x || indicator.right > box.right)) clipped = true
      if (/(hidden|clip|auto|scroll)/.test(css.overflowY) && (indicator.y < box.y || indicator.bottom > box.bottom)) clipped = true
    }
    return {
      id: field.id, field: r, label: l, indicator,
      headerBottom: document.querySelector('.site-header').getBoundingClientRect().bottom,
      viewport: { width: innerWidth, height: innerHeight },
      fieldHit: hit(field, r), labelHit: hit(label, l), clipped,
      focusVisible: field.matches(':focus-visible'), outlineStyle: style.outlineStyle,
      outlineWidth: parseFloat(style.outlineWidth),
      overflow: document.documentElement.scrollWidth > innerWidth
    }
  })
}

const expectContactFocusVisible = (geometry) => {
  expect(geometry.focusVisible).toBe(true)
  expect(geometry.outlineStyle).toBe('solid')
  expect(geometry.outlineWidth).toBeGreaterThan(0)
  for (const box of [geometry.field, geometry.label, geometry.indicator]) {
    expect(box.y).toBeGreaterThanOrEqual(geometry.headerBottom)
    expect(box.bottom).toBeLessThanOrEqual(geometry.viewport.height)
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.right).toBeLessThanOrEqual(geometry.viewport.width)
  }
  expect(geometry.fieldHit).toBe(true)
  expect(geometry.labelHit).toBe(true)
  expect(geometry.clipped).toBe(false)
  expect(geometry.overflow).toBe(false)
}

const createDesktopPage = async (page) => {
  const browser = page.context().browser()
  const desktopContext = await browser.newContext({
    locale: 'pt-BR',
    userAgent: DESKTOP_USER_AGENT,
    viewport: { width: 1280, height: 900 }
  })
  await blockExternalServices(desktopContext)
  const desktopPage = await desktopContext.newPage()
  await desktopPage.addInitScript(() => {
    document.cookie =
      'cookiesAccepted=true; path=/; max-age=31536000; SameSite=Lax'
  })

  return { context: desktopContext, page: desktopPage }
}

const createMobilePage = async (page) => {
  const browser = page.context().browser()
  const mobileContext = await browser.newContext({
    locale: 'pt-BR',
    userAgent: MOBILE_USER_AGENT,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2
  })
  await blockExternalServices(mobileContext)
  const mobilePage = await mobileContext.newPage()
  await mobilePage.addInitScript(() => {
    document.cookie =
      'cookiesAccepted=true; path=/; max-age=31536000; SameSite=Lax'
  })

  return { context: mobileContext, page: mobilePage }
}

const mockRoam = async (page) => {
  await page.route('**/ro.am/lobbylinks/embed.js', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: `window.Roam = { initLobbyEmbed: ({parentElement, url, onSizeChange}) => {
      const content = document.createElement('p');
      content.textContent = 'Horários disponíveis';
      content.dataset.bookingUrl = url;
      parentElement.appendChild(content);
      onSizeChange(1200, 360);
    }};`
    })
  )
}

test.describe('victoraurelio.com', () => {
  test.beforeEach(async ({ context }) => {
    await blockExternalServices(context)
  })

  for (const [initialLocale, policy] of ['pt', 'en'].flatMap((locale) =>
    ['privacy', 'terms'].map((page) => [locale, page])
  )) {
    test(`localiza os títulos das páginas por rota e idioma (${initialLocale}, ${policy})`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.context().routeWebSocket('**/*', (socket) => socket.close())
      await page.route('**/*', (route) => {
        const request = route.request()
        const url = new URL(request.url())
        return request.method() === 'GET' && url.origin === new URL(BASE_URL).origin
          ? route.continue()
          : route.abort()
      })
      const chooseLanguage = async (locale) => {
        await page.getByRole('button', {
          name: locale === 'pt' ? 'Português' : 'English', exact: true
        }).click()
      }
      const policyLabels = {
        pt: { privacy: 'Política de Privacidade', terms: 'Termos de Serviço' },
        en: { privacy: 'Privacy Policy', terms: 'Terms of Service' }
      }
      const checkTitles = async (step, locale, contact, calendar = false, policyPage = null) => {
        const title = contact
          ? `${locale === 'pt' ? 'Contato' : 'Contact'} | Victor Aurélio`
          : calendar
          ? `${locale === 'pt' ? 'Agenda' : 'Calendar'} | Victor Aurélio`
          : policyPage
          ? `${policyLabels[locale][policyPage]} | Victor Aurélio`
          : `Victor Aurélio | Chief of AI ${locale === 'pt' ? 'no' : 'at'} Extreme Group`
        await expect(page.locator('html')).toHaveAttribute('lang', locale === 'pt' ? 'pt-BR' : 'en')
        try {
          await expect(page).toHaveTitle(title)
          await expect(page.locator('head title')).toHaveCount(1)
          for (const key of ['og:title', 'twitter:title']) {
            const meta = page.locator(`head meta[property="${key}"], head meta[name="${key}"]`)
            await expect(meta).toHaveCount(1)
            await expect(meta).toHaveAttribute('content', title)
          }
        } finally {
          await test.info().attach(`titles-${step}-${locale}`, {
            body: JSON.stringify(await page.evaluate(() => ({
              at: new Date().toISOString(), route: location.pathname + location.hash,
              language: document.documentElement.lang, title: document.title,
              heading: document.querySelector('h1')?.textContent,
              titles: [...document.head.querySelectorAll('title')].map((tag) => tag.textContent),
              social: [...document.head.querySelectorAll('meta[property$=":title"], meta[name$=":title"]')]
                .map((tag) => ({ key: tag.getAttribute('property') || tag.name, content: tag.content }))
            })), null, 2), contentType: 'application/json'
          })
        }
      }
      await page.goto('/')
      await chooseLanguage(initialLocale)
      const closeConsent = page.locator('.cookie-close')
      await expect(closeConsent).toBeVisible()
      await closeConsent.click()
      await checkTitles('home', initialLocale, false)
      const otherLocale = initialLocale === 'pt' ? 'en' : 'pt'
      const otherPolicy = policy === 'privacy' ? 'terms' : 'privacy'
      const visitPolicy = async (destination, locale, step) => {
        await page.locator(`footer a[href="/${destination}"]`).click()
        await expect(page).toHaveURL(new RegExp(`/${destination}$`))
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(policyLabels[locale][destination])
        await checkTitles(step, locale, false, false, destination)
      }
      await visitPolicy(policy, initialLocale, 'policy-entry')
      await visitPolicy(otherPolicy, initialLocale, 'policy-transition')
      await page.goBack()
      await expect(page).toHaveURL(new RegExp(`/${policy}$`))
      await checkTitles('policy-history', initialLocale, false, false, policy)
      for (const destination of [policy, otherPolicy]) {
        if (destination !== policy) await visitPolicy(destination, initialLocale, 'other-policy-entry')
        await chooseLanguage(otherLocale)
        await checkTitles(`${destination}-language-change`, otherLocale, false, false, destination)
        await page.reload()
        await expect(page.getByRole('button', {
          name: otherLocale === 'pt' ? 'Português' : 'English', exact: true
        })).toHaveAttribute('aria-pressed', 'true')
        await checkTitles(`${destination}-persisted-reload`, otherLocale, false, false, destination)
        await chooseLanguage(initialLocale)
      }
      for (const [alias, destination] of [
        ['/privacy', 'privacy'], ['/privacidade', 'privacy'],
        ['/terms', 'terms'], ['/termos', 'terms']
      ]) {
        await page.goto(alias)
        await expect(page).toHaveURL(new RegExp(`${alias}$`))
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(policyLabels[initialLocale][destination])
        await checkTitles(`direct-${alias.slice(1)}`, initialLocale, false, false, destination)
      }
      await page.locator('.site-header .brand').click()
      await expect(page).toHaveURL(/\/$/)
      await checkTitles('after-policies-home', initialLocale, false)
      await page.locator('.hero-actions a[href="/calendar"]').click()
      await expect(page).toHaveURL(/\/calendar$/)
      await checkTitles('agenda', initialLocale, false, true)
      await page.locator('footer a[href="/contact"]').click()
      await expect(page.locator('.contact-page')).toBeVisible()
      await checkTitles('contact', initialLocale, true)
      await page.locator('footer a[href="/privacy"]').click()
      await expect(page).toHaveURL(/\/privacy$/)
      await checkTitles('privacy', initialLocale, false, false, 'privacy')
      await page.goBack()
      await expect(page.locator('.contact-page')).toBeVisible()
      await checkTitles('back', initialLocale, true)
      await chooseLanguage(otherLocale)
      await checkTitles('language-change', otherLocale, true)
      await page.reload()
      await expect(page.getByRole('button', {
        name: otherLocale === 'pt' ? 'Português' : 'English', exact: true
      })).toHaveAttribute('aria-pressed', 'true')
      await checkTitles('persisted-reload', otherLocale, true)
      await chooseLanguage(initialLocale)
      for (const alias of ['/contato', '/mensagem']) {
        await page.goto(alias)
        await expect(page.locator('.contact-page')).toBeVisible()
        await checkTitles(alias.slice(1), initialLocale, true)
      }
      await page.locator('.meeting-note a[href="/calendar"]').click()
      await expect(page).toHaveURL(/\/calendar$/)
      await checkTitles('return-agenda', initialLocale, false, true)
      await page.locator('footer a[href="/privacy"]').click()
      await expect(page).toHaveURL(/\/privacy$/)
      await checkTitles('agenda-privacy', initialLocale, false, false, 'privacy')
      await page.goBack()
      await expect(page).toHaveURL(/\/calendar$/)
      await checkTitles('back-agenda', initialLocale, false, true)
      await chooseLanguage(otherLocale)
      await checkTitles('agenda-language-change', otherLocale, false, true)
      await page.reload()
      await expect(page.getByRole('button', {
        name: otherLocale === 'pt' ? 'Português' : 'English', exact: true
      })).toHaveAttribute('aria-pressed', 'true')
      await checkTitles('agenda-persisted-reload', otherLocale, false, true)
      await chooseLanguage(initialLocale)
      for (const alias of ['/agenda', '/calendar', '/calendario']) {
        await page.goto(alias)
        await expect(page).toHaveURL(new RegExp(`${alias}$`))
        await checkTitles(`direct-${alias.slice(1)}`, initialLocale, false, true)
      }
      await page.locator('.site-header .brand').click()
      await expect(page).toHaveURL(/\/$/)
      await checkTitles('return-home', initialLocale, false)
      expect((await page.context().cookies()).find((cookie) => cookie.name === 'cookiesAccepted')).toBeUndefined()
    })
  }

  for (const locale of ['pt', 'en']) {
    test(`mantém contraste do foco no CTA final e nas superfícies claras (${locale})`, async ({
      page
    }) => {
      await enableConsentByDefault(page)
      await page.addInitScript((value) => {
        localStorage.setItem('preferredLocale', value)
      }, locale)
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        await page.goto('/')
        await page.locator('.tools-details summary').focus()
        await page.keyboard.press('Tab')
        const cta = page.locator('.closing-section').getByRole('link', {
          name: locale === 'pt' ? 'Agendar uma reunião' : 'Schedule meeting'
        })
        await expect(cta).toBeFocused()
        for (const hovered of [false, true]) {
          if (hovered) await cta.hover()
          const indicator = await getFocusIndicator(cta)
          expect(indicator.visible).toBe(true)
          expect(indicator.style).not.toBe('none')
          expect(indicator.width).toBeGreaterThanOrEqual(2)
          expect(indicator.contrast).toBeGreaterThanOrEqual(3)
        }
        for (const selector of [
          '.hero-actions .button',
          '.current-role h3 a',
          '.project-details-toggle'
        ]) {
          const control = page.locator(selector).first()
          await control.focus()
          expect(
            (await getFocusIndicator(control)).contrast
          ).toBeGreaterThanOrEqual(3)
        }
        await cta.focus()
        await page.keyboard.press('Enter')
        await expect(page).toHaveURL(`${BASE_URL}/calendar`)
        await expect(page.locator('#main-content')).toBeFocused()
      }
    })

    test(`mantém foco ao abrir, fechar e seguir a navegação (${locale})`, async ({
      page
    }) => {
      await enableConsentByDefault(page)
      await page.addInitScript((value) => {
        localStorage.setItem('preferredLocale', value)
      }, locale)
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        await page.goto('/')
        const navigation = page.getByRole('navigation', {
          name: locale === 'pt' ? 'Navegação principal' : 'Main navigation'
        })
        const toggle = page.locator('.menu-toggle')
        if (width < 800) {
          await toggle.focus()
          await page.keyboard.press('Enter')
          await expect(navigation.getByRole('link').first()).toBeFocused()
          await page.keyboard.press('Tab')
          await expect(navigation.getByRole('link').nth(1)).toBeFocused()
          await page.keyboard.press('Escape')
          await expect(toggle).toBeFocused()
          await expect(toggle).toHaveAttribute('aria-expanded', 'false')
          await page.keyboard.press('Enter')
          for (let i = 0; i < 8; i += 1) await page.keyboard.press('Tab')
          await expect(page.locator('.hero-actions .button')).toBeFocused()
          await expect(toggle).toHaveAttribute('aria-expanded', 'false')
          await toggle.focus()
          await page.keyboard.press('Enter')
          for (let i = 0; i < 4; i += 1) await page.keyboard.press('Tab')
        } else {
          await page.locator('.header-contact').focus()
        }
        await page.keyboard.press('Enter')
        await expect(page).toHaveURL(`${BASE_URL}/contact`)
        await expect(page.locator('#main-content')).toBeFocused()
        if (width < 800) {
          await toggle.focus()
          await page.keyboard.press('Enter')
        }
        const projects = navigation.getByRole('link').nth(3)
        await projects.focus()
        await page.keyboard.press('Enter')
        await expect(page.locator('#projects')).toBeFocused()
        await expect(page).toHaveURL(`${BASE_URL}/#projects`)
        if (width < 800) {
          await toggle.focus()
          await page.keyboard.press('Enter')
        }
        await projects.focus()
        await page.keyboard.press('Enter')
        await expect(page.locator('#projects')).toBeFocused()
      }
    })

    test(`mantém foco na agenda e devolve à duração escolhida (${locale})`, async ({
      page
    }) => {
      await enableConsentByDefault(page)
      await page.addInitScript((value) => {
        localStorage.setItem('preferredLocale', value)
      }, locale)
      await page.route('**/ro.am/lobbylinks/embed.js', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/javascript',
          body: `window.Roam = { initLobbyEmbed: ({parentElement, onSizeChange}) => {
            const slot = document.createElement('button');
            slot.textContent = 'Mock 10:00';
            parentElement.appendChild(slot);
            onSizeChange(390, 360);
          }};`
        })
      )
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 700 })
        await page.goto('/calendar')
        const duration = page.getByRole('button', {
          name: locale === 'pt' ? '1 hora' : '1 hour',
          exact: true
        })
        await duration.focus()
        await page.keyboard.press('Enter')
        const heading = page.locator('.calendar-panel-heading h2')
        await expect(heading).toBeFocused()
        await expect(
          page.getByRole('button', { name: 'Mock 10:00' })
        ).toBeVisible()
        const bounds = await heading.boundingBox()
        expect(bounds.y).toBeGreaterThanOrEqual(73)
        expect(bounds.y + bounds.height).toBeLessThanOrEqual(700)
        await page.keyboard.press('Tab')
        await expect(
          page.getByRole('button', {
            name: locale === 'pt' ? 'Trocar duração' : 'Change meeting length'
          })
        ).toBeFocused()
        await page.keyboard.press('Tab')
        await expect(
          page.getByRole('button', { name: 'Mock 10:00' })
        ).toBeFocused()
        await page.keyboard.press('Shift+Tab')
        await page.keyboard.press('Enter')
        await expect(duration).toBeFocused()
        await expect(page.locator('.calendar-panel')).toHaveCount(0)
      }
    })
  }

  test('carrega a home, alterna idioma e não registra erro de runtime', async ({
    page
  }) => {
    const errors = collectErrors(page)
    await enableConsentByDefault(page)

    await page.goto('/')

    await expect(
      page.locator('span').filter({ hasText: 'Victor Aurélio' }).first()
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'English', exact: true })
    ).toBeVisible()

    const scheduleLink = page.locator('.hero-actions').getByRole('link', {
      name: /(Agendar uma reunião|Schedule meeting)/i
    })
    const currentScheduleLabel = (await scheduleLink.textContent()).trim()
    await page.getByRole('button', { name: 'English', exact: true }).click()
    await expect(scheduleLink).not.toHaveText(currentScheduleLabel)
    const newLocale = 'en'
    await expect(page.locator('html')).toHaveAttribute('lang', newLocale)
    await expect(page).toHaveTitle(
      'Victor Aurélio | Chief of AI at Extreme Group'
    )
    for (const locale of ['en', 'pt', 'en']) {
      await page
        .getByRole('button', {
          name: locale === 'pt' ? 'Português' : 'English',
          exact: true
        })
        .click()
      const title =
        locale === 'pt'
          ? 'Victor Aurélio | Chief of AI no Extreme Group'
          : 'Victor Aurélio | Chief of AI at Extreme Group'
      const description =
        locale === 'pt' ? /inteligência artificial/ : /artificial intelligence/
      await expect(page).toHaveTitle(title)
      await expect(page.locator('html')).toHaveAttribute(
        'lang',
        locale === 'pt' ? 'pt-BR' : 'en'
      )
      for (const key of [
        'description',
        'keywords',
        'og:title',
        'og:description',
        'og:locale',
        'twitter:title',
        'twitter:description'
      ]) {
        const meta = page.locator(
          `meta[name="${key}"], meta[property="${key}"]`
        )
        await expect(meta).toHaveCount(1)
        await expect(meta).toHaveAttribute(
          'content',
          key.endsWith('title')
            ? title
            : key === 'og:locale'
            ? locale === 'pt'
              ? 'pt_BR'
              : 'en_US'
            : description
        )
      }
    }
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', newLocale)
    await expect(scheduleLink).not.toHaveText(currentScheduleLabel)
    await expect(page.locator('.project-card')).toHaveCount(3)
    expect(errors).toEqual([])
  })

  test('submete formulário de contato com sucesso quando endpoint retorna OK', async ({
    page
  }) => {
    await enableConsentByDefault(page)

    let requestCount = 0
    let request
    await page.route('**/webhooks/contact-message', (route) => {
      requestCount += 1
      request = route.request()
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          message: 'Mensagem recebida com sucesso!'
        })
      })
    })

    await page.goto('/contact')

    const data = {
      name: 'Victor Test',
      phone: '(11) 98888-1234',
      email: 'teste@exemplo.com',
      message: 'Mensagem de teste do e2e'
    }
    await fillContactForm(page, data)

    await page
      .getByRole('button', { name: /Enviar Mensagem|Send Message/i })
      .click()

    await expect(
      page.getByText(
        /sua mensagem foi enviada com sucesso|message.*sent successfully/i
      )
    ).toBeVisible()
    expect(requestCount).toBe(1)
    expect(request.method()).toBe('POST')
    const requestPayload = request.postDataJSON()
    await test.info().attach('contact-payload', {
      body: JSON.stringify(requestPayload, null, 2),
      contentType: 'application/json'
    })
    expect(requestPayload).toMatchObject({ ...data, browser: 'Chrome' })
    for (const field of ['name', 'phone', 'email', 'message']) {
      await expect(page.locator(`#${field}`)).toHaveValue('')
    }
  })

  test.describe('contato com navegador não reconhecido', () => {
    test.use({ userAgent: 'ContactRegression/1.0' })

    test('preserva o fallback no envio do formulário', async ({ page }) => {
      await enableConsentByDefault(page)
      let requestPayload
      await page.route('**/webhooks/contact-message', (route) => {
        requestPayload = route.request().postDataJSON()
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true })
        })
      })
      await page.goto('/contact')
      await fillContactForm(page, {
        name: 'Local Fixture',
        phone: '5550100',
        email: 'contact@example.invalid',
        message: 'Local fallback regression'
      })
      await page.locator('button[type="submit"]').click()
      await expect(page.locator('.form-status.success')).toBeVisible()
      await test.info().attach('contact-payload-unknown', {
        body: JSON.stringify(requestPayload, null, 2),
        contentType: 'application/json'
      })
      expect(requestPayload.browser).toBe('Desconhecido')
    })
  })

  test('exibe erro do servidor quando endpoint retorna 400', async ({
    page
  }) => {
    await enableConsentByDefault(page)

    const requests = []
    await page.route('**/webhooks/contact-message', (route) => {
      requests.push(route.request())
      return route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          message: 'Invalid email'
        })
      })
    })

    await page.goto('/contact')
    await fillContactForm(page, {
      name: 'Victor Test',
      phone: '(11) 98888-1234',
      email: 'cliente@exemplo.com',
      message: 'Mensagem de teste do e2e'
    })

    await page
      .getByRole('button', { name: /Enviar Mensagem|Send Message/i })
      .click()

    const status = page.locator('.form-status.error')
    await expect(status).toBeVisible()
    const language = await page.locator('html').getAttribute('lang')
    await expect(status).toHaveText(
      language === 'en'
        ? 'There was an error sending your message. Please try again later.'
        : 'Ocorreu um erro ao enviar sua mensagem. Por favor, tente novamente mais tarde.'
    )
    expect(requests).toHaveLength(1)
    const [request] = requests
    expect(request.method()).toBe('POST')
    const response = await request.response()
    expect(response).not.toBeNull()
    expect(response.status()).toBe(400)
    await expect(page.locator('#message')).toHaveValue('Mensagem de teste do e2e')
  })

  test('bloqueia envio com validação local no formulário de contato', async ({
    page
  }) => {
    await enableConsentByDefault(page)
    await page.goto('/contact')

    let requestCount = 0
    await page.route('**/webhooks/contact-message', (route) => {
      requestCount += 1
      return route.fulfill({ contentType: 'application/json', body: '{}' })
    })
    await page.addInitScript(() => {
      window.contactValidationEvents = []
      for (const type of ['invalid', 'submit']) {
        document.addEventListener(type, (event) => {
          if (!event.target.closest('.contact-form')) return
          window.contactValidationEvents.push({
            type, id: event.target.id, trusted: event.isTrusted,
            defaultPrevented: event.defaultPrevented,
            at: new Date().toISOString()
          })
        }, true)
      }
    })
    const cdp = await page.context().newCDPSession(page)
    const captureValidation = async (state) => {
      const calls = []
      const call = async (method, params) => {
        const result = await cdp.send(method, params)
        calls.push({ method, params, result })
        return result
      }
      const dom = await page.locator('.contact-form').evaluate((form) => ({
        fields: [...form.querySelectorAll('input,textarea')].map((field) => ({
          id: field.id,
          value: field.value,
          label: field.labels[0].textContent.trim(),
          ariaInvalid: { present: field.hasAttribute('aria-invalid'), value: field.getAttribute('aria-invalid') },
          describedby: field.getAttribute('aria-describedby'),
          validity: {
            valid: field.validity.valid,
            valueMissing: field.validity.valueMissing,
            typeMismatch: field.validity.typeMismatch,
            customError: field.validity.customError
          },
          validationMessage: field.validationMessage
        })),
        messages: [...form.querySelectorAll('.field-error,.form-status')].map((message) => ({
          id: message.id, text: message.textContent.trim()
        })),
        focus: document.activeElement.id,
        events: window.contactValidationEvents,
        at: new Date().toISOString(),
        viewport: { width: innerWidth, height: innerHeight },
        fonts: { family: getComputedStyle(form).fontFamily,
          loaded: [...document.fonts].map((font) => ({ family: font.family, status: font.status })) }
      }))
      const { root } = await call('DOM.getDocument', { depth: 0 })
      const ax = []
      for (const field of dom.fields) {
        const { nodeId } = await call('DOM.querySelector', { nodeId: root.nodeId, selector: `#${field.id}` })
        const { node } = await call('DOM.describeNode', { nodeId, depth: 0 })
        expect(node.localName).toBe(field.id === 'message' ? 'textarea' : 'input')
        const attributes = Object.fromEntries(Array.from({ length: node.attributes.length / 2 }, (_, index) => node.attributes.slice(index * 2, index * 2 + 2)))
        expect(attributes.id).toBe(field.id)
        const tree = await call('Accessibility.getPartialAXTree', { backendNodeId: node.backendNodeId, fetchRelatives: true })
        const matches = tree.nodes.filter((item) => item.backendDOMNodeId === node.backendNodeId)
        expect(matches).toHaveLength(1)
        const input = matches[0]
        expect(input.ignored).toBe(false)
        expect(input.role.value).toBe('textbox')
        expect(input.name.value).toBe(field.label)
        const invalid = input.properties?.find((property) => property.name === 'invalid')
        ax.push({ id: field.id, role: input.role, name: input.name, backendDOMNodeId: node.backendNodeId, nodeId: input.nodeId,
          invalid: invalid ? { present: true, raw: invalid.value } : { present: false, raw: null },
          description: Object.hasOwn(input, 'description') ? { present: true, raw: input.description } : { present: false, raw: null }
        })
      }
      const full = await call('Accessibility.getFullAXTree', {})
      for (const field of ax) {
        const matches = full.nodes.filter((item) => item.backendDOMNodeId === field.backendDOMNodeId && item.nodeId === field.nodeId)
        expect(matches).toHaveLength(1)
        const invalid = matches[0].properties?.find((property) => property.name === 'invalid')
        expect(invalid ? { present: true, raw: invalid.value } : { present: false, raw: null }).toEqual(field.invalid)
      }
      await test.info().attach(`validation-${state}`, { body: JSON.stringify({ state, dom, ax, calls, requestCount }, null, 2), contentType: 'application/json' })
      return { dom, ax }
    }
    const expectInvalid = (state, id, value) => {
      expect(state.ax.find((field) => field.id === id).invalid).toEqual({ present: true, raw: { type: 'token', value } })
    }
    const expectNativeState = (state, invalidIds) => {
      for (const field of state.dom.fields) {
        const invalid = invalidIds.includes(field.id)
        expect.soft(field.ariaInvalid, `${field.id} authored invalid after native rejection`).toEqual({ present: invalid, value: invalid ? 'true' : null })
        expect.soft(state.ax.find((item) => item.id === field.id).invalid, `${field.id} AX invalid after native rejection`).toEqual({ present: true, raw: { type: 'token', value: invalid ? 'true' : 'false' } })
        expect(field.validity.valid).toBe(!invalid)
      }
    }
    const captureAppearance = async (state, width) => {
      if (![390, 1440].includes(width)) return
      await test.info().attach(state, { body: await page.screenshot(), contentType: 'image/png' })
    }
    try {
      await cdp.send('DOM.enable')
      await cdp.send('Accessibility.enable')
      for (const locale of ['pt', 'en']) {
        for (const width of [390, 320, 768, 1440]) {
          await page.setViewportSize({ width, height: width === 1440 ? 1000 : 844 })
          await page.goto('/')
          await page.getByRole('button', { name: locale === 'pt' ? 'Português' : 'English', exact: true }).click()
          if (width <= 800) {
            await tabTo(page, '.menu-toggle')
            await page.keyboard.press('Enter')
          }
          await tabTo(page, 'a[href="/contact"]')
          await page.keyboard.press('Enter')
          await expect(page.locator('.contact-form')).toBeVisible()
          const initial = await captureValidation(`initial-${locale}-${width}`)
          for (const field of initial.dom.fields) {
            expectInvalid(initial, field.id, 'false')
            expect(field.ariaInvalid).toEqual({ present: false, value: null })
          }
          expect(initial.dom.messages).toEqual([])
          await tabTo(page, '.contact-form button[type="submit"]')
          await page.keyboard.press('Enter')
          await expect(page.locator('#name')).toBeFocused()
          expect(await page.locator('#name').evaluate((field) => field.validity.valueMissing && !!field.validationMessage)).toBe(true)
          const empty = await settledContactFocus(page)
          await test.info().attach(`native-empty-${locale}-${width}`, { body: JSON.stringify(empty, null, 2), contentType: 'application/json' })
          expectContactFocusVisible(empty)
          const rejected = await captureValidation(`empty-${locale}-${width}`)
          expect(rejected.dom.events.map((event) => [event.type, event.id, event.trusted, event.defaultPrevented])).toEqual(['name', 'phone', 'email', 'message'].map((id) => ['invalid', id, true, false]))
          expect(rejected.dom.fields.every((field) => field.validity.valueMissing && !!field.validationMessage)).toBe(true)
          expectNativeState(rejected, ['name', 'phone', 'email', 'message'])
          await captureAppearance(`empty-appearance-${locale}-${width}`, width)
          expect(requestCount).toBe(0)

          await page.keyboard.type('Local Fixture')
          const nameCorrected = await captureValidation(`name-corrected-${locale}-${width}`)
          expectNativeState(nameCorrected, ['phone', 'email', 'message'])
          expectContactFocusVisible(await settledContactFocus(page))
          await captureAppearance(`name-corrected-appearance-${locale}-${width}`, width)
          await page.keyboard.press('Tab')
          await page.keyboard.type('5550100')
          expectNativeState(await captureValidation(`phone-corrected-${locale}-${width}`), ['email', 'message'])
          await page.keyboard.press('Tab')
          await page.keyboard.type('contact.example.invalid')
          expectNativeState(await captureValidation(`email-still-invalid-${locale}-${width}`), ['email', 'message'])
          await page.keyboard.press('Tab')
          await page.keyboard.type('Local validation regression')
          expectNativeState(await captureValidation(`message-corrected-${locale}-${width}`), ['email'])
          await page.keyboard.press('Tab')
          await expect(page.locator('button[type="submit"]')).toBeFocused()
          await page.keyboard.press('Enter')
          await expect(page.locator('#email')).toBeFocused()
          expect(await page.locator('#email').evaluate((field) => field.validity.typeMismatch && !!field.validationMessage)).toBe(true)
          const invalidEmail = await settledContactFocus(page)
          await test.info().attach(`native-email-${locale}-${width}`, { body: JSON.stringify(invalidEmail, null, 2), contentType: 'application/json' })
          expectContactFocusVisible(invalidEmail)
          const malformed = await captureValidation(`malformed-${locale}-${width}`)
          expectInvalid(malformed, 'email', 'true')
          expect(malformed.dom.fields.filter((field) => field.id !== 'email').every((field) => field.validity.valid)).toBe(true)
          expect(malformed.dom.messages).toEqual([])
          await expect(page.locator('#name')).toHaveValue('Local Fixture')
          await expect(page.locator('#phone')).toHaveValue('5550100')
          await expect(page.locator('#message')).toHaveValue('Local validation regression')
          await expect(page.locator('.form-status.error')).toHaveCount(0)
          expect(requestCount).toBe(0)

          await page.keyboard.press('ControlOrMeta+A')
          await page.keyboard.type('contact@example.invalid')
          const corrected = await captureValidation(`corrected-${locale}-${width}`)
          expectNativeState(corrected, [])
          expectInvalid(corrected, 'email', 'false')
          expect(corrected.dom.fields.every((field) => field.validity.valid && !field.validity.customError && field.validationMessage === '')).toBe(true)
          expect(corrected.dom.messages).toEqual([])
          await tabTo(page, '.contact-form button[type="submit"]')
          const afterBlur = await captureValidation(`after-blur-${locale}-${width}`)
          expect(afterBlur.dom.events.filter((event) => event.type === 'submit')).toEqual([])
          expectInvalid(afterBlur, 'email', 'false')
          expect(afterBlur.dom.fields.map((field) => field.value)).toEqual(['Local Fixture', '5550100', 'contact@example.invalid', 'Local validation regression'])
          expect(afterBlur.dom.fields.every((field) => field.validity.valid && !field.validity.customError && field.describedby === null)).toBe(true)
          expect(afterBlur.dom.messages).toEqual([])
          expect(requestCount).toBe(0)
        }
      }

      await fillContactForm(page, {
        name: 'a'.repeat(130),
        phone: '(11) 98888-1234',
        email: 'contact@example.invalid',
        message: 'Mensagem de teste do e2e'
      })

      await tabTo(page, '.contact-form button[type="submit"]')
      await page.keyboard.press('Enter')
      await expect(
        page.getByText(
          /nome com até 120 caracteres|name with up to 120 characters/i
        )
      ).toBeVisible()
      await expect(page.locator('#name')).toBeFocused()
      expectContactFocusVisible(await settledContactFocus(page))
      const custom = await captureValidation('custom-name-too-long')
      expectInvalid(custom, 'name', 'true')
      expect(custom.dom.fields[0].describedby).toBe('field-error')
      expect(custom.ax[0].description).toMatchObject({ present: true, raw: { value: custom.dom.messages[0].text } })
      expect(custom.dom.fields.map((field) => field.value)).toEqual(['a'.repeat(130), '(11) 98888-1234', 'contact@example.invalid', 'Mensagem de teste do e2e'])
      await page.keyboard.press('ControlOrMeta+A')
      await page.keyboard.type('Local Fixture')
      const edited = await captureValidation('custom-name-edited')
      expectInvalid(edited, 'name', 'false')
      expect(edited.dom.fields[0].validity.valid).toBe(true)
      expect(edited.dom.fields[0].describedby).toBe(null)
      expect(edited.dom.messages).toEqual([])
      expect(edited.dom.fields.map((field) => field.value)).toEqual(['Local Fixture', '(11) 98888-1234', 'contact@example.invalid', 'Mensagem de teste do e2e'])
      expect(requestCount).toBe(0)
      await tabTo(page, '.contact-form button[type="submit"]')
      await page.keyboard.press('Enter')
      await expect(page.locator('.form-status.success')).toBeVisible()
      const reset = await captureValidation('success-reset')
      expect(requestCount).toBe(1)
      expect(reset.dom.events.filter((event) => event.type === 'submit')).toHaveLength(2)
      for (const field of reset.dom.fields) {
        expect(field.value).toBe('')
        expect(field.ariaInvalid).toEqual({ present: false, value: null })
        expect(field.describedby).toBe(null)
        expectInvalid(reset, field.id, 'false')
      }
    } finally {
      await cdp.detach()
    }
  })

  for (const locale of ['pt', 'en']) {
    test(`localiza falhas remotas do contato e permite reenviar (${locale})`, async ({
      page
    }) => {
      await enableConsentByDefault(page)
      await page.addInitScript((value) => {
        localStorage.setItem('preferredLocale', value)
      }, locale)
      const data = {
        name: 'Local Fixture',
        phone: '5550100',
        email: 'contact@example.invalid',
        message: 'Local contact failure regression'
      }
      const remoteMessage =
        locale === 'pt'
          ? 'Invalid email from upstream (synthetic)'
          : 'Email inválido no serviço externo (simulado)'
      const fallback =
        locale === 'pt'
          ? 'Ocorreu um erro ao enviar sua mensagem. Por favor, tente novamente mais tarde.'
          : 'There was an error sending your message. Please try again later.'
      const requests = []
      let releaseResponse
      const responseReady = new Promise((resolve) => {
        releaseResponse = resolve
      })
      await page.route('**/webhooks/contact-message', async (route) => {
        requests.push(route.request().postDataJSON())
        if (requests.length === 1) {
          await responseReady
          return route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({ success: false, message: remoteMessage })
          })
        }
        if (requests.length === 2) {
          return route.fulfill({
            status: 500,
            contentType: 'text/plain',
            body: remoteMessage
          })
        }
        if (requests.length === 3) return route.abort('failed')
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true })
        })
      })
      await page.goto('/contact')
      await fillContactForm(page, data)
      const submit = page.locator('button[type="submit"]')
      await submit.click()
      await expect.poll(() => requests.length).toBe(1)
      await expect(submit).toBeDisabled()
      await expect(page.locator('.contact-form fieldset')).toHaveAttribute(
        'disabled',
        ''
      )
      await page.locator('.contact-form').dispatchEvent('submit')
      expect(requests).toHaveLength(1)
      releaseResponse()

      for (const failure of ['json', 'text', 'network']) {
        const status = page.locator('.form-status.error')
        await expect(status).toBeVisible()
        await test.info().attach(`contact-${failure}-${locale}`, {
          body: JSON.stringify({
            message: await status.textContent(),
            focus: await page.evaluate(() => ({
              tag: document.activeElement.tagName,
              id: document.activeElement.id,
              type: document.activeElement.getAttribute('type')
            })),
            request: requests[requests.length - 1]
          }, null, 2),
          contentType: 'application/json'
        })
        await expect(status).toHaveText(fallback)
        await expect(status).toHaveAttribute('role', 'alert')
        await expect(page.locator('body')).not.toContainText(remoteMessage)
        await expect(submit).toBeEnabled()
        await expect(page.locator('.contact-form fieldset')).not.toHaveAttribute(
          'disabled'
        )
        for (const field of Object.keys(data)) {
          await expect(page.locator(`#${field}`)).toHaveValue(data[field])
        }
        await submit.click()
      }
      await expect(page.locator('.form-status.success')).toHaveAttribute(
        'role',
        'status'
      )
      await expect(page.locator('.form-status.success')).toHaveText(
        locale === 'pt'
          ? 'Sua mensagem foi enviada com sucesso! Entrarei em contato em breve.'
          : 'Your message has been sent successfully! I will get back to you soon.'
      )
      expect(requests).toHaveLength(4)
      for (const request of requests) {
        expect(Object.keys(request).sort()).toEqual(
          [
            'name', 'phone', 'email', 'message', 'timestamp',
            'device', 'browser', 'currentPage', 'screen'
          ].sort()
        )
        expect(request).toMatchObject({
          ...data,
          browser: 'Chrome',
          currentPage: '/contact'
        })
      }
      for (const field of Object.keys(data)) {
        await expect(page.locator(`#${field}`)).toHaveValue('')
      }
      await expect(submit).toBeEnabled()
    })
  }

  test('mantém os mesmos conteúdos no celular, com menu e projetos acessíveis', async ({
    page
  }) => {
    const { context, page: mobilePage } = await createMobilePage(page)
    await mobilePage.goto(`${BASE_URL}/`)
    await expect(mobilePage.getByRole('heading', { level: 1 })).toContainText(
      'Entre pessoas,'
    )
    await expect(mobilePage.locator('.project-card')).toHaveCount(3)
    await mobilePage.getByRole('button', { name: 'Abrir menu' }).click()
    await mobilePage
      .getByRole('navigation', { name: 'Navegação principal' })
      .getByRole('link', { name: 'Projetos' })
      .click()
    await expect(mobilePage).toHaveURL(`${BASE_URL}/#projects`)
    await expect(
      mobilePage.getByRole('button', { name: 'Abrir menu' })
    ).toHaveAttribute('aria-expanded', 'false')
    await expect
      .poll(() =>
        mobilePage
          .locator('#projects')
          .evaluate((el) => Math.round(el.getBoundingClientRect().top))
      )
      .toBeGreaterThanOrEqual(68)
    await expect
      .poll(() =>
        mobilePage
          .locator('#projects')
          .evaluate((el) => Math.round(el.getBoundingClientRect().top))
      )
      .toBeLessThan(130)
    await mobilePage
      .getByRole('button', { name: 'Detalhes do projeto: Nutrição Total' })
      .click()
    await expect(mobilePage.locator('#project-nutricao-total-details')).toContainText('agendamento')
    await mobilePage
      .getByRole('button', { name: 'Ver todos os projetos' })
      .click()
    await expect(mobilePage.locator('.project-card')).toHaveCount(11)
    await context.close()
  })

  test('permite navegar na primeira visita e fechar o aviso sem aceitar cookies', async ({
    page
  }) => {
    await page.goto('/')
    await expect(page.locator('.cookie-consent-banner')).toBeVisible()
    await page.getByRole('button', { name: 'Fechar aviso de cookies' }).click()
    await expect(page.locator('.cookie-consent-banner')).toHaveCount(0)
    expect(
      (await page.context().cookies()).find(
        (cookie) => cookie.name === 'cookiesAccepted'
      )
    ).toBeUndefined()
    await page.reload()
    await expect(page.locator('.cookie-consent-banner')).toHaveCount(0)
    await page
      .locator('.hero-actions')
      .getByRole('link', { name: 'Agendar uma reunião' })
      .click()
    await expect(page).toHaveURL(`${BASE_URL}/calendar`)
  })

  test('carrega agenda selecionada no celular, troca duração e mantém aliases', async ({
    page
  }) => {
    const { context, page: mobilePage } = await createMobilePage(page)
    await mockRoam(mobilePage)
    await mobilePage.goto(`${BASE_URL}/agenda`)
    await mobilePage
      .getByRole('button', { name: '30 minutos', exact: true })
      .click()
    await expect(mobilePage.locator('.calendar-embed')).toContainText(
      'Horários disponíveis'
    )
    await expect(mobilePage.locator('[data-booking-url]')).toHaveAttribute(
      'data-booking-url',
      'https://ro.am/ovictoraurelio/'
    )
    await mobilePage
      .getByRole('button', { name: '1 hora', exact: true })
      .click()
    await expect(mobilePage.locator('[data-booking-url]')).toHaveAttribute(
      'data-booking-url',
      'https://ro.am/ovictoraurelio/1-hora'
    )
    expect(
      await mobilePage.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true)
    await mobilePage.getByRole('button', { name: 'Trocar duração' }).click()
    await expect(mobilePage.locator('.calendar-panel')).toHaveCount(0)
    await mobilePage.goto(`${BASE_URL}/calendario`)
    await expect(
      mobilePage.getByRole('button', { name: '30 minutos', exact: true })
    ).toBeVisible()
    await context.close()
  })

  test('oferece acesso direto quando o serviço da agenda falha', async ({
    page
  }) => {
    const { context, page: desktopPage } = await createDesktopPage(page)
    const errors = collectErrors(desktopPage)
    await desktopPage.route('**/ro.am/lobbylinks/embed.js', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: ''
      })
    )
    await desktopPage.goto(`${BASE_URL}/calendar`)
    await desktopPage
      .getByRole('button', { name: '30 minutos', exact: true })
      .click()
    await expect(
      desktopPage.getByText('A agenda não carregou por aqui.', { exact: false })
    ).toBeVisible()
    await expect(
      desktopPage.getByRole('link', { name: 'Abrir agenda' })
    ).toHaveAttribute('href', 'https://ro.am/ovictoraurelio/')
    expect(errors).toEqual([])
    await context.close()
  })

  test('preserva foto, cargo, biografia, projetos e trajetória da main atual', async ({
    page
  }) => {
    await enableConsentByDefault(page)
    await page.goto('/')
    await expect(page.locator('.hero-copy .eyebrow')).toHaveText(
      'Chief of AI no Extreme Group'
    )
    await expect(page).toHaveTitle(
      'Victor Aurélio | Chief of AI no Extreme Group'
    )
    await expect(page.locator('.portrait-frame img')).toHaveAttribute(
      'src',
      '/victor-aurelio.jpg'
    )
    await expect
      .poll(() =>
        page.locator('.portrait-frame img').evaluate((img) => img.naturalWidth)
      )
      .toBe(715)
    await expect(page.locator('.current-role')).toContainText(
      'desde dezembro de 2025'
    )
    await expect(page.locator('.impact-strip')).toContainText('43 mil+')
    await expect(page.locator('.impact-strip')).toContainText('96%')
    await page.getByText('Um pouco mais sobre mim', { exact: true }).click()
    await expect(page.locator('.long-bio')).toContainText(
      'liderar mais de 60 pessoas'
    )
    await expect(page.locator('.long-bio')).toContainText(
      'Prefeitura do Recife'
    )
    await expect(page.locator('.project-card').first()).toContainText('Absens')
    await expect(page.locator('.project-card').nth(1)).toContainText(
      'fundador e CTO da Septo Mobile'
    )
    await page.getByRole('button', { name: 'Ver trajetória completa' }).click()
    await expect(page.locator('.timeline-row')).toHaveCount(13)
    await expect(
      page.locator('.timeline-row').filter({ hasText: 'Septo Mobile' })
    ).toContainText('Fundador & CTO')
    await page.getByRole('button', { name: 'English', exact: true }).click()
    await expect(page.locator('.hero-copy .eyebrow')).toHaveText(
      'Chief of AI at Extreme Group'
    )
    await expect(page).toHaveTitle(
      'Victor Aurélio | Chief of AI at Extreme Group'
    )
    await expect(
      page.locator('.timeline-row').filter({ hasText: 'Septo Mobile' })
    ).toContainText('Founder & CTO')
  })

  test('não corta conteúdos nas larguras de celular, tablet e desktop', async ({
    page
  }) => {
    await enableConsentByDefault(page)
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      for (const route of [
        '/',
        '/contact',
        '/calendar',
        '/privacy',
        '/terms'
      ]) {
        await page.goto(route)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth
          ),
          `overflow at ${route}, ${width}px`
        ).toBe(true)
      }
    }
  })
})
