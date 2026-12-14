// The work beside the migration plate's move: the theme the four sites left
// becoming Gutenberg blocks, and the three maintained sites taking their
// updates. Each part puts itself in its starting pose and adds its motion to
// the plate's timeline (migration-motion.ts).
import { gsap } from '@/lib/motion/scroll'
import { all, LATER, light, one, ride } from './plate-motion'

/** Which of the theme's lines go across with each block. */
const TEMPLATES = [[0, 1], [2], [3, 4]]
/** Seconds from a block's templates setting off to the block landing. */
export const CONVERTING = 1.1
/** Seconds the blocks hold between trading places. */
const SHUFFLE_EVERY = 2.6
/** Seconds between each maintained site's updates, and before its first. */
const UPDATE_EVERY = [2.9, 3.7, 4.6]
const UPDATE_FROM = [0.4, 1.5, 2.6]

export function themeToBlocks(art: SVGGElement) {
  const doc = one(art, '[data-theme-doc]')
  const templates = all(art, '[data-theme-line]')
  const arrow = one<SVGPathElement>(art, '[data-theme-arrow]')
  const arrowHead = one(art, '[data-theme-head]')
  const pen = one<SVGCircleElement>(art, '[data-theme-pen]')
  const blocks = all<SVGGElement>(art, '[data-block]').map((block) => ({
    block,
    rect: one<SVGRectElement>(block, 'rect'),
    label: block.querySelector('[data-block-label]'),
  }))
  const slotY = (k: number) => Number(blocks[k]?.rect.getAttribute('y') ?? 0)
  const slotStep = slotY(1) - slotY(0)

  return {
    count: blocks.length,

    pose() {
      doc.classList.remove('is-retired')
      templates.forEach((line) => line.classList.remove('is-retired'))
      light(templates, false)
      arrow.classList.add('is-waiting')
      gsap.set([arrowHead, pen], { opacity: 0 })
      blocks.forEach(({ block, rect, label }) => {
        rect.classList.add('is-waiting')
        light(rect, false)
        gsap.set(block, { x: 0, y: 0 })
        if (label) gsap.set(label, { opacity: 0 })
      })
    },

    /** Block `k`'s templates go across from `at`, and land as the block. */
    convert(tl: gsap.core.Timeline, k: number, at: number) {
      const { block, rect, label } = blocks[k]
      const lines = (TEMPLATES[k] ?? []).map((index) => templates[index]).filter(Boolean)
      const lands = at + 0.65
      if (k === 0) {
        tl.call(() => arrow.classList.remove('is-waiting'), [], at).to(arrowHead, { opacity: 1, duration: 0.25 }, at)
      }
      tl.call(() => light(lines, true), [], at)
        .set(pen, { opacity: 1 }, at + 0.15)
        .add(ride(pen, arrow, { duration: 0.5 }), at + 0.15)
        .set(pen, { opacity: 0 }, lands)
        .call(
          () => {
            light(lines, false)
            lines.forEach((line) => line.classList.add('is-retired'))
            rect.classList.remove('is-waiting')
          },
          [],
          lands
        )
        .fromTo(block, { y: -10 }, { y: 0, duration: CONVERTING - 0.65, ease: 'back.out(2.2)', ...LATER }, lands)
      if (label) tl.to(label, { opacity: 1, duration: 0.3 }, lands + 0.15)
    },

    /** The theme, emptied, is struck out. */
    retire() {
      doc.classList.add('is-retired')
    },

    /**
     * The blocks trading places now and then, one dragged past its
     * neighbour, as in the editor: adjacent swaps that come back round to
     * where they started, so the loop is seamless.
     */
    shuffle() {
      const shuffle = gsap.timeline({ repeat: -1 })
      if (blocks.length < 2) return shuffle
      const slotOf = blocks.map((_, k) => k)
      const swaps = Array.from({ length: blocks.length * (blocks.length - 1) }, (_, k) => k % (blocks.length - 1))
      swaps.forEach((slot, n) => {
        const t = (n + 1) * SHUFFLE_EVERY
        const downIndex = slotOf.indexOf(slot)
        const upIndex = slotOf.indexOf(slot + 1)
        const [down, up] = [blocks[downIndex], blocks[upIndex]]
        slotOf[downIndex] = slot + 1
        slotOf[upIndex] = slot
        shuffle
          .call(() => light(up.rect, true), [], t)
          .to(up.block, { x: 8, duration: 0.2, ease: 'power2.out' }, t)
          .to(up.block, { y: (slot - upIndex) * slotStep, duration: 0.45, ease: 'power2.inOut' }, t + 0.15)
          .to(down.block, { y: (slot + 1 - downIndex) * slotStep, duration: 0.45, ease: 'power2.inOut' }, t + 0.15)
          .to(up.block, { x: 0, duration: 0.25, ease: 'power2.in' }, t + 0.6)
          .call(() => light(up.rect, false), [], t + 0.85)
      })
      return shuffle
    },
  }
}

export function maintainedSites(art: SVGGElement) {
  const keeps = all<SVGGElement>(art, '[data-keep]').map((keep) => {
    const mark = one<SVGGElement>(keep, '[data-keep-mark]')
    const ticks = all(keep, '[data-keep-tick]')
    const run = Number(ticks[0]?.getAttribute('data-keep-tick') ?? 0)
    return { mark, origin: mark.getAttribute('data-keep-mark') ?? '0 0', ticks, gap: run / Math.max(1, ticks.length - 1) }
  })

  /**
   * A site's releases `s` of the way from one gap to the next: the newest
   * fades in by the mark, the oldest out past the end. At 1 they stand as at
   * 0, a gap on, so an update can repeat without a seam.
   */
  const place = ({ ticks, gap }: (typeof keeps)[number], s: number) => {
    const last = ticks.length - 1
    ticks.forEach((tick, k) => {
      const p = k + s
      tick.setAttribute('transform', `translate(${(p * gap).toFixed(1)} 0)`)
      tick.style.opacity = String(Math.max(0, Math.min(1, p, last + 1 - p)))
    })
  }

  return {
    pose() {
      keeps.forEach((keep) => {
        place(keep, 0)
        light(keep.ticks, false)
        gsap.set(keep.mark, { rotation: 0, svgOrigin: keep.origin })
      })
    },

    /** Each site taking its updates, at its own pace, for as long as the plate plays. */
    timeline() {
      const tl = gsap.timeline()
      keeps.forEach((keep, i) => {
        const every = UPDATE_EVERY[i % UPDATE_EVERY.length]
        const step = { s: 0 }
        const newest = keep.ticks[0]
        const update = gsap
          .timeline({ repeat: -1 })
          .call(() => light(newest, true), [], 0)
          .to(step, { s: 1, duration: 0.7, ease: 'power2.inOut', onUpdate: () => place(keep, step.s) }, 0)
          .fromTo(keep.mark, { rotation: 0, svgOrigin: keep.origin }, { rotation: 360, duration: 0.7, ease: 'power2.inOut' }, 0)
          .call(() => light(newest, false), [], Math.min(every - 0.1, 1.6))
          .set({}, {}, every)
        tl.add(update, UPDATE_FROM[i % UPDATE_FROM.length])
      })
      return tl
    },
  }
}
