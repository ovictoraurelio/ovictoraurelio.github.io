const { test, expect } = require('@playwright/test')

test.use({ hasTouch: true, isMobile: true, viewport: { width: 568, height: 320 } })

for (const locale of ['pt', 'en']) {
  for (const outcome of ['success', 'denied', 'absent']) {
    test(`toque mostra o resultado da cópia com aviso aberto (${locale}, ${outcome})`, async ({ page, baseURL }) => {
      await page.route('**/*', route => new URL(route.request().url()).origin === baseURL
        ? route.continue() : route.abort())
      await page.addInitScript(({ locale, outcome }) => {
        localStorage.setItem('preferredLocale', locale)
        window.writes = []
        Object.defineProperty(navigator, 'clipboard', {
          value: outcome === 'absent' ? undefined : {
            writeText: url => new Promise((resolve, reject) => {
              window.writes.push(url)
              window.finish = () => outcome === 'success' ? resolve() : reject(new DOMException('Denied', 'NotAllowedError'))
            })
          }
        })
      }, { locale, outcome })
      await page.goto('/?keep=a&keep=b&projectSearch=M%C3%81TLAB#projects')
      const copy = page.locator('.project-search-controls button:last-child')
      await expect(page.locator('.project-card h3')).toHaveText('Energia Consumida')
      const edges = await page.evaluate(() => ({
        top: document.querySelector('header').getBoundingClientRect().bottom,
        bottom: document.querySelector('.cookie-consent-banner').getBoundingClientRect().top
      }))
      // Position only the starting view. A coordinate tap cannot scroll a hidden target into view.
      await copy.evaluate((el, top) => window.scrollBy(0, el.getBoundingClientRect().top - top - 10), edges.top)
      const tap = async control => {
        const box = await control.boundingBox()
        expect(box.y).toBeGreaterThanOrEqual(edges.top)
        expect(box.y + box.height).toBeLessThanOrEqual(edges.bottom)
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
      }
      const url = page.url()
      const link = 'https://victoraurelio.com/?keep=a&keep=b&projectSearch=M%C3%81TLAB#projects'
      const before = await page.evaluate(() => scrollY)
      await tap(copy)
      if (outcome !== 'absent') {
        await expect(copy).toBeDisabled()
        await page.evaluate(() => window.finish())
      }
      const status = page.locator('.search-copy-status')
      await expect(status).toBeVisible()
      await expect(copy).toBeFocused()
      expect(await page.evaluate(() => scrollY)).toBe(before)
      const box = await status.boundingBox()
      expect(box.y).toBeGreaterThanOrEqual(edges.top)
      expect(box.y + box.height).toBeLessThanOrEqual(edges.bottom)
      if (outcome !== 'success') {
        const input = page.locator('#project-search-link')
        await tap(input)
        expect(await input.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(link)
      }
      await expect(page.locator('.cookie-consent-banner')).toBeVisible()
      await expect(page).toHaveURL(url)
      expect(await page.evaluate(() => window.writes)).toEqual(outcome === 'absent' ? [] : [link])
    })
  }
}

async function prepareDeniedCopy(page, baseURL, locale, edge) {
  await page.route('**/*', route => new URL(route.request().url()).origin === baseURL
    ? route.continue() : route.abort())
  await page.addInitScript(lang => {
    localStorage.setItem('preferredLocale', lang)
    window.writes = []
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: url => new Promise((resolve, reject) => {
        window.writes.push(url)
        window.deny = () => reject(new DOMException('Denied', 'NotAllowedError'))
      }) }
    })
  }, locale)
  await page.goto('/?keep=a&keep=b&projectSearch=M%C3%81TLAB#projects')
  const copy = page.locator('.project-search-controls button:last-child')
  await expect(page.locator('.project-card h3')).toHaveText('Energia Consumida')
  await copy.evaluate((el, edge) => {
    const top = document.querySelector('header').getBoundingClientRect().bottom
    const bottom = document.querySelector('.cookie-consent-banner').getBoundingClientRect().top
    const box = el.getBoundingClientRect()
    const y = edge === 'top' ? top + 0.5 : edge === 'bottom' ? bottom - box.height - 0.5 : 81
    window.scrollBy(0, box.top - y)
  }, edge)
  const field = await page.getByRole('searchbox').boundingBox()
  const clear = await page.locator('.project-search-controls button').first().boundingBox()
  const center = box => [Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2)]
  const points = { clear: center(clear), edit: [field.x + field.width - 44, field.y + 30], copy: center(await copy.boundingBox()) }
  await page.touchscreen.tap(...points.copy)
  await expect(copy).toBeDisabled()
  await page.evaluate(async () => {
    window.deny()
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
  return points
}

for (const action of ['clear', 'edit', 'copy']) {
  test(`mantém o ponto de toque após recusa da busca: ${action}`, async ({ page, baseURL }) => {
    const points = await prepareDeniedCopy(page, baseURL, 'en', 'middle')
    const target = await page.evaluate(([x, y]) => {
      const el = document.elementFromPoint(x, y)
      if (el.id === 'project-search') return 'edit'
      if (el.matches('.project-search-controls button')) return el.matches(':last-child') ? 'copy' : 'clear'
      return null
    }, points[action])
    expect(target).toBe(action)
    await page.touchscreen.tap(...points[action])
    await expect(page.getByRole('searchbox')).toHaveValue(action === 'clear' ? '' : 'MÁTLAB')
    if (action !== 'copy') await expect(page.getByRole('searchbox')).toBeFocused()
    expect(await page.evaluate(() => window.writes.length)).toBe(action === 'copy' ? 2 : 1)
  })
}

for (const edge of ['top', 'bottom']) {
  test(`recusa da busca mantém texto e endereço na faixa livre: ${edge}`, async ({ page, baseURL }) => {
    await prepareDeniedCopy(page, baseURL, 'pt', edge)
    for (const width of [568, 600, 568]) {
      await page.setViewportSize({ width, height: 320 })
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      expect(await page.evaluate(() => {
        const top = document.querySelector('header').getBoundingClientRect().bottom
        const bottom = document.querySelector('.cookie-consent-banner').getBoundingClientRect().top
        return ['.search-copy-status', '#project-search-link'].every(selector => {
          const el = document.querySelector(selector)
          const rect = el.getBoundingClientRect()
          return rect.top >= top && rect.bottom <= bottom &&
            el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
        })
      })).toBe(true)
    }
    const manual = page.locator('#project-search-link')
    const box = await manual.boundingBox()
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    await expect(manual).toBeFocused()
    expect(await manual.evaluate(el => {
      const style = getComputedStyle(el)
      const outset = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
      const rect = el.getBoundingClientRect()
      const top = document.querySelector('header').getBoundingClientRect().bottom
      const bottom = document.querySelector('.cookie-consent-banner').getBoundingClientRect().top
      return style.outlineStyle === 'solid' && parseFloat(style.outlineWidth) >= 2 &&
        rect.top - outset >= top && rect.bottom + outset <= bottom &&
        el.selectionStart === 0 && el.selectionEnd === el.value.length &&
        window.writes.length === 1 && window.writes[0] === el.value
    })).toBe(true)
  })
}
