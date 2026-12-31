const { expect, test } = require('@playwright/test')
const { writeFileSync } = require('node:fs')

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173'

const prepare = async (browser, width, locale = 'pt-BR', path = '/', height = 900, reload = false, touch = false) => {
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: touch,
    isMobile: touch,
    locale,
    reducedMotion: 'reduce',
    serviceWorkers: 'block'
  })
  await context.addCookies([{ name: 'cookiesAccepted', value: 'true', url: baseURL }])
  await context.routeWebSocket('**/*', (socket) => socket.close())
  let delay = !reload
  let release
  let held
  const gate = new Promise((resolve) => { release = resolve })
  const requested = new Promise((resolve) => { held = resolve })
  await context.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== new URL(baseURL).origin || request.method() !== 'GET') {
      return route.abort()
    }
    if (delay && (/^\/assets\/app\.[^/]+\.js$/.test(url.pathname) || url.pathname === '/src/main.js')) {
      held()
      await gate
    }
    return route.continue()
  })
  const page = await context.newPage()
  if (reload) {
    await page.goto(baseURL + path)
    await expect(page.locator('header')).toHaveClass(/is-enhanced/)
    delay = true
    await page.reload({ waitUntil: 'commit' })
  } else {
    await page.goto(baseURL + path, { waitUntil: 'commit' })
  }
  await requested
  await expect(page.locator('header')).toBeVisible()
  await expect(page.locator('.language-selector')).toBeHidden()
  return { context, page, release }
}

const tabTo = async (page, selector) => {
  for (let step = 0; step < 30; step += 1) {
    await page.keyboard.press('Tab')
    if (await page.locator(selector).evaluate((element) => element === document.activeElement)) return
  }
  throw new Error(`Keyboard did not reach ${selector}`)
}

const record = async (page, label) => {
  const dataPath = test.info().outputPath(label + '.json')
  writeFileSync(dataPath, JSON.stringify(await page.evaluate(() => {
      const active = document.activeElement
      const rect = active.getBoundingClientRect()
      const style = getComputedStyle(active)
      return {
        url: location.href,
        lang: document.documentElement.lang,
        active: { tag: active.tagName, text: active.textContent.trim().slice(0, 100), href: active.getAttribute('href'), class: active.className },
        rect: rect.toJSON(),
        focusVisible: active.matches(':focus-visible'),
        outline: style.outline,
        unobstructed: active.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)),
        header: document.querySelector('header').getBoundingClientRect().toJSON(),
        expanded: document.querySelector('.menu-toggle').getAttribute('aria-expanded'),
        scrollWidth: document.documentElement.scrollWidth,
        width: innerWidth
      }
    }), null, 2))
  await test.info().attach(label, { path: dataPath, contentType: 'application/json' })
  const imagePath = test.info().outputPath(label + '.png')
  await page.screenshot({ path: imagePath })
  await test.info().attach(label + '-screen', { path: imagePath, contentType: 'image/png' })
}

const cases = [
  { width: 320, selector: '.main-nav a[href="/#about"]', next: '.main-nav a[href="/#work"]', menu: true },
  { width: 390, selector: '.main-nav a[href="/#projects"]', next: '.mobile-contact', menu: true },
  { width: 390, selector: '.brand', next: '.language-selector button', menu: false },
  { width: 1440, selector: '.main-nav a[href="/#about"]', next: '.main-nav a[href="/#work"]', menu: false },
  { width: 390, selector: '.mobile-contact', next: '.language-selector button', menu: true },
  { width: 1440, selector: '.header-contact', next: '.hero-actions .button', menu: false },
  { width: 390, locale: 'en-US', selector: '.main-nav a[href="/#about"]', next: '.main-nav a[href="/#work"]', menu: true }
]

for (const scenario of cases) {
  test(`preserva foco de ${scenario.selector} ao montar em ${scenario.width}px ${scenario.locale || 'pt-BR'}`, async ({ browser }) => {
    const { context, page, release } = await prepare(browser, scenario.width, scenario.locale)
    try {
      const target = page.locator('header ' + scenario.selector).first()
      await tabTo(page, 'header ' + scenario.selector)
      await record(page, 'before-mount')
      release()
      await expect(page.locator('header')).toHaveClass(/is-enhanced/)
      await record(page, 'after-mount')
      await expect(target).toBeFocused()
      await expect(target).toBeVisible()
      await expect(page.locator('.menu-toggle')).toHaveAttribute('aria-expanded', String(scenario.menu))
      expect(await target.evaluate((element) => {
        const rect = element.getBoundingClientRect()
        return element.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
      })).toBe(true)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      await page.keyboard.press('Tab')
      await expect(page.locator(scenario.next).first()).toBeFocused()
      await record(page, 'next-tab')
      if (scenario.menu) {
        await page.keyboard.press('Escape')
        await expect(page.locator('.menu-toggle')).toBeFocused()
        await expect(page.locator('.menu-toggle')).toHaveAttribute('aria-expanded', 'false')
        await record(page, 'escape')
      }
      if (scenario.locale) await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    } finally {
      release()
      await context.close()
    }
  })
}

for (const mode of ['none', 'other-content', 'activated-anchor', 'direct-hash', 'new-focus-during-mount']) {
  test(`não restaura intenção antiga de navegação: ${mode}`, async ({ browser }) => {
    const { context, page, release } = await prepare(browser, 390, 'pt-BR', mode === 'direct-hash' ? '/#history' : '/')
    try {
      if (mode === 'other-content' || mode === 'activated-anchor' || mode === 'new-focus-during-mount') {
        await tabTo(page, 'header .main-nav a[href="/#history"]')
      }
      if (mode === 'other-content') await tabTo(page, '.about-details summary')
      if (mode === 'activated-anchor') await page.keyboard.press('Enter')
      if (mode === 'new-focus-during-mount') {
        // A competing focus owner during replacement must win over the saved header target.
        await page.evaluate(() => {
          const originalHeader = document.querySelector('header')
          const observer = new MutationObserver(() => {
            if (originalHeader.isConnected) return
            const summary = document.querySelector('.about-details summary')
            if (!summary) return
            summary.focus()
            observer.disconnect()
          })
          observer.observe(document.querySelector('#app'), { childList: true, subtree: true })
        })
      }
      await record(page, 'negative-before')
      release()
      await expect(page.locator('header')).toHaveClass(/is-enhanced/)
      await record(page, 'negative-after')
      await expect(page.locator('.menu-toggle')).toHaveAttribute('aria-expanded', 'false')
      expect(await page.evaluate(() => document.querySelector('header').contains(document.activeElement))).toBe(false)
      if (mode === 'new-focus-during-mount') await expect(page.locator('.about-details summary')).toBeFocused()
      if (mode === 'activated-anchor' || mode === 'direct-hash') {
        await expect(page).toHaveURL(baseURL + '/#history')
        expect(await page.locator('#history-title').evaluate((element) => {
          const heading = element.getBoundingClientRect()
          return heading.top >= document.querySelector('header').getBoundingClientRect().bottom && heading.bottom < innerHeight
        })).toBe(true)
        await page.keyboard.press('Tab')
        expect(await page.locator('#history').evaluate((element) => element.contains(document.activeElement))).toBe(true)
      }
    } finally {
      release()
      await context.close()
    }
  })
}

for (const insideNavigation of [true, false]) {
  test(`respeita foco concorrente no segundo intervalo: ${insideNavigation ? 'dentro' : 'fora'} do nav`, async ({ browser }) => {
    const { context, page, release } = await prepare(browser, 390)
    const selector = insideNavigation ? '#site-navigation a[href="/#work"]' : '.about-details summary'
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    try {
      await tabTo(page, 'header .main-nav a[href="/#about"]')
      await record(page, 'second-interval-before')
      await page.evaluate(targetSelector => {
        const originalHeader = document.querySelector('header')
        window.competingFocusEvents = []
        const observer = new MutationObserver(() => {
          if (originalHeader.isConnected) return
          const nav = document.querySelector('#site-navigation')
          if (!nav?.classList.contains('is-open') || !nav.getClientRects().length) return
          observer.disconnect()
          const target = document.querySelector(targetSelector)
          target.focus({ preventScroll: true })
          window.competingFocusEvents.push({
            type: 'competing-focus-acquired',
            originalHeaderConnected: originalHeader.isConnected,
            navOpen: nav.classList.contains('is-open'),
            navRectCount: nav.getClientRects().length,
            targetConnected: target.isConnected,
            acquired: document.activeElement === target,
            href: document.activeElement.getAttribute('href'),
            rect: target.getBoundingClientRect().toJSON()
          })
        })
        observer.observe(document.querySelector('#app'), {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['class']
        })
      }, selector)
      release()
      await expect(page.locator('header')).toHaveClass(/is-enhanced/)
      await page.waitForFunction(() => window.competingFocusEvents?.length === 1)
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)))
      const events = await page.evaluate(() => window.competingFocusEvents)
      const eventsPath = test.info().outputPath('competing-focus-events.json')
      writeFileSync(eventsPath, JSON.stringify(events, null, 2))
      await test.info().attach('competing-focus-events', { path: eventsPath, contentType: 'application/json' })
      expect(events).toEqual([expect.objectContaining({
        type: 'competing-focus-acquired',
        originalHeaderConnected: false,
        navOpen: true,
        navRectCount: 1,
        targetConnected: true,
        acquired: true
      })])
      await record(page, 'second-interval-after')
      await expect(page.locator(selector)).toBeFocused()
      await expect(page.locator('.menu-toggle')).toHaveAttribute('aria-expanded', String(insideNavigation))
      if (insideNavigation) await expect(page.locator(selector)).toBeInViewport()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      await page.keyboard.press('Tab')
      await expect(page.locator(insideNavigation ? '.main-nav a[href="/#history"]' : '.current-role h3 a')).toBeFocused()
      await record(page, 'second-interval-next-tab')
      if (insideNavigation) {
        await page.keyboard.press('Escape')
        await expect(page.locator('.menu-toggle')).toBeFocused()
        await expect(page.locator('.menu-toggle')).toHaveAttribute('aria-expanded', 'false')
        await record(page, 'second-interval-escape')
      }
      expect(errors).toEqual([])
    } finally {
      release()
      await context.close()
    }
  })
}

const expectSkipFocus = async (page) => {
  const skip = page.locator('.skip-link[href="#main-content"]')
  await expect(skip).toBeFocused()
  await expect(skip).toBeInViewport({ ratio: 1 })
  expect(await skip.evaluate((link) => {
    const box = link.getBoundingClientRect()
    return link.matches(':focus-visible') &&
      link.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
  })).toBe(true)
}

for (const path of ['/', '/contact']) {
  const first = path === '/' ? '.hero-actions .button' : '.contact-direct'
  const second = path === '/' ? '.hero-actions .text-link' : '.meeting-note a'
  for (const [width, height, locale] of [[320, 568, 'pt-BR'], [390, 844, 'en-US'], [1440, 900, 'pt-BR']]) {
    for (const phase of ['before-enter', 'after-enter', 'after-tab']) {
      test(`atalho de conteúdo em ${path} ${width}px ${phase}`, async ({ browser }) => {
        const { context, page, release } = await prepare(browser, width, locale, path, height)
        try {
          const main = page.locator('#main-content')
          await expect(page.locator('.skip-link')).toHaveCSS('position', 'fixed')
          await page.keyboard.press('Tab')
          await expectSkipFocus(page)
          if (phase !== 'before-enter') {
            await page.keyboard.press('Enter')
            await expect(main).toBeFocused()
            if (phase === 'after-tab') {
              await page.keyboard.press('Tab')
              await expect(page.locator(first)).toBeFocused()
            }
          }
          release()
          await page.waitForLoadState()
          await expect(page.locator('header')).toHaveClass(/is-enhanced/)
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
          if (phase === 'before-enter') {
            await expectSkipFocus(page)
            await page.keyboard.press('Enter')
          }
          await expect(page).toHaveURL(baseURL + path + '#main-content')
          await expect(main).toBeInViewport()
          if (phase === 'after-tab') {
            await expect(page.locator(first)).toBeFocused()
            await expect(page.locator(first)).toBeInViewport()
          } else {
            await expect(main).toBeFocused()
            await expect.poll(() => main.evaluate(element => element.getBoundingClientRect().top)).toBe(0)
          }
          await page.keyboard.press('Tab')
          await expect(page.locator(phase === 'after-tab' ? second : first)).toBeFocused()
        } finally {
          release()
          await context.close()
        }
      })
    }
  }
}

for (const mode of ['direct', 'early-enter', 'advanced', 'no-controller']) {
  test(`monta o site sem APIs opcionais no atalho de conteúdo: ${mode}`, async ({ browser }) => {
    const path = mode === 'direct' ? '/#main-content' : '/contact'
    const { context, page, release } = await prepare(browser, 390, 'pt-BR', path, 844)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    try {
      // Simulate missing features while the real entry module is still held.
      await page.evaluate((mode) => {
        if (mode === 'no-controller') {
          window.AbortController = undefined
          return
        }
        const matches = Element.prototype.matches
        Element.prototype.matches = function (selector) {
          if (selector.includes(':is(')) throw new DOMException('Unsupported :is()', 'SyntaxError')
          return matches.call(this, selector)
        }
      }, mode)
      if (mode !== 'direct') {
        await page.keyboard.press('Tab')
        await expectSkipFocus(page)
        if (mode !== 'no-controller') {
          await page.keyboard.press('Enter')
          await expect(page.locator('#main-content')).toBeFocused()
          if (mode === 'advanced') await page.keyboard.press('Tab')
        }
      }
      release()
      await page.waitForLoadState()
      expect(errors).toEqual([])
      await expect(page.locator('header')).toHaveClass(/is-enhanced/)
      if (mode === 'advanced') await expect(page.locator('.contact-direct')).toBeFocused()
      if (mode === 'no-controller') await expectSkipFocus(page)
      await page.getByRole('button', { name: 'English', exact: true }).click()
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')
      await expect(page.locator('.skip-link')).toHaveText('Skip to content')
      expect(errors).toEqual([])
    } finally {
      release()
      await context.close()
    }
  })
}

for (const [path, width, height, locale] of [
  ['/home?projectSearch=MATLAB#project-cep', 320, 568, 'en-US'],
  ['/#project-cep', 1440, 900, 'pt-BR']
]) {
  for (const key of ['Enter', 'Tab']) {
    test(`mantém a atuação após Voltar durante a montagem em ${width}px com ${key}`, async ({ browser }) => {
      const { context, page, release } = await prepare(browser, width, locale, path, height, true)
      try {
        const work = page.locator('.hero-actions a[href="/#work"]')
        await page.keyboard.press('Tab')
        await expectSkipFocus(page)
        await page.keyboard.press('Enter')
        await expect(page.locator('#main-content')).toBeFocused()
        await page.goBack({ waitUntil: 'commit' })
        await expect(page).toHaveURL(baseURL + path)
        await page.keyboard.press('Tab')
        await page.keyboard.press('Tab')
        await expect(work).toBeFocused()
        const length = await page.evaluate(() => history.length)
        release()
        await page.waitForLoadState()
        await expect(page.locator('header')).toHaveClass(/is-enhanced/)
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
        await expect(work).toBeFocused()
        await expect(work).toBeInViewport({ ratio: 1 })
        await expect(page).toHaveURL(baseURL + path)
        expect(await page.evaluate(() => history.length)).toBe(length)
        await page.keyboard.press(key)
        if (key === 'Enter') {
          await expect(page.locator('#work')).toBeFocused()
          await expect(page).toHaveURL(/#work$/)
          await page.keyboard.press('Tab')
          await expect(page.locator('.current-role h3 a')).toBeFocused()
        } else {
          await expect(page.locator('.hero-socials a').first()).toBeFocused()
        }
      } finally {
        release()
        await context.close()
      }
    })
  }
}

for (const search of ['', '?projectSearch=MATLAB']) {
  for (const choice of ['deslizar', 'teclado', 'movimento', 'Shift antes', 'Shift depois', 'retomar', 'continuar gesto']) {
    const swipe = choice !== 'teclado' && choice !== 'retomar'
    test(`respeita a última escolha após Voltar: ${choice} ${search || 'sem filtro'}`, async ({ browser }) => {
      const path = '/home' + search + '#project-cep'
      const { context, page, release } = await prepare(browser, 320, 'en-US', path, 568, true, true)
      try {
        const work = page.locator('.hero-actions a[href="/#work"]')
        await page.keyboard.press('Tab')
        await expectSkipFocus(page)
        await page.keyboard.press('Enter')
        await expect(page.locator('#main-content')).toBeFocused()
        await page.goBack({ waitUntil: 'commit' })
        await expect(page).toHaveURL(baseURL + path)
        await page.keyboard.press('Tab')
        await page.keyboard.press('Tab')
        await expect(work).toBeFocused()
        await expect(work).toBeInViewport()
        if (choice !== 'teclado') {
          const client = await context.newCDPSession(page)
          const { width, height } = page.viewportSize()
          const touch = (type, fraction) => client.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: fraction ? [{ x: width / 2, y: height * fraction }] : []
          })
          await page.evaluate(() => {
            window.workRefocused = false
            document.addEventListener('focusin', event => {
              if (event.target.matches('.hero-actions a[href="/#work"]')) window.workRefocused = true
            })
          })
          await touch('touchStart', 0.62)
          if (choice === 'retomar') await touch('touchCancel')
          if (choice === 'retomar' || choice === 'continuar gesto') {
            await page.keyboard.press('Shift+Tab')
            await expect(work).not.toBeFocused()
            await page.keyboard.press('Tab')
            await expect(work).toBeFocused()
            await page.evaluate(() => { window.workRefocused = false })
          }
          if (choice === 'Shift antes') await page.keyboard.press('Shift')
          if (swipe && choice !== 'deslizar') await touch('touchMove', 0.55)
          if (choice === 'Shift depois') await page.keyboard.press('Shift')
          release()
          if (swipe) {
            for (const y of [0.53, 0.44, 0.35, 0.25, 0.15]) await touch('touchMove', y)
            await touch('touchEnd')
          }
        } else {
          release()
        }
        await page.waitForLoadState()
        await expect(page.locator('header')).toHaveClass(/is-enhanced/)
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
        await expect(page).toHaveURL(baseURL + path)
        if (swipe) {
          expect(await page.evaluate(() => window.workRefocused)).toBe(false)
          await expect(work).not.toBeFocused()
          if (!search) await expect(work).not.toBeInViewport()
        } else {
          await expect(work).toBeFocused()
          await page.keyboard.press('Enter')
          await expect(page.locator('#work')).toBeFocused()
          await page.keyboard.press('Tab')
          await expect(page.locator('.current-role h3 a')).toBeFocused()
        }
      } finally {
        release()
        await context.close()
      }
    })
  }
}
