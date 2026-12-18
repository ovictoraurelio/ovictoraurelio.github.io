<template>
  <section
    id="history"
    class="section site-shell history-section"
    aria-labelledby="history-title">
    <div class="history-heading">
      <p class="eyebrow">03 / {{ $t('ui.nav.history') }}</p>
      <h2 id="history-title">{{ $t('ui.history.title') }}</h2>
      <p>{{ $t('ui.history.intro') }}</p>
      <span class="history-since"
        >{{ $t('ui.history.since') }}<AppIcon name="arrow"
      /></span>
    </div>
    <div class="timeline" @focusin="keepFocusVisible">
      <template
        v-for="(history, index) in visibleHistories"
        :key="history.locate.name + history.date">
        <p
          v-if="
            index === 0 ||
            history.category !== visibleHistories[index - 1].category
          "
          class="eyebrow timeline-group">
          {{
            $t(
              history.category === 'leadership'
                ? 'life.leadershipLabel'
                : 'life.trajectoryLabel'
            )
          }}
        </p>
        <article class="timeline-row">
          <div class="timeline-meta">
            <span
              class="timeline-dot"
              :class="{ 'is-current': index === 0 }"></span
            ><span>{{
              $i18n.locale === 'pt'
                ? history.date
                : $t('ui.history.entries.' + index + '.date')
            }}</span>
          </div>
          <h3 :tabindex="index === previewSize ? -1 : null">
            <a
              v-if="getLink(history)"
              :href="getLink(history)"
              target="_blank"
              rel="noopener noreferrer"
              >{{ history.locate.name.replace('Pernanbuco', 'Pernambuco')
              }}<AppIcon name="external" /></a
            ><span v-else>{{ history.locate.name }}</span>
          </h3>
          <p>
            {{
              $i18n.locale === 'pt'
                ? history.office
                : $t('ui.history.entries.' + index + '.role')
            }}
          </p>
        </article>
      </template>
      <button
        class="text-link disclosure-button"
        type="button"
        :aria-expanded="showAll"
        aria-controls="history"
        @click="toggleHistory">
        {{ $t(showAll ? 'ui.history.less' : 'ui.history.more')
        }}<AppIcon :name="showAll ? 'minus' : 'plus'" />
      </button>
    </div>
  </section>
</template>

<script>
import data from '@/services'
import AppIcon from './AppIcon.vue'

export default {
  components: { AppIcon },
  data: () => ({ histories: data.history, previewSize: 3, showAll: false }),
  computed: {
    visibleHistories() {
      return this.showAll
        ? this.histories
        : this.histories.slice(0, this.previewSize)
    }
  },
  methods: {
    async toggleHistory({ currentTarget: button, detail }) {
      const active = document.activeElement
      this.showAll = !this.showAll
      await this.$nextTick()
      if (document.activeElement !== active) return

      const first = this.$el.querySelectorAll('.timeline-row')[this.previewSize]
      const heading = first?.querySelector('h3')
      const target = heading?.querySelector('a') || heading || button
      this.reveal(target, first)
      if (detail === 0) {
        target.focus({ preventScroll: true })
      } else if (heading && active === button) {
        // Start the next Tab at the first new link, before the rest of the list.
        heading.focus({ preventScroll: true, focusVisible: false })
      }
    },
    keepFocusVisible({ target }) {
      if (
        (this.showAll || target.matches('button')) &&
        target.matches(':focus-visible')
      )
        this.reveal(target)
    },
    reveal(target, entry) {
      const rect = target.getBoundingClientRect()
      const notice = document
        .querySelector('.cookie-consent-banner')
        ?.getBoundingClientRect()
      // Include the outline and its offset on both sides.
      const top =
        (document.querySelector('header')?.getBoundingClientRect().bottom ??
          0) + 8
      const overlaps =
        notice && rect.left - 8 < notice.right && rect.right + 8 > notice.left
      const bottom = (overlaps ? notice.top : window.innerHeight) - 8
      const start = entry?.getBoundingClientRect().top ?? rect.top
      const end =
        entry?.querySelector('p').getBoundingClientRect().bottom ?? rect.bottom
      if (start >= top && end <= bottom) return
      // Leave the preceding records above the button when returning to it.
      if (target.matches('button')) {
        window.scrollBy({ top: rect.bottom - bottom, behavior: 'instant' })
        return
      }
      // Keep the date in view when possible, even if the role won't fit.
      const delta =
        entry && rect.bottom - start <= bottom - top
          ? Math.min(start - top, Math.max(0, end - bottom))
          : rect.top - (top + bottom - rect.height) / 2
      window.scrollBy({ top: delta, behavior: 'instant' })
    },
    getLink(history) {
      const link = history.locate.link
      if (!link || link === 'not_found') return null
      return /^https?:\/\//.test(link) ? link : 'https://' + link
    }
  }
}
</script>
