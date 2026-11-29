// The migration plate in motion: every site starts waiting on the old rack.
// One by one each goes through the clamp to VIP, its line inked behind it
// and the count going up, and once all seven are across they carry traffic.
import { gsap } from '@/lib/motion/scroll'
import { all, light, one, ride, type Choreographer } from './plate-motion'

/** Seconds between one site setting off and the next. */
const STAGGER = 0.42
const CROSSING = 0.9
/** Seconds a request takes from end to end once the sites are live. */
const TRAFFIC = 1.9

export const migration: Choreographer = (art) => {
  const packets = all<SVGCircleElement>(art, '[data-packet]')
  const sites = all<SVGGElement>(art, '[data-site]').map((site, index) => ({
    trace: one<SVGPathElement>(site, '[data-trace]'),
    head: one(site, '[data-head]'),
    name: one(site, '[data-site-name]'),
    packet: packets[index],
  }))
  const clamp = one(art, '[data-clamp]')
  const counter = one<SVGTextElement>(art, '[data-counter]')
  const total = sites.length

  return {
    pose() {
      sites.forEach(({ trace, head, name }) => {
        trace.classList.add('is-waiting')
        name.classList.add('is-waiting')
        light([trace, name], false)
        gsap.set(head, { opacity: 0 })
      })
      gsap.set(packets, { opacity: 0, attr: { r: 4 } })
      light(clamp, false)
      counter.textContent = `migrate · 0/${total}`
    },
    timeline() {
      const tl = gsap.timeline({ paused: true })
      sites.forEach(({ trace, head, name, packet }, index) => {
        const at = 0.3 + index * STAGGER
        const across = at + CROSSING
        tl.set(packet, { opacity: 1 }, at)
          .add(ride(packet, trace, { duration: CROSSING }), at)
          .call(() => light(clamp, true), [], at + CROSSING / 2)
          .call(
            () => {
              trace.classList.remove('is-waiting')
              name.classList.remove('is-waiting')
              light([trace, name], true)
              counter.textContent = `migrate · ${index + 1}/${total}`
            },
            [],
            across
          )
          .set(head, { opacity: 1 }, across)
          .set(packet, { opacity: 0 }, across)
          .call(() => light([trace, name], false), [], across + 0.6)
      })
      tl.call(() => {
        light(clamp, false)
        counter.textContent = `live · ${total} sites`
      })

      const traffic = gsap.timeline({ repeat: -1 })
      sites.forEach(({ trace, packet }, index) => {
        const at = index * (TRAFFIC / total)
        traffic
          .set(packet, { opacity: 0.85, attr: { r: 3 } }, at)
          .add(ride(packet, trace, { duration: TRAFFIC, ease: 'none' }), at)
          .set(packet, { opacity: 0 }, at + TRAFFIC)
      })
      tl.add(traffic, '+=0.3')
      return tl
    },
  }
}
