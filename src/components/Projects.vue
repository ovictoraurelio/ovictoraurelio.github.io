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
      <div class="project-search">
        <label for="project-search">{{ $t('ui.projects.search') }}</label>
        <p id="project-search-hint">{{ $t('ui.projects.searchHint') }}</p>
        <div class="project-search-controls">
          <input
            id="project-search"
            ref="projectSearch"
            v-model="searchQuery"
            data-search-action="field"
            type="search"
            :maxlength="searchLimit"
            aria-describedby="project-search-hint"
            aria-controls="project-results" />
          <button
            v-if="searchQuery && visibleProjects.length"
            class="button button-outline"
            type="button"
            data-search-action="clear"
            @click="clearSearch">
            {{ $t('ui.projects.clearSearch') }}
          </button>
          <button
            v-if="normalizedQuery"
            class="button button-outline"
            type="button"
            :disabled="copyFeedback.status === 'pending'"
            data-search-action="copy"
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
        <div v-if="copyFeedback.projectId === 'search'" class="project-share">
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
              @focus="$event.target.select()"
              @click="$event.target.select()" />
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
          data-search-action="clear"
          @click="clearSearch">
          {{ $t('ui.projects.clearSearch') }}
        </button>
      </div>
      <div id="project-results" class="project-grid">
        <article
          v-for="(project, index) in visibleProjects"
          :id="project.projectId"
          :key="project.projectId"
          class="project-card"
          @focusin="revealControl">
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
                :disabled="copyFeedback.status === 'pending'"
                @click="copyProjectLink(project)">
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
import { searchControl, visibleControl } from '../utils/project-history'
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

function projectViewport() {
  const header = document.querySelector('.site-header')?.getBoundingClientRect()
  const notice = document.querySelector('.cookie-consent-banner')?.getBoundingClientRect()
  return {
    top: header?.bottom || 0,
    bottom: (rect) =>
      notice && rect.left < notice.right && rect.right > notice.left
        ? notice.top
        : window.innerHeight
  }
}

export default {
  components: { AppIcon },
  inject: ['projectHistory'],
  data: () => ({
    expandedItems: new Set(),
    showAll: false,
    searchQuery: '',
    searchLimit: PROJECT_SEARCH_LIMIT,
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
    searchQuery(value) {
      const limited = limitProjectSearch(value)
      if (value !== limited) {
        this.searchQuery = limited
        return
      }
      if (this.copyFeedback.projectId === 'search') {
        this.copyVersion += 1
        this.copyFeedback = {}
      }
      this.syncSearchUrl()
    }
  },
  mounted() {
    this.searchQuery = readProjectSearch(window.location.search)
    this.projectHistory.capture = this.captureReading
    if (!this.restoreReading()) this.openPermalink(this.$route, true)
    this.syncSearchUrl()
    window.addEventListener('popstate', this.restoreSearchHistory)
    this.removeSearchHook = this.$router.beforeEach(() => {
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
        if (failure || !this.restoreReading()) this.openPermalink(to, restore)
        this.syncSearchUrl()
      }
    })
  },
  beforeUnmount() {
    this.projectHistory.capture = null
    this.permalinkVersion += 1
    this.copyVersion += 1
    this.removePermalinkHook?.()
    this.removeSearchHook?.()
    window.removeEventListener('popstate', this.restoreSearchHistory)
    cancelAnimationFrame(this.permalinkFrame)
  },
  methods: {
    revealControl({ target, currentTarget, relatedTarget }) {
      // Native Tab scrolling can leave a control behind a fixed overlay.
      if (target.tagName !== 'BUTTON' || !currentTarget.contains(relatedTarget))
        return
      try {
        if (!target.matches(':focus-visible')) return
      } catch (error) {
        // Older engines reject this selector. Still reveal obscured controls.
        if (error.name !== 'SyntaxError') throw error
      }
      const { top, bottom } = projectViewport()
      const rect = target.getBoundingClientRect()
      const gap = 8 // include the focus outline
      if (rect.top < top + gap) window.scrollBy(0, rect.top - top - gap)
      else if (rect.bottom > bottom(rect) - gap)
        window.scrollBy(0, rect.bottom - bottom(rect) + gap)
    },
    captureReading(to) {
      const expanded = [...this.expandedItems]
      const { searchAction, touch } = this.projectHistory
      if (
        to.path === '/contact' &&
        searchAction &&
        visibleControl(searchControl(searchAction))
      ) {
        return { showAll: this.showAll, expanded, searchAction, touch }
      }
      const { top, bottom } = projectViewport()
      // Prefer the latest open description still in the unobstructed viewport.
      for (const id of [...expanded].reverse()) {
        const card = document.getElementById(id)
        const rect = card
          ?.querySelector('.project-description')
          .getBoundingClientRect()
        if (!rect || rect.bottom <= top || rect.top >= bottom(rect)) continue
        const toggle = card
          .querySelector('.project-details-toggle')
          .getBoundingClientRect()
        const focusDetails = toggle.top < top || toggle.bottom > bottom(toggle)
        return { showAll: this.showAll, expanded, focusId: id, focusDetails }
      }
      return { showAll: this.showAll, expanded }
    },
    restoreReading() {
      const reading = this.projectHistory.current
      if (!reading) return false
      this.permalinkVersion += 1
      cancelAnimationFrame(this.permalinkFrame)
      this.showAll = reading.showAll
      this.expandedItems = new Set(reading.expanded)
      return true
    },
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
    async copyProjectLink(project) {
      await this.copyLink(
        publicProjectUrl({ hash: '#' + project.projectId }),
        project.projectId
      )
    },
    async copySearchLink() {
      this.syncSearchUrl()
      await this.copyLink(
        publicProjectUrl(new URL(window.location.href)),
        'search'
      )
    },
    async copyLink(url, projectId) {
      const version = ++this.copyVersion
      this.copyFeedback = { projectId, status: 'pending', url }
      let status
      try {
        await navigator.clipboard.writeText(url)
        status = 'success'
      } catch (_error) {
        status = 'manual'
      }
      if (version === this.copyVersion) this.copyFeedback.status = status
    },
    clearSearch() {
      this.searchQuery = ''
      this.$refs.projectSearch.focus()
    },
    toggleDescription(id) {
      if (this.expandedItems.has(id)) this.expandedItems.delete(id)
      else this.expandedItems.add(id)
    }
  }
}
</script>

<style scoped>
.project-card {
  scroll-margin-top: 110px;
}
.project-description:focus {
  outline: 2px solid var(--accent);
  outline-offset: 5px;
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
</style>
