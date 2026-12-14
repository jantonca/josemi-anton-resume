// The layout plate in motion: each redline measures itself, its value
// counting up as it goes, then a cursor tries the page, the call to action
// first, its position read off both rulers in design pixels.
import { gsap } from '@/lib/motion/scroll'
import { dimension, r1, type Pt } from './plate-marks'
import { all, light, one, type Choreographer } from './plate-motion'

const numbers = (value: string | undefined) => (value ?? '').split(' ').map(Number)

export const layout: Choreographer = (art) => {
  const redlines = all<SVGGElement>(art, '[data-redline]').map((group) => {
    const [x1, y1, x2, y2, tick, dx, dy] = numbers(group.dataset.redline)
    const value = one<SVGTextElement>(group, 'text')
    return {
      line: one<SVGPathElement>(group, 'path'),
      value,
      total: Number(value.textContent),
      from: [x1, y1] as Pt,
      to: [x2, y2] as Pt,
      tick,
      dx,
      dy,
    }
  })
  type Redline = (typeof redlines)[number]
  const measure = ({ line, value, total, from, to, tick, dx, dy }: Redline, share: number) => {
    const end: Pt = [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share]
    const dim = dimension(from, end, tick)
    line.setAttribute('d', share > 0 ? dim.d : '')
    value.setAttribute('x', String(r1(dim.mid.x + dx)))
    value.setAttribute('y', String(r1(dim.mid.y + dy)))
    value.textContent = share > 0 ? String(Math.round(total * share)) : ''
  }

  const cursor = one<SVGGElement>(art, '[data-cursor]')
  const [left, top, scale] = numbers(cursor.dataset.cursor)
  const pointer = one(cursor, '[data-pointer]')
  const rulerX = one(cursor, '[data-ruler-x]')
  const rulerY = one(cursor, '[data-ruler-y]')
  const readout = one<SVGTextElement>(cursor, '[data-readout]')
  const point = (x: number, y: number) => {
    pointer.setAttribute('transform', `translate(${r1(x)} ${r1(y)})`)
    rulerX.setAttribute('transform', `translate(${r1(x)} 0)`)
    rulerY.setAttribute('transform', `translate(0 ${r1(y)})`)
    readout.textContent = `${Math.round((x - left) * scale)} · ${Math.round((y - top) * scale)}`
  }
  const START: Pt = [520, 430]

  // The cursor's stops, in the order their data-target gives.
  const stops = all<SVGRectElement>(art, '[data-target]')
    .sort((a, b) => Number(a.dataset.target) - Number(b.dataset.target))
    .map((target) => {
      const at = (name: string) => Number(target.getAttribute(name))
      return { target, x: at('x') + at('width') / 2, y: at('y') + at('height') / 2 }
    })

  return {
    pose() {
      redlines.forEach((redline) => measure(redline, 0))
      gsap.set(cursor, { opacity: 0 })
      point(...START)
      light(
        stops.map(({ target }) => target),
        false
      )
    },
    timeline() {
      const tl = gsap.timeline({ paused: true })
      redlines.forEach((redline, k) => {
        const run = { share: 0 }
        tl.to(run, { share: 1, duration: 0.8, ease: 'power2.inOut', onUpdate: () => measure(redline, run.share) }, 0.3 + k * 0.5)
      })

      const tour = gsap.timeline({ repeat: -1, repeatDelay: 1 })
      const at = { x: START[0], y: START[1] }
      tour.call(() => point(...START), [], 0).to(cursor, { opacity: 1, duration: 0.3 })
      stops.forEach(({ target, x, y }) => {
        tour
          .to(at, { x, y, duration: 0.75, ease: 'power2.inOut', onUpdate: () => point(at.x, at.y) })
          .call(() => light(target, true))
          .call(() => light(target, false), [], '+=0.7')
      })
      tour.to(cursor, { opacity: 0, duration: 0.3 })
      tl.add(tour, '+=0.6')
      return tl
    },
  }
}
