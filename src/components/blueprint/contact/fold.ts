// The last sheet of the set, folded into a paper plane: a classic dart.
// The corners and then the edges are folded to the centre line, the sheet
// is folded in half and the wings are folded back down. Each fold turns the
// paper on one side of its crease about the crease, so the sheet is cut
// into facets along every crease, and each facet's place for any state of
// the folds is a chain of turns. Pure, so the build folds what the browser
// folds.
//
// The sheet lies on the desk, nose to the north: x east, y north, z up, in
// sheet units, the sheet two units wide. A fold's crease is given where it
// lies once the folds before it are flat, in the desk's plane.
import type { V3 } from '../projection.ts'

export type V2 = [number, number]

/** Half the sheet's width, and half its length: an A-series sheet. */
export const HALF_WIDTH = 1
export const HALF_LENGTH = Math.SQRT2

/** The sheet's outline, nose edge first, anticlockwise from the north-east corner. */
export const SHEET: V2[] = [
  [HALF_WIDTH, HALF_LENGTH],
  [-HALF_WIDTH, HALF_LENGTH],
  [-HALF_WIDTH, -HALF_LENGTH],
  [HALF_WIDTH, -HALF_LENGTH],
]

export interface Fold {
  /** Two points on the crease. */
  from: V2
  to: V2
  /** A point on the side that turns. */
  moving: V2
  /**
   * Its turn once made, in degrees. Positive lifts the moving side towards
   * the reader first (a valley fold); 180 lays it flat on the rest.
   */
  angle: number
  /** A fold this crease rides on once made, as the wings ride on their halves. */
  rides?: number
}

const NOSE: V2 = [0, HALF_LENGTH]
/** Where an edge folded to the centre line meets the sheet's side: the crease halves the 45° the corner fold left. */
const EDGE_Y = HALF_LENGTH - 1 / Math.tan(Math.PI / 8)
/** The body's depth at the tail, where each wing's crease meets it. */
const KEEL = 0.36
/** How far the halves stand up, and the wings come back down. */
export const HALF_ANGLE = 84
const WING_ANGLE = 80

/** In the order they are applied; the wings turn on their halves, so come before them. */
export const FOLDS: Fold[] = [
  { from: NOSE, to: [-1, HALF_LENGTH - 1], moving: [-1, HALF_LENGTH], angle: 180 },
  { from: NOSE, to: [1, HALF_LENGTH - 1], moving: [1, HALF_LENGTH], angle: 180 },
  { from: NOSE, to: [-1, EDGE_Y], moving: [-1, 0], angle: 180 },
  { from: NOSE, to: [1, EDGE_Y], moving: [1, 0], angle: 180 },
  { from: NOSE, to: [-KEEL, -HALF_LENGTH], moving: [-1, -HALF_LENGTH], angle: -WING_ANGLE, rides: 6 },
  { from: NOSE, to: [KEEL, -HALF_LENGTH], moving: [1, -HALF_LENGTH], angle: -WING_ANGLE, rides: 7 },
  { from: NOSE, to: [0, -HALF_LENGTH], moving: [-1, 0], angle: HALF_ANGLE },
  { from: NOSE, to: [0, -HALF_LENGTH], moving: [1, 0], angle: HALF_ANGLE },
]

/** The folds that lay paper flat on paper, which come first. */
export const FLAT_FOLDS = FOLDS.filter(({ angle }) => Math.abs(angle) === 180).length

export interface Facet {
  /** Its outline on the unfolded sheet, anticlockwise. */
  outline: V2[]
  /** Whether each fold turns it. */
  moves: boolean[]
  /**
   * Its place in the stack of paper once the first k flat folds are made,
   * for each k from none to all: higher lies nearer the side the folds
   * lift towards.
   */
  layers: number[]
  /** For each side of its outline, from that corner to the next: the fold whose crease it lies on, or -1 for the sheet's edge. */
  edges: number[]
}

/** A turn and a shift: x' = m·x + t, the matrix row by row. */
export interface Affine {
  m: [number, number, number, number, number, number, number, number, number]
  t: V3
}

export const IDENTITY: Affine = { m: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] }

const cross2 = ([ax, ay]: V2, [bx, by]: V2) => ax * by - ay * bx
const sub2 = ([ax, ay]: V2, [bx, by]: V2): V2 => [ax - bx, ay - by]

/** Which side of the crease `p` lies on: positive on the moving side. */
function sideOf(fold: Fold, p: V2) {
  const along = sub2(fold.to, fold.from)
  const toMoving = Math.sign(cross2(along, sub2(fold.moving, fold.from)))
  return toMoving * cross2(along, sub2(p, fold.from))
}

function area(outline: V2[]) {
  return outline.reduce((sum, p, k) => sum + cross2(p, outline[(k + 1) % outline.length]), 0) / 2
}

const onSheetEdge = ([x, y]: V2) =>
  Math.abs(Math.abs(x) - HALF_WIDTH) < 1e-9 || Math.abs(Math.abs(y) - HALF_LENGTH) < 1e-9

/** Cuts a convex outline along the crease into the part that stays and the part that turns. */
function cut(outline: V2[], side: (p: V2) => number): [V2[], V2[]] {
  const stays: V2[] = []
  const turns: V2[] = []
  const sides = outline.map((p) => {
    const value = side(p)
    return Math.abs(value) < 1e-9 ? 0 : value
  })
  outline.forEach((p, k) => {
    const q = outline[(k + 1) % outline.length]
    const [sp, sq] = [sides[k], sides[(k + 1) % outline.length]]
    if (sp <= 0) stays.push(p)
    if (sp >= 0) turns.push(p)
    if ((sp < 0 && sq > 0) || (sp > 0 && sq < 0)) {
      const t = sp / (sp - sq)
      const at: V2 = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
      stays.push(at)
      turns.push(at)
    }
  })
  return [stays, turns]
}

/** A move in the desk's plane: p' = [a b; c d]·p + [e f]. */
type Move2 = [number, number, number, number, number, number]

const STILL: Move2 = [1, 0, 0, 1, 0, 0]
const move2 = ([a, b, c, d, e, f]: Move2, [x, y]: V2): V2 => [a * x + b * y + e, c * x + d * y + f]

function then2(first: Move2, second: Move2): Move2 {
  const [a, b, c, d, e, f] = first
  const [A, B, C, D, E, F] = second
  return [A * a + B * c, A * b + B * d, C * a + D * c, C * b + D * d, A * e + B * f + E, C * e + D * f + F]
}

function invert2([a, b, c, d, e, f]: Move2): Move2 {
  const det = a * d - b * c
  const [ia, ib, ic, id] = [d / det, -b / det, -c / det, a / det]
  return [ia, ib, ic, id, -(ia * e + ib * f), -(ic * e + id * f)]
}

/** The reflection across the crease: where a flat fold lays the paper it turns. */
function mirrorOf(fold: Fold): Move2 {
  const [dx, dy] = sub2(fold.to, fold.from)
  const length2 = dx * dx + dy * dy
  const [a, b, d] = [(dx * dx - dy * dy) / length2, (2 * dx * dy) / length2, (dy * dy - dx * dx) / length2]
  const [px, py] = fold.from
  return [a, b, b, d, px - (a * px + b * py), py - (b * px + d * py)]
}

/**
 * Cuts the sheet along every crease. Each crease cuts the paper where it
 * lies once the flat folds before it are made, so each piece carries the
 * move that has laid it there, to carry its cut back to the sheet.
 */
export function creaseSheet(folds: Fold[] = FOLDS): Facet[] {
  const flat = folds.filter(({ angle }) => Math.abs(angle) === 180).length
  interface Piece {
    outline: V2[]
    laid: Move2
    /** The move that laid it, once each number of flat folds is made. */
    laidAt: Move2[]
    moves: boolean[]
    layers: number[]
  }
  let pieces: Piece[] = [{ outline: SHEET, laid: STILL, laidAt: [STILL], moves: [], layers: [0] }]
  const layerOf = (piece: Piece) => piece.layers[piece.layers.length - 1]

  folds.forEach((fold, k) => {
    pieces = pieces.flatMap((piece) => {
      const back = invert2(piece.laid)
      const [stays, turns] = cut(
        piece.outline.map((p) => move2(piece.laid, p)),
        (p) => sideOf(fold, p)
      )
      return [stays, turns]
        .map((laid, moving) => ({ laid, moving: moving === 1 }))
        .filter(({ laid }) => laid.length >= 3 && Math.abs(area(laid)) > 1e-9)
        .map(({ laid, moving }) => ({
          ...piece,
          outline: laid.map((p) => move2(back, p)),
          moves: [...piece.moves, moving],
          layers: [...piece.layers],
          laidAt: [...piece.laidAt],
        }))
    })
    if (Math.abs(fold.angle) !== 180) return

    // A flat fold lays the moving paper over the rest, its stack turned upside down.
    const top = Math.max(...pieces.map(layerOf))
    const topMoved = Math.max(...pieces.filter((piece) => piece.moves[k]).map(layerOf))
    const mirror = mirrorOf(fold)
    pieces.forEach((piece) => {
      const layer = layerOf(piece)
      if (piece.moves[k]) piece.laid = then2(piece.laid, mirror)
      piece.layers.push(piece.moves[k] ? top + 1 + topMoved - layer : layer)
      piece.laidAt.push(piece.laid)
    })
  })

  return pieces.map((piece) => {
    const { moves, layers, laidAt } = piece
    while (layers.length < flat + 1) layers.push(layers[layers.length - 1])
    const outline = area(piece.outline) < 0 ? [...piece.outline].reverse() : piece.outline
    // A side is the sheet's own edge, or lies on the crease through its middle where that fold is made.
    const edges = outline.map((p, k) => {
      const q = outline[(k + 1) % outline.length]
      const middle: V2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
      if (onSheetEdge(middle)) return -1
      return folds.findIndex((fold, index) => {
        const laid = move2(laidAt[Math.min(index, flat)], middle)
        return Math.abs(sideOf(fold, laid)) < 1e-7
      })
    })
    return { outline, moves, layers, edges }
  })
}

// ---------- Turning the facets ----------

export function compose(outer: Affine, inner: Affine): Affine {
  const a = outer.m
  const b = inner.m
  const m = [0, 0, 0, 0, 0, 0, 0, 0, 0] as Affine['m']
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      m[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]
    }
  }
  return { m, t: apply(outer, inner.t) }
}

export function apply({ m, t }: Affine, [x, y, z]: V3): V3 {
  return [
    m[0] * x + m[1] * y + m[2] * z + t[0],
    m[3] * x + m[4] * y + m[5] * z + t[1],
    m[6] * x + m[7] * y + m[8] * z + t[2],
  ]
}

/** A direction turned, not shifted. */
export function turn({ m }: Affine, [x, y, z]: V3): V3 {
  return [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z]
}

/** A turn by `degrees` about the line through `at` along `axis` (right-handed). */
export function rotation(at: V3, axis: V3, degrees: number): Affine {
  const length = Math.hypot(...axis)
  const [x, y, z] = axis.map((v) => v / length)
  const theta = (degrees * Math.PI) / 180
  const [c, s] = [Math.cos(theta), Math.sin(theta)]
  const k = 1 - c
  const m: Affine['m'] = [
    c + x * x * k,
    x * y * k - z * s,
    x * z * k + y * s,
    y * x * k + z * s,
    c + y * y * k,
    y * z * k - x * s,
    z * x * k - y * s,
    z * y * k + x * s,
    c + z * z * k,
  ]
  const turned = turn({ m, t: [0, 0, 0] }, at)
  return { m, t: [at[0] - turned[0], at[1] - turned[1], at[2] - turned[2]] }
}

/** The turn a fold makes `share` (0 to 1) of the way: the moving side lifts for a positive angle. */
export function foldTurn(fold: Fold, share: number): Affine {
  const along = sub2(fold.to, fold.from)
  // Turned so the moving side lies to the left of the axis, where a right-handed turn lifts it.
  const sign = Math.sign(cross2(along, sub2(fold.moving, fold.from)))
  return rotation([fold.from[0], fold.from[1], 0], [along[0] * sign, along[1] * sign, 0], fold.angle * share)
}

/** A facet's place for the folds made `shares` of the way, in the order they are applied. */
export function placeOf(facet: Facet, shares: number[], folds: Fold[] = FOLDS): Affine {
  return folds.reduce(
    (place, fold, k) => (facet.moves[k] && shares[k] > 0 ? compose(foldTurn(fold, shares[k]), place) : place),
    IDENTITY
  )
}

/** Where a fold's crease lies for these shares: carried by the fold it rides on, if any. */
export function creaseOf(index: number, shares: number[], folds: Fold[] = FOLDS): [V3, V3] {
  const fold = folds[index]
  const ends: [V3, V3] = [
    [fold.from[0], fold.from[1], 0],
    [fold.to[0], fold.to[1], 0],
  ]
  const carrier = fold.rides
  if (carrier === undefined || !(shares[carrier] > 0)) return ends
  const carry = foldTurn(folds[carrier], shares[carrier])
  return [apply(carry, ends[0]), apply(carry, ends[1])]
}
