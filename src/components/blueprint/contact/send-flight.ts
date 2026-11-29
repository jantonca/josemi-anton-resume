// The visitor's hand on the plane, once it is ready on its protractor:
// pointing at a heading turns it to face that way, and launching it flies
// it out along the path to that heading's mark, where it lands and is gone.
// A fresh sheet is then laid down and folds itself into the next plane.
// Without motion the plane only turns, at once.
import { gsap } from '@/lib/motion/scroll'
import { flightAt, HOVER, type Frame } from './scene'
import { foldsAt } from './send-sequence'

/** Seconds to turn, to fly, and to fold the next plane. */
const TURN = 0.35
const FLY = 1.2
const REFOLD = 1.6
/** The share of the flight over which the plane fades on its mark. */
const FADE = 0.18

export interface Pilot {
  /** Whether the plane is folded and held over its protractor, ready to aim. */
  ready: boolean
  /** The run's frame with the visitor's aim and flight laid over it. */
  over(frame: Frame): Frame
  aim(heading: number): void
  launch(heading: number): void
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

/** The four fold stages over one replay, 0 to 1, a quarter or so each. */
const replayAt = (share: number) => ({
  corners: clamp01(share / 0.26),
  edges: clamp01((share - 0.26) / 0.26),
  halves: clamp01((share - 0.52) / 0.22),
  wings: clamp01((share - 0.74) / 0.26),
})

export function createPilot(rest: number, render: () => void, onLanded: (heading: number) => void): Pilot {
  const moving = () => document.documentElement.classList.contains('bp-motion')
  const turned = { heading: rest }
  let target = rest
  let flight: { heading: number; t: number } | null = null
  let refold: { share: number } | null = null
  let turning: gsap.core.Tween | null = null

  const turnTo = (heading: number, duration: number) => {
    turning?.kill()
    turning = gsap.to(turned, { heading, duration, ease: 'power2.inOut', onUpdate: render })
    return turning
  }

  return {
    ready: false,
    over(frame) {
      if (!this.ready) return frame
      const plane = { ...frame.plane, heading: turned.heading }
      if (refold) {
        // A fresh sheet on the desk, folding, then lifting into place.
        const lift = clamp01((refold.share - 0.9) / 0.1)
        return {
          ...frame,
          plane: { ...plane, folds: foldsAt(replayAt(refold.share)), at: [0, 0, HOVER * lift], heading: target },
          aim: lift >= 1 ? { heading: target, flown: 0 } : null,
          fade: clamp01(refold.share / 0.06),
        }
      }
      if (flight) {
        const { at, pitch, scale } = flightAt([0, 0, HOVER], flight.heading, flight.t)
        return {
          ...frame,
          plane: { ...plane, at, pitch, scale, heading: flight.heading },
          aim: { heading: flight.heading, flown: flight.t },
          fade: clamp01((1 - flight.t) / FADE),
        }
      }
      return { ...frame, plane, aim: { heading: target, flown: 0 } }
    },
    aim(heading) {
      if (heading === target) return
      target = heading
      if (!this.ready) return
      if (!moving()) {
        turned.heading = heading
        render()
      } else if (!flight && !refold) {
        turnTo(heading, TURN)
      }
    },
    launch(heading) {
      this.aim(heading)
      if (!this.ready || !moving() || flight || refold) return
      const run = { heading, t: 0 }
      const replay = { share: 0 }
      flight = run
      gsap
        .timeline({ onUpdate: render })
        .add(turnTo(heading, Math.abs(turned.heading - heading) > 0.5 ? TURN : 0.01))
        .to(run, { t: 1, duration: FLY, ease: 'power1.inOut' })
        .call(() => {
          onLanded(heading)
          flight = null
          refold = replay
          turned.heading = target
        })
        .to(replay, { share: 1, duration: REFOLD, ease: 'none' })
        .call(() => {
          refold = null
          render()
        })
    },
  }
}
