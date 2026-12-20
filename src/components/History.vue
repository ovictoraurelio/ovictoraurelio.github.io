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
    <div class="timeline">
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
        <article class="timeline-row" @focusin="readingIndex = index">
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
          <h3>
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
        @click="showAll = !showAll">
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
  data: () => ({ histories: data.history, showAll: false }),
  computed: {
    visibleHistories() {
      return this.showAll ? this.histories : this.histories.slice(0, 3)
    }
  },
  mounted() {
    this.readingIndex = null
    // Clear before a row's focusin records its index. Header navigation stays outside main.
    const main = this.$el.closest('main')
    const clearReading = () => {
      this.readingIndex = null
    }
    main.addEventListener('focusin', clearReading, true)
    this.removeReadingListener = () =>
      main.removeEventListener('focusin', clearReading, true)

    // Only remember a departure to Contact, for this browser entry in this app.
    let position = window.history.state?.position
    this.removeGuard = this.$router.afterEach((to, from, failure) => {
      if (failure) return
      const next = window.history.state?.position
      if (to.path === '/contact' && next === position + 1) {
        // A new branch can reuse an ordinal after a multi-entry Back.
        if (this.showAll) this.$expandedTimelines.set(position, this.readingIndex)
        else this.$expandedTimelines.delete(position)
      }
      position = next
    })
    const index = this.$expandedTimelines.get(position)
    if (
      !this.$expandedTimelines.delete(position) ||
      window.history.state.forward !== '/contact'
    )
      return
    this.showAll = true
    // Vue Router restores the scroll position after rendering the full list.
    this.readingFrame = requestAnimationFrame(() => this.focusReading(index))
  },
  beforeUnmount() {
    this.removeReadingListener()
    this.removeGuard()
    cancelAnimationFrame(this.readingFrame)
  },
  methods: {
    getLink(history) {
      const link = history.locate.link
      if (!link || link === 'not_found') return null
      return /^https?:\/\//.test(link) ? link : 'https://' + link
    },
    focusReading(index) {
      const active = document.activeElement
      if (active !== this.$el && active.id !== 'main-content') return
      const top = document.querySelector('header').getBoundingClientRect().bottom
      const notice = document
        .querySelector('.cookie-consent-banner')
        ?.getBoundingClientRect()
      const middle = (top + (notice?.top ?? window.innerHeight)) / 2
      // At the Projects boundary only an explicitly focused row can win.
      const atEnd = this.$el.getBoundingClientRect().bottom < window.innerHeight / 2
      const gap = 7 // focus outline and offset
      let target
      let distance = Infinity
      // Prefer the last focused entry while visible. Touch may leave no link focused.
      const rows = this.$el.querySelectorAll('.timeline-row')
      for (const [i, row] of rows.entries()) {
        if (atEnd && i !== index) continue
        const heading = row.querySelector('h3')
        const candidate = heading.querySelector('a') || heading
        const rect = candidate.getBoundingClientRect()
        if (
          rect.top - gap < top ||
          rect.bottom + gap > window.innerHeight ||
          rect.left - gap < 0 ||
          rect.right + gap > window.innerWidth ||
          (notice &&
            rect.left - gap < notice.right &&
            rect.right + gap > notice.left &&
            rect.top - gap < notice.bottom &&
            rect.bottom + gap > notice.top)
        )
          continue
        const delta = Math.abs(rect.top + rect.height / 2 - middle)
        if (i !== index && delta >= distance) continue
        distance = delta
        target = candidate
        if (i === index) break
      }
      if (!target) return
      if (!target.href) target.tabIndex = -1
      target.focus({ preventScroll: true })
    }
  }
}
</script>
