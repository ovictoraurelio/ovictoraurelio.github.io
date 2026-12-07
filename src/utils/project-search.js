export const PROJECT_SEARCH_PARAM = 'projectSearch'
export const PROJECT_SEARCH_LIMIT = 200

export const limitProjectSearch = (value) =>
  value.slice(0, PROJECT_SEARCH_LIMIT).replace(/[\uD800-\uDBFF]$/, '')

export const readProjectSearch = (search) =>
  limitProjectSearch(
    new URLSearchParams(search).get(PROJECT_SEARCH_PARAM) || ''
  )
