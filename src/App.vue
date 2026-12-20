<template>
  <div class="app-container">
    <a
      ref="skip"
      class="skip-link"
      href="#main-content"
      @click="projectHistory.onSkip"
      >{{ $t('ui.skip') }}</a
    >
    <SiteHeader />
    <main id="main-content" tabindex="-1"><RouterView /></main>
    <Footer />
    <CookieConsent />
  </div>
</template>

<script>
import { createProjectHistory } from './utils/project-history'
import SiteHeader from './components/SiteHeader.vue'
import Footer from './components/Footer.vue'
import CookieConsent from './components/CookieConsent.vue'
import { trackPageView } from './services/tracking'

export default {
  components: { SiteHeader, Footer, CookieConsent },
  provide() {
    return { projectHistory: this.projectHistory }
  },
  data() {
    return {
      projectHistory:
        typeof window === 'undefined' ? {} : createProjectHistory(this.$router)
    }
  },
  watch: {
    async '$route.fullPath'(to, from) {
      const active = document.activeElement
      await this.$nextTick()
      if (
        document.activeElement !== active &&
        document.activeElement !== document.body
      )
        return
      const { focusId, focusDetails } = this.projectHistory.current || {}
      const reading =
        focusId &&
        document
          .getElementById(focusId)
          ?.querySelector(
            focusDetails ? '.project-description' : '.project-details-toggle'
          )
      if (reading) {
        if (focusDetails) reading.setAttribute('tabindex', '-1')
        reading.focus({ preventScroll: true })
        return
      }
      // Back from the native skip link can restore a position far above the card.
      if (
        this.projectHistory.current &&
        from === to.split('#')[0] + '#main-content' &&
        this.$route.hash.startsWith('#project-')
      ) {
        this.$refs.skip.focus({ preventScroll: true })
        return
      }
      const target =
        document.getElementById(this.$route.hash.slice(1)) ||
        document.getElementById('main-content')
      target.setAttribute('tabindex', '-1')
      target.focus({ preventScroll: true })
    }
  },
  mounted() {
    trackPageView(this.$route)
  }
}
</script>
