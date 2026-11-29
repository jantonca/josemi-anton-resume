// The Contact sheet's run, from the opening scan to the plane aimed on its
// protractor. The scan prints the sheet seen straight down; the view tips;
// the corners and then the edges are folded to the centre line, the left
// a little ahead of the right as a hand would; the sheet is folded in half
// and the wings come down; last, the view swings behind the plane, the
// camera draws back and the protractor is drawn round it. Lengths are in
// viewport heights of scroll when pinned. Pure.
import { FOLDS } from './fold.ts'
import { AIMING, FOLDING, PLAN } from './scene.ts'
import { mixViews, type View } from '../projection.ts'

export interface Moment {
  /** How far the opening scan has crossed the stage, 0 to 1. */
  scan: number
  view: View
  /** Each fold's share, in the order they are applied (FOLDS). */
  folds: number[]
  /** 0 on the desk, 1 held over it, ready. */
  lift: number
  /** The camera: 0 on the sheet, 1 on the protractor. */
  zoom: number
  /** How much of the protractor is drawn. */
  dial: number
  /** The fold whose crease is shown, or null. */
  guide: number | null
  /** The instruction on show: 0 to 3 the folds, 4 aiming; -1 before the first. */
  step: number
}

/** Each stage's share of the run, in order. */
export const SPANS = { scan: 0.9, tip: 0.45, corners: 0.7, edges: 0.7, halves: 0.55, wings: 0.55, aim: 0.9, hold: 0.3 }
type Stage = keyof typeof SPANS
const STAGES = Object.keys(SPANS) as Stage[]

/** Which folds each fold stage makes: two crease at once, the second starting LAG behind. */
const PAIRS = { corners: [0, 1], edges: [2, 3], halves: [6, 7], wings: [4, 5] } as const
const LAG = 0.35

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
export const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

/** The folds' shares with each fold stage `shares` of the way made: the stagger a run and a replay share. */
export function foldsAt(shares: { corners: number; edges: number; halves: number; wings: number }): number[] {
  const folds = FOLDS.map(() => 0)
  ;(Object.keys(PAIRS) as (keyof typeof PAIRS)[]).forEach((stage) => {
    const [first, second] = PAIRS[stage]
    // The halves and the wings go together, so the plane stays symmetrical.
    const lag = stage === 'corners' || stage === 'edges' ? LAG : 0
    folds[first] = easeInOut(clamp01(shares[stage] / (1 - lag)))
    folds[second] = easeInOut(clamp01((shares[stage] - lag) / (1 - lag)))
  })
  return folds
}

/** The fold whose crease shows while a fold stage is `share` of the way made. */
function guideOf(stage: keyof typeof PAIRS, share: number): number {
  const [first, second] = PAIRS[stage]
  // The wings are drawn by the right one, nearer the reader.
  if (stage === 'wings') return second
  return stage === 'halves' || share < 1 - LAG ? first : second
}

export interface SendSequence {
  /** Total run, in viewport heights. */
  length: number
  at(progress: number): Moment
}

export function createSendSequence(): SendSequence {
  const length = STAGES.reduce((sum, stage) => sum + SPANS[stage], 0)
  const starts = new Map<Stage, number>()
  STAGES.reduce((at, stage) => {
    starts.set(stage, at)
    return at + SPANS[stage]
  }, 0)

  return {
    length,
    at(progress) {
      const run = clamp01(progress) * length
      const share = (stage: Stage) => clamp01((run - (starts.get(stage) ?? 0)) / SPANS[stage])
      const current = STAGES.find((stage) => run < (starts.get(stage) ?? 0) + SPANS[stage]) ?? 'hold'
      const [tip, aim] = [share('tip'), share('aim')]
      const fold = { corners: share('corners'), edges: share('edges'), halves: share('halves'), wings: share('wings') }

      let guide: number | null = null
      if (current === 'tip' && tip > 0.5) guide = guideOf('corners', 0)
      if (current in PAIRS) guide = guideOf(current as keyof typeof PAIRS, fold[current as keyof typeof PAIRS])
      const steps: Record<Stage, number> = {
        scan: -1,
        tip: tip > 0.5 ? 0 : -1,
        corners: 0,
        edges: 1,
        halves: 2,
        wings: 3,
        aim: 4,
        hold: 4,
      }

      return {
        scan: share('scan'),
        view: aim > 0 ? mixViews(FOLDING, AIMING, easeInOut(aim)) : mixViews(PLAN, FOLDING, easeInOut(tip)),
        folds: foldsAt(fold),
        lift: easeInOut(aim),
        // The camera draws back first; the protractor is drawn once it is nearly there, sweeping west to east.
        zoom: easeInOut(clamp01(aim / 0.6)),
        dial: clamp01((aim - 0.5) / 0.5),
        guide,
        step: steps[current],
      }
    },
  }
}
