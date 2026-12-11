// The Madrid plate in motion: the site's walk, acted out. It opens as drawn,
// the walk at its end: the route inked from Km 0 to 07, the roundel resting
// there with its lantern, the last card up and its page's route called out.
// The walk fades from the map, the route ahead left in pencil, and the route
// is retyped as the home page's section. The roundel comes up at Km 0 and
// sets out: on each leg the route inks behind it under a bright tail, its
// lantern inks the map it passes, the old card drops away and the next one
// rises as its page's route is retyped; on arriving, the stop lights and the
// roundel sends out a ring. At 07 the plate is back where it began.
//
// The round repeats. When it wraps, GSAP puts every tweened property back
// to the value it had when the round began, so the round must end exactly
// where it began, and the first tween of each property must start from the
// pose; whatever its callbacks set they set back to that pose.
import { gsap } from '@/lib/motion/scroll'
import { GLIMPSES, JOURNEY_ROUTE, routeOf } from './madrid-glimpses'
import { LANTERN_R, LEGS, arcOf, cardOf, progressAt, roundelAt, walkAt } from './madrid-scene'
import { retype } from './plate-marks'
import { LATER, all, light, one, type Choreographer } from './plate-motion'

/** Seconds the walk rests at its end, fades, and takes to set out again from Km 0. */
const REST = 1.8
const FADE = 0.8
const SET_OUT = 0.7
/** Seconds to walk a leg, and to stay at the stop it reaches. */
const TRAVEL = 1.2
const DWELL = 0.9
/** Seconds for a card to drop away and the next to rise; its route is retyped meanwhile. */
const CARD_OUT = 0.3
const CARD_IN = 0.4
/** The share of a leg the bright tail behind the roundel covers. */
const COMET = 0.18
/** How far the ring a roundel sends out on arriving spreads, beyond its own rim. */
const RING = { from: 7, to: 19 }

const END = GLIMPSES.length - 1
const fixed = (value: number) => value.toFixed(1)
/** Each leg whole, as inked once the roundel has passed it. */
const WHOLE = LEGS.map((leg) => arcOf(leg))

/** Sets a path's data only when it changes: most frames move one leg and leave the rest as they were. */
const draw = (path: Element, d: string) => {
  if (path.getAttribute('d') !== d) path.setAttribute('d', d)
}

export const madrid: Choreographer = (art) => {
  const inks = all<SVGPathElement>(art, '[data-leg]')
  const walkInk = one(art, '[data-walk]')
  const comet = one(art, '[data-comet]')
  const pins = all(art, '[data-stop]')
  const numbers = all(art, '[data-stop-no]')
  const roundel = one<SVGGElement>(art, '[data-roundel]')
  const pulse = one<SVGCircleElement>(art, '[data-pulse]')
  const lantern = one<SVGCircleElement>(art, '[data-lantern]')
  const card = one<SVGGElement>(art, '[data-card]')
  const frame = one(art, '[data-card-frame]')
  const cross = one(art, '[data-card-cross]')
  const eyebrow = one(art, '[data-card-eyebrow]')
  const lines = all(art, '[data-card-line]')
  const counter = one(art, '[data-card-counter]')
  const progress = one(art, '[data-progress]')
  const route = one(art, '[data-route]')

  /** How many legs the walk has come from Km 0: 0 to 7. */
  const walk = { at: LEGS.length }
  let reached = -1
  const drawWalk = () => {
    const { leg, t } = walkAt(walk.at)
    inks.forEach((ink, k) => draw(ink, k < leg ? WHOLE[k] : k === leg ? arcOf(LEGS[k], 0, t) : ''))
    draw(comet, walk.at > 0 && t < 1 ? arcOf(LEGS[leg], t - COMET, t) : '')
    const [x, y] = roundelAt(walk.at)
    roundel.setAttribute('transform', `translate(${fixed(x)} ${fixed(y)})`)
    lantern.setAttribute('cx', fixed(x))
    lantern.setAttribute('cy', fixed(y))
    draw(progress, progressAt(walk.at))
    // A stop lights once the roundel reaches it, and stays lit for the rest of the walk.
    const now = Math.floor(walk.at + 1e-6)
    if (now !== reached) {
      reached = now
      pins.forEach((pin, k) => light([pin, numbers[k]], k < reached))
    }
  }

  const glow = { r: LANTERN_R }
  const drawGlow = () => lantern.setAttribute('r', fixed(glow.r))

  /**
   * A ring the roundel sends out, 0 to 1 of the way through spreading; at rest
   * there is none. It is sent from Km 0 or a stop, and stays centred there if
   * the roundel sets off before it has faded.
   */
  const ring = { k: 0 }
  const drawRing = () => {
    const spreading = ring.k > 0 && ring.k < 1
    const [x, y] = roundelAt(Math.round(walk.at))
    pulse.setAttribute('cx', fixed(x))
    pulse.setAttribute('cy', fixed(y))
    pulse.setAttribute('r', fixed(spreading ? RING.from + (RING.to - RING.from) * ring.k : RING.from))
    pulse.setAttribute('opacity', spreading ? (1 - ring.k).toFixed(2) : '0')
  }

  /** The card for stop `index`; before the first stop the counter reads 00 and the card is blank. */
  const showCard = (index: number) => {
    const face = index < 0 ? null : cardOf(index)
    frame.setAttribute('d', face?.frame ?? '')
    cross.setAttribute('d', face?.cross ?? '')
    eyebrow.textContent = face?.eyebrow ?? ''
    lines.forEach((line, k) => (line.textContent = face?.title[k] ?? ''))
    counter.textContent = face?.counter ?? `00 / ${cardOf(END).counter.slice(-2)}`
  }

  /** A tween typing `from` into `to` in the route callout. */
  const typing = (from: string, to: string, duration: number) => {
    const typed = retype(from, to)
    const step = { n: 0 }
    return gsap.fromTo(
      step,
      { n: 0 },
      {
        n: typed.steps,
        duration,
        ease: 'none',
        onUpdate: () => (route.textContent = typed.at(Math.round(step.n))),
        ...LATER,
      }
    )
  }

  return {
    pose() {
      walk.at = LEGS.length
      reached = -1
      drawWalk()
      glow.r = LANTERN_R
      drawGlow()
      ring.k = 0
      drawRing()
      showCard(END)
      route.textContent = routeOf(GLIMPSES[END])
      gsap.set([walkInk, progress, roundel], { opacity: 1 })
      gsap.set(card, { opacity: 1, y: 0 })
    },
    timeline() {
      const tl = gsap.timeline({ paused: true })
      const round = gsap.timeline({ repeat: -1 })

      // The walk fades from the map; the route is retyped as the home page's section.
      round
        .fromTo([walkInk, progress], { opacity: 1 }, { opacity: 0, duration: FADE, ease: 'power1.in', ...LATER }, REST)
        .fromTo(card, { opacity: 1, y: 0 }, { opacity: 0, y: -8, duration: FADE * 0.7, ease: 'power1.in', ...LATER }, REST)
        .fromTo(roundel, { opacity: 1 }, { opacity: 0, duration: FADE * 0.6, ...LATER }, REST)
        .fromTo(glow, { r: LANTERN_R }, { r: 0, duration: FADE, ease: 'power1.in', onUpdate: drawGlow, ...LATER }, REST)
        .add(typing(routeOf(GLIMPSES[END]), JOURNEY_ROUTE, FADE), REST)

      // Faded, the walk and its progress go back to Km 0 and the card is blanked.
      const home = REST + FADE
      round
        .fromTo(walk, { at: LEGS.length }, { at: 0, duration: 0.01, onUpdate: drawWalk, ...LATER }, home)
        .call(() => showCard(-1), [], home)
        .set([walkInk, progress], { opacity: 1 }, home + 0.02)

      // The roundel comes up at Km 0 and its lantern is lit.
      round
        .fromTo(roundel, { opacity: 0 }, { opacity: 1, duration: SET_OUT * 0.6, ...LATER }, home + 0.05)
        .fromTo(glow, { r: 0 }, { r: LANTERN_R, duration: SET_OUT, ease: 'power2.out', onUpdate: drawGlow, ...LATER }, home + 0.05)
        .fromTo(ring, { k: 0 }, { k: 1, duration: 0.7, ease: 'power1.out', onUpdate: drawRing, ...LATER }, home + 0.1)

      // Leg by leg to 07.
      let typed = JOURNEY_ROUTE
      LEGS.forEach((_, k) => {
        const at = home + SET_OUT + k * (TRAVEL + DWELL)
        const page = routeOf(GLIMPSES[k])
        if (k > 0) round.fromTo(card, { opacity: 1, y: 0 }, { opacity: 0, y: -8, duration: CARD_OUT, ease: 'power1.in', ...LATER }, at)
        round
          .fromTo(walk, { at: k }, { at: k + 1, duration: TRAVEL, ease: 'power1.inOut', onUpdate: drawWalk, ...LATER }, at)
          .call(() => showCard(k), [], at + CARD_OUT)
          .fromTo(card, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: CARD_IN, ease: 'power2.out', ...LATER }, at + CARD_OUT + 0.05)
          .add(typing(typed, page, CARD_OUT + CARD_IN), at)
          .fromTo(ring, { k: 0 }, { k: 1, duration: 0.7, ease: 'power1.out', onUpdate: drawRing, ...LATER }, at + TRAVEL)
        typed = page
      })

      return tl.add(round, 0)
    },
  }
}
