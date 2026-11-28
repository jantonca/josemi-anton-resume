// The About sheet's motion. On desktop the sheet pins and the scroll carries
// its panels sideways, like a drawing roll being unrolled, and each panel
// renders as it comes in. Elsewhere the panels stack and play as each comes up
// the page. Text renders from wireframe, figures are plotted left to right,
// the portrait develops as a cyanotype, and the stack is typed into its parts
// list.
import { gsap, ScrollTrigger } from '@/lib/motion/scroll'
import { PINNED_QUERY } from './motion-queries'
import { createExposure } from './print-exposure'
import { playOnPass, whenMotion, wireframe } from './sheet-motion'

/** Where a panel renders as it comes in, as a share of the viewport's width. */
const RENDER_AT = 0.82

whenMotion(() => {
  const about = document.querySelector<HTMLElement>('[data-about]')
  const track = about?.querySelector<HTMLElement>('[data-about-track]')
  const sheet = about?.closest<HTMLElement>('.sheet')
  if (!about || !track || !sheet) return

  const all = <T extends Element>(selector: string) => [...about.querySelectorAll<T>(selector)]
  const renders = all<HTMLElement>('[data-wire]').map((block) => ({ block, play: wireframe(block) }))
  const plots = all<HTMLElement>('[data-plot]').map((group) => ({ group, play: plot(group) }))
  const parts = about.querySelector<HTMLElement>('[data-parts]')
  const typing = parts ? typeParts(parts) : null
  const print = developPrint(about)
  // The first panel is in view before the sheet pins, so it plays on the way in.
  const inFirstPanel = (el: Element) => !!el.closest('.about-panel--now')

  const mm = gsap.matchMedia()

  mm.add(PINNED_QUERY, () => {
    const distance = () => Math.max(0, track.scrollWidth - about.clientWidth)
    const roll = gsap.to(track, {
      x: () => -distance(),
      ease: 'none',
      scrollTrigger: {
        trigger: sheet,
        start: 'top top',
        end: () => `+=${distance()}`,
        pin: true,
        scrub: true,
        invalidateOnRefresh: true,
      },
    })

    const along = { containerAnimation: roll, start: `left ${RENDER_AT * 100}%` }
    renders.forEach(({ block, play }) => playOnPass(block, play, inFirstPanel(block) ? {} : along))
    plots.forEach(({ group, play }) => playOnPass(group, play, along))
    if (parts && typing) playOnPass(parts, typing, along)
  })

  mm.add(`not all and ${PINNED_QUERY}`, () => {
    renders.forEach(({ block, play }) => playOnPass(block, play))
    plots.forEach(({ group, play }) => playOnPass(group, play))
    if (parts && typing) playOnPass(parts, typing)
  })

  // The portrait is in the first panel, so in both layouts it develops on the
  // way up the page, done by the time the sheet pins.
  print?.trigger({ start: 'top 95%', end: 'top 20%' })
})

/**
 * Develops the portrait as the scroll carries it through the given range, and
 * keeps its caption's readout current.
 */
function developPrint(about: HTMLElement) {
  const figure = about.querySelector<HTMLElement>('[data-print]')
  const surface = figure?.querySelector<HTMLElement>('[data-print-surface]')
  const tag = figure?.querySelector<HTMLElement>('[data-print-tag]')
  if (!figure || !surface || !tag) return null

  const exposure = createExposure(figure, surface, (exposed) => {
    tag.textContent = exposed >= 1 ? 'developed' : `exposure ${Math.floor(exposed * 100)}%`
  })
  return {
    trigger(vars: ScrollTrigger.Vars) {
      ScrollTrigger.create({
        trigger: figure,
        ...vars,
        onUpdate: (self) => exposure.setScroll(self.progress),
        onRefresh: (self) => exposure.setScroll(self.progress),
      })
    },
  }
}

/** Reveals a group's items, or the group itself, left to right like plotted lines. */
function plot(group: HTMLElement): gsap.core.Timeline {
  const items = [...group.querySelectorAll('[data-plot-item]')]
  const targets = items.length ? items : [group]
  gsap.set(targets, { clipPath: 'inset(-10% 100% -10% -2%)' })
  return gsap
    .timeline({ paused: true })
    .to(targets, { clipPath: 'inset(-10% -2% -10% -2%)', duration: 0.9, stagger: 0.1, ease: 'power3.inOut' })
}

/** Each part's rule is drawn, then its number and name are typed in. */
function typeParts(list: HTMLElement): gsap.core.Timeline {
  const typing = gsap.timeline({ paused: true })

  list.querySelectorAll<HTMLElement>('.about-parts__item').forEach((item, index) => {
    const number = item.querySelector('.about-parts__no')
    const name = item.querySelector('.about-parts__name')
    const letters = name?.textContent?.length ?? 1
    const at = index * 0.07

    gsap.set(item, { '--rule': 0 })
    gsap.set(number, { opacity: 0 })
    gsap.set(name, { clipPath: 'inset(0 100% 0 0)' })
    typing
      .to(item, { '--rule': 1, duration: 0.7, ease: 'expo.out' }, at)
      .to(number, { opacity: 1, duration: 0.15 }, at + 0.1)
      .to(name, { clipPath: 'inset(0 0% 0 0)', duration: 0.2 + letters * 0.02, ease: `steps(${letters})` }, at + 0.15)
  })
  return typing
}
