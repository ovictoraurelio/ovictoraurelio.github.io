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

const preserveProjectLinkFocusOnMount = (app, isClient) => {
  let pending = null
  app.provide('takeProjectLinkMountFocus', () => {
    const request = pending
    pending = null
    return request
  })
  if (!isClient) return

  const mount = app.mount
  app.mount = (...args) => {
    app.mount = mount
    const active = document.activeElement
    const card = active?.closest('#projects .project-card')
    if (
      ['', '#projects'].includes(window.location.hash) &&
      card &&
      active.matches('a.text-link[target="_blank"]') &&
      active.getClientRects().length &&
      document.hasFocus()
    ) {
      let href = window.location.href
      let cancelled = false
      const cancel = () => { cancelled = true }
      const keyboardIntent = (event) => {
        if (
          ['Shift', 'Control', 'Alt', 'Meta'].includes(event.key) &&
          event.getModifierState(event.key)
        ) return
        cancel()
      }
      const changedFocus = (event) => {
        if (event.target !== active) cancel()
      }
      const leftDocument = (event) => {
        if (event.target === window) cancel()
      }
      const listeners = [
        [document, 'focusin', changedFocus],
        [document, 'keydown', keyboardIntent],
        [document, 'pointerdown', cancel],
        [document, 'click', cancel],
        [document, 'wheel', cancel],
        [window, 'blur', leftDocument],
        [window, 'hashchange', cancel],
        [window, 'popstate', cancel]
      ]
      const dispose = () => listeners.forEach(([node, type, listener]) =>
        node.removeEventListener(type, listener, true)
      )
      listeners.forEach(([node, type, listener]) =>
        node.addEventListener(type, listener, true)
      )
      pending = {
        projectId: card.id,
        acceptSearchNormalization: (before, after) => {
          if (!cancelled && before === href && window.location.href === after)
            href = after
        },
        wasLost: () =>
          !cancelled &&
          window.location.href === href &&
          !active.isConnected &&
          document.activeElement === document.body &&
          document.hasFocus(),
        dispose
      }
    }
    try {
      return mount(...args)
    } finally {
      pending?.dispose()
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
    preserveProjectLinkFocusOnMount(app, isClient)
    app.use(trackingPlugin)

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
