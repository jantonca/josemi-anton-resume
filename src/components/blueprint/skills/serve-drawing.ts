// Where Supporting's drawing (RequestRoute.astro, ServeChart.astro) puts
// things, in the diagram's units, and where its render moves them
// (serve-render.ts). Across the top, Git and the deploy that lands in the
// cloud. Through the middle, the stack a request runs through, left to
// right: Node.js with its page cache, then WordPress, its REST API at its
// door, running on PHP with its object cache, and MySQL. Out on the upper
// lane, back on the lower. At the foot, a chart of every request's response
// time, one dot each, on a log scale laid out so that each layer stands over
// the times it typically answers in: the deeper a request has to go, the
// further right it lands. Drawn at build time and worked again in the
// browser, so both read it from here.
import type { NodePlace } from './diagram.ts'
import { measurePoly, type Pt } from '../plates/plate-marks.ts'

/** What answered a request: Node.js from its page cache, WordPress from its object cache, or a read from MySQL. */
export type Layer = 'node' | 'wordpress' | 'mysql'

export const LAYERS: Layer[] = ['node', 'wordpress', 'mysql']

/** The skill each layer is drawn as. */
export const SKILL_OF: Record<Layer, string> = { node: 'Node.js', wordpress: 'WordPress', mysql: 'MySQL' }

/** Where each skill's box goes; when it renders is the run's (serve-run.ts). */
export const PLACES: Record<string, NodePlace> = {
  Git: { x: 20, y: 14, w: 96, h: 44 },
  AWS: { x: 668, y: 60, w: 104, h: 36 },
  Azure: { x: 806, y: 60, w: 116, h: 36 },
  'Node.js': { x: 150, y: 116, w: 150, h: 62 },
  'REST APIs': { x: 400, y: 116, w: 130, h: 62 },
  WordPress: { x: 530, y: 116, w: 140, h: 62 },
  PHP: { x: 530, y: 186, w: 140, h: 34 },
  MySQL: { x: 770, y: 104, w: 120, h: 118, shape: 'drum' },
}

/** The reader's browser, outside the cloud. */
export const CLIENT = { x: 22, y: 112, w: 72, h: 76 }
/** The cloud the stack is deployed to, on AWS or Azure. */
export const CLOUD = { x: 130, y: 78, w: 840, h: 190 }

/** The lanes a request runs on: out along the upper, back along the lower. */
export const LANES = { out: 138, back: 160 }

/** The middle of a skill's box, across. */
export const middleOf = (skill: string) => PLACES[skill].x + PLACES[skill].w / 2

/** The boxes a request is out of sight in, being worked on, as spans across the drawing. */
export const BOXES: { skill: string; from: number; to: number }[] = ['Node.js', 'REST APIs', 'WordPress', 'MySQL'].map(
  (skill) => ({ skill, from: PLACES[skill].x, to: PLACES[skill].x + PLACES[skill].w })
)

/** The page cache under Node.js and the object cache under PHP: a row of slots each, filled with what they keep. */
export const CACHES: Record<'node' | 'wordpress', { x: number; y: number; w: number; h: number; slots: number }> = {
  node: { x: 150, y: 188, w: 150, h: 16, slots: 10 },
  wordpress: { x: 530, y: 230, w: 140, h: 14, slots: 10 },
}

// ---------- The chart ----------

/** The chart's axis, where dots fall into it from (the cloud's foot), and the dots, stacked `cell` apart. */
export const CHART = { left: 40, right: 980, base: 522, top: 300, from: CLOUD.y + CLOUD.h + 6, cell: 8, dot: 3.2 }

/**
 * The log scale, pinned so the layers' typical response times fall under
 * their boxes: 10 ms under Node.js, 75 ms under WordPress. MySQL's middle
 * then reads about 260 ms. A layout, not a law: the dots fall where their
 * times put them.
 */
const PIN = { ms: 10, x: middleOf('Node.js') }
const PER_DECADE = (middleOf('WordPress') - PIN.x) / Math.log10(75 / PIN.ms)

/** Where a response time in milliseconds lies across the chart. */
export const xOf = (ms: number) => PIN.x + PER_DECADE * Math.log10(ms / PIN.ms)
/** The response time that lies at `x` across the chart. */
export const msOf = (x: number) => PIN.ms * 10 ** ((x - PIN.x) / PER_DECADE)

/** The ticks the axis is read by, in milliseconds. */
export const TICKS = [10, 20, 50, 100, 200, 500]

/** The column a response time's dot stacks in, and the middle of a column across. */
export const columnOf = (ms: number) => Math.floor((xOf(ms) - CHART.left) / CHART.cell)
export const columnX = (column: number) => CHART.left + (column + 0.5) * CHART.cell
/** The middle of the `row`th dot up a column. */
export const rowY = (row: number) => CHART.base - (row + 0.5) * CHART.cell

/** The times the chart can show: a dot outside them would fall off its ends. */
export const RANGE: [number, number] = [msOf(CHART.left + CHART.cell), msOf(CHART.right - CHART.cell)]

// ---------- A request's way ----------

/** Where a request leaves the client and comes back to it. */
export const DOOR = CLIENT.x + CLIENT.w

/** The way a request answered by `layer` goes: out to the middle of its box, and back. */
export function routeOf(layer: Layer): Pt[] {
  const turn = middleOf(SKILL_OF[layer])
  return [
    [DOOR, LANES.out],
    [turn, LANES.out],
    [turn, LANES.back],
    [DOOR, LANES.back],
  ]
}

export const ROUTES: Record<Layer, ReturnType<typeof measurePoly>> = {
  node: measurePoly(routeOf('node')),
  wordpress: measurePoly(routeOf('wordpress')),
  mysql: measurePoly(routeOf('mysql')),
}

/** How far along `layer`'s way, as a share of it, a request crosses `x`: on its way out, or on its way back. */
export function alongOf(layer: Layer, x: number, back: boolean): number {
  const turn = middleOf(SKILL_OF[layer])
  const out = x - DOOR
  return (back ? 2 * (turn - DOOR) + (LANES.back - LANES.out) - out : out) / ROUTES[layer].length
}

/** How far along `layer`'s way a request passes back out of `skill`'s box, with its answer. */
export const leavesBack = (layer: Layer, skill: string) => alongOf(layer, PLACES[skill].x, true)

/** How far along `layer`'s way a request turns back: halfway across between the lanes. */
export const turnOf = (layer: Layer) =>
  (middleOf(SKILL_OF[layer]) - DOOR + (LANES.back - LANES.out) / 2) / ROUTES[layer].length

/** The box a point on a lane is inside, or null in a gap between them. */
export function boxAt([x]: Pt): string | null {
  return BOXES.find(({ from, to }) => x >= from && x <= to)?.skill ?? null
}

/** The gaps a request crosses in the open, from the client to Node.js and between boxes set apart. */
export const GAPS: [number, number][] = [
  [DOOR, PLACES['Node.js'].x],
  ...BOXES.slice(1)
    .map(({ from }, k): [number, number] => [BOXES[k].to, from])
    .filter(([a, b]) => b > a),
]
