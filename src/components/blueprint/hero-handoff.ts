// The hand-off from the hero to the rest of the page: the avatar flies into
// the header logo while the sheet scrolls away, turning from its render back
// into its drawing on the way, then the rest of the hero drifts so the next
// sheet slides over it.
import { gsap } from '@/lib/motion/scroll'
import { fitAvatarLine } from './avatar-line'
import type { Blaze } from './blaze'

export interface HandOffParts {
  stage: HTMLElement
  /** The finished sheet. Measured instead of the stage, because it drifts. */
  finished: HTMLElement
  avatarCell: HTMLElement
  avatarArt: HTMLElement
  /** The finished avatar's drawing, inside avatarArt. */
  avatarSvg: SVGSVGElement
  /** The first line of copy on the finished sheet. */
  greeting: HTMLElement
  headerLogo: HTMLElement | null
}

/** Share of the scroll after the landing that the rest of the hero drifts down. */
const DRIFT = 0.45

const root = document.documentElement

/** Where the sheet's top sits in the viewport when its first line of copy meets the header. */
function landedTop(p: HandOffParts) {
  const header = document.querySelector<HTMLElement>('[data-site-header]')
  return (header?.offsetHeight ?? 0) - (p.greeting.getBoundingClientRect().top - p.finished.getBoundingClientRect().top)
}

/**
 * The move that puts the finished avatar on the header logo, measured from the
 * art's untransformed box (its cell plus its offset in the cell). `sheetTop` is
 * where the sheet's top will be in the viewport when the avatar lands.
 */
function logoTarget(p: HandOffParts, logo: HTMLElement, sheetTop: number) {
  const sheet = p.finished.getBoundingClientRect()
  const cell = p.avatarCell.getBoundingClientRect()
  const mark = logo.getBoundingClientRect()
  return {
    x: mark.left - (cell.left + p.avatarArt.offsetLeft),
    y: mark.top - (sheetTop + cell.top - sheet.top + p.avatarArt.offsetTop),
    scale: mark.width / p.avatarArt.offsetWidth,
  }
}

/** The flight, starting at the scroll position `start` gives, then the drift. */
export function buildHandOff(p: HandOffParts, blaze: Blaze, start: () => number) {
  const landing = buildFlight(p, blaze, start)
  buildDrift(p, landing)
}

/**
 * The avatar flies into the header while the sheet scrolls away, leaving
 * grainy afterimages. On the way its outline is drawn back in and its paint
 * lifts off, so it lands as the header's outlined logo; scrolling back renders
 * it again. It lands just before the first line of copy reaches the header,
 * which takes its background at that moment, so no copy ever slides under a
 * bare header. Returns the scroll position where it lands.
 */
function buildFlight(p: HandOffParts, blaze: Blaze, start: () => number): () => number {
  const flight = gsap.timeline({
    scrollTrigger: {
      start,
      end: () => start() + Math.max(1, -landedTop(p)),
      scrub: true,
      invalidateOnRefresh: true,
      onLeave: () => root.classList.add('bp-passed'),
      onEnterBack: () => root.classList.remove('bp-passed'),
    },
  })

  const landing = () => flight.scrollTrigger?.end ?? start()
  const logo = p.headerLogo
  if (!logo) return landing

  const target = () => logoTarget(p, logo, landedTop(p))

  gsap.set(p.avatarArt, { transformOrigin: '0% 0%' })
  flight
    .to(p.avatarArt, {
      x: () => target().x,
      y: () => target().y,
      scale: () => target().scale,
      duration: 1,
      ease: 'power1.inOut',
      onUpdate: () => {
        const box = p.avatarArt.getBoundingClientRect()
        blaze.mark(box)
        fitAvatarLine(p.avatarArt, p.avatarSvg, box.width)
      },
    })
    .to(p.avatarArt, { '--av-line': 1, duration: 0.45, ease: 'power1.inOut' }, 0.05)
    .to(p.avatarArt, { '--av-fill': 0, duration: 0.5, ease: 'power1.inOut' }, 0.3)
    .set(logo, { autoAlpha: 1 }, 1)
    .set(p.avatarArt, { autoAlpha: 0 }, 1)
  return landing
}

/**
 * From the landing until the hero has scrolled away, its layers drift down
 * inside the section by DRIFT of the scroll. The section clips them, and the
 * next sheet scrolls at full speed, so it slides over the hero like a sheet
 * laid on top.
 */
function buildDrift(p: HandOffParts, landing: () => number) {
  // Scroll from the landing until the section's bottom leaves the viewport.
  const remaining = () => Math.max(1, landedTop(p) + p.stage.offsetHeight)

  gsap.set(p.stage, { '--bp-drift': '0px' })
  gsap.to(p.stage, {
    '--bp-drift': () => `${Math.round(DRIFT * remaining())}px`,
    ease: 'none',
    scrollTrigger: {
      start: landing,
      end: () => landing() + remaining(),
      scrub: true,
      invalidateOnRefresh: true,
    },
  })
}
