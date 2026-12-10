const { test, expect } = require('@playwright/test')
const { writeFileSync } = require('node:fs')
const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173'
const ids = ['project-absens', 'project-nutricao-total', 'project-neural-network-js']

const prepare = async (browser, width, locale = 'pt-BR', path = '/', javaScriptEnabled = true) => {
  const context = await browser.newContext({ viewport: { width, height: 900 }, locale, javaScriptEnabled, reducedMotion: 'reduce', serviceWorkers: 'block' })
  await context.addCookies([{ name: 'cookiesAccepted', value: 'true', url: baseURL }])
  await context.routeWebSocket('**/*', socket => socket.close())
  let release, held
  const gate = new Promise(resolve => { release = resolve })
  const requested = new Promise(resolve => { held = resolve })
  const requests = [], errors = []
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url())
    const allowed = url.origin === new URL(baseURL).origin && request.method() === 'GET'
    const module = allowed && /^\/assets\/app\.[^/]+\.js$/.test(url.pathname)
    requests.push({ url: url.href, method: request.method(), allowed, held: module })
    if (!allowed) return route.abort()
    if (module) { held(); await gate }
    return route.continue()
  })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    window.projectFocusEvents = []
    document.addEventListener('focusin', event => window.projectFocusEvents.push({ type: event.type, tag: event.target.tagName, id: event.target.id, project: event.target.closest('article')?.id, acquired: document.activeElement === event.target }))
    window.projectWheelEvents = []
    document.addEventListener('wheel', event => window.projectWheelEvents.push({ trusted: event.isTrusted, deltaY: event.deltaY, defaultPrevented: event.defaultPrevented, scrollY }), true)
    window.projectTemporaryListeners = []
    const add = EventTarget.prototype.addEventListener, remove = EventTarget.prototype.removeEventListener
    const types = ['focusin', 'keydown', 'pointerdown', 'click', 'blur', 'hashchange', 'popstate', 'wheel']
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if ((this === document || this === window) && options === true && types.includes(type)) {
        window.projectTemporaryListeners.push({ node: this, type, listener, live: true })
      }
      return add.call(this, type, listener, options)
    }
    EventTarget.prototype.removeEventListener = function (type, listener, options) {
      if (options === true) for (const record of window.projectTemporaryListeners) {
        if (record.node === this && record.type === type && record.listener === listener) record.live = false
      }
      return remove.call(this, type, listener, options)
    }
  })
  const css = page.waitForResponse(response => response.url().startsWith(baseURL) && response.url().endsWith('.css'))
  await page.goto(baseURL + path, { waitUntil: 'commit' })
  if (javaScriptEnabled) await requested
  await (await css).finished()
  await expect(page.locator('header')).toBeVisible()
  return { context, page, release, requests, errors }
}

const tabTo = async (page, selector) => {
  for (let step = 0; step < 60; step++) {
    await page.keyboard.press('Tab')
    if (await page.locator(selector).evaluate(element => document.activeElement === element)) return
  }
  throw Error('Tab did not acquire ' + selector)
}

const measure = page => page.evaluate(() => {
  const element = document.activeElement, rect = element.getBoundingClientRect(), style = getComputedStyle(element)
  return {
    tag: element.tagName, id: element.id, project: element.closest('article')?.id,
    href: element.getAttribute('href'), text: element.tagName === 'BODY' ? '' : element.textContent.trim(),
    focused: element.matches(':focus'), focusVisible: element.matches(':focus-visible'),
    rect: rect.toJSON(), outline: style.outline, outlineColor: style.outlineColor, color: style.color,
    background: getComputedStyle(document.querySelector('.project-card')).backgroundColor,
    bodyBackground: getComputedStyle(document.body).backgroundColor,
    unobstructed: element.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)),
    headerBottom: document.querySelector('header').getBoundingClientRect().bottom,
    width: innerWidth, height: innerHeight, overflow: document.documentElement.scrollWidth > innerWidth,
    hash: location.hash, search: location.search, scrollY,
    events: window.projectFocusEvents || [], competing: window.projectCompeting || [],
    listeners: (window.projectTemporaryListeners || []).map(({ type, live }) => ({ type, live }))
  }
})

const save = async (page, label, data) => {
  const file = test.info().outputPath(label + '.json')
  writeFileSync(file, JSON.stringify(data, null, 2))
  await test.info().attach(label, { path: file, contentType: 'application/json' })
  await page.screenshot({ path: test.info().outputPath(label + '.png') })
}

const mounted = async page => {
  await expect(page.locator('header')).toHaveClass(/is-enhanced/)
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
}

for (const path of ['/', '/#projects']) for (const width of [320, 390, 1440]) for (const locale of ['pt-BR', 'en-US']) for (const id of ids) {
  test(`continua no link ${id} após montagem ${width}px ${locale} ${path}`, async ({ browser }) => {
    const { context, page, release, requests, errors } = await prepare(browser, width, locale, path)
    const selector = `#${id} .project-actions > a.text-link`
    try {
      await tabTo(page, selector)
      const before = await measure(page)
      await save(page, 'before', before)
      release()
      await mounted(page)
      const after = await measure(page)
      await save(page, 'after', after)
      await page.keyboard.press('Tab')
      const next = await measure(page)
      await save(page, 'continuation', { before, after, next, requests, errors })
      expect(before.project).toBe(id)
      expect(before.focusVisible).toBe(true)
      expect(before.events.some(event => event.project === id && event.acquired)).toBe(true)
      expect(after.project).toBe(id)
      expect(after.tag).toBe('A')
      expect(after.href).toBe(before.href)
      expect(after.focusVisible).toBe(true)
      expect(after.unobstructed).toBe(true)
      expect(after.rect.y).toBeGreaterThanOrEqual(after.headerBottom + 2)
      expect(after.rect.bottom).toBeLessThanOrEqual(after.height - 2)
      expect(after.overflow).toBe(false)
      expect(after.hash).toBe(path === '/' ? '' : '#projects')
      expect(after.listeners).toHaveLength(8)
      expect(after.listeners.every(listener => !listener.live)).toBe(true)
      expect(next.project).toBe(id)
      expect(next.tag).toBe('BUTTON')
      expect(next.id).not.toBe('project-search')
      await expect(page.locator('html')).toHaveAttribute('lang', locale === 'en-US' ? 'en' : 'pt-BR')
      await expect(page.locator('.menu-toggle')).toHaveAttribute('aria-expanded', 'false')
      expect(errors).toEqual([])
      expect(context.pages()).toHaveLength(1)
    } finally { release(); await context.close() }
  })
}

const wheelSample = async page => ({
  ...await measure(page),
  ...await page.evaluate(() => ({
    wheel: window.projectWheelEvents,
    gate: window.projectWheelGate,
    firstInterval: window.projectWheelFirstInterval,
    targetRect: document.querySelector('#project-absens .project-actions > a.text-link').getBoundingClientRect().toJSON()
  }))
})

for (const scenario of [
  { width: 390, locale: 'pt-BR', delta: -550 },
  { width: 390, locale: 'pt-BR', delta: 550 },
  { width: 320, locale: 'en-US', delta: -550 },
  { width: 320, locale: 'en-US', delta: 550 },
  { width: 1440, locale: 'en-US', delta: -550 },
  { width: 1440, locale: 'en-US', delta: 550 },
  { width: 390, locale: 'pt-BR', delta: 0 }
]) {
  test(`prioriza wheel real antes do frame ${scenario.width}px ${scenario.locale} ${scenario.delta}`, async ({ browser }) => {
    const { context, page, release, requests, errors } = await prepare(browser, scenario.width, scenario.locale, '/#projects')
    try {
      await tabTo(page, '#project-absens .project-actions > a.text-link')
      const before = await wheelSample(page)
      expect(before.project).toBe('project-absens')
      expect(before.focusVisible).toBe(true)
      expect(before.events.some(event => event.project === 'project-absens' && event.acquired)).toBe(true)
      await page.evaluate(() => {
        const frame = requestAnimationFrame
        window.projectWheelGate = null
        window.requestAnimationFrame = callback => {
          const stack = new Error().stack
          if (stack.includes('restoreMountLinkFocus')) {
            window.projectWheelGate = { stack, scrollY, tag: document.activeElement.tagName }
            window.projectWheelResume = () => frame.call(window, callback)
            window.requestAnimationFrame = frame
            return -1
          }
          return frame.call(window, callback)
        }
      })
      release()
      await page.waitForFunction(() => window.projectWheelGate !== null)
      const atGate = await wheelSample(page)
      await save(page, 'wheel-at-gate', atGate)
      if (scenario.delta) {
        await page.mouse.move(scenario.width - 20, 700)
        await page.mouse.wheel(0, scenario.delta)
        await page.waitForFunction(start => window.projectWheelEvents.some(event => event.trusted) && Math.abs(scrollY - start) > 100, atGate.scrollY)
      }
      const afterAction = await wheelSample(page)
      await save(page, 'wheel-after-action', afterAction)
      await page.evaluate(() => window.projectWheelResume())
      await mounted(page)
      const after = await wheelSample(page)
      await save(page, 'wheel-after', { scenario, before, atGate, afterAction, after, requests, errors })
      expect(atGate.tag).toBe('BODY')
      expect(atGate.gate.stack).toContain('restoreMountLinkFocus')
      if (scenario.delta) {
        expect(afterAction.wheel).toEqual([expect.objectContaining({ trusted: true, deltaY: scenario.delta, defaultPrevented: false })])
        expect((afterAction.scrollY - atGate.scrollY) * Math.sign(scenario.delta)).toBeGreaterThan(100)
        expect(after.scrollY).toBe(afterAction.scrollY)
        expect(after.tag).toBe('BODY')
        expect(after.project).toBeUndefined()
        expect(after.events.filter(event => event.project === 'project-absens' && event.acquired)).toHaveLength(1)
      } else {
        expect(after.wheel).toEqual([])
        expect(after.project).toBe('project-absens')
        expect(after.tag).toBe('A')
        expect(after.focusVisible).toBe(true)
        expect(after.unobstructed).toBe(true)
        expect(after.rect.top).toBeGreaterThan(after.headerBottom)
        await page.keyboard.press('Tab')
        await expect(page.locator('#project-absens .project-details-toggle')).toBeFocused()
        await save(page, 'wheel-control-next-tab', await measure(page))
      }
      expect(after.hash).toBe('#projects')
      expect(after.listeners.every(listener => !listener.live)).toBe(true)
      expect(after.overflow).toBe(false)
      await expect(page.locator('.menu-toggle')).toHaveAttribute('aria-expanded', 'false')
      expect(errors).toEqual([])
    } finally { release(); await context.close() }
  })
}

for (const delta of [-550, 550]) {
  test(`cancela por wheel programático no primeiro intervalo ${delta}`, async ({ browser }) => {
    const { context, page, release, errors } = await prepare(browser, 390, 'pt-BR', '/#projects')
    try {
      await tabTo(page, '#project-absens .project-actions > a.text-link')
      const before = await measure(page)
      await page.evaluate(delta => {
        const original = document.querySelector('#project-absens')
        const observer = new MutationObserver(() => {
          if (original.isConnected) return
          observer.disconnect()
          const target = document.querySelector('#projects')
          window.projectWheelFirstInterval = { before: scrollY, targetConnected: target.isConnected }
          target.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: delta }))
          requestAnimationFrame(() => { window.projectWheelFirstInterval.afterRouterScroll = scrollY })
        })
        observer.observe(document.querySelector('#app'), { childList: true, subtree: true })
      }, delta)
      release()
      await mounted(page)
      const after = await wheelSample(page)
      await save(page, 'wheel-first-interval', { delta, before, after, errors })
      expect(before.project).toBe('project-absens')
      expect(before.focusVisible).toBe(true)
      expect(after.wheel).toEqual([expect.objectContaining({ trusted: false, deltaY: delta })])
      expect(after.firstInterval.targetConnected).toBe(true)
      expect(after.tag).toBe('BODY')
      expect(after.scrollY).toBe(after.firstInterval.afterRouterScroll)
      expect(after.events.filter(event => event.project === 'project-absens' && event.acquired)).toHaveLength(1)
      expect(after.listeners.every(listener => !listener.live)).toBe(true)
      expect(errors).toEqual([])
    } finally { release(); await context.close() }
  })
}

for (const width of [320, 390, 1440]) {
  test(`mantém teclado no SSG com scripting desabilitado ${width}px`, async ({ browser }) => {
    const { context, page, release, errors } = await prepare(browser, width, 'en-US', '/', false)
    try {
      const selector = '#project-absens .project-actions > a.text-link'
      await tabTo(page, selector)
      const before = await measure(page)
      await page.keyboard.press('Tab')
      const next = await measure(page)
      await save(page, 'nojs', { before, next, errors })
      expect(before.project).toBe('project-absens')
      expect(before.focusVisible).toBe(true)
      expect(next.project).toBe('project-absens')
      await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
      await expect(page.locator('.project-card')).toHaveCount(3)
      expect(errors).toEqual([])
    } finally { release(); await context.close() }
  })
}

for (const phase of ['mutation', 'frame']) for (const owner of ['projects', 'header', 'outside', 'released']) {
  test(`preserva nova intenção em ${phase}: ${owner}`, async ({ browser }) => {
    const { context, page, release, errors } = await prepare(browser, 390)
    const selector = owner === 'projects' || owner === 'released'
      ? '#project-nutricao-total .project-details-toggle'
      : owner === 'header' ? '.site-header .brand' : '.about-details summary'
    try {
      await tabTo(page, '#project-absens .project-actions > a.text-link')
      await page.evaluate(({ phase, selector, owner }) => {
        const original = document.querySelector('#project-absens')
        window.projectCompeting = []
        let used = false
        const compete = () => {
          if (used || original.isConnected) return
          const target = document.querySelector(selector)
          if (!target?.getClientRects().length) return
          used = true
          target.addEventListener('focusin', () => window.projectCompeting.push({ phase, selector, acquired: document.activeElement === target, connected: target.isConnected, rects: target.getClientRects().length }), { once: true })
          target.focus({ preventScroll: true })
          if (owner === 'released') target.blur()
        }
        if (phase === 'mutation') {
          const observer = new MutationObserver(() => { compete(); if (used) observer.disconnect() })
          observer.observe(document.querySelector('#app'), { childList: true, subtree: true })
        } else {
          const frame = window.requestAnimationFrame
          window.requestAnimationFrame = callback => frame.call(window, time => {
            compete()
            if (used) window.requestAnimationFrame = frame
            callback(time)
          })
        }
      }, { phase, selector, owner })
      release()
      await mounted(page)
      const after = await measure(page)
      await save(page, 'competing', { after, errors })
      expect(after.competing).toEqual([expect.objectContaining({ phase, selector, acquired: true, connected: true, rects: 1 })])
      expect(after.listeners.every(listener => !listener.live)).toBe(true)
      if (owner === 'released') expect(after.tag).toBe('BODY')
      else await expect(page.locator(selector)).toBeFocused()
      await expect(page.locator('.menu-toggle')).toHaveAttribute('aria-expanded', 'false')
      expect(errors).toEqual([])
      if (owner !== 'released') {
        await page.keyboard.press('Tab')
        const next = await measure(page)
        await save(page, 'competing-continuation', next)
        expect(next.project).not.toBe('project-absens')
      }
    } finally { release(); await context.close() }
  })
}

for (const mode of ['none', 'blur-before', 'changed-before', 'direct-hash', 'hash-no-focus', 'permalink-no-focus', 'activated-anchor', 'filtered-out', 'filtered-in']) {
  test(`respeita intenção e apresentação locais: ${mode}`, async ({ browser }) => {
    const path = mode === 'direct-hash' || mode === 'permalink-no-focus' ? '/#project-neural-network-js'
      : mode === 'hash-no-focus' ? '/#projects'
      : mode === 'filtered-out' ? '/?projectSearch=Energia'
      : mode === 'filtered-in' ? '/?projectSearch=Absens' : '/'
    const { context, page, release, errors } = await prepare(browser, 390, 'pt-BR', path)
    try {
      if (!['none', 'hash-no-focus', 'permalink-no-focus'].includes(mode)) await tabTo(page, '#project-absens .project-actions > a.text-link')
      if (mode === 'blur-before') await page.locator('#project-absens a.text-link').evaluate(element => element.blur())
      if (mode === 'changed-before') await tabTo(page, '.about-details summary')
      if (mode === 'activated-anchor') {
        await tabTo(page, '.main-nav a[href="/#history"]')
        await page.keyboard.press('Enter')
      }
      const before = await measure(page)
      release()
      await mounted(page)
      const after = await measure(page)
      await save(page, 'local-intent', { before, after, errors })
      expect(after.listeners.every(listener => !listener.live)).toBe(true)
      if (mode === 'filtered-in') {
        expect(after.project).toBe('project-absens')
        expect(after.tag).toBe('A')
        await expect(page.locator('.project-card')).toHaveCount(1)
      } else expect(after.tag === 'A' && after.project === 'project-absens').toBe(false)
      if (mode === 'none') expect(after.scrollY).toBe(0)
      if (mode === 'changed-before') expect(before.tag).toBe('SUMMARY')
      if (mode === 'blur-before') expect(before.tag).toBe('BODY')
      if (mode === 'filtered-out') {
        await expect(page.locator('.project-card')).toHaveCount(1)
        await expect(page.locator('#project-energia-consumida')).toBeVisible()
        await expect(page.locator('#project-absens')).toHaveCount(0)
        await expect(page.locator('#project-search')).toHaveValue('Energia')
        expect(after.search).toBe('?projectSearch=Energia')
      }
      if (mode === 'direct-hash' || mode === 'permalink-no-focus') {
        expect(after.hash).toBe('#project-neural-network-js')
        await expect(page.locator('#project-neural-network-js-details')).toBeVisible()
      }
      if (mode === 'hash-no-focus') {
        expect(after.hash).toBe('#projects')
        expect(after.project).toBeUndefined()
        await page.keyboard.press('Tab')
        await expect(page.locator('#project-search')).toBeFocused()
      }
      if (mode === 'activated-anchor') expect(after.hash).toBe('#history')
      await expect(page.locator('.menu-toggle')).toHaveAttribute('aria-expanded', 'false')
      expect(errors).toEqual([])
    } finally { release(); await context.close() }
  })
}

for (const phase of ['mutation', 'frame']) for (const action of ['hash', 'anchor']) {
  test(`prioriza navegação posterior ${action} em ${phase}`, async ({ browser }) => {
    const { context, page, release, errors } = await prepare(browser, 390, 'pt-BR', '/#projects')
    try {
      await tabTo(page, '#project-absens .project-actions > a.text-link')
      await page.evaluate(({ phase, action }) => {
        const original = document.querySelector('#project-absens')
        window.projectCompeting = []
        let used = false
        const navigate = () => {
          if (used || original.isConnected) return
          used = true
          if (action === 'hash') location.hash = '#history'
          else document.querySelector('.brand').click()
          window.projectCompeting.push({ phase, action, hash: location.hash, invoked: true })
        }
        if (phase === 'mutation') {
          const observer = new MutationObserver(() => { navigate(); if (used) observer.disconnect() })
          observer.observe(document.querySelector('#app'), { childList: true, subtree: true })
        } else {
          const frame = requestAnimationFrame
          window.requestAnimationFrame = callback => frame.call(window, time => {
            navigate()
            if (used) window.requestAnimationFrame = frame
            callback(time)
          })
        }
      }, { phase, action })
      release()
      await mounted(page)
      await expect(page).toHaveURL(baseURL + (action === 'hash' ? '/#history' : '/'))
      const after = await measure(page)
      await save(page, 'later-navigation', { after, errors })
      expect(after.competing).toHaveLength(1)
      expect(after.project).toBeUndefined()
      expect(after.listeners.every(listener => !listener.live)).toBe(true)
      expect(errors).toEqual([])
    } finally { release(); await context.close() }
  })
}
