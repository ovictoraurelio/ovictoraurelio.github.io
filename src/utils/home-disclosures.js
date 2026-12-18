import { nextTick } from 'vue'

const biography = '.about-details > summary'
const repertoire = '.tools-details > summary'
const adjacentBio = ['.hero-socials a:last-child', '.current-role h3 a']
const calendar = '.closing-section a[href="/calendar"]'
const destinations = [biography, repertoire, ...adjacentBio, calendar]

// A translation can reflow the paragraphs above the one being read.
const readingParagraph = (summary) => {
  if (summary.getBoundingClientRect().bottom > 0) return -1
  const margin = parseFloat(
    getComputedStyle(summary.closest('#about')).scrollMarginTop
  )
  return Array.from(
    summary.parentElement.querySelectorAll('.long-bio p')
  ).findIndex((p) => p.getBoundingClientRect().bottom > margin)
}

const hasKeyboardFocus = (element) => {
  try {
    return element.matches(':focus-visible')
  } catch (error) {
    // Older engines cannot distinguish keyboard focus from a tap.
    if (error.name === 'SyntaxError') return false
    throw error
  }
}

// ViteSSG replaces the prerendered DOM. Read native state at the last possible
// moment, including a Tab that already moved beyond the disclosure.
export function captureHomeDisclosures() {
  const about = document.querySelector(biography)
  const tools = document.querySelector(repertoire)
  if (!about || !tools) return
  const bioOpen = about.parentElement.open
  const toolsOpen = tools.parentElement.open
  const active = document.activeElement
  const selector = destinations.find((candidate) => active?.matches(candidate))
  const ownsPosition =
    active === about ||
    active === tools ||
    (bioOpen && adjacentBio.includes(selector)) ||
    (toolsOpen && selector === calendar)
  if (!bioOpen && !toolsOpen && !ownsPosition) return
  const keyboard = ownsPosition && hasKeyboardFocus(active)
  const index = active === about && bioOpen ? readingParagraph(about) : -1
  const line = (element) =>
    index < 0
      ? element
      : element.parentElement.querySelectorAll('.long-bio p')[index] || element
  const top = ownsPosition && line(active).getBoundingClientRect().top
  let href = window.location.href
  const acceptSearchNormalization = (before, after) => {
    if (before === href && window.location.href === after) href = after
  }

  const restore = () => {
    const nextAbout = document.querySelector(biography)
    const nextTools = document.querySelector(repertoire)
    if (!nextAbout || !nextTools) return
    nextAbout.parentElement.open = bioOpen
    nextTools.parentElement.open = toolsOpen
    if (
      !ownsPosition ||
      active.isConnected ||
      document.activeElement !== document.body ||
      !document.hasFocus() ||
      window.location.href !== href
    )
      return
    const target = document.querySelector(selector)
    if (!target) return

    // Header height, language and project expansion can all change the
    // document offset. Keep the reading line, including a scroll past it.
    const controller = new AbortController()
    const { signal } = controller
    const dispose = () => controller.abort()
    let version = 0
    const interrupt = (event) => {
      if (
        event.type === 'keydown' &&
        ['Shift', 'Control', 'Alt', 'Meta'].includes(event.key) &&
        event.getModifierState(event.key)
      )
        return
      version++
    }
    for (const event of [
      'keydown',
      'pointerdown',
      'click',
      'wheel',
      'touchmove',
      'focusin',
      'blur',
      'hashchange',
      'popstate'
    ]) {
      window.addEventListener(event, interrupt, {
        capture: true,
        passive: true,
        signal
      })
    }
    window.addEventListener('pagehide', dispose, { once: true, signal })

    const align = (element, line) =>
      window.scrollBy({
        top: element.getBoundingClientRect().top - line,
        behavior: 'instant'
      })

    // A traversal can reset scroll just after pageshow. Protect only the
    // current destination in view, never an earlier focus or scroll position.
    const guardTraversal = () => {
      const owner = document.activeElement
      const reading = !version && !keyboard && owner === document.body
      const anchor = reading ? target : owner
      const chosenHash = anchor?.id && '#' + anchor.id === window.location.hash
      if (
        !target.isConnected ||
        !anchor ||
        (!reading && !chosenHash && !anchor.matches(destinations.join(', ')))
      )
        return
      const rect = anchor.getBoundingClientRect()
      if (rect.bottom <= 0 || rect.top >= window.innerHeight || !window.scrollY)
        return
      const choice = version
      requestAnimationFrame(() => {
        if (
          !signal.aborted &&
          target.isConnected &&
          choice === version &&
          !window.scrollY &&
          document.hasFocus() &&
          document.activeElement === owner &&
          anchor.isConnected
        ) {
          align(anchor, rect.top)
        }
      })
    }
    window.addEventListener(
      'pageshow',
      () => {
        guardTraversal()
        requestAnimationFrame(dispose)
      },
      { once: true, signal }
    )

    nextTick(() =>
      requestAnimationFrame(() => {
        if (
          signal.aborted ||
          version ||
          !target.isConnected ||
          !document.hasFocus() ||
          window.location.href !== href ||
          document.activeElement !== document.body
        )
          return
        if (keyboard) target.focus({ preventScroll: true })
        if (document.activeElement === (keyboard ? target : document.body))
          align(line(target), top)
      })
    )
  }
  return { ownsPosition, restore, acceptSearchNormalization }
}
