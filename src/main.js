import { ViteSSG } from 'vite-ssg'
import { createI18n } from 'vue-i18n'
import { reactive, ref, watch } from 'vue'

import App from './App.vue'
import 'virtual:windi.css'
import './styles/main.css'

import { Icon } from '@iconify/vue'
import en from './locales/en'
import pt from './locales/pt'
import { isMobile } from './utils'
import routes from './router/routes'
import Home from './views/Home.vue'
import Contact from './views/Contact.vue'
import Calendar from './views/Calendar.vue'
import Privacy from './views/Privacy.vue'
import Terms from './views/Terms.vue'
import trackingPlugin from './plugins/tracking'

const DEFAULT_LOCALE = 'pt'
const SUPPORTED_LOCALES = new Set(['en', 'pt'])
const PAGE_METADATA = [
  { component: Home, url: 'https://victoraurelio.com/' },
  {
    component: Contact,
    titleKey: 'contact.pageTitle',
    url: 'https://victoraurelio.com/contact'
  },
  {
    component: Calendar,
    titleKey: 'calendar.pageTitle',
    url: 'https://victoraurelio.com/calendar'
  },
  {
    component: Privacy,
    titleKey: 'privacy.pageTitle',
    url: 'https://victoraurelio.com/privacy'
  },
  {
    component: Terms,
    titleKey: 'terms.pageTitle',
    url: 'https://victoraurelio.com/terms'
  }
]

const getBrowserLocale = () => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return DEFAULT_LOCALE
  }

  try {
    const preferredLocale = localStorage.getItem('preferredLocale')
    if (SUPPORTED_LOCALES.has(preferredLocale)) return preferredLocale
  } catch (_error) {
    /* Storage can be unavailable. */
  }

  const availableLanguages = Array.isArray(navigator.languages)
    ? navigator.languages
    : [navigator.language]

  const browserLocale = availableLanguages.find(Boolean) || DEFAULT_LOCALE

  if (typeof browserLocale !== 'string') {
    return DEFAULT_LOCALE
  }

  return browserLocale.toLowerCase().includes('pt') ? 'pt' : 'en'
}

const normalizeLocale = (value) =>
  SUPPORTED_LOCALES.has(value) ? value : DEFAULT_LOCALE

const getI18nLocale = (i18n) => {
  const locale =
    typeof i18n.global.locale === 'string'
      ? i18n.global.locale
      : i18n.global.locale.value
  return normalizeLocale(locale)
}

const getLocaleMeta = (locale) => {
  const metadataByLocale = {
    pt: {
      htmlLang: 'pt-BR',
      ogLocale: 'pt_BR',
      shareImage: 'https://victoraurelio.com/social-card-pt.png',
      shareImageAlt: 'Victor Aurélio. Entre pessoas, ideias e tecnologia.',
      description:
        'Victor Aurélio - Chief of AI no Extreme Group e cofundador da Beyond Co. Experiência em inteligência artificial, arquitetura de nuvem e desenvolvimento de software.',
      keywords:
        'Victor Aurélio, Beyond Co, Extreme Group, Chief of AI, inteligência artificial, arquiteto de nuvem, desenvolvimento de software, soluções digitais',
      ogTitle: 'Victor Aurélio | Chief of AI no Extreme Group',
      ogDescription:
        'Victor Aurélio - Chief of AI no Extreme Group e cofundador da Beyond Co. Experiência em inteligência artificial, arquitetura de nuvem e desenvolvimento de software.',
      twitterTitle: 'Victor Aurélio | Chief of AI no Extreme Group',
      twitterDescription:
        'Victor Aurélio - Chief of AI no Extreme Group e cofundador da Beyond Co. Experiência em inteligência artificial, arquitetura de nuvem e desenvolvimento de software.'
    },
    en: {
      htmlLang: 'en',
      ogLocale: 'en_US',
      shareImage: 'https://victoraurelio.com/social-card-en.png',
      shareImageAlt: 'Victor Aurélio. Where people, ideas and technology meet.',
      description:
        'Victor Aurélio - Chief of AI at Extreme Group and co-founder of Beyond Co. Experience in artificial intelligence, cloud architecture and software development.',
      keywords:
        'Victor Aurélio, Beyond Co, Extreme Group, Chief of AI, artificial intelligence, cloud architect, software development, digital solutions',
      ogTitle: 'Victor Aurélio | Chief of AI at Extreme Group',
      ogDescription:
        'Victor Aurélio - Chief of AI at Extreme Group and co-founder of Beyond Co. Experience in artificial intelligence, cloud architecture and software development.',
      twitterTitle: 'Victor Aurélio | Chief of AI at Extreme Group',
      twitterDescription:
        'Victor Aurélio - Chief of AI at Extreme Group and co-founder of Beyond Co. Experience in artificial intelligence, cloud architecture and software development.'
    }
  }

  return metadataByLocale[normalizeLocale(locale)]
}

const sanitizeUrl = (value) => {
  try {
    const parsedUrl =
      typeof window !== 'undefined'
        ? new URL(value, window.location.origin)
        : new URL(value)

    const allowedProtocols = new Set(['http:', 'https:'])
    if (!allowedProtocols.has(parsedUrl.protocol)) {
      return ''
    }

    return parsedUrl.toString()
  } catch (_error) {
    return ''
  }
}

const isLinkInView = (link) => {
  const { left, width, top, bottom } = link.getBoundingClientRect()
  const x = left + width / 2
  return [top + 1, bottom - 1].every((y) =>
    link.contains(document.elementFromPoint(x, y))
  )
}

const preserveSkipFocus = (active) => {
  if (!active || !document.hasFocus()) return
  const skipSelector = 'a.skip-link[href="#main-content"]'
  const links = '#main-content .hero-actions a, #main-content .contact-aside a'
  const skip = active.matches(skipSelector)
  const continuation =
    location.hash === '#main-content' && active.matches(links)
  // Back restores the previous URL even when Tab continues in the hero.
  const work =
    !continuation &&
    active.matches('#main-content .hero-actions a[href="/#work"]') &&
    !active.hasAttribute('data-touched') &&
    isLinkInView(active)
  if (!skip && !continuation && !work) return

  // The browser can refocus the fragment after replacing the static document.
  const url = location.href
  let cancelled = false
  const cancel = () => {
    if (cancelled) return
    cancelled = true
    window.removeEventListener('keydown', cancel, true)
    window.removeEventListener('pointerdown', cancel, true)
    window.removeEventListener('wheel', cancel, true)
    window.removeEventListener('blur', cancel)
  }
  window.addEventListener('keydown', cancel, true)
  window.addEventListener('pointerdown', cancel, true)
  window.addEventListener('wheel', cancel, true)
  window.addEventListener('blur', cancel)
  const restore = () => {
    if (cancelled) return
    cancel()
    const current = document.activeElement
    if (
      active.isConnected ||
      !document.hasFocus() ||
      location.href !== url ||
      (current !== document.body &&
        !(location.hash === '#main-content' && current?.id === 'main-content'))
    )
      return

    // A reader may already have scrolled past the fragment.
    if (
      continuation &&
      document.getElementById('main-content')?.getBoundingClientRect().top < 0
    )
      return
    const target = skip
      ? document.querySelector(skipSelector)
      : Array.from(document.querySelectorAll(links)).find(
          (link) => link.href === active.href
        )
    target?.focus({ preventScroll: skip || work })
    if (
      work &&
      target &&
      document.activeElement === target &&
      !isLinkInView(target)
    ) {
      target.scrollIntoView({ block: 'center', behavior: 'instant' })
    }
  }
  // Project permalinks can reposition the document in the first frame.
  if (work) requestAnimationFrame(() => requestAnimationFrame(restore))
  else requestAnimationFrame(restore)
  return cancel
}

const preserveSkipFocusOnMount = (app) => {
  const mount = app.mount
  app.mount = (...args) => {
    app.mount = mount
    const cancel = preserveSkipFocus(document.activeElement)
    try {
      return mount(...args)
    } catch (error) {
      cancel?.()
      throw error
    }
  }
}

const globalState = reactive({
  openSite: false
})

const preserveNavigationFocusOnMount = (app, isClient) => {
  let pending = null
  app.provide('takeNavigationMountFocus', () => {
    const request = pending
    pending = null
    return request
  })
  if (!isClient) return

  const mount = app.mount
  app.mount = (...args) => {
    app.mount = mount
    const active = document.activeElement
    const selector = [
      '.brand',
      '.main-nav a[href="/#about"]',
      '.main-nav a[href="/#work"]',
      '.main-nav a[href="/#history"]',
      '.main-nav a[href="/#projects"]',
      '.main-nav a[href="/contact"]',
      '.header-contact'
    ].find((candidate) => active?.matches('.site-header ' + candidate))
    if (selector) {
      pending = {
        selector,
        wasLost: () =>
          !active.isConnected &&
          document.activeElement === document.body &&
          document.hasFocus()
      }
    }
    try {
      return mount(...args)
    } finally {
      pending = null
    }
  }
}

export const createApp = ViteSSG(
  App,
  {
    routes,
    scrollBehavior(to, from, savedPosition) {
      if (savedPosition) return savedPosition
      return to.hash ? { el: to.hash, top: 110 } : { top: 0 }
    }
  },
  ({ app, head, router, isClient }) => {
    preserveNavigationFocusOnMount(app, isClient)
    app.use(trackingPlugin)
    if (isClient) preserveSkipFocusOnMount(app)

    const i18n = createI18n({
      locale: getBrowserLocale(),
      fallbackLocale: DEFAULT_LOCALE,
      globalInjection: true,
      messages: {
        en,
        pt
      }
    })

    app.config.globalProperties.$openUrl = (value) => {
      if (typeof value !== 'string') {
        value = value?.link || value?.url
      }

      const normalizedUrl = sanitizeUrl(value)
      if (!normalizedUrl) {
        return
      }

      window.open(normalizedUrl, '_blank', 'noopener,noreferrer')
    }

    app.config.globalProperties.$isMobile = isMobile
    app.config.globalProperties.$globalState = globalState

    const localizedHead = ref({})
    head.addHeadObjs(localizedHead)

    const updateMetaTags = (localeValue, route) => {
      const config = getLocaleMeta(localeValue)

      if (!config) {
        return
      }

      const page = PAGE_METADATA.find(({ component }) =>
        route.matched.some((record) => record.components.default === component)
      )
      const pageTitle = page?.titleKey ? i18n.global.t(page.titleKey) : null
      const title = route.meta.notFound
        ? 'Página não encontrada / Page not found | Victor Aurélio'
        : pageTitle || config.ogTitle

      localizedHead.value = {
        title,
        htmlAttrs: {
          lang: config.htmlLang
        },
        link: page ? [{ rel: 'canonical', href: page.url }] : [],
        meta: [
          {
            name: 'robots',
            content: route.meta.notFound ? 'noindex, follow' : 'index, follow'
          },
          ...(page
            ? [
                { property: 'og:url', content: page.url },
                { name: 'twitter:url', content: page.url }
              ]
            : []),
          {
            name: 'description',
            content: config.description
          },
          {
            name: 'keywords',
            content: config.keywords
          },
          {
            property: 'og:title',
            content: title
          },
          {
            property: 'og:description',
            content: config.ogDescription
          },
          {
            property: 'og:locale',
            content: config.ogLocale
          },
          { property: 'og:image', content: config.shareImage },
          { property: 'og:image:type', content: 'image/png' },
          { property: 'og:image:width', content: '1200' },
          { property: 'og:image:height', content: '630' },
          { property: 'og:image:alt', content: config.shareImageAlt },
          { name: 'twitter:image', content: config.shareImage },
          { name: 'twitter:image:alt', content: config.shareImageAlt },
          {
            name: 'twitter:title',
            content: title
          },
          {
            name: 'twitter:description',
            content: config.twitterDescription
          }
        ]
      }
      if (typeof document !== 'undefined') head.updateDOM(document)
    }

    watch(
      [() => getI18nLocale(i18n), () => router.currentRoute.value],
      ([locale, route]) => {
        updateMetaTags(locale, route)
      },
      {
        immediate: true
      }
    )

    app.use(i18n).component('iconify', Icon)
  }
)
