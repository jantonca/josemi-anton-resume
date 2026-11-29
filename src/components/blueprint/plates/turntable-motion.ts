// The configurators plate in motion: the platter turns the car past the
// fixed camera, the frame count ticking every 10°, the paint changing each
// quarter turn; after each full turn the other model takes the platter.
import { gsap } from '@/lib/motion/scroll'
import { all, light, one, type Choreographer } from './plate-motion'

/** Seconds for one full turn of the platter. */
const TURN_TIME = 10
const FRAMES = 36
/** How strongly each paint tone shows on the body. */
const COAT = 0.5
/** Seconds the models take to swap over. */
const SWAP_TIME = 0.6

export const turntable: Choreographer = (art) => {
  const platter = one<SVGGElement>(art, '[data-platter]')
  const centre = platter.dataset.platter ?? '0 0'
  const nx = one(art, '[data-model="nx"]')
  const hilux = one(art, '[data-model="hilux"]')
  const coats = all(art, '[data-coat]')
  const rings = all(art, '[data-paint]')
  const frame = one<SVGTextElement>(art, '[data-frame]')
  const choices = (model: string) => all(art, `[data-choice="${model}"], [data-choice-label="${model}"]`)
  const choose = (model: 'nx' | 'hilux') => {
    light(choices('nx'), model === 'nx')
    light(choices('hilux'), model === 'hilux')
  }

  const show = (degrees: number) => {
    gsap.set(platter, { rotation: degrees, svgOrigin: centre })
    const no = (Math.floor((degrees % 360) / (360 / FRAMES)) % FRAMES) + 1
    frame.textContent = `frame ${String(no).padStart(2, '0')} / ${FRAMES}`
  }

  return {
    pose() {
      show(0)
      gsap.set(nx, { opacity: 1 })
      gsap.set(hilux, { opacity: 0 })
      gsap.set(coats, { fillOpacity: 0 })
      gsap.set(rings, { opacity: 0 })
      choose('nx')
    },
    timeline() {
      const tl = gsap.timeline({ paused: true })
      const turn = { degrees: 0 }
      // Two turns, one per model, then round again.
      const cycle = gsap
        .timeline({ repeat: -1 })
        .to(turn, { degrees: 720, duration: 2 * TURN_TIME, ease: 'none', onUpdate: () => show(turn.degrees) }, 0)

      const swap = (to: 'nx' | 'hilux', at: number) => {
        const [incoming, outgoing] = to === 'nx' ? [nx, hilux] : [hilux, nx]
        cycle
          .to(incoming, { opacity: 1, duration: SWAP_TIME, ease: 'power2.inOut' }, at - SWAP_TIME)
          .to(outgoing, { opacity: 0, duration: SWAP_TIME, ease: 'power2.inOut' }, at - SWAP_TIME)
          .call(() => choose(to), [], at - SWAP_TIME / 2)
      }
      swap('hilux', TURN_TIME)
      swap('nx', 2 * TURN_TIME)

      // A new paint each quarter turn.
      const tones = rings.map((ring) => Number(ring.dataset.paint))
      for (let quarter = 0; quarter < 8; quarter += 1) {
        const k = quarter % tones.length
        const at = 0.4 + (quarter * TURN_TIME) / 4
        cycle
          .set(rings, { opacity: (index: number) => (index === k ? 1 : 0) }, at)
          .to(coats, { fillOpacity: tones[k] * COAT, duration: 0.6, ease: 'power2.inOut' }, at)
      }

      return tl.add(cycle, 0)
    },
  }
}
