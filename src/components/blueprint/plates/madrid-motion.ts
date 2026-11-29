// The Madrid plate in motion: a walker takes the route from stop to stop,
// lighting each as it arrives and inking the legs it has walked, while
// pulses run out along the six radial roads from Km 0.
import { gsap } from '@/lib/motion/scroll'
import { all, light, one, ride, type Choreographer } from './plate-motion'

/** Seconds to walk a leg, and to stop at the end of one. */
const LEG_TIME = 0.9
const STOP_TIME = 0.5
/** Length of a pulse along a road, and seconds between pulses. */
const PULSE = 22
const PULSE_EVERY = 2.6

export const madrid: Choreographer = (art) => {
  const walker = one<SVGCircleElement>(art, '[data-walker]')
  const legs = all<SVGPathElement>(art, '[data-leg]')
  const stops = all<SVGCircleElement>(art, '[data-stop]')
  const numbers = all(art, '[data-stop-no]')
  const pulses = all<SVGPathElement>(art, '[data-road-pulse]').map((path) => ({ path, length: path.getTotalLength() }))
  const home = { cx: stops[0].getAttribute('cx') ?? '0', cy: stops[0].getAttribute('cy') ?? '0' }

  const unwalk = () => {
    legs.forEach((leg) => leg.classList.add('is-waiting'))
    light([...stops, ...numbers], false)
    walker.setAttribute('cx', home.cx)
    walker.setAttribute('cy', home.cy)
  }
  const arrive = (index: number) => light([stops[index], numbers[index]], true)

  return {
    pose() {
      unwalk()
      gsap.set(walker, { opacity: 1 })
      pulses.forEach(({ path, length }) => gsap.set(path, { opacity: 0, strokeDasharray: `${PULSE} ${length}` }))
    },
    timeline() {
      const tl = gsap.timeline({ paused: true })

      const walk = gsap.timeline({ repeat: -1, repeatDelay: 0.6 }).call(() => arrive(0), [], 0.3)
      legs.forEach((leg, k) => {
        const at = 0.8 + k * (LEG_TIME + STOP_TIME)
        walk
          .call(() => leg.classList.remove('is-waiting'), [], at)
          .add(ride(walker, leg, { duration: LEG_TIME, ease: 'power1.inOut' }), at)
          .call(() => arrive(k + 1), [], at + LEG_TIME)
      })
      const walked = 0.8 + legs.length * (LEG_TIME + STOP_TIME) + 1.2
      walk
        .to(walker, { opacity: 0, duration: 0.4 }, walked)
        .call(unwalk, [], walked + 0.4)
        .to(walker, { opacity: 1, duration: 0.4 }, walked + 0.5)

      const pulse = gsap.timeline({ repeat: -1, repeatDelay: PULSE_EVERY - 1.6 })
      pulses.forEach(({ path, length }) => {
        pulse.fromTo(
          path,
          { opacity: 1, strokeDashoffset: PULSE },
          { strokeDashoffset: -length, duration: 1.6, ease: 'power1.in' },
          0
        )
      })

      return tl.add(walk, 0).add(pulse, 0.4)
    },
  }
}
