// The About sheet's motion. On desktop the sheet pins and the scroll carries
// its panels sideways under a fixed scan head, like a drawing fed through a
// scanner: each block renders, left to right, as it passes the head, and the
// gear train turns with the roll. Elsewhere the panels stack and each block
// wipes in as it comes up the page. The portrait develops as a cyanotype.
import { gsap, ScrollTrigger } from '@/lib/motion/scroll'
import { createScan } from './about-scan'
import { PINNED_QUERY } from './motion-queries'
import { createExposure } from './print-exposure'
import { whenMotion } from './section-motion'
import { playOnPass, wipe } from './sheet-motion'
import { split } from './split'

/** How far the driver gear turns over the whole roll, in degrees. */
const ROLL_TURN = 540
/** How far it turns while the stacked drawing crosses the viewport. */
const STACK_TURN = 240

linkParts()

whenMotion(() => {
  const about = document.querySelector<HTMLElement>('[data-about]')
  const track = about?.querySelector<HTMLElement>('[data-about-track]')
  const sheet = about?.closest<HTMLElement>('.sheet')
  const lead = about?.querySelector<HTMLElement>('.about-panel--now')
  const head = about?.querySelector<HTMLElement>('[data-scan]')
  const tag = head?.querySelector<HTMLElement>('[data-scan-tag]')
  if (!about || !track || !sheet || !lead || !head || !tag) return

  const blocks = [...about.querySelectorAll<HTMLElement>('[data-wire], [data-gears]')].map(split)
  // The first panel is in view before the sheet pins, so it renders on the way in.
  const first = blocks.filter(({ block }) => lead.contains(block))
  const rolled = blocks.filter(({ block }) => !lead.contains(block))
  const turn = gearTurner(about)
  const print = developPrint(about)

  first.forEach((block) => playOnPass(block.block, wipe(block)))

  const mm = gsap.matchMedia()

  mm.add(PINNED_QUERY, () => {
    const scan = createScan({ about, head, tag, lead }, rolled)
    const trackX = () => Number(gsap.getProperty(track, 'x')) || 0
    const distance = () => {
      const last = rolled.at(-1)?.block
      const remaining = last ? last.getBoundingClientRect().right - head.getBoundingClientRect().left - trackX() : 0
      return Math.max(0, track.scrollWidth - about.clientWidth, Math.ceil(remaining))
    }
    let travel = distance()
    const render = () => {
      const x = trackX()
      scan.update(x)
      turn(travel ? (-x / travel) * ROLL_TURN : 0)
    }
    gsap.to(track, {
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
      onUpdate: render,
    })

    const remeasure = () => {
      travel = distance()
      scan.measure(trackX())
      render()
    }
    remeasure()
    ScrollTrigger.addEventListener('refresh', remeasure)
    return () => ScrollTrigger.removeEventListener('refresh', remeasure)
  })

  mm.add(`not all and ${PINNED_QUERY}`, () => {
    rolled.forEach((block) => playOnPass(block.block, wipe(block)))
    const gears = about.querySelector('[data-gears]')
    if (gears) {
      ScrollTrigger.create({
        trigger: gears,
        start: 'top bottom',
        end: 'bottom top',
        onUpdate: (self) => turn(self.progress * STACK_TURN),
      })
    }
  })

  // The portrait is in the first panel, so in both layouts it develops on the
  // way up the page, done by the time the sheet pins.
  print?.trigger({ start: 'top 95%', end: 'top 20%' })
})

/** Turns every gear by its ratio for the driver at `degrees`. */
function gearTurner(root: HTMLElement) {
  const gears = [...root.querySelectorAll<SVGGElement>('[data-gear]')].map((el) => ({
    el,
    x: Number(el.dataset.x),
    y: Number(el.dataset.y),
    phase: Number(el.dataset.phase),
    ratio: Number(el.dataset.ratio),
  }))
  return (degrees: number) => {
    gears.forEach(({ el, x, y, phase, ratio }) => {
      el.setAttribute('transform', `translate(${x} ${y}) rotate(${(phase + ratio * degrees).toFixed(2)})`)
    })
  }
}

/** Pointing at a part in the list or the drawing lights it in both. */
function linkParts() {
  const about = document.querySelector<HTMLElement>('[data-about]')
  if (!about) return
  const light = (part: string | undefined, on: boolean) => {
    if (part === undefined) return
    about.querySelectorAll(`[data-part="${part}"]`).forEach((el) => el.classList.toggle('is-lit', on))
  }
  about.querySelectorAll<HTMLElement | SVGElement>('[data-part]').forEach((el) => {
    el.addEventListener('pointerenter', () => light(el.dataset.part, true))
    el.addEventListener('pointerleave', () => light(el.dataset.part, false))
  })
}

/**
 * Develops the portrait as the scroll carries it through the given range, and
 * keeps its caption's readout current.
 */
function developPrint(about: HTMLElement) {
  const figure = about.querySelector<HTMLElement>('[data-print]')
  const surface = figure?.querySelector<HTMLElement>('[data-print-surface]')
  const printTag = figure?.querySelector<HTMLElement>('[data-print-tag]')
  if (!figure || !surface || !printTag) return null

  const exposure = createExposure(figure, surface, (exposed) => {
    printTag.textContent = exposed >= 1 ? 'developed' : `exposure ${Math.floor(exposed * 100)}%`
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
