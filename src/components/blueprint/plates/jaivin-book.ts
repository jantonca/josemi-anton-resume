// The open book on the Linda Jaivin plate, in three dimensions: its two
// pages rising out of the gutter, and the leaf that turns between them,
// lifted by its foot corner so the corner leads and then, as it falls, the
// edge trails. Seen through the sheets' parallel projection. The leaf is
// drawn as patches laid far to near, each showing whichever face it turns to
// the reader, so a curled page hides itself where it should; its shadow
// falls on the pages beneath. Pure, so the build draws what the browser draws.
import { projectView, towardReader, type V3, type View } from '../projection.ts'
import { PAGE, PENS, type PageMarks, type PageSide } from './jaivin-spread.ts'
import type { Mark } from './path-pool.ts'
import { r1, type Pt } from './plate-marks.ts'

const VIEW: View = { azimuth: -34, tilt: 56 }
const TOWARD = towardReader(VIEW)

/** Where the drawing's origin, the gutter at mid-height, lands on the plate, and plate units per book unit. */
const FRAME = { x: 330, y: 300, scale: 1.55 }

/** How the pages rise out of the gutter: the angle they leave it at, how soon they flatten, how deep it is. */
const GUTTER = { angle: 0.8, reach: 10, depth: 2 }
/** Samples across a page, and rows down the leaf, its geometry is worked out at. */
const SAMPLES = 24
const ROWS = 6
/** The leaf's patches: strips across it, bands down it. */
const STRIPS = 12
const BANDS = 3
/** How far the leaf's edge leads, then trails, in radians, and how much more at the foot than the head. */
const BEND = 1.45
const LEAD = 1.3
/** The light the leaf's shadow falls by: from above, behind the reader's left shoulder. */
const LIGHT: V3 = [0.32, 0.42, -1]

const { width: W, height: H } = PAGE

/** How far through its turn the next leaf lies at rest: lifted at its foot corner, ready to turn. */
export const REST_LIFT = 0.05

/** A plate point for a book point: east, north, up. */
export function project(p: V3): Pt {
  const [x, y] = projectView(VIEW, p)
  return [FRAME.x + x * FRAME.scale, FRAME.y + y * FRAME.scale]
}

const pathOf = (points: Pt[]) => points.map(([x, y], k) => `${k ? 'L' : 'M'}${r1(x)} ${r1(y)}`).join('')

/** A page's slope out of the gutter, `s` along it. */
const lying = (s: number) => GUTTER.angle * Math.exp(-s / GUTTER.reach)

/** A section across a page, as it leaves the gutter at `angle(s)`: east and up at each sample. */
function section(angle: (s: number) => number): Pt[] {
  const step = W / SAMPLES
  const points: Pt[] = [[0, -GUTTER.depth]]
  for (let k = 0; k < SAMPLES; k += 1) {
    const a = angle((k + 0.5) * step)
    const [x, z] = points[k]
    points.push([x + Math.cos(a) * step, z + Math.sin(a) * step])
  }
  return points
}


/** Reads a point `s` along a section. */
function along(points: Pt[], s: number): Pt {
  const f = Math.min(SAMPLES, Math.max(0, (s / W) * SAMPLES))
  const k = Math.min(SAMPLES - 1, Math.floor(f))
  const [a, b] = [points[k], points[k + 1]]
  return [a[0] + (b[0] - a[0]) * (f - k), a[1] + (b[1] - a[1]) * (f - k)]
}

/** A surface: the book point at `s` from the gutter and `v` down from the head. */
export type Surface = (s: number, v: number) => V3

const LYING = section(lying)
/** Height of the pages where they lie flat. */
const PAGE_TOP = LYING[SAMPLES][1]

/** The page lying on `side`. */
export function pageSurface(side: PageSide): Surface {
  const sign = side === 'recto' ? 1 : -1
  return (s, v) => {
    const [x, z] = along(LYING, s)
    return [sign * x, H / 2 - v, z]
  }
}

const smooth = (t: number) => t * t * (3 - 2 * t)
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

/**
 * The leaf `t` of the way through its turn, 0 lying on the right page, 1 on
 * the left. Its root swings over the gutter while the rest bends: the edge
 * leads early, more at the foot where it is lifted, and trails late; at both
 * ends it lies exactly as the page it leaves or lands on.
 */
export function leafSurface(t: number): Surface {
  const over = smooth(clamp01((t - 0.06) / 0.88))
  // Leads until a little past upright, then trails.
  const bend = BEND * Math.sin(Math.PI * t) ** 0.8 * Math.cos(Math.PI * t ** 1.27)
  const rows = Array.from({ length: ROWS + 1 }, (_, j) => {
    const foot = j / ROWS - 0.5
    return section((s) => {
      const rest = lying(s)
      return rest + over * (Math.PI - 2 * rest) + bend * (s / W) ** 1.5 * (1 + LEAD * foot)
    })
  })
  return (s, v) => {
    const f = Math.min(ROWS, Math.max(0, (v / H) * ROWS))
    const j = Math.min(ROWS - 1, Math.floor(f))
    const [a, b] = [along(rows[j], s), along(rows[j + 1], s)]
    const m = f - j
    return [a[0] + (b[0] - a[0]) * m, H / 2 - v, a[1] + (b[1] - a[1]) * m]
  }
}

/** Where a page point falls in the surface's terms, for a page lying on `side`. */
const toSurface = (side: PageSide, [px, py]: Pt): Pt => [side === 'recto' ? px : W - px, py]

interface Rect {
  s0: number
  s1: number
  v0: number
  v1: number
}

/** The part of segment a–b inside `rect`, in surface terms, or null (Liang–Barsky). */
function clip([ax, ay]: Pt, [bx, by]: Pt, { s0, s1, v0, v1 }: Rect): [Pt, Pt] | null {
  const [dx, dy] = [bx - ax, by - ay]
  let [enter, leave] = [0, 1]
  const checks: [number, number][] = [
    [-dx, ax - s0],
    [dx, s1 - ax],
    [-dy, ay - v0],
    [dy, v1 - ay],
  ]
  for (const [p, q] of checks) {
    if (p === 0) {
      if (q < 0) return null
      continue
    }
    const r = q / p
    if (p < 0) enter = Math.max(enter, r)
    else leave = Math.min(leave, r)
    if (enter > leave) return null
  }
  return [
    [ax + dx * enter, ay + dy * enter],
    [ax + dx * leave, ay + dy * leave],
  ]
}

/** How far, in plate units, a point may stray from a straight line and still be dropped from it. */
const STRAIGHT = 0.15

/** `points` without those that lie on the line between their neighbours: where the page is flat, its marks are straight. */
function straighten(points: Pt[]): Pt[] {
  const kept = [points[0]]
  for (let k = 1; k < points.length - 1; k += 1) {
    const [[ax, ay], [px, py], [bx, by]] = [kept[kept.length - 1], points[k], points[k + 1]]
    const length = Math.hypot(bx - ax, by - ay) || 1
    if (Math.abs((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / length > STRAIGHT) kept.push(points[k])
  }
  kept.push(points[points.length - 1])
  return kept
}

/** Plate points along a stretch of surface, close enough together to follow its bend. */
function trace(surface: Surface, [a, b]: [Pt, Pt]): Pt[] {
  const pieces = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]) / 3, Math.abs(b[1] - a[1]) / 12)))
  return straighten(
    Array.from({ length: pieces + 1 }, (_, k) => {
      const f = k / pieces
      return project(surface(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f))
    })
  )
}

const WHOLE: Rect = { s0: 0, s1: W, v0: 0, v1: H }

/** Where on a piece, in surface terms, `keep` holds: the stretches between the samples where it changes. */
function keepWhere([a, b]: [Pt, Pt], keep: (s: number, v: number) => boolean): [Pt, Pt][] {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]) / 1.5, Math.abs(b[1] - a[1]) / 6)))
  const at = (f: number): Pt => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
  const runs: [Pt, Pt][] = []
  let start: number | null = null
  for (let k = 0; k < steps; k += 1) {
    const [s, v] = at((k + 0.5) / steps)
    if (keep(s, v)) start ??= k / steps
    else if (start !== null) {
      runs.push([at(start), at(k / steps)])
      start = null
    }
  }
  if (start !== null) runs.push([at(start), b])
  return runs
}

type Pen = (typeof PENS)[number]

/**
 * Path data for each pen's marks, laid on `surface` as a page on `side`,
 * within `rect`, and only where `keep` holds when it is given.
 */
export function inkPage(
  marks: PageMarks,
  side: PageSide,
  surface: Surface,
  rect: Rect = WHOLE,
  keep?: (s: number, v: number) => boolean
) {
  const ink = {} as Record<Pen, string>
  for (const pen of PENS) {
    ink[pen] = marks[pen]
      .flatMap((stroke) =>
        stroke.slice(1).map((point, k) => clip(toSurface(side, stroke[k]), toSurface(side, point), rect))
      )
      .filter((piece): piece is [Pt, Pt] => piece !== null)
      .flatMap((piece) => (keep ? keepWhere(piece, keep) : [piece]))
      .map((piece) => pathOf(trace(surface, piece)))
      .join('')
  }
  return ink
}

/** A page's outline: head, outer edge and foot, back along the gutter. */
export function outline(surface: Surface, rect: Rect = WHOLE): Pt[] {
  const { s0, s1, v0, v1 } = rect
  const run = (from: Pt, to: Pt) => trace(surface, [from, to]).slice(1)
  return [
    project(surface(s0, v0)),
    ...run([s0, v0], [s1, v0]),
    ...run([s1, v0], [s1, v1]),
    ...run([s1, v1], [s0, v1]),
    ...run([s0, v1], [s0, v0]),
  ]
}

export const outlinePath = (surface: Surface, rect?: Rect) => `${pathOf(outline(surface, rect))}Z`

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** The leaf's patches, in surface terms: strips across it, bands down it. */
function patchRects(): Rect[] {
  return Array.from({ length: STRIPS * BANDS }, (_, k) => {
    const [i, j] = [Math.floor(k / BANDS), k % BANDS]
    return { s0: (i * W) / STRIPS, s1: ((i + 1) * W) / STRIPS, v0: (j * H) / BANDS, v1: ((j + 1) * H) / BANDS }
  })
}

export interface Patch {
  /** The face it turns to the reader at its centre: the front, lifted off the right page, or the back, landing on the left. */
  face: 'front' | 'back'
  /** Its paper, which hides what lies behind it. */
  fill: string
  /** Each pen's marks on whichever face it shows, point by point. */
  ink: Record<Pen, string>
  /** The stretches of the page's own edge it carries. */
  edge: string
}

/**
 * The leaf `t` of the way through its turn, as patches laid far to near.
 * Its front carries `front`, the right page it lifts off; its back `back`,
 * the left page it becomes.
 */
export function drawLeaf(t: number, front: PageMarks, back: PageMarks): Patch[] {
  const surface = leafSurface(t)
  /** Whether the front faces the reader at (s, v): the surface's tangents there, crossed. */
  const showsFront = (s: number, v: number) => {
    const [e, f] = [0.5, 2]
    const across = minus(surface(Math.min(W, s + e), v), surface(Math.max(0, s - e), v))
    const down = minus(surface(s, Math.min(H, v + f)), surface(s, Math.max(0, v - f)))
    return dot(cross(down, across), TOWARD) > 0
  }
  const showsBack = (s: number, v: number) => !showsFront(s, v)
  const patches: (Patch & { depth: number })[] = []
  for (const rect of patchRects()) {
    const [sc, vc] = [(rect.s0 + rect.s1) / 2, (rect.v0 + rect.v1) / 2]
    const centre = surface(sc, vc)
    const facing = [
      showsFront(sc, vc),
      ...[rect.s0, rect.s1].flatMap((s) => [rect.v0, rect.v1].map((v) => showsFront(s, v))),
    ]
    // The back is read from the other side, so its page runs the other way across the leaf.
    // Where the leaf's silhouette crosses a patch, each face's ink stops where that face turns away.
    let ink: Record<Pen, string>
    if (facing.every(Boolean)) ink = inkPage(front, 'recto', surface, rect)
    else if (!facing.some(Boolean)) ink = inkPage(back, 'verso', surface, rect)
    else {
      const [inkFront, inkBack] = [
        inkPage(front, 'recto', surface, rect, showsFront),
        inkPage(back, 'verso', surface, rect, showsBack),
      ]
      ink = Object.fromEntries(PENS.map((pen) => [pen, inkFront[pen] + inkBack[pen]])) as Record<Pen, string>
    }
    const edges: [Pt, Pt][] = []
    if (rect.v0 === 0) edges.push([[rect.s0, 0], [rect.s1, 0]])
    if (rect.v1 === H) edges.push([[rect.s0, H], [rect.s1, H]])
    if (rect.s1 === W) edges.push([[W, rect.v0], [W, rect.v1]])
    patches.push({
      face: facing[0] ? 'front' : 'back',
      fill: outlinePath(surface, rect),
      ink,
      edge: edges.map((piece) => pathOf(trace(surface, piece))).join(''),
      depth: dot(centre, TOWARD),
    })
  }
  return patches.sort((a, b) => a.depth - b.depth).map(({ depth: _depth, ...patch }) => patch)
}

/** How many patches a leaf is drawn in. */
export const PATCHES = STRIPS * BANDS

/** The shadow the leaf casts on the flat of the pages, `t` of the way through its turn. */
export function leafShadow(t: number): string {
  const surface = leafSurface(t)
  // Only what stands above the pages casts a shadow on them; the rest lies on them, and hides its own.
  const drop = ([x, y, z]: V3): V3 => {
    const reach = Math.max(0, z - PAGE_TOP) / -LIGHT[2]
    return [x + LIGHT[0] * reach, y + LIGHT[1] * reach, Math.min(z, PAGE_TOP)]
  }
  const shadow: Surface = (s, v) => drop(surface(s, v))
  // Cast a patch at a time, each wound the same way: where the curl folds over in the light, the
  // whole leaf's outline would cross itself and its fill cancel out, leaving a hole in the shadow.
  const raised = ({ s0, s1, v0, v1 }: Rect) =>
    [s0, (s0 + s1) / 2, s1].some((s) => [v0, (v0 + v1) / 2, v1].some((v) => surface(s, v)[2] > PAGE_TOP + 0.01))
  return patchRects()
    // A patch still lying on the pages casts its shadow under itself, out of sight.
    .filter(raised)
    .map((rect) => {
      const points = outline(shadow, rect)
      return `${pathOf(signedArea(points) < 0 ? points.reverse() : points)}Z`
    })
    .join('')
}

/** Twice the area inside `points`, positive when they run clockwise on the plate. */
function signedArea(points: Pt[]): number {
  return points.reduce((sum, [x, y], k) => {
    const [nx, ny] = points[(k + 1) % points.length]
    return sum + x * ny - nx * y
  }, 0)
}

/** The leaf's patches as marks for a path pool, far to near: paper, each pen's ink, its own edge. */
export function leafMarks(patches: Patch[]): Mark[] {
  return patches.flatMap((patch) => [
    { cls: 'pl-leaf', d: patch.fill },
    ...PENS.map((pen) => ({ cls: `pl-${pen}`, d: patch.ink[pen] })),
    { cls: 'pl-line', d: patch.edge },
  ])
}

/**
 * The leaf at rest, `t` of the way through its turn, as the same six kinds
 * of mark a patch writes, for the whole leaf at once. At rest it shows only
 * its front and does not cross itself, so it needs no patches: the drawing
 * ships six paths, not two hundred, and the pool takes them over when the
 * leaf first moves.
 */
export function restingLeafMarks(t: number, front: PageMarks): Mark[] {
  const surface = leafSurface(t)
  const ink = inkPage(front, 'recto', surface)
  const edges: [Pt, Pt][] = [
    [
      [0, 0],
      [W, 0],
    ],
    [
      [W, 0],
      [W, H],
    ],
    [
      [W, H],
      [0, H],
    ],
  ]
  return [
    { cls: 'pl-leaf', d: outlinePath(surface) },
    ...PENS.map((pen) => ({ cls: `pl-${pen}`, d: ink[pen] })),
    { cls: 'pl-line', d: edges.map((piece) => pathOf(trace(surface, piece))).join('') },
  ]
}

/** The board's top, under the page block. */
const BASE = -GUTTER.depth - 1
const BOARD = { overhang: 4, thickness: 2.2 }

/** The book under its pages: the boards, the page block's foot and fore-edge with its leaves, the gutter's centre line. */
export function bookBlock() {
  const reach = LYING[SAMPLES][0]
  const at = (east: number, north: number, up: number) => project([east, north, up])
  const foot = -H / 2
  const board = { east: reach + BOARD.overhang, north: H / 2 + BOARD.overhang }
  const corners = (up: number): Pt[] => [
    at(-board.east, board.north, up),
    at(board.east, board.north, up),
    at(board.east, -board.north, up),
    at(-board.east, -board.north, up),
  ]
  const top = corners(BASE)
  const under = corners(BASE - BOARD.thickness)

  // The page block's foot, each side: the bottom page's edge in section, down to the board.
  const footFace = (sign: number) => {
    const edge = LYING.map(([x, z]) => at(sign * x, foot, z))
    return `${pathOf([...edge, at(sign * reach, foot, BASE), at(0, foot, BASE)])}Z`
  }
  const leaves = [0.35, 0.7]
    .flatMap((share) =>
      [-1, 1].map((sign) => pathOf(LYING.map(([x, z]) => at(sign * x, foot, BASE + (z - BASE) * share))))
    )
    .join('')
  const foreEdge = `${pathOf([
    at(reach, H / 2, PAGE_TOP),
    at(reach, foot, PAGE_TOP),
    at(reach, foot, BASE),
    at(reach, H / 2, BASE),
  ])}Z`
  const foreLeaves = [0.35, 0.7]
    .map((share) => {
      const up = BASE + (PAGE_TOP - BASE) * share
      return pathOf([at(reach, H / 2, up), at(reach, foot, up)])
    })
    .join('')

  return {
    board: `${pathOf(top)}Z`,
    // The board's own thickness, on the two sides that face the reader.
    boardEdges: pathOf([top[1], under[1], under[2], under[3], top[3]]) + pathOf([top[2], under[2]]),
    block: footFace(-1) + footFace(1) + foreEdge,
    leaves: leaves + foreLeaves,
    gutter: pathOf([at(0, H / 2 + 16, -GUTTER.depth), at(0, foot - 16, -GUTTER.depth)]),
  }
}
