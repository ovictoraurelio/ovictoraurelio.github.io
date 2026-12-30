<template>
  <div class="app-container">
    <a class="skip-link" href="#main-content">{{ $t('ui.skip') }}</a>
    <SiteHeader />
    <main id="main-content" tabindex="-1"><RouterView /></main>
    <Footer />
    <CookieConsent />
  </div>
</template>

<script>
import { ref } from 'vue'
import SiteHeader from './components/SiteHeader.vue'
import Footer from './components/Footer.vue'
import CookieConsent from './components/CookieConsent.vue'
import { trackPageView } from './services/tracking'

export default {
  components: { SiteHeader, Footer, CookieConsent },
  provide() {
    return { hasContactDraft: ref(false) }
  },
  watch: {
    async '$route.fullPath'() {
      await this.$nextTick()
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
