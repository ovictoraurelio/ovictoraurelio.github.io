<template>
  <RouterLink
    :to="destination"
    :class="{ 'inline-block': separate }"
    :target="separate ? '_blank' : null"
    :rel="separate ? 'noopener noreferrer' : null">
    <slot /><template v-if="separate">
      ({{ $t('ui.contact.opensInNewTab') }})</template
    >
  </RouterLink>
</template>

<script>
export default {
  inject: ['hasContactDraft'],
  props: {
    newTab: Boolean,
    terms: Boolean
  },
  computed: {
    separate() {
      return this.newTab || this.hasContactDraft
    },
    destination() {
      const path = this.terms ? '/terms' : '/privacy'
      if (!this.separate) return path
      return { path, query: { lang: this.$i18n.locale === 'en' ? 'en' : 'pt' } }
    }
  }
}
</script>
