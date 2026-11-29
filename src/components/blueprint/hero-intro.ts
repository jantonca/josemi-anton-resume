// The opening. The sheet is set up (frame, rulers, grid, layout columns, type
// guides, the map's graticule), then a plotter traces the real outline of
// every letter in the name, a compass draws the avatar's circle, the pen plots
// Australia's coast from Sydney round and back, and a target locks on home
// while the specs are typed in.
//
// Every starting state is set explicitly up front and the timeline only uses
// to() tweens. GSAP defers from()/fromTo() start values to the next frame and
// may revert them when it flushes them, which showed the finished drawing
// before the pen reached it.
import { gsap } from '@/lib/motion/scroll'
import type { Carriage } from './carriage'
import type { Box, Compass, OverlayMarks } from './hero-overlay'
import type { Target } from './place-overlay'
import type { Contour, Point } from './plot-path'

export interface IntroParts {
  stage: HTMLElement
  edges: HTMLElement[]
  corners: HTMLElement[]
  rulers: HTMLElement[]
  grid: HTMLElement
  columns: HTMLElement[]
  /** Wireframe text bars. */
  texts: HTMLElement[]
  /** The avatar's outlines, other than its circle. */
  avatarPaths: SVGGeometryElement[]
  cueInner: HTMLElement
}

/** Intro label: the sheet is fully drawn. What follows only shows the scroll cue. */
export const DRAWN = 'drawn'

/** Time the pen spends drawing the whole name, whatever its size. */
const PLOT_SECONDS = 1.4
/** Time the pen spends drawing the coast and islands, whatever their size. */
const COAST_SECONDS = 1.2
/** Pen-up move between two outlines. */
const TRAVEL = 0.04

type Move = () => void

export function buildIntro(p: IntroParts, marks: OverlayMarks, carriage: Carriage, frame: Box) {
  hideForIntro(p, marks)

  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } })
  const [top, right, bottom, left] = p.edges
  const [rulerX, rulerY] = p.rulers
  const edge = { duration: 0.9, ease: 'expo.inOut' }

  tl.to(top, { scaleX: 1, ...edge }, 0)
    .to(left, { scaleY: 1, ...edge }, 0.05)
    .to(right, { scaleY: 1, ...edge }, 0.3)
    .to(bottom, { scaleX: 1, ...edge }, 0.35)
    .to(p.corners, { scale: 1, rotate: 0, duration: 0.6, stagger: 0.08, ease: 'back.out(2)' }, 0.1)
    .to(rulerX, { clipPath: 'inset(0px 0% -24px 0px)', duration: 1.1, ease: 'expo.inOut' }, 0.15)
    .to(rulerY, { clipPath: 'inset(0px -48px 0% 0px)', duration: 1.1, ease: 'expo.inOut' }, 0.2)
    .to(
      p.grid,
      {
        '--bp-wave': `${Math.hypot(frame.w, frame.h)}px`,
        duration: 1.6,
        ease: 'power2.out',
        onComplete: () => p.grid.style.removeProperty('--bp-wave'),
      },
      0.2
    )
    .to(p.columns, { scaleY: 1, duration: 0.9, stagger: 0.035, ease: 'expo.out' }, 0.35)
    .to(marks.guides, { scaleX: 1, duration: 1, stagger: 0.06, ease: 'expo.out' }, 0.5)
    .to(marks.place?.graticule ?? [], { strokeDashoffset: 0, duration: 1.2, stagger: 0.05, ease: 'power2.inOut' }, 0.6)
    .to(p.texts, { backgroundSize: '100% 36%', duration: 0.8, stagger: 0.08, ease: 'power2.out' }, 1.1)

  // The carriage starts at the sheet's origin and the pen does the rest.
  const pen: Point = { x: frame.x, y: frame.y }
  const move = () => carriage.move(pen.x, pen.y)
  tl.call(() => {
    p.stage.classList.add('is-plotting')
    move()
  }, undefined, 0.5)

  const plotted = addPlot(
    tl,
    marks.glyphs.map((glyph) => glyph.contours),
    PLOT_SECONDS,
    { pen, move, at: 0.6 },
    (index, time) => tl.to(marks.glyphMarks[index], { opacity: 1, duration: 0.3 }, time)
  )
  tl.to(marks.centres, { scale: 1, duration: 0.9, stagger: 0.08, ease: 'expo.out' }, plotted - 0.1)
  const circled = addCompass(tl, marks.compass, pen, move, plotted)
  const place = marks.place
  const mapped = place ? addPlot(tl, [place.coast], COAST_SECONDS, { pen, move, at: circled }) : circled
  const drawn = place ? addTarget(tl, place.target, place.leader, pen, move, mapped) : mapped

  tl.to(p.avatarPaths, { strokeDashoffset: 0, duration: 0.7, stagger: { amount: 0.5 }, ease: 'power2.inOut' }, circled - 0.45)
    .to(marks.strokes, { strokeDashoffset: 0, duration: 0.8, stagger: 0.05, ease: 'power2.inOut' }, plotted)
  typeLabels(tl, marks.labels, plotted + 0.1)
  tl.addLabel(DRAWN, drawn)
    .call(() => p.stage.classList.remove('is-plotting'), undefined, drawn)
    .to(p.cueInner, { opacity: 1, y: 0, duration: 0.6 }, drawn + 0.2)

  return tl
}

/** The sheet before anything is drawn. */
function hideForIntro(p: IntroParts, marks: OverlayMarks) {
  const [top, right, bottom, left] = p.edges
  const [rulerX, rulerY] = p.rulers

  gsap.set([top, bottom], { scaleX: 0, transformOrigin: '0% 50%' })
  gsap.set([left, right], { scaleY: 0, transformOrigin: '50% 0%' })
  gsap.set(p.corners, { scale: 0, rotate: -90 })
  gsap.set(rulerX, { clipPath: 'inset(0px 100% -24px 0px)' })
  gsap.set(rulerY, { clipPath: 'inset(0px -48px 100% 0px)' })
  gsap.set(p.grid, { '--bp-wave': '0px' })
  gsap.set(p.columns, { scaleY: 0, transformOrigin: '50% 0%' })
  gsap.set(marks.guides, { scaleX: 0, transformOrigin: '0% 50%' })
  gsap.set(p.texts, { backgroundSize: '0% 36%' })
  marks.glyphs.forEach((glyph) => {
    glyph.contours.forEach((contour) => gsap.set(contour.path, { strokeDashoffset: contour.length + 2 }))
  })
  gsap.set(marks.glyphMarks.flat(), { opacity: 0 })
  gsap.set(marks.centres, { scale: 0, transformOrigin: '50% 50%' })
  if (marks.compass) {
    gsap.set(marks.compass.arm, { opacity: 0 })
    gsap.set(marks.compass.circle, { strokeDashoffset: 1 })
  }
  gsap.set([...p.avatarPaths, ...marks.strokes], { strokeDashoffset: 1 })
  gsap.set(marks.labels, { opacity: 0 })
  gsap.set(p.cueInner, { opacity: 0, y: 8 })
  if (marks.place) {
    const { coast, graticule, target, leader } = marks.place
    coast.forEach((contour) => gsap.set(contour.path, { strokeDashoffset: contour.length + 2 }))
    gsap.set([...graticule, ...target.hairs], { strokeDashoffset: 1 })
    gsap.set(target.reticle, { opacity: 0, scale: 2.4, rotate: -45, transformOrigin: '50% 50%' })
    gsap.set(target.labels, { opacity: 0 })
    if (leader) gsap.set(leader, { scaleX: 0 })
  }
}

interface Pen {
  pen: Point
  move: Move
  /** When the pen sets off. */
  at: number
}

/**
 * Traces each group of outlines in turn at one pen speed, so the whole set
 * takes `seconds`, with pen-up moves between them. `afterGroup` runs when a
 * group is finished. Returns when the pen lifts off the last one.
 */
function addPlot(
  tl: gsap.core.Timeline,
  groups: Contour[][],
  seconds: number,
  { pen, move, at }: Pen,
  afterGroup?: (index: number, time: number) => void
): number {
  const total = groups.flat().reduce((length, contour) => length + contour.pixels, 0)
  if (!total) return at

  const speed = total / seconds
  let time = at

  groups.forEach((contours, index) => {
    contours.forEach((contour) => {
      const start = contour.at(0)
      const travel = time === at ? 0.35 : TRAVEL
      tl.to(pen, { x: start.x, y: start.y, duration: travel, ease: 'power2.inOut', onUpdate: move }, time)
      time += travel

      const duration = contour.pixels / speed
      tl.to(
        contour.path,
        {
          strokeDashoffset: 0,
          duration,
          ease: 'none',
          onUpdate(this: gsap.core.Tween) {
            const point = contour.at(this.progress())
            pen.x = point.x
            pen.y = point.y
            move()
          },
        },
        time
      )
      time += duration
    })
    afterGroup?.(index, time)
  })

  return time
}

/** Swings a compass arm once around the avatar while its circle is drawn. */
function addCompass(tl: gsap.core.Timeline, compass: Compass | null, pen: Point, move: Move, at: number): number {
  if (!compass) return at

  const { circle, arm, cx, cy, r, start } = compass
  const swing = (angle: number) => {
    pen.x = cx + r * Math.cos(angle)
    pen.y = cy + r * Math.sin(angle)
    arm.setAttribute('x2', String(pen.x))
    arm.setAttribute('y2', String(pen.y))
    move()
  }

  tl.to(pen, { x: cx + r * Math.cos(start), y: cy + r * Math.sin(start), duration: 0.35, ease: 'power3.inOut', onUpdate: move }, at)
    .to(arm, { opacity: 1, duration: 0.2 }, at + 0.3)
    .to(
      circle,
      {
        strokeDashoffset: 0,
        duration: 0.75,
        ease: 'power2.inOut',
        onUpdate(this: gsap.core.Tween) {
          swing(start + Math.PI * 2 * this.ratio)
        },
      },
      at + 0.35
    )

  return at + 1.1
}

/** The pen returns home, the cross hairs run out to the frame and the reticle locks on. */
function addTarget(
  tl: gsap.core.Timeline,
  target: Target,
  leader: HTMLElement | null,
  pen: Point,
  move: Move,
  at: number
): number {
  tl.to(pen, { x: target.x, y: target.y, duration: 0.3, ease: 'power3.inOut', onUpdate: move }, at)
    .to(target.hairs, { strokeDashoffset: 0, duration: 0.6, ease: 'expo.out' }, at + 0.25)
    .to(target.reticle, { opacity: 1, scale: 1, rotate: 0, duration: 0.55, ease: 'back.out(2.2)' }, at + 0.3)
  if (leader) tl.to(leader, { scaleX: 1, duration: 0.6, ease: 'expo.out' }, at + 0.45)
  typeLabels(tl, target.labels, at + 0.45)
  return at + 0.7
}

/** Types each label in, one character at a time, in a quick cascade. */
function typeLabels(tl: gsap.core.Timeline, labels: SVGTextElement[], at: number) {
  labels.forEach((label, index) => {
    const text = label.textContent ?? ''
    const typed = { count: 0 }
    const begin = at + index * 0.06
    tl.set(label, { opacity: 1 }, begin).to(
      typed,
      {
        count: text.length,
        duration: 0.2 + text.length * 0.008,
        ease: 'none',
        onStart: () => {
          label.textContent = ''
        },
        onUpdate: () => {
          label.textContent = text.slice(0, Math.round(typed.count))
        },
      },
      begin
    )
  })
}
