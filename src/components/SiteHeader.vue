<template>
  <header
    class="site-header"
    :class="{ 'is-enhanced': enhanced }"
    @keydown.esc="closeMenu"
    @focusout="closeMenuOnExit">
    <div class="site-shell header-inner">
      <RouterLink class="brand" to="/" @click="menuOpen = false">
        <span class="brand-mark" aria-hidden="true">va<span>.</span></span>
        <span class="brand-name">Victor Aurélio</span>
      </RouterLink>
      <nav
        id="site-navigation"
        ref="navigation"
        class="main-nav"
        :class="{ 'is-open': menuOpen }"
        :aria-label="$t('ui.nav.label')">
        <RouterLink
          v-for="link in links"
          :key="link.id"
          :to="'/#' + link.id"
          @click="selectSection(link.id)"
          >{{ $t(link.label) }}</RouterLink
        >
        <RouterLink
          class="mobile-contact"
          to="/contact"
          @click="menuOpen = false"
          >{{ $t('ui.nav.contact') }}</RouterLink
        >
      </nav>
      <div class="header-actions">
        <div
          class="language-selector"
          role="group"
          :aria-label="$t('language')">
          <button
            type="button"
            aria-label="Português"
            :aria-pressed="$i18n.locale === 'pt'"
            :class="{ 'is-active': $i18n.locale === 'pt' }"
            @click="setLanguage('pt')">
            <span aria-hidden="true">🇧🇷</span>PT
          </button>
          <button
            type="button"
            aria-label="English"
            :aria-pressed="$i18n.locale === 'en'"
            :class="{ 'is-active': $i18n.locale === 'en' }"
            @click="setLanguage('en')">
            <span aria-hidden="true">🇬🇧</span>EN
          </button>
        </div>
        <RouterLink class="button button-small header-contact" to="/contact"
          >{{ $t('ui.nav.contact') }}<AppIcon name="external"
        /></RouterLink>
        <button
          ref="menuToggle"
          class="menu-toggle"
          type="button"
          :aria-label="$t(menuOpen ? 'ui.nav.close' : 'ui.nav.open')"
          :aria-expanded="menuOpen"
          aria-controls="site-navigation"
          @click="toggleMenu">
          <AppIcon :name="menuOpen ? 'close' : 'menu'" />
        </button>
      </div>
    </div>
  </header>
</template>

<script>
import AppIcon from './AppIcon.vue'

export default {
  components: { AppIcon },
  inject: ['takeNavigationMountFocus'],
  data: () => ({
    enhanced: false,
    menuOpen: false,
    links: [
      { id: 'about', label: 'ui.nav.about' },
      { id: 'work', label: 'ui.nav.work' },
      { id: 'history', label: 'ui.nav.history' },
      { id: 'projects', label: 'ui.nav.projects' }
    ]
  }),
  watch: {
    menuOpen: {
      flush: 'post',
      handler(open, previous, onCleanup) {
        if (!open) return
        const notice = this.$el.parentElement.querySelector('.cookie-consent-banner')
        if (!notice) return
        const { navigation, menuToggle } = this.$refs
        // Keep the box measurable so the whole notice returns as soon as it fits.
        const update = () => {
          const overlaps = menuToggle.getClientRects().length &&
            navigation.getBoundingClientRect().bottom > notice.getBoundingClientRect().top
          notice.style.visibility = overlaps ? 'hidden' : ''
        }
        const observer = new ResizeObserver(update)
        observer.observe(navigation)
        observer.observe(notice)
        window.addEventListener('resize', update)
        update()
        onCleanup(() => {
          observer.disconnect()
          window.removeEventListener('resize', update)
          notice.style.visibility = ''
        })
      }
    },
    '$route.fullPath'() {
      this.menuOpen = false
    }
  },
  async mounted() {
    const request = this.takeNavigationMountFocus()
    this.enhanced = true
    if (!request) return
    await this.$nextTick()
    if (!request.wasLost()) return
    const target = this.$el.querySelector(request.selector)
    const revealMenu =
      this.$refs.navigation.contains(target) &&
      !this.$refs.navigation.getClientRects().length
    if (revealMenu) {
      this.menuOpen = true
      await this.$nextTick()
    }
    if (request.wasLost() && target?.getClientRects().length) {
      target.focus({ preventScroll: !revealMenu })
    } else if (
      revealMenu &&
      !this.$refs.navigation.contains(document.activeElement)
    ) {
      this.menuOpen = false
    }
  },
  methods: {
    async selectSection(id) {
      this.menuOpen = false
      await this.$nextTick()
      if (this.$route.path === '/' && this.$route.hash === '#' + id) {
        const target = document.getElementById(id)
        target?.setAttribute('tabindex', '-1')
        target?.focus({ preventScroll: true })
      }
    },
    async toggleMenu() {
      this.menuOpen = !this.menuOpen
      if (this.menuOpen) {
        await this.$nextTick()
        this.$refs.navigation.querySelector('a')?.focus()
      }
    },
    closeMenu() {
      if (!this.menuOpen) return
      this.menuOpen = false
      this.$refs.menuToggle.focus()
    },
    closeMenuOnExit(event) {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
        this.menuOpen = false
    },
    setLanguage(locale) {
      this.$i18n.locale = locale
      try {
        localStorage.setItem('preferredLocale', this.$i18n.locale)
      } catch (_error) {
        /* Storage can be unavailable. */
      }
    }
  }
}
</script>

<style scoped>
.site-header:not(.is-enhanced) .language-selector,
.site-header:not(.is-enhanced) .menu-toggle {
  display: none;
}
@media (max-width: 800px) {
  .main-nav.is-open {
    top: 100%;
    max-height: calc(100vh - 100%);
    max-height: calc(100dvh - 100%);
    overflow-y: auto;
    scroll-padding-block: 8px;
  }
  .site-header:not(.is-enhanced) {
    position: static;
  }
  .site-header:not(.is-enhanced) .header-inner {
    height: auto;
    flex-wrap: wrap;
    gap: 12px;
    padding-block: 16px;
  }
  .site-header:not(.is-enhanced) .main-nav {
    position: static;
    display: grid;
    flex-basis: 100%;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0 16px;
    padding: 0;
    border: 0;
  }
  .site-header:not(.is-enhanced) .main-nav a {
    display: flex;
    align-items: center;
    min-height: 44px;
  }
  .site-header:not(.is-enhanced) .header-actions {
    display: none;
  }
}
</style>
