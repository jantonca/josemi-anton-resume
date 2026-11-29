// The Linda Jaivin plate in motion: a page turns over the spine, seen from
// above, so it narrows to an edge and widens out over the left page, and the
// folios count on; now and then a book comes off the shelf and goes back.
import { gsap } from '@/lib/motion/scroll'
import { one, type Choreographer } from './plate-motion'

/** The folios the book lies open at to start with. */
const FIRST_FOLIO = 12
/** Seconds a page takes to turn, and between one turn and the next. */
const TURN_TIME = 1.5
const TURN_EVERY = 3.4

export const jaivin: Choreographer = (art) => {
  const turning = one<SVGGElement>(art, '[data-turning]')
  const spine = Number(turning.dataset.turning)
  const left = one<SVGTextElement>(art, '[data-folio="left"]')
  const right = one<SVGTextElement>(art, '[data-folio="right"]')
  const picked = one(art, '[data-book="picked"]')

  /** From above, a page turned by `degrees` shows its width foreshortened about the spine. */
  const turnTo = (degrees: number) => {
    const across = Math.cos((degrees * Math.PI) / 180)
    turning.setAttribute('transform', `matrix(${across.toFixed(4)} 0 0 1 ${(spine * (1 - across)).toFixed(2)} 0)`)
  }
  const folios = (page: number) => {
    left.textContent = String(page)
    right.textContent = String(page + 1)
  }

  return {
    pose() {
      gsap.set(turning, { opacity: 0 })
      turning.removeAttribute('transform')
      folios(FIRST_FOLIO)
      gsap.set(picked, { y: 0 })
    },
    timeline() {
      const tl = gsap.timeline({ paused: true })
      const angle = { degrees: 0 }
      let page = FIRST_FOLIO
      const turn = gsap
        .timeline({ repeat: -1 })
        .set(turning, { opacity: 1 }, 0.6)
        .fromTo(
          angle,
          { degrees: 0 },
          { degrees: 180, duration: TURN_TIME, ease: 'power2.inOut', onUpdate: () => turnTo(angle.degrees) },
          0.6
        )
        // The next spread shows as the page passes upright.
        .call(
          () => {
            page += 2
            folios(page)
          },
          [],
          0.6 + TURN_TIME / 2
        )
        .set(turning, { opacity: 0 }, 0.6 + TURN_TIME)
        .call(() => turnTo(0), [], 0.6 + TURN_TIME)
        .set({}, {}, TURN_EVERY)

      const browse = gsap
        .timeline({ repeat: -1, repeatDelay: 3.2, delay: 1.8 })
        .to(picked, { y: -16, duration: 0.7, ease: 'power2.out' })
        .to(picked, { y: 0, duration: 0.6, ease: 'power2.in' }, '+=1.4')

      return tl.add(turn, 0).add(browse, 0)
    },
  }
}
