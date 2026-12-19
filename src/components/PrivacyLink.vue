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
    newTab: Boolean
  },
  computed: {
    separate() {
      return this.newTab || this.hasContactDraft
    },
    destination() {
      if (!this.separate) return '/privacy'
      return this.$i18n.locale === 'en' ? '/privacy?lang=en' : '/privacy?lang=pt'
    }
  }
}
</script>
