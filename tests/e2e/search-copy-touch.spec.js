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

for (const locale of ['pt', 'en']) {
  for (const initialTop of [null, 170, 205, 221]) {
    const notice = initialTop === null
    test(`resposta por toque em 620px (${locale}, ${notice ? 'aviso' : 'topo ' + initialTop})`, async ({ page, context, baseURL }) => {
      await page.setViewportSize({ width: 620, height: 320 })
      if (!notice) await context.addCookies([{ url: baseURL, name: 'cookiesAccepted', value: 'true' }])
      await page.addInitScript(lang => {
        localStorage.setItem('preferredLocale', lang)
        window.writes = []
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: url => new Promise((resolve, reject) => {
            window.writes.push(url)
            window.finish = ok => ok ? resolve() : reject(new DOMException('Denied', 'NotAllowedError'))
          }) }
        })
      }, locale)
      await page.goto('/?keep=a&projectSearch=CEP&keep=b#projects')
      const copy = page.locator('.project-search-controls button:last-child')
      await expect(page.locator('header.is-enhanced')).toBeVisible()
      await copy.evaluate((el, initialTop) => {
        const header = document.querySelector('header').getBoundingClientRect()
        const y = document.querySelector('.cookie-consent-banner') ? header.bottom + 2 : initialTop
        window.scrollBy(0, el.getBoundingClientRect().top - y)
      }, initialTop)
      const exposed = async locator => locator.evaluate(el => {
        const r = el.getBoundingClientRect()
        const banner = document.querySelector('.cookie-consent-banner')?.getBoundingClientRect()
        const top = document.querySelector('header').getBoundingClientRect().bottom
        const x = r.left + r.width / 2
        const y = r.top + r.height / 2
        if (r.top < top || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth ||
          (banner && r.left < banner.right && r.bottom > banner.top) ||
          !el.contains(document.elementFromPoint(x, y))) return null
        return [x, y]
      })
      const point = await exposed(copy)
      expect(point).not.toBeNull()
      const source = () => page.evaluate(() => [scrollY, location.href, history.length, history.state])
      const before = await source()
      const link = 'https://victoraurelio.com/?keep=a&projectSearch=CEP&keep=b#projects'
      const expectResult = async success => {
        const status = page.locator('.search-copy-status')
        await expect(status).toHaveText(success
          ? (locale === 'pt' ? 'Link copiado.' : 'Link copied.')
          : (locale === 'pt' ? 'Não foi possível copiar. Selecione o link e copie manualmente.' : 'Could not copy. Select the link and copy it manually.'))
        expect(await exposed(status)).not.toBeNull()
      }
      for (const success of [true, false]) {
        await page.touchscreen.tap(...point)
        await expect(copy).toHaveAttribute('aria-busy', 'true')
        await page.touchscreen.tap(...point)
        await page.evaluate(async ok => {
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          window.finish(ok)
        }, success)
        await expectResult(success)
        await expect(copy).toBeFocused()
        expect(await source()).toEqual(before)
      }
      const manual = page.locator('#project-search-link')
      if (notice) {
        const targets = page.locator('#project-search-link, .cookie-consent-banner :is(button, a)')
        await expect(targets).toHaveCount(4)
        expect(await targets.evaluateAll(elements => elements.every(el => {
          const r = el.getBoundingClientRect()
          return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
        }))).toBe(true)
      }
      const address = await exposed(manual)
      expect(address).not.toBeNull()
      expect(await manual.evaluate(el => {
        const count = document.createRange()
        count.selectNodeContents(document.querySelector('.project-search-status'))
        const rect = el.getBoundingClientRect()
        const text = count.getBoundingClientRect()
        return rect.height >= 48 && (rect.top >= text.bottom || rect.left >= text.right)
      })).toBe(true)
      if (initialTop === 221) {
        expect(await manual.evaluate(el => {
          const rect = el.getBoundingClientRect()
          const label = document.querySelector('.project-search > label').getBoundingClientRect()
          const message = document.querySelector('.search-copy-status').getBoundingClientRect()
          const heading = document.querySelector('#projects .section-heading')
          const title = document.createRange()
          title.selectNodeContents(heading.querySelector('h2'))
          return rect.bottom <= label.top && message.bottom <= label.top &&
            message.right <= rect.left && message.top >= heading.getBoundingClientRect().bottom &&
            [...title.getClientRects(), heading.querySelector(':scope > p').getBoundingClientRect()]
              .every(line => line.bottom <= rect.top || line.right <= rect.left)
        })).toBe(true)
      }
      await page.touchscreen.tap(...address)
      expect(await source()).toEqual(before)
      expect(await manual.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(link)
      expect(await page.evaluate(() => window.writes)).toEqual([link, link])
      await expect(page.getByRole('searchbox')).toHaveValue('CEP')
      await expect(page.locator('.cookie-consent-banner')).toHaveCount(notice ? 1 : 0)

      // Return from the address without moving the page to reveal the next response.
      for (const success of [false, true]) {
        await page.keyboard.press('Shift+Tab')
        await expect(copy).toBeFocused()
        const retry = await source()
        await page.keyboard.press('Enter')
        await expect(copy).toHaveAttribute('aria-busy', 'true')
        await page.keyboard.press('Enter')
        await page.evaluate(ok => window.finish(ok), success)
        await expectResult(success)
        await expect(copy).toBeFocused()
        expect(await source()).toEqual(retry)
        if (!success) {
          expect(await exposed(manual)).not.toBeNull()
          await page.keyboard.press('Tab')
          await expect(manual).toBeFocused()
          expect(await manual.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(link)
        }
      }
      expect(await page.evaluate(() => window.writes)).toEqual([link, link, link, link])
    })
  }
}

for (const [width, steps] of [[390, []], [844, []], [390, [390, 680]]]) {
  test(`endereço selecionado por toque continua visível ao redimensionar de ${width}px${steps.length ? ' em etapas' : ''}`, async ({ page, baseURL }) => {
    await page.route('**/*', route => new URL(route.request().url()).origin === baseURL
      ? route.continue() : route.abort())
    await page.addInitScript(() => {
      window.writes = []
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: url => {
          window.writes.push(url)
          return Promise.reject(new DOMException('Denied', 'NotAllowedError'))
        } }
      })
    })
    const height = width === 390 ? 844 : 390
    await page.setViewportSize({ width, height })
    await page.goto('/?keep=a&keep=b')
    await page.evaluate(() => document.fonts.ready)
    const search = page.locator('#project-search')
    for (let i = 0; i < 60 && !await search.evaluate(el => el === document.activeElement); i++)
      await page.keyboard.press('Tab')
    await expect(search).toBeFocused()
    await page.keyboard.type('CEP')
    const tap = async control => {
      const [x, y] = await control.evaluate(el => {
        const r = el.getBoundingClientRect()
        const x = r.left + r.width / 2
        const y = r.top + r.height / 2
        if (!el.contains(document.elementFromPoint(x, y))) throw new Error('Centro encoberto')
        return [x, y]
      })
      await page.touchscreen.tap(x, y)
    }
    await tap(page.locator('.project-search-controls button:last-child'))
    const link = page.locator('#project-search-link')
    await expect(link).toBeVisible()
    if (width === 844) await page.keyboard.press('Tab')
    await tap(link)
    const url = 'https://victoraurelio.com/?keep=a&keep=b&projectSearch=CEP'
    const check = async () => {
      await expect(link).toBeFocused()
      expect(await link.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(url)
      await expect.poll(() => link.evaluate(el => {
        const r = el.getBoundingClientRect()
        return r.top >= document.querySelector('header').getBoundingClientRect().bottom &&
          r.bottom <= document.querySelector('.cookie-consent-banner').getBoundingClientRect().top &&
          el === document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      })).toBe(true)
    }
    await check()
    for (const step of steps) {
      await page.setViewportSize({ width: step, height: width })
      await check()
    }
    await page.setViewportSize({ width: height, height: width })
    await check()
    expect(await page.evaluate(() => window.writes)).toEqual([url])
  })
}

for (const [locale, roundTrip] of [['pt', false], ['en', false], ['pt', true], ['en', true]]) {
  test(`Shift+Tab revela Copiar após redimensionar o endereço selecionado (${locale}${roundTrip ? ' via janela maior' : ''})`, async ({ page, baseURL }) => {
    await page.route('**/*', route => new URL(route.request().url()).origin === baseURL
      ? route.continue() : route.abort())
    await page.addInitScript(locale => {
      localStorage.setItem('preferredLocale', locale)
      window.writes = []
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: url => {
          window.writes.push(url)
          return Promise.reject(new DOMException('Denied', 'NotAllowedError'))
        } }
      })
    }, locale)
    await page.setViewportSize({ width: 600, height: 280 })
    await page.goto('/?keep=a&keep=b')
    await page.evaluate(() => document.fonts.ready)
    const search = page.locator('#project-search')
    for (let i = 0; i < 60 && !await search.evaluate(el => el === document.activeElement); i++)
      await page.keyboard.press('Tab')
    await expect(search).toBeFocused()
    await page.keyboard.type('CEP')
    const copy = page.locator('.project-search-controls button:last-child')
    const link = page.locator('#project-search-link')
    const url = 'https://victoraurelio.com/?keep=a&keep=b&projectSearch=CEP'
    const centerFree = el => {
      const r = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
    }
    if (!await copy.evaluate(centerFree)) {
      await page.keyboard.press('Tab')
      await page.keyboard.press('Tab')
      await expect(copy).toBeFocused()
    }
    // The notice can leave only a strip of the initial control exposed.
    for (const control of [copy, link]) {
      await expect(control).toBeVisible()
      const point = await control.evaluate(el => {
        const r = el.getBoundingClientRect()
        for (const u of [0.5, 0.92]) {
          for (const v of [0.5, 0.15, 0.08, 0.85]) {
            const x = r.left + u * r.width
            const y = r.top + v * r.height
            if (el.contains(document.elementFromPoint(x, y))) return [x, y]
          }
        }
        throw new Error('Controle encoberto')
      })
      await page.touchscreen.tap(...point)
    }
    await expect(link).toBeFocused()
    const fits = el => el.scrollWidth <= el.clientWidth && el.scrollLeft === 0
    const initiallyFits = await link.evaluate(fits)
    await page.setViewportSize({ width: 601, height: 280 })
    await expect.poll(() => link.evaluate(centerFree)).toBe(true)
    expect(await link.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(url)
    if (roundTrip) {
      await page.setViewportSize({ width: 620, height: 320 })
      await expect.poll(() => link.evaluate(centerFree)).toBe(true)
      // A link that originally fit should regain its full text when space returns.
      if (initiallyFits) await expect.poll(() => link.evaluate(fits)).toBe(true)
      await expect(link).toBeFocused()
      expect(await link.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(url)
      await page.setViewportSize({ width: 601, height: 280 })
      await expect.poll(() => link.evaluate(centerFree)).toBe(true)
    }
    await page.keyboard.press('Shift+Tab')
    await expect(copy).toBeFocused()
    await expect.poll(() => copy.evaluate(centerFree)).toBe(true)
    expect(await copy.evaluate(el => el.getBoundingClientRect().top >=
      document.querySelector('header').getBoundingClientRect().bottom)).toBe(true)
    await page.keyboard.press('Tab')
    await expect(link).toBeFocused()
    expect(await link.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(url)
    // A full selection can still sit behind the notice. Check the start of the URL too.
    const checkStart = async () => {
      await expect(link).toBeFocused()
      expect(await link.evaluate(centerFree)).toBe(true)
      expect(await link.evaluate(el => {
        const r = el.getBoundingClientRect()
        const x = r.left + el.clientLeft + parseFloat(getComputedStyle(el).paddingLeft)
        const y = r.top + r.height / 2
        return el.scrollLeft === 0 && [1, 50, 100].every(dx =>
          [-5, 0, 5].every(dy => document.elementFromPoint(x + dx, y + dy) === el))
      })).toBe(true)
    }
    await checkStart()
    // The notice still occupies the same space after returning by Tab.
    await page.setViewportSize(roundTrip ? { width: 601, height: 281 } : { width: 602, height: 280 })
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await checkStart()
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight')
    await expect.poll(() => link.evaluate(el => el.scrollLeft + el.clientWidth >= el.scrollWidth - 1)).toBe(true)
    expect(await link.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(url)
    expect(await page.evaluate(() => window.writes)).toEqual([url])
  })
}

async function prepareSearchCopy(page, baseURL, locale, viewport, pending = false, term = 'CEP') {
  await page.route('**/*', route => new URL(route.request().url()).origin === baseURL
    ? route.continue() : route.abort())
  await page.addInitScript(({ locale, pending }) => {
    localStorage.setItem('preferredLocale', locale)
    window.writes = []
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: url => {
        window.writes.push(url)
        if (pending) return new Promise((resolve, reject) => {
          window.succeed = () => resolve()
          window.deny = () => reject(new DOMException('Denied', 'NotAllowedError'))
        })
        return Promise.reject(new DOMException('Denied', 'NotAllowedError'))
      } }
    })
  }, { locale, pending })
  await page.setViewportSize(viewport)
  await page.goto('/?keep=a&keep=b')
  await page.evaluate(() => document.fonts.ready)
  const search = page.locator('#project-search')
  for (let i = 0; i < 60 && !await search.evaluate(el => el === document.activeElement); i++)
    await page.keyboard.press('Tab')
  await expect(search).toBeFocused()
  await page.keyboard.type(term)
  const copy = page.locator('.project-search-controls button:last-child')
  const link = page.locator('#project-search-link')
  return { copy, link }
}

for (const locale of ['pt', 'en']) {
  for (const success of [false, true]) {
    test(`roda horizontal sem deslocamento mantém a resposta compacta (${locale}, ${success ? 'sucesso' : 'recusa'})`, async ({ page, baseURL }) => {
      const { copy, link } = await prepareSearchCopy(page, baseURL, locale, { width: 844, height: 320 }, true)
      await page.keyboard.press('Tab')
      await page.keyboard.press('Tab')
      await page.keyboard.press('Enter')
      await expect(copy).toHaveAttribute('aria-busy', 'true')
      const [x, y, scroll] = await copy.evaluate(el => {
        const r = el.getBoundingClientRect()
        el.addEventListener('wheel', event => { window.copyWheel = event.deltaX }, { once: true })
        return [r.left + r.width / 2, r.top + r.height / 2, window.scrollY]
      })
      await page.mouse.move(x, y)
      await page.mouse.wheel(1, 0)
      await page.waitForFunction(() => window.copyWheel === 1)
      await page.evaluate(ok => ok ? window.succeed() : window.deny(), success)
      const status = page.locator('.search-copy-status[role="status"][aria-atomic="true"]')
      await expect(status).toBeVisible()
      await expect(copy).toBeFocused()
      expect(await status.evaluate(el => {
        const range = document.createRange()
        range.selectNodeContents(el)
        const r = range.getBoundingClientRect()
        return [0.05, 0.5, 0.95].every(x => [0.1, 0.5, 0.9].every(y =>
          el.contains(document.elementFromPoint(r.left + x * r.width, r.top + y * r.height))))
      })).toBe(true)
      const url = 'https://victoraurelio.com/?keep=a&keep=b&projectSearch=CEP'
      if (!success) {
        const center = await link.evaluate(el => {
          const r = el.getBoundingClientRect()
          for (const x of [0.08, 0.5, 0.92]) for (const y of [0.08, 0.5, 0.92])
            if (document.elementFromPoint(r.left + x * r.width, r.top + y * r.height) !== el)
              throw new Error('Endereço encoberto')
          return [r.left + r.width / 2, r.top + r.height / 2]
        })
        await page.mouse.click(...center)
        await expect(link).toBeFocused()
        expect(await link.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(url)
      }
      await expect(page.locator('.cookie-consent-banner')).toBeVisible()
      expect(await page.evaluate(() => window.scrollY)).toBe(scroll)
      expect(await page.evaluate(() => window.writes)).toEqual([url])
    })
  }
}

for (const touch of [false, true]) {
  test.describe('confirmação em paisagem estável', () => {
    test.use({ hasTouch: touch, isMobile: touch })
    for (const locale of ['pt', 'en']) {
      const checkManualLink = async (page, baseURL, viewport) => {
        const { copy, link } = await prepareSearchCopy(page, baseURL, locale, viewport, true)
        const activate = async target => {
          const center = await target.evaluate(el => {
            const r = el.getBoundingClientRect()
            const x = r.left + r.width / 2
            const y = r.top + r.height / 2
            if (!el.contains(document.elementFromPoint(x, y))) throw new Error('Centro encoberto')
            return [x, y]
          })
          if (touch) await page.touchscreen.tap(...center)
          else await page.mouse.click(...center)
        }
        if (touch) await activate(copy)
        else {
          await page.keyboard.press('Tab')
          await page.keyboard.press('Tab')
          await page.keyboard.press('Enter')
        }
        await expect(copy).toHaveAttribute('aria-busy', 'true')
        const scroll = await page.evaluate(() => window.scrollY)
        await page.evaluate(() => window.deny())
        const url = 'https://victoraurelio.com/?keep=a&keep=b&projectSearch=CEP'
        await expect(link).toHaveValue(url)
        await expect(copy).toBeFocused()
        const status = page.locator('.search-copy-status[role="status"][aria-atomic="true"]')
        expect(await status.evaluate(el => {
          const range = document.createRange()
          range.selectNodeContents(el)
          const r = range.getBoundingClientRect()
          return [0.05, 0.5, 0.95].every(x => [0.1, 0.5, 0.9].every(y =>
            el.contains(document.elementFromPoint(r.left + x * r.width, r.top + y * r.height))))
        })).toBe(true)
        expect(await link.evaluate(el => {
          const r = el.getBoundingClientRect()
          return r.height >= 44 && [r.left + 10, r.left + r.width / 2, r.right - 10].every(x =>
            [r.top + 1, r.bottom - 1].every(y => document.elementFromPoint(x, y) === el))
        })).toBe(true)
        if (!touch) {
          const ringBottom = await copy.evaluate(button => {
            const style = getComputedStyle(button)
            if (!button.matches(':focus-visible') || style.outlineStyle === 'none' || parseFloat(style.outlineWidth) < 2)
              throw new Error('Contorno de foco ausente')
            return button.getBoundingClientRect().bottom + parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth)
          })
          expect(ringBottom).toBeLessThanOrEqual(await link.evaluate(el => el.getBoundingClientRect().top))
        }
        await activate(link)
        await expect(link).toBeFocused()
        expect(await link.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(url)
        await expect(page.locator('.cookie-consent-banner')).toBeVisible()
        expect(await page.evaluate(() => window.scrollY)).toBe(scroll)
        expect(await page.evaluate(() => window.writes)).toEqual([url])
      }

      test(`recusa em paisagem permite selecionar pelo centro (${locale}) por ${touch ? 'toque' : 'teclado'}`, async ({ page, baseURL }) => {
        await checkManualLink(page, baseURL, { width: 844, height: 390 })
      })

      test(`recusa com lateral menor que a instrução (${locale}) por ${touch ? 'toque' : 'teclado'}`, async ({ page, baseURL }) => {
        await checkManualLink(page, baseURL, { width: locale === 'pt' ? 806 : 741, height: 540 })
      })

      test(`sucesso ao lado do aviso (${locale}) por ${touch ? 'toque' : 'teclado'}`, async ({ page, baseURL }) => {
        const { copy } = await prepareSearchCopy(page, baseURL, locale, { width: 844, height: 390 }, true)
        if (touch) {
          const [x, y] = await copy.evaluate(el => {
            const r = el.getBoundingClientRect()
            const x = r.left + r.width / 2
            const y = r.top + r.height / 2
            if (!el.contains(document.elementFromPoint(x, y))) throw new Error('Centro encoberto')
            return [x, y]
          })
          await page.touchscreen.tap(x, y)
        } else {
          await page.keyboard.press('Tab')
          await page.keyboard.press('Tab')
          await page.keyboard.press('Enter')
        }
        await expect(copy).toHaveAttribute('aria-busy', 'true')
        const y = await page.evaluate(() => window.scrollY)
        await page.evaluate(() => window.succeed())
        const status = page.locator('.search-copy-status[role="status"][aria-atomic="true"]')
        await expect(status).toHaveText(locale === 'pt' ? 'Link copiado.' : 'Link copied.')
        await expect(copy).toBeFocused()
        await expect(page.locator('.cookie-consent-banner')).toBeVisible()
        expect(await status.evaluate(el => {
          const range = document.createRange()
          range.selectNodeContents(el)
          const r = range.getBoundingClientRect()
          return [0.05, 0.5, 0.95].every(x => [0.1, 0.5, 0.9].every(y =>
            el.contains(document.elementFromPoint(r.left + x * r.width, r.top + y * r.height))))
        })).toBe(true)
        expect(await page.evaluate(() => window.scrollY)).toBe(y)
        expect(await page.evaluate(() => window.writes)).toEqual(['https://victoraurelio.com/?keep=a&keep=b&projectSearch=CEP'])
      })
    }
  })
  test.describe('endereço manual em retrato', () => {
    test.use({ hasTouch: touch, isMobile: touch })
    for (const locale of ['pt', 'en']) {
      for (const notice of [true, false]) {
        test(`confirmação após giro (${locale}) por ${touch ? 'toque' : 'teclado'} ${notice ? 'com' : 'sem'} aviso`, async ({ page, baseURL }) => {
          if (!notice) await page.addInitScript(() => sessionStorage.setItem('cookieNoticeDismissed', 'true'))
          const { copy, link } = await prepareSearchCopy(page, baseURL, locale, { width: 390, height: 844 }, true)
          if (touch) {
            const [x, y] = await copy.evaluate(el => {
              const r = el.getBoundingClientRect()
              return [r.left + r.width / 2, r.top + r.height / 2]
            })
            await page.touchscreen.tap(x, y)
          } else {
            await page.keyboard.press('Tab')
            await page.keyboard.press('Tab')
            await page.keyboard.press('Enter')
          }
          await expect(copy).toHaveAttribute('aria-busy', 'true')
          await page.setViewportSize({ width: 844, height: 390 })
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
          await page.evaluate(() => window.succeed())
          const status = page.locator('.search-copy-status[role="status"][aria-atomic="true"]')
          await expect(status).toHaveText(locale === 'pt' ? 'Link copiado.' : 'Link copied.')
          await expect(copy).toBeFocused()
          await expect(link).toHaveCount(0)
          await expect(page.locator('.cookie-consent-banner')).toHaveCount(notice ? 1 : 0)
          expect(await status.evaluate(el => {
            const range = document.createRange()
            range.selectNodeContents(el)
            const r = range.getBoundingClientRect()
            return [0.05, 0.5, 0.95].every(x => [0.1, 0.5, 0.9].every(y =>
              el.contains(document.elementFromPoint(r.left + x * r.width, r.top + y * r.height))))
          })).toBe(true)
          expect(await page.evaluate(() => window.writes)).toEqual(['https://victoraurelio.com/?keep=a&keep=b&projectSearch=CEP'])
        })
      }
    }
    for (const [locale, rotate] of [['en', false], ['pt', true], ['en', true]]) {
      for (const notice of [true, false]) {
        const scenario = rotate ? `recusa após giro (${locale})` : 'recusa em inglês'
        test(`${scenario} por ${touch ? 'toque' : 'teclado'} ${notice ? 'com' : 'sem'} aviso`, async ({ page, baseURL }) => {
          if (!notice) await page.addInitScript(() => sessionStorage.setItem('cookieNoticeDismissed', 'true'))
          const { copy, link } = await prepareSearchCopy(page, baseURL, locale, { width: 390, height: 844 }, rotate)
          const center = control => control.evaluate(el => {
            const r = el.getBoundingClientRect()
            const x = r.left + r.width / 2
            const y = r.top + r.height / 2
            if (!el.contains(document.elementFromPoint(x, y))) throw new Error('Centro encoberto')
            return [x, y]
          })
          if (touch) await page.touchscreen.tap(...await center(copy))
          else {
            await page.keyboard.press('Tab')
            await page.keyboard.press('Tab')
            await expect(copy).toBeFocused()
            await page.keyboard.press('Enter')
          }
          if (rotate) {
            await expect(copy).toHaveAttribute('aria-busy', 'true')
            await page.setViewportSize({ width: 844, height: 390 })
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
            await expect(copy).toBeFocused()
            await page.evaluate(() => window.deny())
          }
          await expect(link).toBeVisible()
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
          await expect(copy).toBeFocused()
          await expect(page.locator('.cookie-consent-banner')).toHaveCount(notice ? 1 : 0)
          expect(await link.evaluate((el, rotated) => {
            const r = el.getBoundingClientRect()
            const banner = document.querySelector('.cookie-consent-banner')?.getBoundingClientRect()
            const bottom = banner && (!rotated || r.left < banner.right) ? banner.top : innerHeight
            return r.top >= document.querySelector('header').getBoundingClientRect().bottom && r.bottom <= bottom
          }, rotate)).toBe(true)
          if (touch) await page.touchscreen.tap(...await center(link))
          else await page.mouse.click(...await center(link))
          await expect(link).toBeFocused()
          const url = 'https://victoraurelio.com/?keep=a&keep=b&projectSearch=CEP'
          expect(await link.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(url)
          expect(await page.evaluate(() => window.writes)).toEqual([url])
          await expect(page.locator('.cookie-consent-banner')).toHaveCount(notice ? 1 : 0)
        })
      }
    }
  })
}

for (const change of ['url', 'scroll']) {
  test(`mudança de ${change} durante o ajuste após giro cancela a revelação`, async ({ page, baseURL }) => {
    const { copy, link } = await prepareSearchCopy(page, baseURL, 'en', { width: 390, height: 844 }, true)
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await expect(copy).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(copy).toHaveAttribute('aria-busy', 'true')
    await page.setViewportSize({ width: 844, height: 390 })
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    const position = await page.evaluate(change => new Promise(resolve => {
      const search = document.querySelector('.project-search')
      const observer = new MutationObserver(() => {
        if (!search.classList.contains('touch-tight')) return
        observer.disconnect()
        if (change === 'url') history.replaceState(history.state, '', '?later=1')
        else window.scrollTo(0, window.scrollY - 73)
        resolve([location.href, window.scrollY])
      })
      observer.observe(search, { attributes: true, attributeFilter: ['class'] })
      window.deny()
    }), change)
    await expect(link).toBeVisible()
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    expect(await page.evaluate(() => [location.href, window.scrollY])).toEqual(position)
    await expect(copy).toBeFocused()
    expect(await page.evaluate(() => window.writes)).toHaveLength(1)
  })
}

async function denySearchCopyByKeyboard(page, baseURL, locale, viewport) {
  const { copy, link } = await prepareSearchCopy(page, baseURL, locale, viewport)
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(copy).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(link).toBeVisible()
  return { copy, link }
}

for (const locale of ['pt', 'en']) {
  test(`Tab de volta ao endereço mantém a leitura ao ampliar a janela (${locale})`, async ({ page, baseURL }) => {
    const { copy, link } = await denySearchCopyByKeyboard(page, baseURL, locale, { width: 600, height: 280 })
    await page.keyboard.press('Tab')
    await expect(link).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(copy).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(link).toBeFocused()
    await page.setViewportSize({ width: 620, height: 320 })
    await expect.poll(() => link.evaluate(el => {
      const r = el.getBoundingClientRect()
      const x = r.left + el.clientLeft + parseFloat(getComputedStyle(el).paddingLeft)
      const y = r.top + r.height / 2
      return [x + 1, x + 100, r.left + r.width / 2].every(px =>
        [-5, 0, 5].every(dy => document.elementFromPoint(px, y + dy) === el))
    })).toBe(true)
    await expect(link).toBeFocused()
    const url = 'https://victoraurelio.com/?keep=a&keep=b&projectSearch=CEP'
    expect(await link.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(url)
    expect(await page.evaluate(() => window.writes)).toEqual([url])
  })
}

test.describe('seleção do endereço com mouse', () => {
  test.use({ hasTouch: false, isMobile: false })

  for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) {
    test(`primeiro clique seleciona o endereço inteiro com deslocamento de ${dx}, ${dy} px`, async ({ page, baseURL }) => {
      const { copy, link } = await denySearchCopyByKeyboard(page, baseURL, 'pt', { width: 620, height: 320 })
      await expect(copy).toBeFocused()
      const { x, y, value } = await link.evaluate(el => {
        const r = el.getBoundingClientRect()
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, value: el.value }
      })
      await page.mouse.move(x, y)
      await page.mouse.down()
      if (dx || dy) await page.mouse.move(x + dx, y + dy)
      await page.mouse.up()
      await expect(link).toBeFocused()
      expect(await link.evaluate(el => [el.selectionStart, el.selectionEnd])).toEqual([0, value.length])
      expect(await page.evaluate(() => window.writes)).toEqual([value])
    })
  }

  for (const locale of ['pt', 'en']) {
    test(`mudar a altura durante a seleção mantém a coluna até soltar (${locale})`, async ({ page, baseURL }) => {
      const { link } = await denySearchCopyByKeyboard(page, baseURL, locale, { width: 620, height: 280 })
      await page.keyboard.press('Tab')
      await expect(link).toBeFocused()
      const { x, y } = await link.evaluate(el => {
        const r = el.getBoundingClientRect()
        return { x: r.left + 5, y: r.top + r.height / 2 + 6 }
      })
      const selection = () => link.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))
      const url = await link.inputValue()
      expect(await selection()).toBe(url)
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + 19, y, { steps: 3 })
      const prefix = await selection()
      expect(prefix.length).toBeGreaterThan(0)
      await page.setViewportSize({ width: 620, height: 320 })
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      expect(await selection()).toBe(prefix)
      await page.mouse.move(x + 38, y, { steps: 3 })
      const extended = await selection()
      await page.mouse.up()
      expect(extended.startsWith(prefix)).toBe(true)
      expect(extended.length).toBeGreaterThan(prefix.length)
      expect(extended.length).toBeLessThan(url.length)
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      expect(await selection()).toBe(extended)
      await expect(link).toBeFocused()
      expect(await page.evaluate(() => window.writes)).toEqual([url])
    })
  }

  test('segunda pressão antes do próximo quadro adia a largura disponível até a última soltura', async ({ page, baseURL }) => {
    async function drag(tab, repeat) {
      const { link } = await denySearchCopyByKeyboard(tab, baseURL, 'pt', { width: 620, height: 280 })
      await tab.keyboard.press('Tab')
      await expect(link).toBeFocused()
      const box = () => link.evaluate(el => {
        const r = el.getBoundingClientRect()
        return [r.left, r.top, r.width, r.height]
      })
      const initial = await box()
      const x = initial[0] + 5
      const y = initial[1] + initial[3] / 2 + 6
      await tab.mouse.move(x, y)
      await tab.mouse.down()
      await tab.mouse.move(x + 19, y, { steps: 3 })
      await tab.setViewportSize({ width: 620, height: 320 })
      await tab.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      await tab.mouse.move(x + 38, y, { steps: 3 })
      if (repeat) {
        // Hold the queued frame until the next press, independent of machine speed.
        await tab.clock.pauseAt(new Date('2026-01-01T12:01:00Z'))
        await tab.mouse.up()
        await tab.mouse.down()
        await tab.clock.runFor(48)
        expect(await box()).toEqual(initial)
      }
      await tab.mouse.up()
      if (repeat) await tab.clock.runFor(48)
      else await tab.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      await expect(link).toBeFocused()
      expect(await tab.evaluate(() => window.writes)).toEqual([await link.inputValue()])
      const result = await box()
      expect(result).not.toEqual(initial)
      return result
    }

    // The notice can require a different layout. Compare with a single release.
    const control = await page.context().newPage()
    const expected = await drag(control, false)
    await control.close()
    await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') })
    expect(await drag(page, true)).toEqual(expected)
  })

  for (const focused of [false, true]) {
    test(`soltar o mouse preserva o trecho escolhido ${focused ? 'após Tab' : 'sem foco prévio'}`, async ({ page, baseURL }) => {
      const { copy, link } = await denySearchCopyByKeyboard(page, baseURL, 'pt', { width: 620, height: 320 })
      await expect(copy).toBeFocused()
      if (focused) {
        await page.keyboard.press('Tab')
        await expect(link).toBeFocused()
      }
      const { x, y } = await link.evaluate((el, focused) => {
        const r = el.getBoundingClientRect()
        return { x: r.left + (focused ? 5 : r.width / 2), y: r.top + r.height / 2 }
      }, focused)
      const selection = () => link.evaluate(el => [
        el.selectionStart, el.selectionEnd, el.value.slice(el.selectionStart, el.selectionEnd)
      ])
      const url = await link.inputValue()
      if (focused) expect(await selection()).toEqual([0, url.length, url])
      await page.mouse.move(x, y)
      await page.mouse.down()
      const step = focused ? 19 : 9
      await page.mouse.move(x + step, y, { steps: 3 })
      await page.mouse.move(x + 2 * step, y, { steps: 3 })
      const chosen = await selection()
      await page.mouse.up()
      expect(chosen[2].length).toBeGreaterThan(0)
      expect(chosen[2].length).toBeLessThan(url.length)
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      expect(await selection()).toEqual(chosen)
      await expect(link).toBeFocused()
      await page.mouse.click(x, y)
      expect(await selection()).toEqual([0, url.length, url])
      expect(await page.evaluate(() => window.writes)).toEqual([url])
    })
  }

  test('reduzir a altura durante o arrasto mantém o endereço sob o ponteiro', async ({ page, baseURL }) => {
    const { copy, link } = await denySearchCopyByKeyboard(page, baseURL, 'pt', { width: 390, height: 844 })
    await expect(copy).toBeFocused()
    const { x, y } = await link.evaluate(el => {
      const r = el.getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    })
    await page.mouse.move(x, y)
    await page.mouse.down()
    try {
      await page.mouse.move(x + 9, y, { steps: 3 })
      await expect(link).toBeFocused()
      const selection = el => el.selectionEnd - el.selectionStart
      const length = await link.evaluate(selection)
      expect(length).toBeGreaterThan(0)
      expect(length).toBeLessThan(await link.evaluate(el => el.value.length))
      // Keep the pointer in the gap below the notice, even if Tab positioned the field differently.
      await page.setViewportSize({ width: 390, height: Math.ceil(y) + 5 })
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      expect(await link.evaluate((el, { x, y }) =>
        document.elementFromPoint(x + 9, y) === el, { x, y })).toBe(true)
      expect(await link.evaluate(selection)).toBe(length)
      await page.mouse.move(x + 18, y, { steps: 3 })
      expect(await link.evaluate(selection)).toBeGreaterThan(length)
      expect(await page.evaluate(() => window.writes)).toHaveLength(1)
    } finally {
      await page.mouse.up()
    }
  })
})

test.describe('endereço em paisagem com pouca altura livre', () => {
  test.use({ hasTouch: true, isMobile: true })

  test('toque após recusa mantém o alvo inteiro e ao menos 44 px', async ({ page, baseURL }) => {
    const { copy, link } = await prepareSearchCopy(page, baseURL, 'pt', { width: 844, height: 361 }, true)
    const tap = async target => {
      const center = await target.evaluate(el => {
        const r = el.getBoundingClientRect()
        for (const x of [r.left + 10, r.left + r.width / 2, r.right - 10])
          for (const y of [r.top + 1, r.top + r.height / 2, r.bottom - 1])
            if (!el.contains(document.elementFromPoint(x, y))) throw new Error('Alvo encoberto')
        return [r.left + r.width / 2, r.top + r.height / 2]
      })
      await page.touchscreen.tap(...center)
    }
    await tap(copy)
    await expect(copy).toHaveAttribute('aria-busy', 'true')
    const scroll = await page.evaluate(() => window.scrollY)
    await page.evaluate(() => window.deny())
    const url = 'https://victoraurelio.com/?keep=a&keep=b&projectSearch=CEP'
    await expect(link).toHaveValue(url)
    await expect(copy).toBeFocused()
    expect(await link.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
    await tap(link)
    await expect(link).toBeFocused()
    expect(await link.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(url)
    await expect(page.locator('.cookie-consent-banner')).toBeVisible()
    expect(await page.evaluate(() => window.scrollY)).toBe(scroll)
    expect(await page.evaluate(() => window.writes)).toEqual([url])
  })
})

test.describe('giro que limita a rolagem da busca', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  for (const timing of ['antes do tratador', 'após estabilizar', 'após sair e voltar ao limite', 'durante o ajuste da margem']) {
    for (const success of [false, true]) {
      test(`${success ? 'sucesso' : 'recusa'} ${timing}`, async ({ page, baseURL }) => {
        const duringLayout = timing === 'durante o ajuste da margem'
        const early = timing === 'antes do tratador' || duringLayout
        const moved = timing === 'após sair e voltar ao limite'
        await page.addInitScript(({ early, success }) => {
          window.turned = new Promise(resolve => {
            addEventListener('resize', () => {
              if (innerWidth <= innerHeight || !window.writes?.length) return
              const limit = document.documentElement.scrollHeight - innerHeight
              resolve([scrollY, limit])
              if (early) (success ? window.succeed : window.deny)()
            }, true)
          })
        }, { early, success })
        const { copy, link } = await prepareSearchCopy(page, baseURL, 'pt', { width: 390, height: 844 }, true)
        const wheel = async dy => {
          await page.evaluate(() => {
            const start = scrollY
            window.scrolled = new Promise(resolve => {
              const moved = () => {
                if (scrollY === start) return
                removeEventListener('scroll', moved)
                resolve(scrollY)
              }
              addEventListener('scroll', moved)
            })
          })
          await page.mouse.wheel(0, dy)
          return page.evaluate(() => window.scrolled)
        }
        // Scroll before activating Copy so the portrait position cannot survive the turn.
        const start = await wheel(129)
        await page.keyboard.press('Tab')
        await page.keyboard.press('Tab')
        await expect(copy).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(copy).toHaveAttribute('aria-busy', 'true')
        expect(await page.evaluate(() => scrollY)).toBe(start)
        if (duringLayout) await page.evaluate(() => {
          const search = document.querySelector('.project-search')
          const observer = new MutationObserver(() => {
            if (!search.classList.contains('touch-tight')) return
            observer.disconnect()
            window.scrollTo(0, scrollY - 1)
            window.interruptedAt = scrollY
          })
          observer.observe(search, { attributes: true, attributeFilter: ['class'] })
        })
        await page.setViewportSize({ width: 1094, height: 390 })
        const [turned, limit] = await page.evaluate(() => window.turned)
        expect(limit).toBeLessThan(start)
        expect(turned).toBe(limit)
        const frames = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
        await frames()
        if (moved) {
          expect(await wheel(-1)).toBe(limit - 1)
          expect(await wheel(1)).toBe(limit)
        }
        const bottom = () => page.locator('#projects').evaluate(el => el.getBoundingClientRect().bottom)
        const before = await bottom()
        if (!early) await page.evaluate(ok => (ok ? window.succeed : window.deny)(), success)
        const status = page.locator('.search-copy-status[role="status"]')
        await expect(status).toHaveText(success ? 'Link copiado.' : 'Não foi possível copiar. Selecione o link e copie manualmente.')
        await frames()
        await expect(copy).toBeFocused()
        await expect(page.locator('.cookie-consent-banner')).toBeVisible()
        const url = 'https://victoraurelio.com/?keep=a&keep=b&projectSearch=CEP'
        expect(await page.evaluate(() => window.writes)).toEqual([url])
        if (duringLayout) {
          const [y, interrupted] = await page.evaluate(() => [scrollY, window.interruptedAt])
          expect(y).toBe(interrupted)
          return
        }
        if (moved) {
          expect(Math.abs(await bottom() - before)).toBeLessThan(1)
          return
        }
        expect(await status.evaluate(el => {
          const range = document.createRange()
          range.selectNodeContents(el)
          return [...range.getClientRects()].every(r => [0.05, 0.5, 0.95].every(x =>
            el.contains(document.elementFromPoint(r.left + x * r.width, r.top + r.height / 2))))
        })).toBe(true)
        if (!success) {
          const center = await link.evaluate(el => {
            const r = el.getBoundingClientRect()
            const x = r.left + r.width / 2
            const y = r.top + r.height / 2
            if (document.elementFromPoint(x, y) !== el) throw new Error('Centro encoberto')
            return [x, y]
          })
          await page.touchscreen.tap(...center)
          expect(await link.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(url)
        }
      })
    }
  }
})

test.describe('prioridade da posição após o giro', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  for (const [locale, width, center, step] of [
    ['en', 1094, 94, 0], ['en', 1094, 94, 1],
    ['pt', 1100, 355, 0], ['pt', 1100, 355, -1]
  ]) {
    const language = locale === 'en' ? 'inglês' : 'português'
    const movement = step > 0 ? 'avanço até o limite' : step < 0 ? 'recuo do limite' : 'ancoragem nativa'
    test(`recusa em ${language} com ${movement} na inserção`, async ({ page, baseURL }) => {
      await page.addInitScript(() => sessionStorage.setItem('cookieNoticeDismissed', 'true'))
      const { copy, link } = await prepareSearchCopy(page, baseURL, locale, { width: 390, height: 844 }, true)
      await page.keyboard.press('Tab')
      await page.keyboard.press('Tab')
      await expect(copy).toBeFocused()
      const start = await page.evaluate(() => scrollY)
      // Keep the same visible starting point even if focus scrolled the page differently.
      const box = await copy.boundingBox()
      await page.mouse.wheel(0, Math.round(box.y + box.height / 2 - center))
      await page.waitForFunction(y => scrollY > y, start)
      const portrait = await page.evaluate(() => scrollY)
      await page.keyboard.press('Enter')
      await expect(copy).toHaveAttribute('aria-busy', 'true')
      await page.setViewportSize({ width, height: 390 })
      const frames = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      await frames()
      const [y, limit] = await page.evaluate(() => [scrollY, document.documentElement.scrollHeight - innerHeight])
      expect(limit).toBeLessThan(portrait)
      expect(y).toBe(limit)
      const [inserted, end, last] = await page.evaluate(move => new Promise(resolve => {
        const root = document.querySelector('.project-search')
        const observer = new MutationObserver(() => {
          if (!root.querySelector('.search-copy-status')) return
          observer.disconnect()
          const before = scrollY
          const max = document.documentElement.scrollHeight - innerHeight
          if (move) window.scrollTo(0, before + move)
          resolve([before, max, scrollY])
        })
        observer.observe(root, { childList: true, subtree: true })
        window.deny()
      }), step)
      await frames()
      await expect(copy).toBeFocused()
      expect(await page.evaluate(() => window.writes)).toEqual(['https://victoraurelio.com/?keep=a&keep=b&projectSearch=CEP'])
      if (step) {
        expect(last).toBe(inserted + step)
        expect(step > 0 ? last : inserted).toBe(end)
        expect(await page.evaluate(() => scrollY)).toBe(last)
      } else {
        expect(await link.evaluate(el => {
          const r = el.getBoundingClientRect()
          return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === el
        })).toBe(true)
      }
    })
  }
})

test.describe('posição após giro sem limitação da página', () => {
  test.use({ isMobile: false, hasTouch: false })
  for (const [locale, width, phase, step] of [
    ['pt', 844, 'inserção', -1],
    ['en', 1094, 'margem', 1]
  ]) {
    test(`recusa respeita movimento na ${phase} (${locale})`, async ({ page, baseURL }) => {
      const { copy } = await prepareSearchCopy(page, baseURL, locale, { width: 390, height: 844 }, true)
      await page.keyboard.press('Tab')
      await page.keyboard.press('Tab')
      await expect(copy).toBeFocused()
      const portrait = await page.evaluate(() => scrollY)
      await page.keyboard.press('Enter')
      await expect(copy).toHaveAttribute('aria-busy', 'true')
      await page.evaluate(({ phase, step }) => {
        const root = document.querySelector('.project-search')
        const observer = new MutationObserver(() => {
          if (!root.querySelector('.search-copy-status')) return
          if (phase === 'margem' && !root.classList.contains('touch-tight')) return
          observer.disconnect()
          const before = scrollY
          window.scrollTo(0, before + step)
          window.movement = [before, scrollY]
        })
        observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] })
        // Reply after the pending copy's resize listener, in the same event.
        window.addEventListener('resize', () => {
          window.turn = [scrollY, document.documentElement.scrollHeight - innerHeight]
          window.deny()
        }, { once: true })
      }, { phase, step })
      await page.setViewportSize({ width, height: 390 })
      await expect(page.locator('.search-copy-status')).toBeAttached()
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      const { turn, movement, end } = await page.evaluate(() => ({
        turn: window.turn, movement: window.movement, end: scrollY
      }))
      expect(turn[0]).toBe(portrait)
      expect(turn[1]).toBeGreaterThan(portrait)
      expect(movement[1]).toBe(movement[0] + step)
      expect(end).toBe(movement[1])
      await expect(copy).toBeFocused()
      expect(await page.evaluate(() => window.writes)).toEqual(['https://victoraurelio.com/?keep=a&keep=b&projectSearch=CEP'])
    })
  }
})

test.describe('giro depois da recusa em retrato', () => {
  const viewport = { width: 390, height: 844 }
  const url = 'https://victoraurelio.com/?keep=a&keep=b&projectSearch=CEP'
  const center = control => control.evaluate(el => {
    const r = el.getBoundingClientRect()
    const x = r.left + r.width / 2
    const y = r.top + r.height / 2
    if (!el.contains(document.elementFromPoint(x, y))) throw new Error('Centro encoberto')
    return [x, y]
  })

  for (const [locale, width, touch, adjust] of [['pt', 844, true, false], ['en', 1094, false, false], ['pt', 1094, false, true]]) {
    test(`mantém a cópia manual acessível (${locale}, ${width})`, async ({ page, baseURL }) => {
      const { copy, link } = await prepareSearchCopy(page, baseURL, locale, viewport, true)
      if (touch) await page.touchscreen.tap(...await center(copy))
      else {
        await page.keyboard.press('Tab')
        await page.keyboard.press('Tab')
        await expect(copy).toBeFocused()
        if (adjust) {
          // Leave room for Copy, but require a portrait scroll to expose the address.
          const y = await page.evaluate(() => scrollY)
          await page.mouse.wheel(0, -80)
          await page.waitForFunction(start => scrollY < start, y)
        }
        await page.keyboard.press('Enter')
      }
      const before = await page.evaluate(() => scrollY)
      await page.evaluate(() => window.deny())
      await expect(link).toHaveValue(url)
      await center(link)
      if (adjust) expect(await page.evaluate(() => scrollY)).toBeGreaterThan(before)
      const source = page.url()
      await page.setViewportSize({ width, height: 390 })
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      await expect(copy).toBeFocused()
      expect(await page.locator('.search-copy-status').evaluate(el => {
        const range = document.createRange()
        range.selectNodeContents(el)
        return [...range.getClientRects()].every(r => [0.05, 0.5, 0.95].every(x =>
          el.contains(document.elementFromPoint(r.left + x * r.width, r.top + r.height / 2))))
      })).toBe(true)
      if (touch) await page.touchscreen.tap(...await center(link))
      else await page.mouse.click(...await center(link))
      expect(await link.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(url)
      expect(await page.evaluate(() => window.writes)).toEqual([url])
      await expect(page.locator('.cookie-consent-banner')).toBeVisible()
      expect(page.url()).toBe(source)
    })
  }

  for (const step of [0, -1, 1]) {
    test(`altura intermediária após recusa e movimento de ${step} px`, async ({ page, baseURL }) => {
      await page.addInitScript(delta => {
        window.addEventListener('resize', () => {
          if (innerWidth !== 390 || innerHeight !== 800) return
          const start = scrollY
          if (delta) window.scrollTo(0, start + delta)
          window.positions = [start, scrollY]
        }, true)
      }, step)
      const { copy, link } = await prepareSearchCopy(page, baseURL, 'pt', viewport, true)
      await page.touchscreen.tap(...await center(copy))
      await page.evaluate(() => window.deny())
      await expect(link).toHaveValue(url)
      await center(link)
      const y = await page.evaluate(() => scrollY)
      await page.setViewportSize({ width: 390, height: 800 })
      await page.waitForFunction(() => window.positions)
      expect(await page.evaluate(() => window.positions)).toEqual([y, y + step])
      await page.setViewportSize({ width: 844, height: 390 })
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      await expect(copy).toBeFocused()
      if (step) expect(await page.evaluate(() => scrollY)).toBe(y + step)
      else {
        await center(page.locator('.search-copy-status'))
        await page.touchscreen.tap(...await center(link))
        expect(await link.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(url)
      }
      expect(await page.evaluate(() => window.writes)).toEqual([url])
    })
  }

  test('substitui a espera de giro sem acumular ouvintes', async ({ page, baseURL }) => {
    const { copy, link } = await prepareSearchCopy(page, baseURL, 'pt', viewport, true)
    const cdp = await page.context().newCDPSession(page)
    const { result } = await cdp.send('Runtime.evaluate', { expression: 'window' })
    const counts = async () => {
      const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId, depth: 0 })
      return ['resize', 'hashchange', 'blur'].map(type => listeners.filter(item => item.type === type).length)
    }
    const base = await counts()
    await page.touchscreen.tap(...await center(copy))
    const activate = () => copy.evaluate(button => button.click())
    for (let i = 1; i <= 6; i++) {
      if (i > 1) await activate()
      await expect(copy).toHaveAttribute('aria-busy', 'true')
      await activate()
      expect(await page.evaluate(() => window.writes)).toEqual(Array(i).fill(url))
      await page.evaluate(last => last ? window.succeed() : window.deny(), i === 6)
      await expect(copy).toBeFocused()
      if (i < 6) {
        await expect(link).toHaveValue(url)
        expect(await counts()).toEqual([base[0] + 2, base[1] + 1, base[2] + 1])
      }
    }
    await expect(page.locator('.search-copy-status')).toHaveText('Link copiado.')
    expect(await counts()).toEqual(base)
    await cdp.detach()
  })
})

for (const [locale, width] of [['pt', 1094], ['en', 844]]) {
  test(`Tab revela a instrução após largura intermediária (${locale})`, async ({ page, baseURL }) => {
    const { copy, link } = await prepareSearchCopy(page, baseURL, locale, { width: 390, height: 844 }, true)
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await page.evaluate(() => window.deny())
    const url = 'https://victoraurelio.com/?keep=a&keep=b&projectSearch=CEP'
    await expect(link).toHaveValue(url)
    const paint = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await page.setViewportSize({ width: 391, height: 844 })
    await paint()
    const position = await page.evaluate(() => scrollY)
    await page.setViewportSize({ width, height: 390 })
    await paint()
    await expect(copy).toBeFocused()
    expect(await page.evaluate(() => scrollY)).toBe(position)

    await page.keyboard.press('Tab')
    await paint()
    await expect(link).toBeFocused()
    expect(await link.evaluate(el => {
      const status = document.querySelector('.search-copy-status')
      const range = document.createRange()
      range.selectNodeContents(status)
      const text = range.getBoundingClientRect()
      const rect = el.getBoundingClientRect()
      const style = getComputedStyle(el)
      const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
      return text.top >= document.querySelector('header').getBoundingClientRect().bottom &&
        status.contains(document.elementFromPoint(text.left + text.width / 2, text.top + text.height / 2)) &&
        rect.bottom + ring <= document.querySelector('.cookie-consent-banner').getBoundingClientRect().top &&
        el.value.slice(el.selectionStart, el.selectionEnd)
    })).toBe(url)
    await page.keyboard.press('Shift+Tab')
    await expect(copy).toBeFocused()
    expect(await page.evaluate(() => window.writes)).toEqual([url])
  })
}

for (const [locale, width, term] of [['pt', 1094, 'CEP'], ['en', 844, 'CEP'], ['pt', 1094, 'ZZZZX'], ['en', 844, 'ZZZZX']]) {
  const empty = term === 'ZZZZX'
  const from = empty ? 'de Limpar sem resultados' : 'do próximo link'
  test(`Shift+Tab ${from} revela a instrução de cópia (${locale})`, async ({ page, baseURL }) => {
    const { copy, link } = await prepareSearchCopy(page, baseURL, locale, { width: 390, height: 844 }, true, term)
    if (!empty) await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await page.evaluate(() => window.deny())
    const url = `https://victoraurelio.com/?keep=a&keep=b&projectSearch=${term}`
    await expect(link).toHaveValue(url)
    const paint = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await page.setViewportSize({ width: 391, height: 844 })
    await paint()
    await page.setViewportSize({ width, height: 390 })
    await paint()
    await expect(copy).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(link).toBeFocused()
    await page.keyboard.press('Tab')
    if (empty) await expect(page.locator('.project-search-empty > button')).toBeFocused()
    else await expect(page.locator('#project-results .project-actions a').first()).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await paint()
    await expect(link).toBeFocused()
    const result = await link.evaluate(field => {
      const range = document.createRange()
      range.selectNodeContents(document.querySelector('.search-copy-status'))
      const style = getComputedStyle(field)
      return {
        textTop: range.getBoundingClientRect().top,
        header: document.querySelector('header').getBoundingClientRect().bottom,
        ringBottom: field.getBoundingClientRect().bottom + parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset),
        notice: document.querySelector('.cookie-consent-banner').getBoundingClientRect().top,
        selected: field.value.slice(field.selectionStart, field.selectionEnd)
      }
    })
    expect(result.textTop).toBeGreaterThanOrEqual(result.header)
    expect(result.ringBottom).toBeLessThanOrEqual(result.notice)
    expect(result.selected).toBe(url)
    expect(await page.evaluate(() => window.writes)).toEqual([url])
  })
}
