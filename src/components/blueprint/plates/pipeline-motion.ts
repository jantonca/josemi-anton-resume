// The pipeline plate in motion: an image goes in, sharp turns, the widths and
// formats it cuts light in turn, it's uploaded to R2, and the Worker serves
// the page one variant, a different one each time round.
import { gsap } from '@/lib/motion/scroll'
import { all, light, one, ride, type Choreographer } from './plate-motion'

/** What the Worker serves, round by round: format and width by what the browser accepts. */
const SERVED = ['avif · 800w', 'webp · 1200w', 'avif · 400w', 'webp · 800w']

export const pipeline: Choreographer = (art) => {
  const packet = one<SVGCircleElement>(art, '[data-packet]')
  const gear = one(art, '[data-gear]')
  const flows = all<SVGPathElement>(art, '[data-flow]')
  const widths = all(art, '[data-width]').reverse()
  const rows = all(art, '[data-format-row]')
  const bucket = one(art, '[data-bucket]')
  const worker = one(art, '[data-worker]')
  const says = one<SVGTextElement>(art, '[data-worker-says]')
  const source = one(art, '[data-source]')
  const landed = one(art, '[data-landed]')
  const lit = [source, ...widths, ...rows, bucket, worker, landed]
  const initial = says.textContent ?? ''

  return {
    pose() {
      gear.removeAttribute('transform')
      gsap.set(packet, { opacity: 0 })
      light(lit, false)
      says.textContent = initial
    },
    timeline() {
      const turn = { a: 0 }
      let round = 0
      const tl = gsap.timeline({ paused: true, repeat: -1, repeatDelay: 1 })
      tl.call(() => light(source, true))
        .set(packet, { opacity: 1 }, 0.2)
        .add(ride(packet, flows[0], { duration: 0.45 }), 0.2)
        .call(() => light(source, false))
        .set(packet, { opacity: 0 })
        .to(turn, {
          a: '+=120',
          duration: 0.8,
          ease: 'power2.inOut',
          onUpdate: () => gear.setAttribute('transform', `rotate(${turn.a.toFixed(1)})`),
        })
        .set(packet, { opacity: 1 })
        .add(ride(packet, flows[1], { duration: 0.4 }))
        .set(packet, { opacity: 0 })
        .addLabel('cut')
      widths.forEach((width, k) => {
        tl.call(() => light(width, true), [], `cut+=${k * 0.22}`)
      })
      rows.forEach((row, k) => {
        tl.call(() => light(row, true), [], `cut+=${0.7 + k * 0.25}`)
      })
      tl.call(() => light([...widths, ...rows], false), [], 'cut+=1.5')
        .set(packet, { opacity: 1 }, 'cut+=1.5')
        .add(ride(packet, flows[2], { duration: 0.35 }), 'cut+=1.5')
        .call(() => light(bucket, true))
        .add(ride(packet, flows[3], { duration: 0.45 }), '+=0.25')
        .call(() => {
          light(bucket, false)
          light(worker, true)
          says.textContent = SERVED[round % SERVED.length]
          round += 1
        })
        .add(ride(packet, flows[4], { duration: 0.55 }), '+=0.35')
        .call(() => {
          light(worker, false)
          light(landed, true)
        })
        .to(packet, { opacity: 0, duration: 0.2 })
        .call(() => light(landed, false), [], '+=0.9')
      return tl
    },
  }
}
