<template>
  <section
    id="projects"
    class="projects-section"
    aria-labelledby="projects-title">
    <div class="section site-shell">
      <div class="section-heading">
        <div>
          <p class="eyebrow">04 / {{ $t('ui.nav.projects') }}</p>
          <h2 id="projects-title">{{ $t('ui.projects.title') }}</h2>
        </div>
        <p>{{ $t('ui.projects.intro') }}</p>
      </div>
      <div
        class="project-search"
        :class="copyFeedback.layout"
        :style="copyFeedback.position">
        <label for="project-search">{{ $t('ui.projects.search') }}</label>
        <p id="project-search-hint">{{ $t('ui.projects.searchHint') }}</p>
        <div class="project-search-controls">
          <input
            id="project-search"
            ref="projectSearch"
            v-model="searchQuery"
            type="search"
            :maxlength="searchLimit"
            aria-describedby="project-search-hint"
            aria-controls="project-results" />
          <button
            v-if="searchQuery && visibleProjects.length"
            class="button button-outline"
            type="button"
            @click="clearFromControls">
            {{ $t('ui.projects.clearSearch') }}
          </button>
          <button
            v-if="normalizedQuery"
            ref="copySearch"
            class="button button-outline"
            :aria-busy="copyFeedback.projectId === 'search' && copyFeedback.status === 'pending'"
            type="button"
            v-bind="copyButtonState('search')"
            @focus="focusedCopy = 'search'"
            @blur="focusedCopy = null"
            @pointerdown="rememberCopyPress"
            @keydown="guardCopyKey"
            @click="copySearchLink">
            {{ $t('ui.projects.copySearchLink') }}
          </button>
        </div>
        <p class="project-search-status" role="status" aria-atomic="true">
          {{
            normalizedQuery
              ? $t('ui.projects.results', visibleProjects.length)
              : ''
          }}
        </p>
        <div
          v-if="copyFeedback.projectId === 'search'"
          ref="searchFeedback"
          class="project-share">
          <p
            v-if="copyFeedback.status !== 'pending'"
            class="project-copy-status search-copy-status"
            role="status"
            aria-atomic="true">
            {{
              $t(
                copyFeedback.status === 'success'
                  ? 'ui.projects.linkCopied'
                  : 'ui.projects.copyFailed'
              )
            }}
          </p>
          <template v-if="copyFeedback.status === 'manual'">
            <label for="project-search-link">{{
              $t('ui.projects.manualSearchLink')
            }}</label>
            <input
              id="project-search-link"
              class="project-link-input"
              type="text"
              readonly
              :value="copyFeedback.url"
              @pointerdown="startSearchLinkPress"
              @focus="selectSearchLink"
              @click="selectSearchLink"
              @blur="searchLinkAnchor?.controller.abort()" />
          </template>
        </div>
      </div>
      <div
        v-if="normalizedQuery && !visibleProjects.length"
        class="project-search-empty">
        <p>{{ $t('ui.projects.emptySearch') }}</p>
        <button
          class="button button-outline"
          type="button"
          @click="clearSearch">
          {{ $t('ui.projects.clearSearch') }}
        </button>
      </div>
      <div id="project-results" class="project-grid">
        <article
          v-for="(project, index) in visibleProjects"
          :id="project.projectId"
          :key="project.projectId"
          class="project-card">
          <div
            class="project-cover"
            :class="'project-cover-' + (index % 3)"
            aria-hidden="true">
            <span>0{{ index + 1 }}</span
            ><AppIcon :name="['spark', 'layers', 'code'][index % 3]" /><span>{{
              project.date || $t('ui.projects.archive')
            }}</span>
          </div>
          <div class="project-body">
            <h3>{{ project.title }}</h3>
            <p>{{ project.subtitle }}</p>
            <div class="project-actions">
              <a
                v-if="project.url"
                class="text-link"
                :href="project.url"
                target="_blank"
                rel="noopener noreferrer"
                >{{ $t('ui.projects.open') }}<AppIcon name="external" /></a
              ><button
                class="project-details-toggle"
                type="button"
                :aria-label="$t('ui.projects.details') + ': ' + project.title"
                :aria-expanded="expandedItems.has(project.projectId)"
                :aria-controls="project.projectId + '-details'"
                @click="toggleDescription(project.projectId)">
                <AppIcon
                  :name="
                    expandedItems.has(project.projectId) ? 'minus' : 'plus'
                  " />
              </button>
            </div>
            <!-- Descriptions are authored in the bundled locale files. -->
            <!-- eslint-disable vue/no-v-html -->
            <div
              v-show="expandedItems.has(project.projectId)"
              :id="project.projectId + '-details'"
              class="project-description"
              v-html="project.content"></div>
            <!-- eslint-enable vue/no-v-html -->
            <div
              v-if="expandedItems.has(project.projectId)"
              class="project-share">
              <button
                class="text-link project-copy"
                type="button"
                :aria-label="$t('ui.projects.copyLink') + ': ' + project.title"
                :aria-busy="copyFeedback.projectId === project.projectId && copyFeedback.status === 'pending'"
                v-bind="copyButtonState(project.projectId)"
                @focus="focusedCopy = project.projectId"
                @blur="focusedCopy = null"
                @pointerdown="rememberCopyPress"
                @keydown="guardCopyKey"
                @click="copyProjectLink(project, $event)">
                {{ $t('ui.projects.copyLink') }}
              </button>
              <template v-if="copyFeedback.projectId === project.projectId">
                <p
                  v-if="copyFeedback.status !== 'pending'"
                  class="project-copy-status"
                  role="status"
                  aria-atomic="true">
                  {{
                    $t(
                      copyFeedback.status === 'success'
                        ? 'ui.projects.linkCopied'
                        : 'ui.projects.copyFailed'
                    )
                  }}
                </p>
                <template v-if="copyFeedback.status === 'manual'">
                  <label :for="project.projectId + '-link'">{{
                    $t('ui.projects.manualLink')
                  }}</label>
                  <input
                    :id="project.projectId + '-link'"
                    class="project-link-input"
                    type="text"
                    readonly
                    :value="copyFeedback.url"
                    @focus="$event.target.select()"
                    @click="$event.target.select()" />
                </template>
              </template>
            </div>
          </div>
        </article>
      </div>
      <div v-if="!normalizedQuery" class="projects-more">
        <button
          class="button button-outline"
          type="button"
          :aria-expanded="showAll"
          aria-controls="projects"
          @click="showAll = !showAll">
          {{ $t(showAll ? 'ui.projects.less' : 'ui.projects.more')
          }}<AppIcon :name="showAll ? 'minus' : 'plus'" />
        </button>
      </div>
    </div>
  </section>
</template>

<script>
import AppIcon from './AppIcon.vue'
import {
  PROJECT_SEARCH_PARAM,
  PROJECT_SEARCH_LIMIT,
  limitProjectSearch,
  readProjectSearch
} from '../utils/project-search'

// Public identities follow the existing project URLs, never locale or position.
const PROJECT_IDS = {
  'https://absens.com.br': 'project-absens',
  'http://septomobile.com.br/nutricaototal/': 'project-nutricao-total',
  'http://victoraurelio.com/demonstracao/energiaconsumida':
    'project-energia-consumida',
  'http://filme.thik.co': 'project-indica-filme',
  'https://play.google.com/store/apps/details?id=maissangue.ifal.edu.br':
    'project-mais-sangue',
  'https://github.com/ovictoraurelio/neuralnetworkjs': 'project-neural-network-js',
  'https://play.google.com/store/apps/details?id=br.com.septo.ouvidoabsoluto':
    'project-ouvido-absoluto',
  'http://victoraurelio.com/boutique': 'project-boutique-app',
  'http://victoraurelio.com/boletim': 'project-boletim-ifal',
  'https://github.com/ovictoraurelio/apiObject': 'project-apiobject',
  'http://victoraurelio.com/cep': 'project-cep'
}
const hasCompactResult = () => window.matchMedia('(min-width: 560px) and (max-height: 360px)').matches
const hasResultColumn = () => window.matchMedia('(min-width: 601px)').matches
const PUBLIC_HOME = 'https://victoraurelio.com/'
const publicProjectUrl = ({ pathname = '/', search = '', hash = '' }) => {
  const url = new URL(PUBLIC_HOME)
  url.pathname = pathname
  url.search = search
  url.hash = hash
  return url.href
}

const normalizeSearch = (text) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

export default {
  components: { AppIcon },
  data: () => ({
    expandedItems: new Set(),
    showAll: false,
    searchQuery: '',
    searchLimit: PROJECT_SEARCH_LIMIT,
    focusedCopy: null,
    searchLinkAnchor: null,
    searchLinkPress: null,
    restoringSearch: false,
    copyFeedback: {},
    copyVersion: 0,
    permalinkFrame: null,
    permalinkVersion: 0,
    removePermalinkHook: null,
    removeSearchHook: null
  }),
  computed: {
    normalizedQuery() {
      return normalizeSearch(this.searchQuery)
    },
    projects() {
      const items = this.$tm('projects.items') || []
      return Object.values(items)
        .filter((item) => item.title)
        .map((item) => {
          const project = Object.fromEntries(
            Object.entries(item).map(([key, value]) => [key, this.$rt(value)])
          )
          return { ...project, projectId: PROJECT_IDS[project.url] }
        })
    },
    visibleProjects() {
      if (this.normalizedQuery) {
        return this.projects.filter((project) => {
          // Only bundled, authored HTML is stripped. The query stays plain text.
          const details = project.content.replace(/<[^>]*>/g, ' ')
          return normalizeSearch(
            [project.title, project.subtitle, details].join(' ')
          ).includes(this.normalizedQuery)
        })
      }
      if (this.showAll) return this.projects
      const featuredUrls = [
        'https://absens.com.br',
        'http://septomobile.com.br/nutricaototal/',
        'https://github.com/ovictoraurelio/neuralnetworkjs'
      ]
      return featuredUrls
        .map((url) => this.projects.find((project) => project.url === url))
        .filter(Boolean)
    }
  },
  watch: {
    '$i18n.locale'() {
      this.copyFeedback.reveal?.abort()
      this.copyFeedback.compact = false
      this.copyFeedback.layout = null
    },
    searchQuery(value) {
      const limited = limitProjectSearch(value)
      if (value !== limited) {
        this.searchQuery = limited
        return
      }
      if (this.copyFeedback.projectId === 'search') {
        this.copyFeedback.reveal?.abort()
        this.copyVersion += 1
        this.copyFeedback = {}
      }
      this.syncSearchUrl()
    }
  },
  mounted() {
    this.searchQuery = readProjectSearch(window.location.search)
    this.openPermalink(this.$route, true)
    this.syncSearchUrl()
    window.addEventListener('popstate', this.restoreSearchHistory)
    window.addEventListener('resize', this.resizeTouchResult)
    this.removeSearchHook = this.$router.beforeEach(() => {
      this.searchLinkPress?.abort()
      this.searchLinkAnchor?.controller.abort()
      const current =
        window.location.pathname + window.location.search + window.location.hash
      // The router saves the previous entry from state.current before pushing.
      if (
        typeof window.history.state?.current === 'string' &&
        window.history.state.current !== current
      )
        window.history.replaceState(
          { ...window.history.state, current },
          '',
          current
        )
    })
    // afterEach also handles back/forward and explicit same-URL navigation.
    this.removePermalinkHook = this.$router.afterEach((to, from, failure) => {
      const restore =
        this.restoringSearch ||
        (PROJECT_SEARCH_PARAM in to.query &&
          JSON.stringify(to.query[PROJECT_SEARCH_PARAM]) !==
            JSON.stringify(from.query[PROJECT_SEARCH_PARAM]))
      this.restoringSearch = false
      if (!failure || to.fullPath === from.fullPath) {
        if (restore)
          this.searchQuery = readProjectSearch(window.location.search)
        this.openPermalink(to, restore)
        this.syncSearchUrl()
      }
    })
  },
  beforeUnmount() {
    this.searchLinkPress?.abort()
    this.searchLinkAnchor?.controller.abort()
    this.copyFeedback.reveal?.abort()
    this.permalinkVersion += 1
    this.copyVersion += 1
    this.removePermalinkHook?.()
    this.removeSearchHook?.()
    window.removeEventListener('popstate', this.restoreSearchHistory)
    window.removeEventListener('resize', this.resizeTouchResult)
    cancelAnimationFrame(this.permalinkFrame)
  },
  methods: {
    restoreSearchHistory() {
      this.restoringSearch = true
    },
    syncSearchUrl() {
      const url = new URL(window.location.href)
      if (!['/', '/home'].includes(url.pathname)) return
      if (this.normalizedQuery)
        url.searchParams.set(PROJECT_SEARCH_PARAM, this.searchQuery)
      else url.searchParams.delete(PROJECT_SEARCH_PARAM)
      if (url.href !== window.location.href)
        window.history.replaceState(window.history.state, '', url.href)
    },
    async openPermalink(route, preserveSearch = false) {
      const version = ++this.permalinkVersion
      cancelAnimationFrame(this.permalinkFrame)
      if (!['/', '/home'].includes(route.path)) return
      const project = this.projects.find(
        (item) => '#' + item.projectId === route.hash
      )
      if (!project) return
      if (
        preserveSearch &&
        this.normalizedQuery &&
        !this.visibleProjects.some(
          (item) => item.projectId === project.projectId
        )
      ) {
        this.expandedItems.delete(project.projectId)
        return
      }
      if (!preserveSearch) this.searchQuery = ''
      this.showAll = true
      this.expandedItems.add(project.projectId)
      await this.$nextTick()
      if (version !== this.permalinkVersion) return
      this.permalinkFrame = requestAnimationFrame(() => {
        // Let the router finish its own scroll before positioning the card.
        document.getElementById(project.projectId)?.scrollIntoView({
          block: 'start',
          behavior: 'instant'
        })
      })
    },
    copyButtonState(id) {
      if (this.copyFeedback.status !== 'pending') return {}
      // Native disabled blurs the active button before the clipboard settles.
      return this.focusedCopy === id
        ? { 'aria-disabled': 'true' }
        : { disabled: true }
    },
    guardCopyKey(event) {
      // Space activates on release, possibly after the pending write has settled.
      if (event.key === ' ' && (event.repeat || this.copyFeedback.status === 'pending'))
        event.preventDefault()
      if (event.key === 'Enter' && event.repeat) event.preventDefault()
    },
    rememberCopyPress() {
      this.copyFeedback.pressedWhilePending = this.copyFeedback.status === 'pending'
    },
    ignoreCopyClick(pointerType) {
      // Releasing a press that began during a write must not start another one.
      if (pointerType && this.copyFeedback.pressedWhilePending) {
        this.copyFeedback.pressedWhilePending = false
        return true
      }
      return this.copyFeedback.status === 'pending'
    },
    copyProjectLink(project, { pointerType, currentTarget }) {
      if (this.ignoreCopyClick(pointerType)) return
      const attempt = this.copyLink(
        publicProjectUrl({ hash: '#' + project.projectId }),
        project.projectId
      )
      if (pointerType !== 'touch') return attempt
      return this.revealCopyResult(attempt, currentTarget, this.showProjectResult)
    },
    showProjectResult(button, field) {
      if (document.activeElement !== button) return
      const group = button.parentElement.getBoundingClientRect()
      const header = document.querySelector('header').getBoundingClientRect()
      const notice = document.querySelector('.cookie-consent-banner')?.getBoundingClientRect()
      const bottom = notice && group.left < notice.right && group.right > notice.left
        ? notice.top : window.innerHeight
      const address = field?.getBoundingClientRect()
      // A portrait search can reflow entirely above the header on rotation.
      if (address && window.innerWidth > window.innerHeight && address.bottom <= header.bottom) {
        const beside = notice && address.left >= notice.right
        const limit = beside ? window.innerHeight : bottom
        const space = limit - header.bottom - (address.bottom - group.top)
        if (space >= 1 && (!beside || group.height + 8 <= bottom - header.bottom))
          window.scrollBy({ top: Math.round(group.top - header.bottom - Math.min(8, space / 2)), behavior: 'instant' })
        return
      }
      // Keep the current view if the address already has a reachable center.
      if (address && address.top + address.height / 2 < bottom) return
      const end = address?.bottom ?? group.bottom
      if (end <= bottom) return
      // Keep the action and its entire result together, or leave scrolling to the reader.
      const delta = Math.ceil(end + 8 - bottom)
      if (group.top - delta >= header.bottom + 8) {
        window.scrollBy({ top: delta, behavior: 'instant' })
        return delta
      }
    },
    async copySearchLink({ pointerType, currentTarget }) {
      if (this.ignoreCopyClick(pointerType)) return
      this.syncSearchUrl()
      const url = new URL(window.location.href)
      const attempt = this.copyLink(publicProjectUrl(url), 'search')
      if (window.matchMedia('(max-width: 600px) and (orientation: portrait)').matches) {
        return this.revealCopyResult(attempt, currentTarget, button => {
          const field = this.$refs.searchFeedback?.querySelector('input')
          if (field) return this.showProjectResult(button, field)
        }, true)
      }
      // Keyboard activation can reuse the layout that keeps the focused controls in place.
      if (pointerType !== 'touch' && (pointerType || !hasResultColumn())) return attempt

      return this.revealCopyResult(attempt, currentTarget, this.showTouchResult)
    },
    async revealCopyResult(attempt, currentTarget, show, portraitSearch = false) {
      const href = location.href
      // A later gesture takes precedence over revealing the clipboard result.
      const reveal = new AbortController()
      const feedback = this.copyFeedback
      feedback.reveal = reveal
      const { signal } = reveal
      const events = [
        'pointerdown', 'pointercancel', 'keydown', 'scroll', 'focusin', 'popstate', 'resize'
      ]
      // Compact results only change layout. A wheel event without scrolling still leaves room beside the notice.
      if (portraitSearch || (feedback.projectId === 'search' && !hasCompactResult()))
        events.push('wheel', 'touchmove')
      let initialScroll = window.scrollY
      let rotated = false
      let waitingWidth
      // Read the browser's anchored position immediately after Vue patches the result or its margin.
      // Rounding the section edge cannot distinguish anchoring from a later one-pixel scroll.
      let renderedScroll
      if (portraitSearch) {
        const stopTracking = this.$watch(
          () => [feedback.status, feedback.layout],
          () => { renderedScroll = window.scrollY },
          { flush: 'post' }
        )
        signal.addEventListener('abort', stopTracking, { once: true })
      }
      const firstTurn = (scroll, limit) => {
        // Only accept the browser's clamp when the original position no longer exists.
        const clamped = document.activeElement === currentTarget && initialScroll > limit && scroll === limit
        if (clamped) initialScroll = limit
        rotated = true
      }
      const cancel = (event) => {
        if (portraitSearch && event.type === 'resize' && window.innerWidth > window.innerHeight) {
          if (!rotated && feedback.status === 'pending')
            firstTurn(window.scrollY, document.documentElement.scrollHeight - window.innerHeight)
          return
        }
        // A width change can re-anchor the page and mask a later scroll, even at the original offset.
        if (event.type === 'resize' && waitingWidth === window.innerWidth &&
          window.innerHeight > waitingWidth && window.scrollY === initialScroll) return
        // Shift+Tab can deliver its scroll event after the next activation.
        if (event.type === 'scroll' && window.scrollY === initialScroll) return
        if (portraitSearch && feedback.status === 'manual') return reveal.abort()
        // Repeating the pending action does not change the user's intent.
        if (event.type === 'keydown' && event.target === currentTarget &&
          ['Enter', ' '].includes(event.key)) return
        if (event.type !== 'pointerdown' || !currentTarget.contains(event.target))
          reveal.abort()
      }
      for (const event of events) {
        window.addEventListener(event, cancel, { signal })
      }
      try {
        const beforeResult = await attempt
        // Viewport metrics can change before resize. Use the limit before the result grew the page.
        const earlyTurn = portraitSearch && !rotated && beforeResult?.landscapeLimit != null
        if (earlyTurn) firstTurn(beforeResult.scroll, beforeResult.landscapeLimit)
        await this.$nextTick()
        const canReveal = (position) => {
          if (signal.aborted || location.href !== href || feedback !== this.copyFeedback ||
            feedback.pressedWhilePending) return false
          if (!rotated) return window.scrollY === initialScroll
          if (!position) return false
          if (window.scrollY !== renderedScroll) return false
          // Native anchoring can move scrollY but keeps the content below the search in place.
          return window.scrollY === position.scroll ||
            Math.abs(this.$el.getBoundingClientRect().bottom - position.bottom) < 1
        }
        if ((rotated && beforeResult?.scroll !== initialScroll) || !canReveal(beforeResult)) return
        if (portraitSearch && !rotated && feedback.status === 'manual') {
          // Account only for the instant scroll requested to expose the portrait field.
          initialScroll += show(currentTarget) ?? 0
          // Keep only the untouched, focused fallback eligible for its first turn.
          if (document.activeElement !== currentTarget || window.scrollY !== initialScroll) return
          currentTarget.addEventListener('blur', () => reveal.abort(), { signal })
          window.addEventListener('blur', () => reveal.abort(), { signal })
          window.addEventListener('hashchange', () => reveal.abort(), { signal })
          await new Promise(resolve => {
            signal.addEventListener('abort', resolve, { once: true })
            waitingWidth = window.innerWidth
            const turn = () => {
              if (window.innerWidth <= window.innerHeight) return
              window.removeEventListener('resize', turn)
              requestAnimationFrame(resolve)
            }
            window.addEventListener('resize', turn, { signal })
          })
          if (!canReveal() || document.activeElement !== currentTarget || window.innerWidth <= window.innerHeight ||
            currentTarget.getBoundingClientRect().bottom >= 0) return
          rotated = true
        }
        // Reuse the compact margins so both focus rings fit between header and notice.
        const notice = rotated && document.querySelector('.cookie-consent-banner')
        if (notice && document.activeElement === currentTarget &&
          currentTarget.getBoundingClientRect().bottom < 0) {
          const bounds = this.$refs.searchFeedback.getBoundingClientRect()
          const inset = notice.getBoundingClientRect().right + 12 - bounds.left
          const beside = bounds.width - inset >= 120
          const beforeLayout = this.searchPosition()
          if (earlyTurn) feedback.turnSize = [window.innerWidth, window.innerHeight]
          feedback.layout = { 'touch-tight': true, 'touch-flow': beside }
          if (beside) feedback.position = { '--result-inset': inset + 'px' }
          await this.$nextTick()
          // Two subpixel anchoring adjustments must not hide a whole pixel of movement.
          if (!canReveal(beforeLayout) || (earlyTurn && !canReveal(beforeResult))) return
        }
        if (rotated && feedback.status === 'success') {
          const message = this.$refs.searchFeedback.querySelector('.search-copy-status')
          if (message.getBoundingClientRect().bottom <= 0)
            this.showProjectResult(currentTarget, message)
        } else show(currentTarget)
      } finally {
        reveal.abort()
      }
    },
    async clearFromControls({ pointerType }) {
      this.clearSearch()
      if (pointerType !== 'touch') return
      await this.$nextTick()
      const field = this.$refs.projectSearch
      const notice = document.querySelector('.cookie-consent-banner')
      if (!notice || document.activeElement !== field) return
      const rect = field.getBoundingClientRect()
      const banner = notice.getBoundingClientRect()
      const header = document.querySelector('header').getBoundingClientRect()
      if (rect.top < header.bottom + 8)
        window.scrollBy({ top: rect.top - header.bottom - 8, behavior: 'instant' })
      else if (rect.left < banner.right && rect.bottom > banner.top - 8)
        window.scrollBy({ top: rect.bottom - banner.top + 8, behavior: 'instant' })
    },
    startSearchLinkPress({ pointerId, pointerType, clientX, clientY, currentTarget }) {
      const feedback = this.copyFeedback
      feedback.dragged = false
      this.searchLinkPress?.abort()
      const press = new AbortController()
      this.searchLinkPress = { abort: () => press.abort(), pointerType, resized: false }
      press.signal.onabort = () => {
        const { resized } = this.searchLinkPress
        this.searchLinkPress = null
        // Let mouseup and click finish before moving the text under the pointer.
        if (resized) requestAnimationFrame(() => {
          if (!currentTarget.isConnected || feedback !== this.copyFeedback) return
          // A second press before this frame inherits the pending layout.
          if (this.searchLinkPress) this.searchLinkPress.resized = true
          else this.resizeTouchResult({ layoutOnly: true })
        })
      }
      const options = { signal: press.signal, capture: true }
      const release = event => {
        if (event.pointerId !== pointerId) return
        // Ignore small click jitter, even when focusing has already selected a prefix.
        const clickTolerance = 3
        feedback.dragged = event.type === 'pointerup' &&
          (Math.abs(event.clientX - clientX) > clickTolerance || Math.abs(event.clientY - clientY) > clickTolerance)
        press.abort()
      }
      window.addEventListener('pointerup', release, options)
      window.addEventListener('pointercancel', release, options)
      window.addEventListener('blur', () => press.abort(), { signal: press.signal })
    },
    selectSearchLink({ currentTarget: field, type, pointerType, relatedTarget, sourceCapabilities }) {
      // A click can follow mouseup even after the user selected part of the URL.
      if (pointerType !== 'mouse' || !this.copyFeedback.dragged || field.selectionStart === field.selectionEnd)
        field.select()
      this.searchLinkAnchor?.controller.abort()
      // A mouse press focuses the field before the selection gesture ends.
      if (type === 'focus' && this.searchLinkPress) return
      // Only extend the keyboard return when the browser reports a non-touch input device.
      const returning = sourceCapabilities?.firesTouchEvents === false &&
        relatedTarget?.matches?.('.project-search-empty > button, #project-results > :first-child .project-actions > a:first-child')
      // Native focus scrolling can leave the instruction behind the header.
      if (type === 'focus' && (relatedTarget === this.$refs.copySearch || returning) &&
        !this.copyFeedback.layout && window.innerWidth > window.innerHeight) {
        const notice = document.querySelector('.cookie-consent-banner')
        if (notice) {
          const top = document.querySelector('header').getBoundingClientRect().bottom
          const message = this.$refs.searchFeedback.querySelector('.search-copy-status')
          const offset = Math.ceil(top - message.getBoundingClientRect().top)
          const rect = field.getBoundingClientRect()
          const style = getComputedStyle(field)
          const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
          if (offset > 0 && rect.top >= top && rect.bottom + offset + ring <= notice.getBoundingClientRect().top)
            window.scrollBy({ top: -offset, behavior: 'instant' })
        }
      }
      const controller = new AbortController()
      // Tab starts a fresh selection without requesting the compact click layout.
      this.searchLinkAnchor = { controller, field, y: window.scrollY, href: location.href, clicked: type === 'click' }
      controller.signal.onabort = () => { this.searchLinkAnchor = null }
      // A new gesture wins even before the browser emits its first scroll.
      const options = { signal: controller.signal, passive: true }
      for (const type of ['pointerdown', 'wheel', 'keydown', 'popstate', 'blur'])
        window.addEventListener(type, () => controller.abort(), options)
      window.addEventListener('scroll', () => {
        if (window.scrollY !== this.searchLinkAnchor.y) controller.abort()
      }, options)
    },
    async resizeTouchResult({ layoutOnly = false } = {}) {
      if (this.searchLinkPress?.pointerType === 'mouse') {
        this.searchLinkPress.resized = true
        return
      }
      const feedback = this.copyFeedback
      // A reply during resize may already have laid out the result for this viewport.
      if (!layoutOnly && feedback.turnSize) {
        const [width, height] = feedback.turnSize
        feedback.turnSize = null
        if (window.innerWidth === width && window.innerHeight === height) return
      }
      const anchor = layoutOnly ? null : this.searchLinkAnchor
      // Leaving the link cancels scroll tracking, not its need for space.
      const field = this.$refs.searchFeedback?.querySelector('input')
      const banner = field && !feedback.compact && hasResultColumn() &&
        document.querySelector('.cookie-consent-banner')
      const needsColumn = banner && banner.getBoundingClientRect().top -
        document.querySelector('header').getBoundingClientRect().bottom < field.offsetHeight
      if (feedback.compact || needsColumn || feedback.layout) {
        feedback.layout = null
        await this.$nextTick()
        if (feedback !== this.copyFeedback || !this.$refs.copySearch) return
        if (feedback.compact || needsColumn) {
          await this.showTouchResult(this.$refs.copySearch, needsColumn, anchor?.clicked)
          await this.$nextTick()
        }
      }
      // Reflow can change scrollY between resize events without a new gesture.
      if (!anchor || anchor.controller.signal.aborted || anchor.href !== location.href ||
        anchor.field !== document.activeElement) return

      anchor.y = window.scrollY
      const rect = anchor.field.getBoundingClientRect()
      const top = document.querySelector('header').getBoundingClientRect().bottom
      const notice = document.querySelector('.cookie-consent-banner')?.getBoundingClientRect()
      const bottom = notice && rect.left < notice.right && rect.right > notice.left
        ? notice.top : window.innerHeight
      if (rect.top >= top && rect.bottom <= bottom) return
      window.scrollBy({ top: (rect.top + rect.bottom - top - bottom) / 2, behavior: 'instant' })
      anchor.y = window.scrollY
    },
    fitAboveSearch(feedback, message, field, top) {
      const heading = this.$el.querySelector('.section-heading')
      const label = this.$el.querySelector('.project-search > label')
      const end = label.getBoundingClientRect().top - 8
      if (end - message.height < Math.max(top, heading.getBoundingClientRect().bottom) + 8)
        return

      // The address can extend beside the last title line, never over it.
      if (field) {
        const start = end - field.height
        if (start < top + 8 || field.left < message.right + 8) return
        for (const text of heading.querySelectorAll('h2, p')) {
          const range = document.createRange()
          range.selectNodeContents(text)
          for (const line of range.getClientRects()) {
            if (line.bottom + 8 > start && line.right + 8 > field.left) return
          }
        }
        feedback.position['--link-shift'] = end - field.bottom + 'px'
      }
      feedback.position['--message-shift'] = end - message.bottom + 'px'
    },
    async showTouchResult(button, temporaryColumn = false, clicked = false) {
      const compact = hasCompactResult()
      if (!compact && (document.activeElement !== button || window.innerWidth <= window.innerHeight)) return
      const area = this.$refs.searchFeedback
      const notice = document.querySelector('.cookie-consent-banner')
      const top = document.querySelector('header').getBoundingClientRect().bottom
      const banner = notice?.getBoundingClientRect()
      const bottom = banner?.top ?? window.innerHeight
      const bounds = area.getBoundingClientRect()
      let shortLink = false
      let columnMinimum = 120
      // Keep the confirmation on its own line, beside the notice and below Copy.
      if (!compact) {
        if (!banner) return
        const range = document.createRange()
        range.selectNodeContents(area.querySelector('.search-copy-status'))
        const text = range.getBoundingClientRect()
        const covered = text.bottom > banner.top && text.top < banner.bottom &&
          text.left < banner.right && text.right > banner.left
        const sideWidth = bounds.right - banner.right - 12
        const field = area.querySelector('input')?.getBoundingClientRect()
        if (!field) {
          if (covered && sideWidth >= text.width)
            this.copyFeedback.layout = { 'copy-at-end': true }
          return
        }
        // Reuse the compact flow only when the instruction or the link center is behind the notice.
        const x = field.left + field.width / 2
        const y = field.top + field.height / 2
        if (!covered && !(x >= banner.left && x <= banner.right && y >= banner.top && y <= banner.bottom)) return
        if (!hasResultColumn() || bounds.top < top) return
        // A static edit can leave just enough room for a 44px target above a wide notice.
        // The side column must fit both the link and the full instruction.
        columnMinimum = Math.max(columnMinimum, text.width)
        if (sideWidth < columnMinimum) {
          const space = bottom - button.parentElement.getBoundingClientRect().bottom
          if (bounds.width < text.width + 8 + 120 || space < 46) return
          shortLink = space < field.height + 8 && y < window.innerHeight
          if (!shortLink && space < field.height + 8) return
        }
        if (!shortLink && bounds.bottom > window.innerHeight) return
      }
      // The selected field can come back from above the viewport on resize.
      if (!temporaryColumn && bounds.bottom <= bottom && !(clicked && banner && hasResultColumn())) return

      // Use the free column beside the notice without moving the controls.
      if (hasResultColumn()) {
        const side = banner ? Math.max(0, banner.right + 12 - bounds.left) : 0
        // If the field cannot fit beside the notice, use the space above it.
        const inset = bounds.width - side >= columnMinimum ? side : 0
        // A column used only during resize must not replace the original layout.
        if (compact && !temporaryColumn) this.copyFeedback.compact = true
        this.copyFeedback.layout = { 'touch-flow': true, 'touch-tight': !!banner && !inset, 'short-link': shortLink }
        this.copyFeedback.position = { '--result-inset': inset + 'px' }
        if (inset) return

        const feedback = this.copyFeedback
        await this.$nextTick()
        if (feedback !== this.copyFeedback || !feedback.layout) return
        const message = area.querySelector('.search-copy-status').getBoundingClientRect()
        const field = area.querySelector('input')?.getBoundingClientRect()
        if (field && field.bottom > bottom) {
          const count = area.previousElementSibling.getBoundingClientRect()
          const start = button.parentElement.getBoundingClientRect().bottom
          const space = bottom - start - field.height
          const gap = banner ? Math.min(8, Math.max(0, space / 2)) : 8
          if (field.left >= count.right + 8 && space >= gap)
            feedback.position['--link-shift'] = start + gap - field.top + 'px'
        }
        if (message.bottom > bottom)
          this.fitAboveSearch(feedback, message, field, top)
        return
      }

      // Never borrow horizontal space from the field or either action.
      const controls = button.parentElement
      const rect = controls.getBoundingClientRect()
      const y = rect.top + button.offsetTop - controls.firstElementChild.offsetTop
      const wrapped = y > rect.top + 10
      // Two rows share the space between header and notice. Keep the
      // original button centers inside the 44px action row.
      const center = y + button.offsetHeight / 2
      const above = center >= (top + bottom) / 2
      const height = Math.min(44, Math.floor(bottom - top) - 47)
      // On resize Copy can gain or lose one line without any page scroll.
      if (height < 26 || rect.bottom < top - button.offsetHeight || rect.top > bottom)
        return
      this.copyFeedback.compact = true
      const row = above
        ? Math.max(top + height + 2, Math.min(y, bottom - 45))
        : Math.min(bottom - height - 46, Math.max(y, top + 1))
      const message = above ? row - height - 1 : row + 45
      this.copyFeedback.layout = {
        'touch-result': true,
        'touch-wrapped': wrapped,
        'touch-above': above
      }
      this.copyFeedback.position = {
        '--row-shift': row - y + 'px',
        '--space': Math.max(height, message + height - rect.bottom) + 'px',
        '--result-top': message - controls.parentElement.getBoundingClientRect().top + 'px',
        '--result-height': height + 'px'
      }
    },
    searchPosition() {
      return { scroll: window.scrollY, bottom: this.$el.getBoundingClientRect().bottom }
    },
    async copyLink(url, projectId) {
      if (this.copyFeedback.status === 'pending') return
      this.copyFeedback.reveal?.abort()
      const version = ++this.copyVersion
      this.copyFeedback = { projectId, status: 'pending', url }
      let status
      try {
        await navigator.clipboard.writeText(url)
        status = 'success'
      } catch (_error) {
        status = 'manual'
      }
      if (version !== this.copyVersion) return
      const beforeResult = projectId === 'search'
        ? this.searchPosition()
        : null
      if (beforeResult && window.innerWidth > window.innerHeight)
        beforeResult.landscapeLimit = document.documentElement.scrollHeight - window.innerHeight
      this.copyFeedback.status = status
      return beforeResult
    },
    clearSearch() {
      this.searchQuery = ''
      this.$refs.projectSearch.focus()
    },
    toggleDescription(id) {
      if (this.expandedItems.has(id)) {
        this.expandedItems.delete(id)
        if (this.copyFeedback.projectId === id && this.copyFeedback.status === 'pending') {
          // Discard the result without unlocking another write before this one settles.
          this.copyFeedback.reveal?.abort()
          this.copyFeedback.projectId = null
        }
      } else this.expandedItems.add(id)
    }
  }
}
</script>

<style scoped>
.project-card {
  scroll-margin-top: 110px;
}
.app-container:has(> .cookie-consent-banner) #project-results {
  --pending-copy-space: 66vh;
}
/* Let Tab leave room for the pending result above the next card's actions. */
#project-results > .project-card:has(.project-copy[aria-busy='true']) + .project-card .project-actions > * {
  scroll-margin-block: 100px min(360px, var(--pending-copy-space, 50vh));
}
.project-share {
  margin-top: 12px;
  font-size: 12px;
  overflow-wrap: anywhere;
}
.project-copy {
  min-height: 44px;
  text-align: left;
  scroll-margin-block: 120px 80px;
}
.project-copy:disabled {
  opacity: 0.6;
  cursor: wait;
}
.project-copy[aria-disabled='true'],
.project-search-controls button[aria-disabled='true'] {
  color: var(--muted);
  cursor: wait;
}
.project-copy-status,
.project-share label {
  display: block;
  margin-top: 8px;
  color: var(--muted);
}
.project-link-input {
  width: 100%;
  min-width: 0;
  min-height: 44px;
  margin-top: 8px;
  padding: 8px;
  border: 1px solid var(--muted);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--ink);
  scroll-margin-block: 120px 24px;
}
.project-search {
  margin-bottom: 24px;
}
.project-search label {
  display: block;
  font-weight: 500;
}
#project-search-hint,
.project-search-status,
.project-search-empty p {
  color: var(--muted);
  font-size: 14px;
}
.project-search-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 12px;
}
.project-search input {
  flex: 1 1 240px;
  min-width: 0;
  width: 100%;
  min-height: 48px;
  padding: 10px 14px;
  border: 1px solid var(--muted);
  border-radius: var(--radius);
  color: var(--ink);
  background: var(--surface);
  scroll-margin-block: 120px;
}
.project-search-status {
  min-height: 1.6em;
  margin-top: 12px;
}
.project-search-empty {
  padding: 24px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
}
.project-search-empty .button {
  margin-top: 16px;
}
.project-search-controls button:last-child {
  scroll-margin-block-start: 100px;
}
/* Reserve space for the notice and the focus outline, even in short windows. */
.app-container:has(> .cookie-consent-banner)
  .projects-section
  :is(.project-link-input, .project-copy, .project-search-controls button:last-child) {
  scroll-margin-block: clamp(82px, 100vh - 280px, 120px) 220px;
}
.project-copy[aria-busy='true'],
.project-search-controls [aria-busy='true'] {
  position: relative;
}
.project-copy[aria-busy='true']::before,
.project-search-controls [aria-busy='true']::before {
  content: '';
  position: absolute;
  left: 6px;
  width: 10px;
  height: 10px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: copying 0.8s linear infinite;
}
.project-copy[aria-busy='true']::before {
  left: calc(100% + 8px);
  pointer-events: none;
}
@keyframes copying {
  to { transform: rotate(1turn); }
}
@media (prefers-reduced-motion: reduce) {
  .project-copy[aria-busy='true']::before,
  .project-search-controls [aria-busy='true']::before {
    animation: none;
  }
}
.copy-at-end .search-copy-status {
  text-align: end;
}
.touch-flow .project-share {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 8px;
  margin-left: var(--result-inset);
}
.touch-tight :is(.project-search-status, .project-share) {
  margin-top: 4px;
}
.touch-flow .search-copy-status {
  translate: 0 var(--message-shift, 0);
  margin: 0;
  line-height: 16px;
}
/* Keep the focus ring inside Copy when the short link sits just below it. */
.short-link .project-search-controls button:last-child:focus-visible {
  outline-offset: -3px;
}
.touch-flow.short-link #project-search-link {
  min-height: 44px;
}
.touch-flow .project-share label {
  position: absolute;
  clip-path: inset(50%);
}
.touch-flow .project-search-status {
  width: fit-content;
}
.touch-flow #project-search-link {
  translate: 0 var(--link-shift, 0);
  flex: 1 0 120px;
  margin: 0;
  outline-offset: -2px;
}
/* Leave room above Copy on keyboard return from the manual link. */
@media (min-width: 601px) {
  .app-container:has(> .cookie-consent-banner)
    #projects .project-search:has(#project-search-link) .project-search-controls button:last-child {
    scroll-margin-block-end: min(220px, 50vh);
  }
}
@media (min-width: 560px) and (max-width: 600px) and (max-height: 360px) {
  .touch-result {
    position: relative;
  }
  .touch-result .project-search-controls > button:last-child,
  .touch-result:not(.touch-wrapped) .project-search-controls > * {
    min-height: 44px;
    height: 44px;
    translate: 0 var(--row-shift);
    transform: none;
    transition: none;
  }
  #projects .touch-result :is(#project-search-link, .project-search-controls button:last-child) {
    scroll-margin-block: 82px min(220px, 59vh);
  }
  .touch-result .project-search-controls .button {
    padding-block: 0;
  }
  .touch-result:not(.touch-wrapped) > label {
    translate: 0 var(--row-shift);
  }
  .touch-wrapped.touch-above .project-search-controls > :not(:last-child) {
    translate: 0 calc(var(--row-shift) - var(--result-height));
  }
  .touch-result .project-share {
    position: absolute;
    inset: var(--result-top) 0 auto;
    display: flex;
    align-items: center;
    gap: 8px;
    height: var(--result-height);
    margin: 0;
  }
  .touch-result .search-copy-status {
    margin: 0;
    line-height: 14px;
  }
  .touch-result .project-share label {
    position: absolute;
    clip-path: inset(50%);
  }
  .touch-result #project-search-link {
    flex: 1 0 120px;
    min-height: 0;
    height: 100%;
    padding: 2px 6px;
    outline-offset: -2px;
    margin: 0;
  }
  .touch-result .project-search-status {
    margin-top: calc(12px + var(--space));
  }
}
</style>
