// The blocks plate in motion: the exploded blocks settle into their slots,
// nearest first, each ticked off the parts list as it lands; the built page
// then lights up the forty sites it went to, and comes apart again.
import { gsap } from '@/lib/motion/scroll'
import { all, count, light, one, type Choreographer } from './plate-motion'

/** Seconds between one block landing and the next, and one site lighting and the next. */
const LANDING = 0.32
const SITE = 0.035

export const blocks: Choreographer = (art) => {
  const parts = all<SVGGElement>(art, '[data-block]').map((block) => ({
    block,
    drop: Number(block.dataset.block),
    drops: one(block, '[data-drops]'),
    row: one(art, `[data-part-row="${block.dataset.part}"]`),
  }))
  const rows = parts.map(({ row }) => row)
  const sites = all(art, '[data-site]')
  const counter = one<SVGTextElement>(art, '[data-site-count]')
  const total = counter.textContent ?? ''

  return {
    pose() {
      gsap.set(
        parts.map(({ block }) => block),
        { y: 0 }
      )
      gsap.set(
        parts.map(({ drops }) => drops),
        { opacity: 1 }
      )
      light([...rows, ...sites], false)
      counter.textContent = total
    },
    timeline() {
      const tl = gsap.timeline({ paused: true, repeat: -1, repeatDelay: 1.2 })
      // Drawn back to front, so the nearest block, the last, lands first.
      ;[...parts].reverse().forEach(({ block, drop, drops, row }, k) => {
        const at = 0.4 + k * LANDING
        tl.to(block, { y: drop, duration: 0.5, ease: 'power3.in' }, at)
          .to(drops, { opacity: 0, duration: 0.3 }, at)
          .call(() => light(row, true), [], at + 0.5)
      })
      tl.addLabel('built', '+=0.3')
      sites.forEach((site, k) => tl.call(() => light(site, true), [], `built+=${k * SITE}`))
      tl.add(count(counter, sites.length, (n) => `${n} sites`, { duration: sites.length * SITE, ease: 'none' }), 'built')
      tl.call(() => {
        counter.textContent = total
      })
      tl.addLabel('apart', '+=1.6')
      tl.call(() => light([...rows, ...sites], false), [], 'apart')
      parts.forEach(({ block, drops }, k) => {
        tl.to(block, { y: 0, duration: 0.7, ease: 'power2.out' }, `apart+=${k * 0.08}`).to(
          drops,
          { opacity: 1, duration: 0.4 },
          `apart+=${0.3 + k * 0.08}`
        )
      })
      return tl
    },
  }
}
