// When the sheets below the hero start their motion. This module loads with
// the page; each sheet's own motion code loads after the hero is on screen,
// so it does not hold up the first paint.
import { gsap, ScrollTrigger } from '@/lib/motion/scroll'
import { PINNED_QUERY, REDUCED_MOTION_QUERY } from './motion-queries'

const root = document.documentElement

function enableSheetMotion() {
  root.classList.add('bp-motion')
  // Apply the sheet layout before individual sections measure their pins.
  gsap.matchMedia().add(PINNED_QUERY, () => {
    root.classList.add('bp-pinned')
    return () => root.classList.remove('bp-pinned')
  })
  // This runs in the same task that pinned the hero. Measure that pin now, so
  // its spacing is in place before the next paint; a frame later, the first
  // frame would show the next sheet under the hero and then jump it away.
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
}

const INPUT_EVENTS = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const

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
