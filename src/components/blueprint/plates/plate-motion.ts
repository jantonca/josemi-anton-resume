// Motion for the plates once they're inked: each drawing acts out the work it
// stands for. A plate's choreography puts the drawing in its starting pose
// and builds a paused timeline from there. The sheet plays it while the plate
// is on show, freezes it while the plate is swept in or covered, and rebuilds
// it from the pose once the plate is out of sight.
import { gsap } from '@/lib/motion/scroll'

export interface Choreography {
  /** Puts the drawing in its starting pose. */
  pose(): void
  /** A paused timeline that plays the drawing on from its starting pose. */
  timeline(): gsap.core.Timeline
}

export type Choreographer = (art: SVGGElement) => Choreography

export interface PlateMotion {
  play(): void
  pause(): void
  reset(): void
}

export function createPlateMotion(plate: HTMLElement, choreographer: Choreographer): PlateMotion | null {
  const art = plate.querySelector<SVGGElement>('.split-ink > g')
  if (!art) return null
  // The pencil layer re-uses the drawing, and the browser re-clones it on every
  // change. It is out of sight while the plate plays, so it lets go meanwhile.
  // The drawing may re-use parts of itself too, so the pencil's is asked for by its layer.
  const pencil = plate.querySelector(':scope > .plate__pencil > use')
  const href = pencil?.getAttribute('href') ?? null
  const hook = (on: boolean) => {
    if (!pencil || !href) return
    if (on) pencil.setAttribute('href', href)
    else pencil.removeAttribute('href')
  }

  const choreography = choreographer(art)
  let timeline: gsap.core.Timeline
  const rebuild = () => {
    choreography.pose()
    timeline = choreography.timeline()
  }
  rebuild()

  let state: 'playing' | 'paused' | 'reset' = 'reset'
  return {
    play() {
      if (state === 'playing') return
      state = 'playing'
      hook(false)
      timeline.play()
    },
    pause() {
      if (state !== 'playing') return
      state = 'paused'
      timeline.pause()
      hook(true)
    },
    reset() {
      if (state === 'reset') return
      state = 'reset'
      timeline.kill()
      rebuild()
      hook(true)
    },
  }
}

/**
 * For a fromTo() placed later in a timeline: its start values wait for its
 * turn rather than overwriting the pose as soon as the timeline is built.
 */
export const LATER = { immediateRender: false }

/** Every element under `root` matching `selector`. */
export function all<T extends Element = SVGElement>(root: Element, selector: string): T[] {
  return [...root.querySelectorAll<T>(selector)]
}

/** One element under `root`; a missing hook is a mistake in the plate. */
export function one<T extends Element = SVGElement>(root: Element, selector: string): T {
  const el = root.querySelector<T>(selector)
  if (!el) throw new Error(`Plate is missing ${selector}`)
  return el
}

/** Moves `dot` along `path`, 0 to 1, as a tween in a timeline. */
export function ride(dot: SVGCircleElement, path: SVGGeometryElement, vars: gsap.TweenVars = {}) {
  const length = path.getTotalLength()
  const at = { t: 0 }
  return gsap.to(at, {
    t: 1,
    duration: 0.5,
    ease: 'power1.inOut',
    ...vars,
    onUpdate: () => {
      const point = path.getPointAtLength(length * at.t)
      dot.setAttribute('cx', point.x.toFixed(1))
      dot.setAttribute('cy', point.y.toFixed(1))
    },
  })
}

/** Lights or dims elements: their outline in the accent, closed shapes glowing. */
export function light(targets: Element | Element[], on: boolean) {
  ;(Array.isArray(targets) ? targets : [targets]).forEach((el) => el.classList.toggle('is-lit', on))
}

/** A number counted up into `text` as a tween, written by `format`. */
export function count(text: SVGTextElement, to: number, format: (n: number) => string, vars: gsap.TweenVars = {}) {
  const at = { n: 0 }
  return gsap.to(at, {
    n: to,
    duration: 1,
    ease: 'power2.out',
    ...vars,
    onUpdate: () => {
      text.textContent = format(Math.round(at.n))
    },
  })
}
