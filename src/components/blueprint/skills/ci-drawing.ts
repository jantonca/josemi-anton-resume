// Where Architecture & Quality's drawing puts things (CiPipeline.astro), in
// the diagram's units, and where its render moves them (ci-render.ts). Across
// the top, the system under change: the architecture's layers, each
// importing only those to its right, and the component library. Through the
// middle, the gates a change goes through, joined by the track it travels.
// At the foot, CI/CD: the runners the pipeline is written for, and a chart
// of one run's jobs against the clock. Drawn at build time and worked again
// in the browser, so both read it from here.
import { JOBS, LENGTH, SCHEDULE, STAGES, TRANSIT, type JobId } from './ci-run.ts'
import type { NodePlace, Window } from './diagram.ts'
import { measurePoly, type Pt } from '../plates/plate-marks.ts'

/** A share of a stage's window, for marks that ink in turn within it. */
const part = ([a, b]: Window, from: number, to: number): Window => [a + (b - a) * from, a + (b - a) * to]

/** The system and the rig ink in their stages; the gates ink as their jobs run. */
export const PLACES: Record<string, NodePlace> = {
  'Frontend Architecture': { x: 40, y: 24, w: 420, h: 128, align: 'start', at: part(STAGES.system, 0, 0.6) },
  'Reusable Component Systems': { x: 490, y: 24, w: 470, h: 128, align: 'start', at: part(STAGES.system, 0.4, 1) },
  'Engineering Standards': { x: 40, y: 248, w: 165, h: 84 },
  Vitest: { x: 240, y: 200, w: 130, h: 64 },
  Jest: { x: 240, y: 316, w: 130, h: 64 },
  Playwright: { x: 406, y: 248, w: 150, h: 84 },
  'Web Performance': { x: 590, y: 248, w: 170, h: 84 },
  'Code Review': { x: 794, y: 248, w: 166, h: 84 },
  'CI/CD': { x: 40, y: 400, w: 920, h: 148, align: 'start', at: part(STAGES.rig, 0, 0.6) },
  'GitHub Actions': { x: 60, y: 446, w: 200, h: 42, at: part(STAGES.rig, 0.3, 0.8) },
  'Bitbucket Pipelines': { x: 60, y: 496, w: 200, h: 42, at: part(STAGES.rig, 0.4, 1) },
}

/** The skills that are gates, by the job each runs. */
export const GATES: Record<string, JobId> = {
  'Engineering Standards': 'lint',
  Vitest: 'vitest',
  Jest: 'jest',
  Playwright: 'e2e',
  'Web Performance': 'perf',
  'Code Review': 'review',
}
/** The skills the system and the rig are drawn as: they ink in their stage, not by a gate. */
export const SYSTEM = ['Frontend Architecture', 'Reusable Component Systems']
export const RIG = ['CI/CD', 'GitHub Actions', 'Bitbucket Pipelines']

/** A gate's status ring, in its box's top right corner. */
export const ringOf = ({ x, y, w }: NodePlace): Pt => [x + w - 15, y + 15]

/**
 * What each gate shows of its job, along the foot of its box, filled as the
 * job runs: lint goes file by file, the unit runners test by test, the
 * end-to-end run step by step (a pointer clicking through), the performance
 * check measures against its budget; review is signed off with a stamp.
 */
export const STRIPS = {
  lint: Array.from({ length: 14 }, (_, k): Pt => [56 + k * 8.5, 322]),
  vitest: Array.from({ length: 12 }, (_, k): Pt => [256 + k * 9, 252]),
  jest: Array.from({ length: 8 }, (_, k): Pt => [256 + k * 9, 368]),
  e2e: Array.from({ length: 5 }, (_, k): Pt => [426 + k * 25, 322]),
  perf: { from: 606, to: 744, y: 322, budget: 0.8, measured: 0.6 },
}
/** The approval stamp, centred where it lands across review's foot, and its tilt. */
export const STAMP = { at: [838, 333] as Pt, w: 88, h: 22, tilt: -6 }

// ---------- The system ----------

/** The architecture's layers, left to right, and the row both top boxes draw their parts on. */
export const LAYERS = ['app', 'features', 'shared', 'ui'].map((name, k) => ({ name, x: 60 + k * 100, w: 80 }))
export const ROW = { y: 98, h: 40 }
/** The component library's parts. */
export const PARTS = [0, 1, 2, 3, 4, 5].map((k) => 512 + k * 74)

const top = (name: string): Pt => {
  const layer = LAYERS.find((each) => each.name === name)
  if (!layer) throw new Error(`No layer ${name}`)
  return [layer.x + layer.w / 2, ROW.y]
}
/** An import between two layers, arched over those between, from the importer to what it imports. */
function arch(from: string, to: string): string {
  const [[x1, y], [x2]] = [top(from), top(to)]
  const rise = 32
  return `M${x1} ${y}C${x1} ${y - rise} ${x2} ${y - rise} ${x2} ${y}`
}
/** The change. Its wrong import: ui reaching back into features. Its fix: features hands ui what it needs. */
export const WRONG = arch('ui', 'features')
export const RIGHT = arch('features', 'ui')
/** Each import's arrowhead, coming down onto what it imports. */
const into = (name: string): Pt[] => [
  [top(name)[0], ROW.y - 10],
  top(name),
]
export const WRONG_HEAD = into('features')
export const RIGHT_HEAD = into('ui')
/** Where the wrong import is crossed through, at the top of its arch. */
export const STRIKE: Pt = [(top('ui')[0] + top('features')[0]) / 2, ROW.y - 24]
/** The revision cloud round the change, and the delta that numbers it, set in the gutter beside it. */
export const CLOUD = { left: 150, top: 68, right: 449, bottom: 145 }
export const DELTA: Pt = [475, 72]

/** A revision cloud: scallops bowed out round a box, about `chord` apart. */
export function cloudPath({ left, top, right, bottom }: typeof CLOUD, chord = 13): string {
  const corners: Pt[] = [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
  ]
  let d = `M${left} ${top}`
  corners.forEach((from, k) => {
    const to = corners[(k + 1) % 4]
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    const count = Math.max(1, Math.round(length / chord))
    const step = length / count
    const radius = (step * 0.62).toFixed(1)
    for (let n = 1; n <= count; n += 1) {
      const x = from[0] + ((to[0] - from[0]) * n) / count
      const y = from[1] + ((to[1] - from[1]) * n) / count
      // Clockwise round the box, so each arc swept clockwise bows outwards.
      d += `A${radius} ${radius} 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}`
    }
  })
  return d
}

// ---------- The chart ----------

/** One run's jobs against the clock: a lane each, time running right, with a label column. */
export const CHART = { label: 296, left: 356, right: 940, top: 420, lane: 17, bar: 7, axis: 536 }
export const LANES: JobId[] = JOBS.map(({ id }) => id)
/** Where `t` seconds into a run falls on the chart. */
export const clockX = (t: number) => CHART.left + (t / LENGTH) * (CHART.right - CHART.left)
/** The middle of a job's lane. */
export const laneY = (job: JobId) => {
  const k = LANES.indexOf(job)
  if (k < 0) throw new Error(`No lane for ${job}`)
  return CHART.top + k * CHART.lane
}
/** A job's bar: where it starts and ends on the chart, and the middle of its lane. */
export const barOf = (job: JobId) => ({ x1: clockX(SCHEDULE[job][0]), x2: clockX(SCHEDULE[job][1]), y: laneY(job) })

// ---------- The pipeline ----------

/** The way the change travels into a gate, from the gate before it or from the push. */
export interface Leg {
  from: JobId | 'push'
  to: JobId
  points: Pt[]
  /** Where a change that clears its gate first waits for the other at a join: a point of the leg. */
  wait?: number
}

const deploy = barOf('deploy')
export const LEGS: Leg[] = [
  // From the change, along the line every change runs on, down into the first gate.
  { from: 'push', to: 'lint', points: [[318, 148], [318, 172], [166, 172], [166, 248]] },
  { from: 'lint', to: 'vitest', points: [[205, 290], [222, 290], [222, 232], [240, 232]] },
  { from: 'lint', to: 'jest', points: [[205, 290], [222, 290], [222, 348], [240, 348]] },
  { from: 'vitest', to: 'e2e', points: [[370, 232], [388, 232], [388, 290], [406, 290]], wait: 2 },
  { from: 'jest', to: 'e2e', points: [[370, 348], [388, 348], [388, 290], [406, 290]], wait: 2 },
  { from: 'e2e', to: 'perf', points: [[556, 290], [590, 290]] },
  { from: 'perf', to: 'review', points: [[760, 290], [794, 290]] },
  // Approved, down to the chart, where the deploy starts.
  { from: 'review', to: 'deploy', points: [[deploy.x1, 332], [deploy.x1, deploy.y]] },
]

/** The track as drawn; the push's way in is drawn apart, as a feed. */
export const TRACK = LEGS.filter(({ from }) => from !== 'push').map(({ points }) => points)
export const FEED = LEGS[0].points

// ---------- The change on its way ----------

export interface Token {
  /** Which leg it is on, and how far along it, 0 to 1; or riding the deploy bar. */
  leg: number
  along: number
}

const measured = LEGS.map(({ points }) => measurePoly(points))
/** How far along each leg its join is, as a share of the leg. */
const joins = LEGS.map(({ points, wait }, leg) =>
  wait === undefined ? 1 : measurePoly(points.slice(0, wait + 1)).length / measured[leg].length
)

/** The point `along` of the way down leg `leg`. */
export const pointOnLeg = (leg: number, along: number): Pt => measured[leg].at(along * measured[leg].length)

/**
 * Where the change is, `t` seconds into a run: on each leg it is travelling
 * or waiting on. It leaves a gate as the gate's job passes, and goes in as
 * the next job starts; a change that clears a gate before a join waits there
 * for the other. Inside a gate it is out of sight.
 */
export function tokensAt(t: number): Token[] {
  const tokens: Token[] = []
  LEGS.forEach(({ from, to, wait }, leg) => {
    const leaves = from === 'push' ? 0 : SCHEDULE[from][1]
    const arrives = SCHEDULE[to][0]
    if (t < leaves || t >= arrives) return
    if (wait === undefined) {
      tokens.push({ leg, along: (t - leaves) / (arrives - leaves) })
      return
    }
    // Out to the join and in from it at a plain transit's pace, waiting there between.
    const at = joins[leg]
    const [out, back] = [at * TRANSIT, (1 - at) * TRANSIT]
    const along = t - leaves < out ? (at * (t - leaves)) / out : t > arrives - back ? at + ((1 - at) * (t - arrives + back)) / back : at
    tokens.push({ leg, along: Math.min(1, along) })
  })
  return tokens
}

/** How much of leg `leg` the change has inked, `t` seconds into a run: as far as it has gone along it. */
export function legInked(leg: number, t: number): number {
  const { from, to } = LEGS[leg]
  const [leaves, arrives] = [from === 'push' ? 0 : SCHEDULE[from][1], SCHEDULE[to][0]]
  if (t < leaves) return 0
  if (t >= arrives) return 1
  return tokensAt(t).find((token) => token.leg === leg)?.along ?? 0
}

/** Every job in its lane on the chart, in the pipeline's order. */
export const BARS = JOBS.map(({ id }) => ({ job: id, ...barOf(id) }))
