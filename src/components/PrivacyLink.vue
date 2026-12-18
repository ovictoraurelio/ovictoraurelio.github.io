<template>
  <a
    v-if="newTab || hasContactDraft"
    class="inline-block"
    :href="$i18n.locale === 'en' ? '/privacy?lang=en' : '/privacy?lang=pt'"
    target="_blank"
    rel="noopener noreferrer">
    <slot /> ({{ $t('ui.contact.opensInNewTab') }})
  </a>
  <RouterLink v-else to="/privacy"><slot /></RouterLink>
</template>

<script>
export default {
  inject: ['hasContactDraft'],
  props: {
    newTab: Boolean
  }
}
</script>
