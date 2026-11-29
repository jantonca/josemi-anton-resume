// The configurator plate in motion: the 360° camera orbits the car, faint
// while the car hides it, and the paint and wheel options cycle, each choice
// shown on the car and on all three screens at once.
import { gsap } from '@/lib/motion/scroll'
import { heading, orbitPoint, r1, spokes, viewCone, type Pt } from './plate-marks'
import { all, light, one, type Choreographer } from './plate-motion'

/** Seconds for the camera to go once round the car. */
const ORBIT_TIME = 14
/** Seconds each configuration is on show. */
const CHOICE_TIME = 2.4
/** How far each paint tone shows on the car. */
const COAT = 0.5

const numbers = (value: string | undefined) => (value ?? '').split(' ').map(Number)

export const configurator: Choreographer = (art) => {
  const camera = one<SVGGElement>(art, '[data-camera]')
  const [cx, cy, rx, ry] = numbers(camera.dataset.camera)
  const orbit = { cx, cy, rx, ry }
  const start = Number(camera.dataset.cameraAt)
  const look = numbers(camera.dataset.cameraLook) as Pt
  const reach = Number(camera.dataset.cameraReach)
  const lines = one(art, '[data-cone-lines]')
  const wedge = one(art, '[data-cone-wedge]')

  const rings = all<SVGCircleElement>(art, '[data-paint]')
  const coats = [one(art, '[data-coat]'), ...all(art, '[data-screen]')]
  const rims = all<SVGCircleElement>(art, '[data-rim]')
  const wheels = all<SVGPathElement>(art, '[data-car-spokes]').map((path) => {
    const [x, y] = numbers(path.dataset.carSpokes)
    return { path, x, y, drawn: path.getAttribute('d') ?? '' }
  })

  const place = (degrees: number) => {
    const at = orbitPoint(orbit, degrees)
    camera.setAttribute('transform', `translate(${r1(at[0])} ${r1(at[1])}) rotate(${r1(heading(at, look))})`)
    const cone = viewCone(at, look, 13, reach)
    lines.setAttribute('d', cone.lines)
    wedge.setAttribute('d', cone.wedge)
    // On the far half of the orbit the camera is behind the car.
    camera.style.opacity = Math.sin((degrees * Math.PI) / 180) < 0 ? '0.3' : ''
  }

  return {
    pose() {
      place(start)
      gsap.set(rings, { opacity: 0 })
      gsap.set(coats, { fillOpacity: 0 })
      light(rims, false)
      wheels.forEach(({ path, x, y, drawn }) => {
        path.setAttribute('d', drawn)
        gsap.set(path, { rotation: 0, svgOrigin: `${x} ${y}` })
      })
    },
    timeline() {
      const tl = gsap.timeline({ paused: true })
      const turn = { degrees: start }
      tl.to(turn, {
        degrees: start + 360,
        duration: ORBIT_TIME,
        ease: 'none',
        repeat: -1,
        onUpdate: () => place(turn.degrees % 360),
      })

      const choices = gsap.timeline({ repeat: -1, delay: 0.6 })
      rings.forEach((ring, k) => {
        const at = k * CHOICE_TIME
        const rim = rims[k % rims.length]
        const count = Number(rim.dataset.rim)
        choices
          .set(rings, { opacity: (index) => (index === k ? 1 : 0) }, at)
          .to(coats, { fillOpacity: Number(ring.dataset.paint) * COAT, duration: 0.6, ease: 'power2.inOut' }, at)
          .call(
            () => {
              light(rims, false)
              light(rim, true)
              wheels.forEach(({ path, x, y }) => path.setAttribute('d', spokes(count, 8, 23, x, y)))
            },
            [],
            at
          )
        // The new rims spin into place.
        wheels.forEach(({ path, x, y }) => {
          choices.fromTo(
            path,
            { rotation: -90, svgOrigin: `${x} ${y}` },
            { rotation: 0, duration: 0.8, ease: 'power3.out', svgOrigin: `${x} ${y}` },
            at
          )
        })
      })
      choices.set({}, {}, rings.length * CHOICE_TIME)
      tl.add(choices, 0)
      return tl
    },
  }
}
