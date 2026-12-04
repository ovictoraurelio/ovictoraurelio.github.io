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
            type="search"
            aria-describedby="project-search-hint"
            aria-controls="project-results" />
          <button
            v-if="searchQuery && visibleProjects.length"
            class="button button-outline"
            type="button"
            @click="clearSearch">
            {{ $t('ui.projects.clearSearch') }}
          </button>
        </div>
        <p class="project-search-status" role="status" aria-atomic="true">
          {{
            normalizedQuery
              ? $t('ui.projects.results', visibleProjects.length)
              : ''
          }}
        </p>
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
                :aria-controls="project.projectId"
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
              :id="project.projectId"
              class="project-description"
              v-html="project.content"></div>
            <!-- eslint-enable vue/no-v-html -->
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

const normalizeSearch = (text) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

export default {
  components: { AppIcon },
  data: () => ({ expandedItems: new Set(), showAll: false, searchQuery: '' }),
  computed: {
    normalizedQuery() {
      return normalizeSearch(this.searchQuery)
    },
    projects() {
      const items = this.$tm('projects.items') || []
      return Object.values(items)
        .filter((item) => item.title)
        .map((item, index) => {
          const project = Object.fromEntries(
            Object.entries(item).map(([key, value]) => [key, this.$rt(value)])
          )
          return { ...project, projectId: 'project-' + index }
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
  methods: {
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
