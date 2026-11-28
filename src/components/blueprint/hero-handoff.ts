// The hand-off from the hero to the rest of the page: the avatar flies into
// the header logo while the sheet scrolls away.
import { gsap } from '@/lib/motion/scroll'
import type { Blaze } from './blaze'

export interface HandOffParts {
  stage: HTMLElement
  avatarCell: HTMLElement
  avatarArt: HTMLElement
  /** The first line of copy on the finished sheet. */
  greeting: HTMLElement
  headerLogo: SVGSVGElement | null
}

const root = document.documentElement

/**
 * The move that puts the finished avatar on the header logo, measured from the
 * art's untransformed box (its cell plus its offset in the cell). `sheetTop` is
 * where the sheet's top will be in the viewport when the avatar lands.
 */
function logoTarget(p: HandOffParts, logo: SVGSVGElement, sheetTop: number) {
  const sheet = p.stage.getBoundingClientRect()
  const cell = p.avatarCell.getBoundingClientRect()
  const mark = logo.getBoundingClientRect()
  return {
    x: mark.left - (cell.left + p.avatarArt.offsetLeft),
    y: mark.top - (sheetTop + cell.top - sheet.top + p.avatarArt.offsetTop),
    scale: mark.width / p.avatarArt.offsetWidth,
  }
}

/**
 * The avatar flies into the header while the sheet scrolls away, starting at
 * the scroll position `start` gives, leaving grainy afterimages. It lands
 * just before the first line of copy reaches the header, which takes its
 * background at that moment, so no copy ever slides under a bare header.
 */
export function buildFlight(p: HandOffParts, blaze: Blaze, start: () => number) {
  const header = document.querySelector<HTMLElement>('[data-site-header]')
  // Where the sheet's top sits when its first line of copy meets the header.
  const landedTop = () =>
    (header?.offsetHeight ?? 0) - (p.greeting.getBoundingClientRect().top - p.stage.getBoundingClientRect().top)

  const flight = gsap.timeline({
    scrollTrigger: {
      start,
      end: () => start() + Math.max(1, -landedTop()),
      scrub: true,
      invalidateOnRefresh: true,
      onLeave: () => root.classList.add('bp-passed'),
      onEnterBack: () => root.classList.remove('bp-passed'),
    },
  })

  const logo = p.headerLogo
  if (!logo) return

  const target = () => logoTarget(p, logo, landedTop())

  gsap.set(p.avatarArt, { transformOrigin: '0% 0%' })
  flight
    .to(p.avatarArt, {
      x: () => target().x,
      y: () => target().y,
      scale: () => target().scale,
      duration: 1,
      ease: 'power1.inOut',
      onUpdate: () => blaze.mark(p.avatarArt.getBoundingClientRect()),
    })
    .set(logo, { autoAlpha: 1 }, 1)
    .set(p.avatarArt, { autoAlpha: 0 }, 1)
}
