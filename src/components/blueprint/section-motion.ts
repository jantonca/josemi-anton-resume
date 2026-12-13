// When the sheets below the hero start their motion. This module loads with
// the page; each sheet's own motion code loads after the hero is on screen,
// so it does not hold up the first paint.
import { gsap, ScrollTrigger, startSmoothScroll } from '@/lib/motion/scroll'
import { PINNED_QUERY, REDUCED_MOTION_QUERY } from './motion-queries'

const root = document.documentElement

function enableSheetMotion() {
  root.classList.add('bp-motion')
  // Apply the sheet layout before individual sections measure their pins.
  gsap.matchMedia().add(PINNED_QUERY, () => {
    root.classList.add('bp-pinned')
    return () => root.classList.remove('bp-pinned')
  })
  // If the hero pinned before this ran, its pin was measured without the
  // sheet layout. Measure it again now, so its spacing is in place before the
  // next paint; a frame later, the first frame would show the next sheet
  // under the hero and then jump it away.
  ScrollTrigger.refresh()
}

const motionReady = window.matchMedia(REDUCED_MOTION_QUERY).matches
  ? null
  : document.fonts.ready.then(enableSheetMotion)

/** Runs `start` once fonts are in, unless the page is shown without motion. */
export function whenMotion(start: () => void) {
  motionReady?.then(start)
}

type Load = () => Promise<unknown>

const queue: Load[] = []
let draining: Promise<void> | undefined

/**
 * Loads a sheet's motion code once the hero is on screen, or straight away on
 * the visitor's first scroll, tap or key. Sheets load one at a time in the
 * order they registered, which is page order, because ScrollTrigger measures
 * each pinned sheet against the pins above it.
 */
export function afterHero(load: Load) {
  queue.push(load)
  draining ??= heroShown().then(drain)
}

async function drain() {
  for (const load of queue) {
    // One sheet failing to load must not keep the sheets after it still.
    await load().catch(reportError)
  }
  ScrollTrigger.refresh()
  landOnLinkedSheet()
}

/**
 * Where a sheet starts. A pinned sheet starts where its pin does: once passed,
 * the sheet itself sits at the far end of its spacer. Any other starts at its
 * top, less its scroll margin.
 */
export function startOf(section: HTMLElement): number {
  const pin = ScrollTrigger.getAll().find((trigger) => trigger.pin === section)
  if (pin) return pin.start
  const margin = parseFloat(getComputedStyle(section).scrollMarginTop) || 0
  return section.getBoundingClientRect().top + window.scrollY - margin
}

const INPUT_EVENTS = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const

let visitorMoved = false
for (const type of INPUT_EVENTS) addEventListener(type, () => (visitorMoved = true), { once: true, passive: true })

/**
 * A visit to a link such as /#about lands on that sheet. The browser jumps to
 * it on load, before the pins above it reshape the page, so it lands again
 * once they all exist; not on a reload or a step back, where the browser
 * restores its own place, nor once the visitor has moved.
 */
function landOnLinkedSheet() {
  const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  if (visitorMoved || visit?.type !== 'navigate' || location.hash.length < 2) return
  const section = document.getElementById(decodeURIComponent(location.hash.slice(1)))
  if (!section?.matches('[data-sheet]')) return
  const top = startOf(section)
  const lenis = motionReady ? startSmoothScroll() : undefined
  if (lenis) {
    // Lenis clamps to the page height it last measured, before the pins grew it.
    lenis.resize()
    lenis.scrollTo(top, { immediate: true })
  } else window.scrollTo({ top, behavior: 'instant' })
}

/** Resolves two frames after the hero appears, or when there is no intro to wait for. */
function heroShown() {
  return new Promise<void>((resolve) => {
    let settled = false
    const done = () => {
      if (settled) return
      settled = true
      observer.disconnect()
      for (const type of INPUT_EVENTS) removeEventListener(type, done)
      resolve()
    }
    const check = () => {
      const shown = root.classList.contains('bp-ready') || !root.classList.contains('bp-hero-motion')
      // The second frame is the first one after the hero's own paint.
      if (shown) requestAnimationFrame(() => requestAnimationFrame(done))
    }
    const observer = new MutationObserver(check)
    observer.observe(root, { attributes: true, attributeFilter: ['class'] })
    for (const type of INPUT_EVENTS) addEventListener(type, done, { passive: true })
    check()
  })
}
