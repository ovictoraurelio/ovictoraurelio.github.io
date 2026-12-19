const { test, expect } = require('@playwright/test')

const draft = {
  name: 'Fixture 202',
  phone: '00000000202',
  email: 'fixture202@example.invalid',
  message: 'Consulta 202\nSegunda linha.'
}

async function activate(control, touch) {
  if (touch) {
    await control.evaluate(el => el.scrollIntoView({ block: 'center' }))
    await control.tap()
  } else {
    await expect(control).toBeFocused()
    await control.press('Enter')
  }
}

for (const [width, path] of [[320, '/mensagem'], [390, '/contato'], [1366, '/contact']]) {
  for (const lang of ['pt', 'en']) {
    const touch = width < 500
    const pt = lang === 'pt'
    test.describe(`agenda pelo contato em ${lang}, ${width}px`, () => {
      test.use({
        viewport: { width, height: 844 }, hasTouch: touch, isMobile: touch,
        locale: pt ? 'en-US' : 'pt-BR', serviceWorkers: 'block'
      })

      test('mantém a mensagem original e separa um novo contato', async ({ page, context, baseURL }) => {
        const posts = []
        await context.routeWebSocket('**/*', socket => socket.close())
        await context.route('**/*', route => {
          const request = route.request()
          const url = new URL(request.url())
          if (request.method() === 'POST' && url.pathname === '/webhooks/contact-message') {
            posts.push(request.postDataJSON())
            return route.fulfill({ json: { ok: true } })
          }
          return url.origin === new URL(baseURL).origin && request.method() === 'GET'
            ? route.continue() : route.abort()
        })
        await context.addInitScript(() => {
          for (const key of ['localStorage', 'sessionStorage']) {
            Object.defineProperty(window, key, {
              get() { throw new DOMException('Unavailable', 'SecurityError') }
            })
          }
        })
        const source = path + '?source=fixture#draft'
        await page.goto(source)
        const notice = page.locator('.cookie-consent-banner')
        await expect(notice).toBeVisible()
        const link = page.locator('.meeting-note a')
        await expect(link).toHaveAttribute('href', '/calendar')
        const partial = width === 320
        for (const [key, value] of Object.entries(draft)) {
          if (!partial || key === 'message') await page.locator('#' + key).fill(value)
        }
        const choice = page.getByRole('button', { name: pt ? 'Português' : 'English', exact: true })
        if (touch) await choice.tap()
        else await choice.press('Enter')
        await expect(choice).toHaveAttribute('aria-pressed', 'true')
        const label = pt ? 'Agendar uma reunião (abre em nova aba)' : 'Schedule meeting (opens in a new tab)'
        await expect(link).toHaveText(label)
        await expect(link).toHaveAccessibleName(label)
        await expect(link).toHaveAttribute('target', '_blank')
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
        if (!touch) {
          await page.locator('#name').focus()
          await page.keyboard.press('Shift+Tab')
        }
        const historyLength = await page.evaluate(() => history.length)
        const pending = context.waitForEvent('page')
        await activate(link, touch)
        const agenda = await pending
        await expect(agenda).toHaveURL('/calendar?lang=' + lang)
        await expect(agenda.locator('.site-header.is-enhanced')).toBeVisible()
        expect(await agenda.evaluate(() => !window.opener && !document.referrer)).toBe(true)
        await expect(agenda.locator('.duration-title')).toHaveText(
          pt ? ['30 minutos', '1 hora'] : ['30 minutes', '1 hour']
        )
        await expect(agenda.locator('.calendar-panel')).toHaveCount(0)
        const alternative = agenda.locator('.calendar-alternative')
        if (!touch) {
          await agenda.locator('.duration-button').last().focus()
          await agenda.keyboard.press('Tab')
        }
        await activate(alternative, touch)
        await expect(agenda).toHaveURL('/contact')
        for (const key of Object.keys(draft)) await expect(agenda.locator('#' + key)).toHaveValue('')
        await agenda.goBack()
        await expect(agenda).toHaveURL('/calendar?lang=' + lang)
        await agenda.close()

        await expect(page).toHaveURL(source)
        expect(await page.evaluate(() => history.length)).toBe(historyLength)
        if (!touch) await expect(link).toBeFocused()
        await expect(notice).toBeVisible()
        for (const [key, value] of Object.entries(draft)) {
          const field = page.locator('#' + key)
          await expect(field).toHaveValue(partial && key !== 'message' ? '' : value)
          await expect(field).toBeEditable()
          if (partial) await field.fill(value)
        }
        const message = 'Revisão 202'
        await page.locator('#message').fill(message)
        const submit = page.locator('.contact-form button[type=submit]')
        if (!touch) await page.keyboard.press('Tab')
        expect(posts).toHaveLength(0)
        await activate(submit, touch)
        await expect(page.locator('.form-status.success')).toBeVisible()
        expect(posts).toEqual([expect.objectContaining({ ...draft, message, currentPage: path })])
        for (const key of Object.keys(draft)) await expect(page.locator('#' + key)).toHaveValue('')
        await expect(link).toHaveAttribute('href', '/calendar')
        await expect(link).not.toHaveAttribute('target', '_blank')
        await link.click()
        await expect(page).toHaveURL('/calendar')
        await page.goBack()
        await expect(page).toHaveURL(source)
        expect(context.pages()).toHaveLength(1)
      })
    })
  }
}

test('mantém o foco na agenda quando o envio termina', async ({ page, context, baseURL }) => {
  let release
  const response = new Promise(resolve => { release = resolve })
  const posts = []
  await context.routeWebSocket('**/*', socket => socket.close())
  await context.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (request.method() === 'POST' && url.pathname === '/webhooks/contact-message') {
      posts.push(request.postDataJSON())
      await response
      return route.fulfill({ json: { ok: true } })
    }
    return url.origin === new URL(baseURL).origin && request.method() === 'GET'
      ? route.continue() : route.abort()
  })

  await page.goto('/contact')
  await expect(page.locator('.cookie-consent-banner')).toBeVisible()
  for (const [key, value] of Object.entries(draft)) {
    await page.locator('#' + key).fill(value)
  }
  const link = page.locator('.meeting-note a')
  await page.locator('.contact-form button').press('Enter')
  try {
    await expect(page.locator('#message')).toBeDisabled()
    await page.locator('.contact-direct').focus()
    await page.keyboard.press('Tab')
    await expect(link).toBeFocused()
    await expect(link).toHaveAttribute('target', '_blank')
  } finally {
    release()
  }
  await expect(page.locator('.form-status.success')).toBeVisible()
  await expect(link).toHaveAttribute('href', '/calendar')
  await expect(link).not.toHaveAttribute('target', '_blank')
  await expect(link).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.locator('#name')).toBeFocused()
  expect(posts).toEqual([expect.objectContaining(draft)])
  await expect(page).toHaveURL('/contact')
  expect(context.pages()).toHaveLength(1)
})
