// Clear moves outside the input group when there are no matches.
export function searchControl(action) {
  return document.querySelector(`#projects [data-search-action="${action}"]`)
}

export function visibleControl(control) {
  const rect = control?.getBoundingClientRect()
  return (
    rect &&
    document.elementFromPoint(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2
    ) === control
  )
}

// One cache per running app. Never persist search text or write history entries.
export function createProjectHistory(router) {
  // Use browser keys only when we can also prune them in the same mode.
  const navigation =
    typeof window.navigation?.currentEntry?.key === 'string' &&
    typeof window.navigation.entries === 'function'
      ? window.navigation
      : null
  // A native fragment jump can share Vue Router's position with its source.
  const entryKey = () =>
    navigation
      ? navigation.currentEntry.key
      : window.history.state?.position * 2 +
        Number(window.location.hash === '#main-content')
  const entries = new Map()
  let current = entryKey()
  let traversing = false

  function onSkip(event) {
    // A fresh native jump reuses the discarded Forward slot in fallback mode.
    if (
      navigation ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      window.location.hash === '#main-content'
    )
      return
    for (const key of entries.keys()) if (key > current) entries.delete(key)
  }

  const reading = { capture: null, current: null, onSkip }
  router.beforeEach(() => {
    // On back/forward the browser has already moved before guards run.
    traversing = entryKey() !== current
  })
  router.afterEach((to, from, failure) => {
    if (failure) return
    const next = entryKey()
    if (reading.capture) entries.set(current, reading.capture(to))
    if (!traversing) {
      // A push after Back replaces the forward branch.
      const live = navigation?.entries().map((entry) => entry.key)
      for (const key of entries.keys()) {
        if (live ? !live.includes(key) : key >= next) entries.delete(key)
      }
    }
    reading.current = entries.get(next)
    current = next
  })
  return reading
}
