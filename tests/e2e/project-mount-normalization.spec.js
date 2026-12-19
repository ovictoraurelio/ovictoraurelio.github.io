const { test, expect } = require('@playwright/test')
const { writeFileSync } = require('node:fs')
const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173'
const linkSelector = '#project-absens a.text-link'

const sample = page => page.evaluate(() => {
  const active = document.activeElement
  const rect = active.getBoundingClientRect()
  const style = getComputedStyle(active)
  const banner = document.querySelector('.cookie-consent-banner')?.getBoundingClientRect()
  return {
    active: { tag: active.tagName, id: active.id, className: active.className, href: active.getAttribute('href'), project: active.closest('article')?.id },
    url: location.href, historyLength: history.length, historyState: history.state,
    scrollY, width: innerWidth, height: innerHeight, lang: document.documentElement.lang,
    rect: rect.toJSON(), focusVisible: active.matches(':focus-visible'), outline: style.outline,
    headerBottom: document.querySelector('header').getBoundingClientRect().bottom,
    banner: banner?.toJSON(), unobstructed: active.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)),
    overflow: document.documentElement.scrollWidth > innerWidth,
    cards: [...document.querySelectorAll('#projects .project-card')].map(card => card.id),
    events: window.mountEvents, replacements: window.mountReplacements,
    gate: window.mountLinkGate
  }
})

const record = async (page, label, data) => {
  const path = test.info().outputPath(label + '.json')
  writeFileSync(path, JSON.stringify(data, null, 2))
  await test.info().attach(label, { path, contentType: 'application/json' })
  await page.screenshot({ path: test.info().outputPath(label + '.png') })
}

const prepare = async (browser, scenario, path, holdFrame = false) => {
  const context = await browser.newContext({ viewport: { width: scenario.width, height: scenario.height || 900 }, locale: scenario.locale, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce' })
  if (scenario.dismissed) await context.addInitScript(() => sessionStorage.setItem('cookieNoticeDismissed', 'true'))
  await context.routeWebSocket('**/*', socket => socket.close())
  let release, requested
  const gate = new Promise(resolve => { release = resolve })
  const held = new Promise(resolve => { requested = resolve })
  const requests = [], errors = []
  await context.route('**/*', async route => {
    const r = route.request(), u = new URL(r.url())
    const allowed = u.origin === new URL(baseURL).origin && r.method() === 'GET'
    requests.push({ url: u.href, method: r.method(), allowed })
    if (!allowed) return route.abort()
    if (/^\/assets\/app\.[^/]+\.js$/.test(u.pathname)) { requested(); await gate }
    return route.continue()
  })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    window.mountEvents = []; window.mountReplacements = []
    for (const type of ['focusin', 'keydown', 'keyup', 'wheel', 'pointerdown', 'hashchange', 'popstate']) document.addEventListener(type, event => window.mountEvents.push({ type, key: event.key, shift: event.shiftKey, trusted: event.isTrusted, project: event.target.closest?.('article')?.id, acquired: document.activeElement === event.target, id: event.target.id, scrollY }), true)
    const replace = history.replaceState.bind(history)
    history.replaceState = (...args) => {
      const from = location.href
      const result = replace(...args)
      window.mountReplacements.push({ from, to: location.href, length: history.length, stack: new Error().stack })
      return result
    }
  })
  const css = page.waitForResponse(response => response.url().startsWith(baseURL) && response.url().endsWith('.css'))
  await page.goto(baseURL + path, { waitUntil: 'commit' })
  await held; await (await css).finished()
  await expect(page.locator(linkSelector)).toBeVisible()
  for (let n = 0; n < 60; n++) {
    await page.keyboard.press('Tab')
    if (await page.locator(linkSelector).evaluate(element => element === document.activeElement)) break
  }
  await expect(page.locator(linkSelector)).toBeFocused()
  const before = await sample(page)
  expect(before.events.some(event => event.type === 'focusin' && event.project === 'project-absens' && event.acquired)).toBe(true)
  if (holdFrame) await page.evaluate(() => {
    const raf = requestAnimationFrame.bind(window)
    const caf = cancelAnimationFrame.bind(window)
    const queue = new Map()
    let id = 0
    window.mountLinkGate = null
    window.requestAnimationFrame = callback => {
      const stack = new Error().stack
      const token = --id
      queue.set(token, callback)
      if (!window.mountLinkGate && stack.includes('restoreMountLinkFocus')) {
        window.mountLinkGate = { stack, scrollY, url: location.href }
      }
      return token
    }
    window.cancelAnimationFrame = token => {
      if (!queue.delete(token)) caf(token)
    }
    window.resumeMountLink = () => {
      window.requestAnimationFrame = raf
      window.cancelAnimationFrame = caf
      for (const callback of queue.values()) raf(callback)
      queue.clear()
    }
  })
  return { context, page, release, before, requests, errors, dismissed: scenario.dismissed }
}

const settled = async page => {
  await page.waitForLoadState('load')
  await expect(page.locator('header')).toHaveClass(/is-enhanced/)
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
}

const expectLinkAndNext = async (session, label) => {
  const { page, before, requests, errors } = session
  await settled(page)
  const after = await sample(page)
  await record(page, label + '-after', after)
  await page.keyboard.press('Tab')
  const next = await sample(page)
  await record(page, label + '-result', { before, after, next, requests, errors })
  expect(after.active.project).toBe('project-absens')
  expect(after.active.tag).toBe('A')
  expect(after.active.href).toBe(before.active.href)
  expect(after.cards).toContain('project-absens')
  expect(after.focusVisible).toBe(true)
  expect(after.unobstructed).toBe(true)
  expect(after.rect.top).toBeGreaterThan(after.headerBottom)
  if (after.banner) expect(after.rect.bottom + 2).toBeLessThan(after.banner.top)
  expect(after.overflow).toBe(false)
  expect(Boolean(after.banner)).toBe(!session.dismissed)
  expect(after.historyLength).toBe(before.historyLength)
  expect(new URL(after.url).searchParams.getAll('projectSearch')).toEqual(['Absens'])
  expect(next.active.project).toBe('project-absens')
  expect(next.active.className).toContain('project-details-toggle')
  expect(errors).toEqual([])
}

for (const width of [320, 390, 1440]) for (const locale of ['pt-BR', 'en-US']) for (const dismissed of [false, true]) for (const duplicate of [false, true]) {
  test(`preserva link na normalização ${width} ${locale} aviso-${dismissed ? 'fechado' : 'aberto'} repetida-${duplicate}`, async ({ browser }) => {
    const scenario = { width, height: width === 320 ? 568 : width === 390 ? 844 : 900, locale, dismissed }
    const session = await prepare(browser, scenario, '/?projectSearch=Absens' + (duplicate ? '&projectSearch=CEP' : '') + '#projects')
    try {
      await record(session.page, 'normalization-before', session.before)
      session.release()
      await expectLinkAndNext(session, 'normalization')
    } finally { session.release(); await session.context.close() }
  })
}

for (const scenario of [{ width: 390, height: 844, locale: 'pt-BR', dismissed: false }, { width: 1440, locale: 'en-US', dismissed: true }]) for (const key of ['Shift', 'Control', 'Alt', 'Meta']) {
  test(`preserva link com modificador isolado ${key} ${scenario.width}`, async ({ browser }) => {
    const session = await prepare(browser, scenario, '/?projectSearch=Absens#projects', true)
    try {
      session.release()
      await session.page.waitForFunction(() => window.mountLinkGate !== null)
      const atGate = await sample(session.page)
      await session.page.keyboard.down(key); await session.page.keyboard.up(key)
      const afterKey = await sample(session.page)
      expect(afterKey.events.some(event => event.type === 'keydown' && event.key === key && event.trusted)).toBe(true)
      await record(session.page, 'modifier-at-gate', { atGate, afterKey })
      await session.page.evaluate(() => window.resumeMountLink())
      await expectLinkAndNext(session, 'modifier')
    } finally { session.release(); await session.context.close() }
  })
}

for (const action of ['Tab', 'Shift+Tab', 'wheel', 'touch', 'focus', 'hash', 'term', 'foreign', 'path']) {
  test(`prioriza intenção posterior à captura: ${action}`, async ({ browser }) => {
    const session = await prepare(browser, { width: 390, height: 844, locale: 'pt-BR', dismissed: true }, '/?projectSearch=Absens#projects', true)
    const { page } = session
    try {
      session.release(); await page.waitForFunction(() => window.mountLinkGate !== null)
      if (action === 'Tab' || action === 'Shift+Tab') await page.keyboard.press(action)
      if (action === 'wheel') {
        const y = await page.evaluate(() => scrollY)
        await page.mouse.move(350, 500); await page.mouse.wheel(0, -160)
        await page.waitForFunction(start => scrollY < start - 100, y)
      }
      if (action === 'touch') await page.locator('#project-search-hint').tap()
      if (action === 'focus') {
        await page.locator('header .brand').focus()
        await expect(page.locator('header .brand')).toBeFocused()
      }
      if (action === 'hash') await page.evaluate(() => { location.hash = '#about' })
      if (action === 'term') await page.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/?projectSearch=CEP#projects'))
      if (action === 'foreign' || action === 'path') await page.evaluate(action => {
        const url = new URL(location.href)
        if (action === 'foreign') url.searchParams.set('ref', 'later-intent')
        else url.pathname = '/home'
        history.replaceState(history.state, '', url.href)
      }, action)
      const latest = await sample(page)
      await page.evaluate(() => window.resumeMountLink())
      await settled(page)
      const after = await sample(page)
      await record(page, 'latest-intent', { action, before: session.before, latest, after, errors: session.errors })
      expect(after.active.tag === 'A' && after.active.project === 'project-absens').toBe(false)
      expect(after.url).toBe(latest.url)
      if (['Tab', 'Shift+Tab', 'focus'].includes(action)) expect(after.active).toEqual(latest.active)
      if (action === 'wheel') expect(after.scrollY).toBe(latest.scrollY)
      if (action === 'term') expect(after.cards).not.toContain('project-absens')
      expect(session.errors).toEqual([])
    } finally { session.release(); await session.context.close() }
  })
}

test('normaliza a busca preservando parâmetros alheios e a história', async ({ browser }) => {
  const session = await prepare(browser, { width: 390, height: 844, locale: 'pt-BR', dismissed: false }, '/?ref=fixture&keep=1&projectSearch=Absens&keep=2&projectSearch=CEP#projects')
  try {
    session.release(); await expectLinkAndNext(session, 'foreign-preserved')
    const url = new URL(session.page.url())
    expect(url.searchParams.get('ref')).toBe('fixture')
    expect(url.searchParams.getAll('keep')).toEqual(['1', '2'])
  } finally { session.release(); await session.context.close() }
})
