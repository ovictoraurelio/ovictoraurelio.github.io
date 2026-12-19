const { test, expect } = require('@playwright/test')

const shared = '/?keep=a&projectSearch=MATLAB&keep=b#projects'

async function delayApp(page, path, image) {
  let release
  const gate = new Promise((resolve) => { release = resolve })
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== new URL(test.info().project.use.baseURL).origin) return route.abort()
    if (/^\/assets\/app\.[^/]+\.js$/.test(url.pathname) || url.pathname === '/src/main.js') await gate
    if (image && url.pathname === "/victor-aurelio.webp") await image
    await route.continue()
  })
  await page.goto(path, { waitUntil: 'commit' })
  await expect(page.getByRole('searchbox')).toHaveValue('')
  await expect(page.locator('.language-selector')).toBeHidden()
  return async () => {
    release()
    await page.waitForLoadState()
    await expect(page.locator('.language-selector')).toBeVisible()
  }
}

for (const mobile of [false, true]) {
  test.describe(mobile ? 'touch' : 'Tab', () => {
    test.use(mobile ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'en-US' } : {})
    for (const path of ['/', shared]) {
      test('continua a edição da busca estática em ' + path, async ({ page }) => {
        const mount = await delayApp(page, path)
        const field = page.getByRole('searchbox')
        if (mobile) {
          await field.evaluate(e => e.scrollIntoView({ block: 'center' }))
          await field.tap()
        }
        else {
          for (let i = 0; i < 40 && !await page.locator('#project-search:focus').count(); i++)
            await page.keyboard.press('Tab')
        }
        await expect(field).toBeFocused()
        await page.keyboard.type('CEP')
        await page.keyboard.press('Shift+ArrowLeft')
        const selection = () => field.evaluate(e => [e.selectionStart, e.selectionEnd, e.selectionDirection])
        expect(await selection()).toEqual([2, 3, 'backward'])
        const length = await page.evaluate(() => history.length)
        await mount()
        expect(await field.inputValue()).toBe('CEP')
        await expect(field).toBeFocused()
        expect(await selection()).toEqual([2, 3, 'backward'])
        expect(await field.evaluate(e => {
          const rect = e.getBoundingClientRect()
          return [rect.top + 1, rect.bottom - 1].every(y =>
            document.elementFromPoint(rect.left + rect.width / 2, y) === e
          )
        })).toBe(true)
        await expect(page.locator('.project-card')).toHaveId('project-cep')
        await expect(page).toHaveURL(path === '/' ? '/?projectSearch=CEP' : shared.replace('MATLAB', 'CEP'))
        expect(await page.evaluate(() => history.length)).toBe(length)
        await page.keyboard.press('x')
        await expect(field).toHaveValue('CEx')
      })
    }
  })
}

for (const mode of ['clear', 'focus', 'restore', 'hash', 'scroll']) {
  test('busca na montagem com ' + mode, async ({ page }) => {
    const mount = await delayApp(page, shared)
    const field = page.getByRole('searchbox')
    await field.click()
    if (mode === 'restore') await field.evaluate(e => { e.value = 'CEP' })
    else if (mode !== 'focus') await page.keyboard.type('CEP')
    if (mode === 'clear') await page.keyboard.press('Escape')
    if (mode === 'hash') await page.evaluate(() => { location.hash = 'project-absens' })
    if (mode === 'scroll') {
      await page.mouse.wheel(0, -2000)
      await expect(field).not.toBeInViewport()
    }
    await mount()
    const value = mode === 'clear' ? '' : mode === 'scroll' ? 'CEP' : 'MATLAB'
    expect(await field.inputValue()).toBe(value)
    expect(new URL(page.url()).searchParams.get('projectSearch')).toBe(value || null)
    if (mode === 'clear') await expect(field).toBeFocused()
    else await expect(field).not.toBeFocused()
    if (mode === 'hash') expect(new URL(page.url()).hash).toBe('#project-absens')
    if (mode === 'scroll') await expect(field).not.toBeInViewport()
  })
}

test('voltar antes da montagem prevalece sobre a edição', async ({ page }) => {
  const mount = await delayApp(page, shared)
  await page.evaluate(() => history.pushState({}, '', '/?projectSearch=Absens#projects'))
  await page.getByRole('searchbox').click()
  await page.keyboard.type('CEP')
  await page.goBack({ waitUntil: 'commit' })
  await mount()
  await expect(page).toHaveURL(shared)
  await expect(page.getByRole('searchbox')).toHaveValue('MATLAB')
  await expect(page.locator('.project-card')).toHaveId('project-energia-consumida')
})

test('mantém a escolha de foco posterior à edição', async ({ page }) => {
  const mount = await delayApp(page, shared)
  const field = page.getByRole('searchbox')
  await field.click()
  await page.keyboard.type('CEP')
  const brand = page.locator('header .brand')
  await brand.focus()
  await mount()
  await expect(brand).toBeFocused()
  await expect(field).toHaveValue('CEP')
})

test('a edição supera uma âncora anterior sem removê-la', async ({ page }) => {
  const mount = await delayApp(page, '/#about')
  const field = page.getByRole('searchbox')
  await field.click()
  await page.keyboard.type('CEP')
  await mount()
  await expect(page.locator('#about')).toHaveCount(1)
  await expect(page).toHaveURL('/?projectSearch=CEP#about')
  await expect(field).toBeFocused()
  await page.keyboard.press('x')
  await expect(field).toHaveValue('CEPx')
})

test('respeita uma rolagem curta posterior à edição', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const mount = await delayApp(page, shared)
  const field = page.getByRole('searchbox')
  await field.evaluate(e => e.scrollIntoView({ block: 'center' }))
  await field.click()
  await page.keyboard.type('CEP')
  const y = await page.evaluate(() => scrollY)
  await page.mouse.wheel(0, 60)
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(y + 60)
  await mount()
  await expect(field).toHaveValue('CEP')
  expect(await page.evaluate(() => scrollY)).toBe(y + 60)
})

test('uma reposição silenciosa não vira busca compartilhada', async ({ page }) => {
  const mount = await delayApp(page, shared)
  const field = page.getByRole('searchbox')
  await field.click()
  await page.keyboard.type('CEP')
  await field.evaluate(e => { e.value = 'Absens' })
  await mount()
  expect(await field.inputValue()).toBe('CEP')
  await expect(page).toHaveURL(shared.replace('MATLAB', 'CEP'))
  await expect(page.locator('.project-card')).toHaveId('project-cep')
})

for (const action of ['contact', 'skip', 'projects', 'back']) {
  test('mantém o destino antes do primeiro quadro em ' + action, async ({ page }) => {
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => {
      if (message.type() === 'error' && message.text().includes('TypeError')) errors.push(message.text())
    })
    const id = ['projects', 'back'].includes(action) ? 'projects' : 'main-content'
    const mount = await delayApp(page, '/#' + id)
    const field = page.getByRole('searchbox')
    await field.click()
    await page.keyboard.type('CEP')
    const y = await page.evaluate(() => {
      const request = window.requestAnimationFrame.bind(window)
      const cancel = window.cancelAnimationFrame.bind(window)
      const pending = new Map()
      let key = 0
      window.requestAnimationFrame = fn => { pending.set(--key, fn); return key }
      window.cancelAnimationFrame = k => { if (!pending.delete(k)) cancel(k) }
      window.resumeFrames = () => {
        window.requestAnimationFrame = request
        window.cancelAnimationFrame = cancel
        for (const fn of pending.values()) request(fn)
      }
      return scrollY
    })
    await mount()
    const initial = await page.locator('#' + id).count()
    await expect(field).toBeFocused()
    expect(await page.evaluate(() => scrollY)).toBe(y)
    if (action === 'skip') {
      for (let i = 0; i < 40 && !await page.locator('.skip-link:focus').count(); i++)
        await page.keyboard.press('Shift+Tab')
      await expect(page.locator('.skip-link')).toBeFocused()
      await page.keyboard.press('Enter')
    } else {
      const link = page.locator(action === 'contact' ? '.header-contact'
        : '.main-nav a[href="/#' + (action === 'back' ? 'work' : 'projects') + '"]')
      const rect = await link.boundingBox()
      await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2)
      if (action === 'back') {
        await expect(page.locator('#work')).toBeFocused()
        await page.goBack({ waitUntil: 'commit' })
      }
    }
    const destination = page.locator('#' + id)
    const active = await page.evaluate(() => document.activeElement.id)
    await page.evaluate(() => window.resumeFrames())
    expect(errors).toEqual([])
    expect(initial).toBe(1)
    expect(active).toBe(id)
    await expect(destination).toHaveCount(1)
    await expect(destination).toBeFocused()
    if (action === 'contact') await expect(page).toHaveURL('/contact')
    if (action === 'back') await expect.poll(() => page.evaluate(() => scrollY)).toBe(y)
    await page.keyboard.press('Tab')
    if (id === 'projects') await expect(field).toBeFocused()
    if (action === 'contact') await expect(page.locator('.contact-direct')).toBeFocused()
  })
}

for (const [fragment, target] of [['%70rojects', 'projects'], ['%6Dain-content', 'main-content']]) {
  test('continua a busca sem reescrever #' + fragment, async ({ page }) => {
    const path = shared.replace('#projects', '#' + fragment)
    const mount = await delayApp(page, path)
    const field = page.getByRole('searchbox')
    await field.click()
    await page.keyboard.type('CEP')
    await page.keyboard.press('ArrowLeft')
    await mount()
    expect(new URL(page.url()).hash).toBe('#' + fragment)
    await expect(page).toHaveURL(path.replace('MATLAB', 'CEP'))
    await expect(page.locator('#' + target)).toHaveCount(1)
    await expect(page.locator('.project-card')).toHaveId('project-cep')
    expect(await field.evaluate(e => [e === document.activeElement, e.selectionStart, e.selectionEnd])).toEqual([true, 2, 2])
    await page.keyboard.press('x')
    await expect(field).toHaveValue('CExP')
  })
}

test('a seleção pertence ao texto editado mesmo após reposição curta', async ({ page }) => {
  const mount = await delayApp(page, shared)
  const field = page.getByRole('searchbox')
  await field.click()
  await page.keyboard.type('CEP')
  await page.keyboard.press('ArrowLeft')
  expect(await field.evaluate(e => e.selectionStart)).toBe(2)
  await field.evaluate(e => { e.value = 'A' })
  await mount()
  await expect(field).toHaveValue('CEP')
  expect(await field.evaluate(e => [e.selectionStart, e.selectionEnd])).toEqual([2, 2])
  await page.keyboard.press('x')
  await expect(field).toHaveValue('CExP')
})

test('continua digitando antes do quadro com a seção já alinhada', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 })
  let finish
  const image = new Promise(resolve => { finish = resolve })
  const mount = await delayApp(page, shared, image)
  const field = page.getByRole('searchbox')
  try {
    await field.click()
    await page.locator('#projects').evaluate(e => e.scrollIntoView())
    await page.keyboard.type('CEP')
    await page.keyboard.press('ArrowLeft')
    const y = await page.evaluate(() => {
      const request = window.requestAnimationFrame.bind(window)
      const queue = []
      window.requestAnimationFrame = fn => queue.push(fn)
      window.resumeFrames = () => {
        window.requestAnimationFrame = request
        queue.forEach(fn => request(fn))
      }
      return scrollY
    })
    const loaded = mount()
    await page.waitForLoadState('domcontentloaded')
    expect(await page.evaluate(() => [document.readyState, scrollY])).toEqual(['interactive', y])
    await page.keyboard.press('x')
    const value = await field.inputValue()
    await page.evaluate(() => window.resumeFrames())
    finish()
    await loaded
    expect(value).toBe('CExP')
    await expect(field).toBeFocused()
    await expect(field).toHaveValue('CExP')
  } finally { finish() }
})
