// The configurator plate in motion. It opens on the side elevation as
// inked. Then the renderer lifts the car into three dimensions: a section
// plane passes from nose to tail and shades the body behind it, while the
// view rises to three-quarters, the dimensions fall away and the ground line
// opens into the turntable, which turns on from there. Every few seconds an
// option is chosen and its swatch lights: a pen runs down the paint leader to
// the roof and the paint floods along the body from there, or new rims spin
// in, lit; once it is on, every screen takes it at once.
import { gsap } from '@/lib/motion/scroll'
import { buildCar } from './car-model'
import { BARE, drawCar, drawSection, drawStage, drawThumbnail, fitCamera, projector, type Look } from './car-render'
import { createPathPool } from './path-pool'
import {
  LEADERS,
  PAINTS,
  PLATTER,
  RIMS,
  SCREENS,
  THUMBNAIL,
  flood,
  floodReach,
  liftedTo,
  rimMark,
  roofMark,
  ROOF_MARK,
  screenBox,
} from './configurator-scene'
import { headOf, poly, pointsOf, type Pt } from './plate-marks'
import { all, LATER, light, one, type Choreographer } from './plate-motion'

/** Seconds the plate rests as inked, then lifting into three dimensions. */
const REST = 0.5
const LIFT = 2.6
/** Degrees a second the turntable turns at, once up to speed. */
const TURN = 20
/** Seconds from the lift to the first choice, and between choices. */
const SETTLE = 1
const CHOICE_EVERY = 4
/** The options chosen, in turn, round and round; each differs from the one before it of its kind. */
const CHOICES: ({ paint: number } | { rims: number })[] = [
  { paint: 1 },
  { rims: 1 },
  { paint: 2 },
  { rims: 2 },
  { paint: 3 },
  { rims: 0 },
  { paint: 0 },
  { rims: 2 },
]
/** Seconds for a pen to run down a leader, a paint to flood the car, and new rims to spin in. */
const PEN = 0.45
const FLOOD = 1
const SPIN = 0.8
/** How soft the section plane's shading front is, in the car's units. */
const SCAN_FRONT = 36

export const configurator: Choreographer = (art) => {
  const model = buildCar()
  const pool = createPathPool(one<SVGGElement>(art, '[data-car]'))
  const stage = {
    rim: one(art, '[data-stage="rim"]'),
    ticks: one(art, '[data-stage="ticks"]'),
    footprint: one(art, '[data-stage="footprint"]'),
    turn: one(art, '[data-stage="turn"]'),
    head: one(art, '[data-stage="turn-head"]'),
  }
  const section = {
    cut: one(art, '[data-section="cut"]'),
    near: one(art, '[data-section="near"]'),
    far: one(art, '[data-section="far"]'),
  }
  const dims = one(art, '[data-dims]')
  const rings = all(art, '[data-paint]')
  const rims = all(art, '[data-rim]')
  const leaderOf = (name: keyof typeof LEADERS) => {
    const group = one(art, `[data-leader="${name}"]`)
    return { group, line: one(group, '[data-leader-line]'), end: one(group, '[data-leader-end]'), from: LEADERS[name] }
  }
  const leaders = { paint: leaderOf('paint'), rims: leaderOf('rims') }
  // The paint leader's pen, and the ring it sends out where it touches the roof.
  const pen = one(leaders.paint.group, '[data-leader-pen]')
  const ping = one(leaders.paint.group, '[data-leader-ping]')
  // The screens all show one still (the first screen's, placed in the others).
  const screens = {
    frames: all(art, '[data-screen-frame]'),
    thumb: one(art, '[data-thumb]'),
    rims: one(art, '[data-thumb-rims]'),
    dots: all(art, '[data-kiosk-paint]'),
    camera: fitCamera(model, THUMBNAIL, screenBox(SCREENS[0])),
  }
  const showOnScreens = (tone: number, spokes: number) => {
    screens.thumb.style.setProperty('--tone', String(tone))
    screens.rims.setAttribute('d', drawThumbnail(model, screens.camera, { ...BARE, spokes }).rims)
    screens.dots.forEach((dot, k) => light(dot, tone > 0 && PAINTS[k] === tone))
  }

  // Where the motion has got to; the frame drawn from it each tick.
  const lift = { share: 0, degrees: 0, scan: -Infinity }
  const coat = { from: 0, to: 0, reach: 0 }
  const wheels = { spokes: RIMS[0], spin: 0, lit: false }
  const penAt = { t: 0 }
  const shading = (east: number) => Math.min(1, Math.max(0, 0.5 + (lift.scan - east) / SCAN_FRONT))

  const place = (circle: SVGElement, [x, y]: Pt) => {
    circle.setAttribute('cx', x.toFixed(1))
    circle.setAttribute('cy', y.toFixed(1))
  }
  const draw = () => {
    const camera = liftedTo(lift.share, lift.degrees)
    const look: Look = {
      paint: flood(coat.from, coat.to, ROOF_MARK, coat.reach),
      shading,
      spokes: wheels.spokes,
      spin: wheels.spin,
      rimsLit: wheels.lit,
    }
    pool.write(drawCar(model, camera, look))

    const ground = drawStage(model, camera, PLATTER)
    stage.rim.setAttribute('d', ground.rim)
    stage.ticks.setAttribute('d', ground.ticks)
    stage.footprint.setAttribute('d', ground.footprint)
    stage.turn.setAttribute('d', ground.turn)
    stage.head.setAttribute('d', headOf(pointsOf(ground.turn).slice(-2), 8))

    const cutting = lift.scan > model.stations[0] && lift.scan < model.stations[model.stations.length - 1]
    const cut = cutting ? drawSection(camera, lift.scan) : { cut: '', near: '', far: '' }
    section.cut.setAttribute('d', cut.cut)
    section.near.setAttribute('d', cut.near)
    section.far.setAttribute('d', cut.far)

    const at = projector(camera)
    const ends = { paint: at(roofMark()), rims: at(rimMark(model.wheels[0])) }
    ;(['paint', 'rims'] as const).forEach((name) => {
      const { line, end, from } = leaders[name]
      line.setAttribute('d', poly([from, ends[name]]))
      place(end, ends[name])
    })
    const [from, to] = [leaders.paint.from, ends.paint]
    place(ping, to)
    place(pen, [from[0] + (to[0] - from[0]) * penAt.t, from[1] + (to[1] - from[1]) * penAt.t])
  }

  /** Every screen takes the car as it now is: its paint, and its rims. */
  const ship = (tl: gsap.core.Timeline, at: number) => {
    tl.call(
      () => {
        showOnScreens(coat.to, wheels.spokes)
        light(screens.frames, true)
      },
      [],
      at
    ).call(() => light(screens.frames, false), [], at + 0.6)
  }

  /** A pen runs down the paint leader to the roof, and the paint floods out from there along the car. */
  const choosePaint = (tl: gsap.core.Timeline, k: number, at: number) => {
    tl.set(rings, { opacity: (index: number) => (index === k ? 1 : 0) }, at)
      .set(pen, { opacity: 1 }, at)
      .fromTo(penAt, { t: 0 }, { t: 1, duration: PEN, ease: 'power2.in', ...LATER }, at)
      .set(pen, { opacity: 0 }, at + PEN + 0.05)
      .fromTo(ping, { opacity: 1, attr: { r: 2.2 } }, { opacity: 0, attr: { r: 14 }, duration: 0.7, ease: 'power2.out', ...LATER }, at + PEN)
    tl.call(
      () => {
        coat.from = coat.to
        coat.to = PAINTS[k]
      },
      [],
      at + PEN
    ).fromTo(coat, { reach: 0 }, { reach: floodReach(ROOF_MARK), duration: FLOOD, ease: 'power1.inOut', ...LATER }, at + PEN)
    ship(tl, at + PEN + FLOOD)
  }

  /** New rims spin in on every wheel, lit while they go on. */
  const chooseRims = (tl: gsap.core.Timeline, k: number, at: number) => {
    tl.call(
      () => {
        light(rims, false)
        light(rims[k], true)
        wheels.spokes = RIMS[k]
        wheels.lit = true
      },
      [],
      at
    )
      .fromTo(wheels, { spin: -90 }, { spin: 0, duration: SPIN, ease: 'power3.out', ...LATER }, at)
      .call(() => (wheels.lit = false), [], at + SPIN + 0.5)
    ship(tl, at + SPIN)
  }

  return {
    pose() {
      Object.assign(lift, { share: 0, degrees: 0, scan: -Infinity })
      Object.assign(coat, { from: 0, to: 0, reach: 0 })
      Object.assign(wheels, { spokes: RIMS[0], spin: 0, lit: false })
      penAt.t = 0
      gsap.set([...rings, pen, ping], { opacity: 0 })
      gsap.set([dims, leaders.rims.group], { opacity: 1 })
      light([...rims, ...screens.frames], false)
      showOnScreens(0, RIMS[0])
      draw()
    },

    timeline() {
      // One frame drawn from the state every tick the plate plays, once every tween has moved it.
      const tl = gsap.timeline({ paused: true, onUpdate: draw })

      // The lift: the view rises and starts turning, the plane passes, the dimensions and the wheels leader fall away.
      const ramp = (TURN * LIFT) / 2
      tl.to(lift, { share: 1, duration: LIFT, ease: 'power2.inOut' }, REST)
        .to(lift, { degrees: ramp, duration: LIFT, ease: 'power1.in' }, REST)
        .fromTo(lift, { scan: -260 }, { scan: 260, duration: LIFT, ease: 'power1.inOut', ...LATER }, REST + 0.7)
        .to([dims, leaders.rims.group], { opacity: 0, duration: 0.5, ease: 'power1.out' }, REST)
      // Then the turntable turns on at the speed the lift left it.
      tl.fromTo(lift, { degrees: ramp }, { degrees: ramp + 360, duration: 360 / TURN, ease: 'none', repeat: -1, ...LATER }, REST + LIFT)

      // Going round again rewinds the last flood's reach but not the calls
      // that set its paints, so the car is set to keep the paint it has.
      const choices = gsap.timeline({ repeat: -1, onRepeat: () => void (coat.from = coat.to) })
      CHOICES.forEach((choice, n) => {
        const at = n * CHOICE_EVERY
        if ('paint' in choice) choosePaint(choices, choice.paint, at)
        else chooseRims(choices, choice.rims, at)
      })
      choices.set({}, {}, CHOICES.length * CHOICE_EVERY)
      return tl.add(choices, REST + LIFT + SETTLE)
    },
  }
}
