// The Contact drawing for any moment: the sheet as it folds into a plane,
// seen in a parallel projection, with the crease being folded and the path
// its paper takes; then the plane on a drafting protractor, aimed at one of
// the headings round it, and the path it will fly. Each facet of the sheet
// comes back as the 2D matrix that lays the sheet's print on it, whether
// its front shows, and the order to draw the facets in. Pure.
import {
  FLAT_FOLDS,
  FOLDS,
  HALF_LENGTH,
  HALF_WIDTH,
  IDENTITY,
  apply,
  compose,
  creaseOf,
  creaseSheet,
  foldTurn,
  placeOf,
  rotation,
  turn,
  type Affine,
  type Facet,
} from './fold.ts'
import { boundsOf, fitInto, projectView, towardReader, type Box, type Pt, type V3, type View } from '../projection.ts'

/** Straight down on the sheet as it prints; tipped and turned to watch it fold; behind the plane to aim it. */
export const PLAN: View = { azimuth: 0, tilt: 0 }
export const FOLDING: View = { azimuth: -28, tilt: 56 }
export const AIMING: View = { azimuth: 0, tilt: 60 }

/** The sheet's print is drawn this many units to a sheet unit, so its type has ordinary sizes. */
export const PRINT = 100
/** The protractor's radius, and the gap out to its headings' names, in sheet units. */
export const DIAL = { radius: 4.6, names: 0.55 }
/** How high the plane holds over the desk, ready, and how high its flight arcs. */
export const HOVER = 0.3
const ARC = 0.55
/** The steepest the plane climbs or dives, in degrees, and how small it is by the time it lands on its mark. */
const MAX_PITCH = 22
const LANDED_SCALE = 0.4
/** How far out from its crease the fold's arrow starts, as a share of the way to the moving corner. */
const ARROW_REACH = 0.55

export interface PlaneState {
  /** Each fold's share, 0 to 1, in the order they are applied (FOLDS). */
  folds: number[]
  /** The plane's centre: east, north and up. */
  at: V3
  /** Clockwise from north, in degrees. */
  heading: number
  /** Nose up, in degrees. */
  pitch: number
  /** Its size, 1 as folded: it shrinks into the mark it lands on. */
  scale?: number
}

export interface Frame {
  view: View
  plane: PlaneState
  /** The camera: 0 framing the sheet, 1 the whole protractor. */
  zoom: number
  /** How much of the protractor is drawn, 0 to 1. */
  dial: number
  /** The fold being made, shown by its crease and the path its paper takes. */
  guide: number | null
  /** Where the plane will fly, and how much of the way it has flown, 0 to 1. */
  aim: { heading: number; flown: number } | null
  /** How much the sheet shows, 0 to 1: it fades as the plane lands. */
  fade?: number
}

/** The plane folded, held over the protractor's centre and aimed at `heading`: how the drawing rests. */
export function finishedFrame(heading: number): Frame {
  return {
    view: AIMING,
    plane: { folds: FOLDS.map(() => 1), at: [0, 0, HOVER], heading, pitch: 0 },
    zoom: 1,
    dial: 1,
    guide: null,
    aim: { heading, flown: 0 },
  }
}

export type Matrix = [number, number, number, number, number, number]

export interface Drawing {
  /** For each facet: lays the sheet's print (x east, y down, PRINT to a unit) on it on screen. */
  facets: { matrix: Matrix; front: boolean }[]
  /** Facets, far to near. */
  order: number[]
  /** The plane's footprint on the desk. */
  shadow: string
  crease: { d: string; kind: 'valley' | 'mountain' } | null
  /** The path the folded paper takes, ending at its arrowhead. */
  arrow: string | null
  dial: { arc: string; ticks: string; numbers: { text: string; at: Pt }[]; names: Pt[]; marks: Pt[] }
  /** The path to fly, dashed, and the part flown. */
  path: { ahead: string; flown: string } | null
  /** Where the readout hangs, by the plane's nose. */
  nose: Pt
}

export const FACETS: Facet[] = creaseSheet()

const RAD = Math.PI / 180
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const f1 = (n: number) => n.toFixed(1)

/** Where a heading points across the desk, `radius` from the protractor's centre. */
export const onDial = (heading: number, radius: number, up = 0): V3 => [
  radius * Math.sin(heading * RAD),
  radius * Math.cos(heading * RAD),
  up,
]

/** The plane's pose on the desk: sized, pitched about its wings, turned to its heading, set at its place. */
export function poseOf({ at, heading, pitch, scale = 1 }: PlaneState): Affine {
  const sized: Affine = { m: [scale, 0, 0, 0, scale, 0, 0, 0, scale], t: [0, 0, 0] }
  const pitched = rotation([0, 0, 0], [1, 0, 0], pitch)
  const turned = rotation([0, 0, 0], [0, 0, 1], -heading)
  return compose({ m: IDENTITY.m, t: at }, compose(turned, compose(pitched, sized)))
}

/** The flight to a heading's mark: out across the desk, arcing up and coming down on it, shrinking into it. */
export function flightAt(start: V3, heading: number, t: number): { at: V3; pitch: number; scale: number } {
  const end = onDial(heading, DIAL.radius)
  const along = (s: number): V3 => [
    start[0] + (end[0] - start[0]) * s,
    start[1] + (end[1] - start[1]) * s,
    start[2] * (1 - s) + 4 * ARC * s * (1 - s),
  ]
  const at = along(t)
  const ahead = along(Math.min(1, t + 0.01))
  const behind = along(Math.max(0, t - 0.01))
  const rise = ahead[2] - behind[2]
  const run = Math.hypot(ahead[0] - behind[0], ahead[1] - behind[1])
  const pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, Math.atan2(rise, run) / RAD))
  return { at, pitch, scale: 1 - (1 - LANDED_SCALE) * t * t }
}

/** How many flat folds are made outright, from the first. */
function settledOf(shares: number[]) {
  let settled = 0
  while (settled < FLAT_FOLDS && shares[settled] >= 1) settled++
  return settled
}

interface Group {
  members: number[]
  /** Where its paper lies: a point on it and the side its stack builds towards. */
  points: V3[]
  up: V3
}

/** Whether every point lies on the side of the plane through `at` that `normal` faces (1), the other (-1), or neither (0). */
function sideOfPlane(points: V3[], at: V3, normal: V3) {
  const sides = points.map((p) => dot(sub(p, at), normal))
  if (sides.every((s) => Math.abs(s) < 1e-6)) return 0
  if (sides.every((s) => s > -1e-6)) return 1
  if (sides.every((s) => s < 1e-6)) return -1
  return 0
}

/** Whether group a lies in front of group b (1), behind it (-1), or neither can say (0). */
function inFront(a: Group, b: Group, reader: V3) {
  const facing = (g: Group): V3 => (dot(g.up, reader) >= 0 ? g.up : [-g.up[0], -g.up[1], -g.up[2]])
  // b wholly behind a's paper, or a wholly in front of b's.
  const bByA = sideOfPlane(b.points, a.points[0], facing(a))
  if (bByA !== 0) return -bByA
  return sideOfPlane(a.points, b.points[0], facing(b))
}

/**
 * The order to draw the facets in. Paper that moves together lies in one
 * plane: the groups are put in order by which side of each other's planes
 * they lie on, and within a group the stack is drawn from the side away
 * from the reader.
 */
function orderOf(shares: number[], places: Affine[], pose: Affine, reader: V3): number[] {
  const settled = settledOf(shares)
  const groups = new Map<string, Group>()
  FACETS.forEach((facet, index) => {
    const key = FOLDS.map((_, k) => (k >= settled && shares[k] > 0 && facet.moves[k] ? 1 : 0)).join('')
    let group = groups.get(key)
    if (!group) {
      const unsettled = shares.map((share, k) => (k < settled ? 0 : share))
      const lift = compose(pose, placeOf(facet, unsettled))
      group = { members: [], points: [], up: turn(lift, [0, 0, 1]) }
      groups.set(key, group)
    }
    group.members.push(index)
    facet.outline.forEach(([x, y]) => group.points.push(apply(places[index], [x, y, 0])))
  })

  const depth = (g: Group) => g.points.reduce((sum, p) => sum + dot(p, reader), 0) / g.points.length
  const ordered = [...groups.values()].sort((a, b) => depth(a) - depth(b))
  // A few passes put any group drawn too early after the one it lies in front of.
  for (let pass = 0; pass < ordered.length; pass++) {
    let moved = false
    for (let i = 0; i < ordered.length; i++) {
      for (let j = i + 1; j < ordered.length; j++) {
        if (inFront(ordered[i], ordered[j], reader) !== 1) continue
        ordered.splice(j, 0, ...ordered.splice(i, 1))
        moved = true
      }
    }
    if (!moved) break
  }

  return ordered.flatMap((group) => {
    const rising = dot(group.up, reader) >= 0 ? 1 : -1
    return [...group.members].sort((a, b) => rising * (FACETS[a].layers[settled] - FACETS[b].layers[settled]))
  })
}

const polyline = (points: Pt[]) => points.map(([x, y], k) => `${k ? 'L' : 'M'}${f1(x)} ${f1(y)}`).join('')

function hull(points: Pt[]): Pt[] {
  const sorted = [...points].sort(([ax, ay], [bx, by]) => ax - bx || ay - by)
  const crossOf = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: Pt[]) =>
    list.reduce<Pt[]>((chain, p) => {
      while (chain.length >= 2 && crossOf(chain[chain.length - 2], chain[chain.length - 1], p) <= 0) chain.pop()
      chain.push(p)
      return chain
    }, [])
  const lower = half(sorted)
  const upper = half([...sorted].reverse())
  return [...lower.slice(0, -1), ...upper.slice(0, -1)]
}

/** The protractor's headings: a tick every 5°, numbered every 30°, from due west round to due east. */
const TICKS = Array.from({ length: 37 }, (_, k) => -90 + k * 5)
const heading3 = (h: number) => String((h + 360) % 360).padStart(3, '0')

/** The protractor, its names and the plane on it, as seen: what the camera frames once the plane is aimed. */
function dialBounds(view: View): Box {
  const reach = DIAL.radius + DIAL.names + 0.6
  const round: V3[] = [
    ...TICKS.map((h) => onDial(h, reach)),
    [-reach, -HALF_LENGTH - 0.3, 0],
    [reach, -HALF_LENGTH - 0.3, 0],
    [0, 0, ARC + HOVER],
  ]
  return boundsOf(round.map((p) => projectView(view, p)))
}

type Screen = (p: V3) => Pt

/** The crease of the fold being made, and an arrow on the paper it turns, showing where that paper goes. */
function guideFor(index: number, plane: PlaneState, pose: Affine, screen: Screen): Pick<Drawing, 'crease' | 'arrow'> {
  const fold = FOLDS[index]
  // A crease on paper an earlier fold is turning goes round with it.
  const carry = (p: V3) => {
    const carrier = fold.rides
    const carried = carrier === undefined ? p : apply(foldTurn(FOLDS[carrier], plane.folds[carrier]), p)
    return screen(apply(pose, carried))
  }
  const [from, to] = creaseOf(index, plane.folds)
  // The arrow follows a point part way out from the crease towards the moving corner, so it stays close to the paper.
  const [ax, ay] = fold.from
  const [ex, ey] = [fold.to[0] - ax, fold.to[1] - ay]
  const along = ((fold.moving[0] - ax) * ex + (fold.moving[1] - ay) * ey) / (ex * ex + ey * ey)
  const [footX, footY] = [ax + ex * along, ay + ey * along]
  const start: V3 = [
    footX + (fold.moving[0] - footX) * ARROW_REACH,
    footY + (fold.moving[1] - footY) * ARROW_REACH,
    0,
  ]
  return {
    crease: {
      d: polyline([screen(apply(pose, from)), screen(apply(pose, to))]),
      kind: fold.angle > 0 ? 'valley' : 'mountain',
    },
    arrow: polyline(Array.from({ length: 17 }, (_, k) => carry(apply(foldTurn(fold, (k / 16) * 0.92), start)))),
  }
}

/** The protractor drawn `dial` of the way round, west to east, with the routes' marks and names. */
function dialFor(dial: number, targets: number[], screen: Screen): Drawing['dial'] {
  const sweep = dial * 180
  const drawnTo = (h: number) => h + 90 <= sweep + 1e-6
  const arc = Array.from({ length: 61 }, (_, k) => -90 + (k / 60) * sweep).map((h) => screen(onDial(h, DIAL.radius)))
  return {
    arc: dial > 0 ? polyline(arc) : '',
    ticks: TICKS.filter(drawnTo)
      .map((h) => {
        const inner = DIAL.radius - (h % 30 === 0 ? 0.32 : 0.14)
        return polyline([screen(onDial(h, DIAL.radius)), screen(onDial(h, inner))])
      })
      .join(''),
    numbers: TICKS.filter((h) => h % 30 === 0).map((h) => ({
      text: heading3(h),
      at: screen(onDial(h, DIAL.radius - 0.62)),
    })),
    names: targets.map((h) => screen(onDial(h, DIAL.radius + DIAL.names))),
    marks: targets.map((h) => screen(onDial(h, DIAL.radius))),
  }
}

export interface Scene {
  draw(frame: Frame, box: Box, targets: number[]): Drawing
}

export function createScene(): Scene {
  return {
    draw({ view, plane, zoom, dial, guide, aim }, box, targets) {
      const reader = towardReader(view)
      const pose = poseOf(plane)
      const places = FACETS.map((facet) => compose(pose, placeOf(facet, plane.folds)))

      // The camera eases from the unfolded sheet to the protractor and the plane on it.
      const corners: V3[] = [
        [-HALF_WIDTH, -HALF_LENGTH, 0],
        [HALF_WIDTH, -HALF_LENGTH, 0],
        [HALF_WIDTH, HALF_LENGTH, 0],
        [-HALF_WIDTH, HALF_LENGTH, 0],
      ]
      const near = fitInto(boundsOf(corners.map((p) => projectView(view, p))), box)
      const far = fitInto(dialBounds(view), box)
      const mix = (a: number, b: number) => a + (b - a) * zoom
      const scale = mix(near.scale, far.scale)
      const [dx, dy] = [mix(near.x, far.x), mix(near.y, far.y)]
      const screen: Screen = (p) => {
        const [x, y] = projectView(view, p)
        return [x * scale + dx, y * scale + dy]
      }

      const facets = places.map((place) => {
        const [e, f] = screen(apply(place, [0, 0, 0]))
        const [ax, ay] = screen(apply(place, [1, 0, 0]))
        const [cx, cy] = screen(apply(place, [0, -1, 0]))
        return {
          matrix: [(ax - e) / PRINT, (ay - f) / PRINT, (cx - e) / PRINT, (cy - f) / PRINT, e, f] as Matrix,
          front: dot(turn(place, [0, 0, 1]), reader) > 0,
        }
      })

      const footprint = hull(
        FACETS.flatMap((facet, k) =>
          facet.outline.map(([x, y]) => {
            const [px, py] = apply(places[k], [x, y, 0])
            return screen([px, py, 0])
          })
        )
      )

      const { crease, arrow } = guide === null ? { crease: null, arrow: null } : guideFor(guide, plane, pose, screen)

      let path: Drawing['path'] = null
      if (aim) {
        const rest: V3 = [plane.at[0], plane.at[1], HOVER]
        const points = Array.from({ length: 33 }, (_, k) => screen(flightAt(rest, aim.heading, k / 32).at))
        const flownTo = Math.round(aim.flown * 32)
        path = { ahead: polyline(points.slice(flownTo)), flown: flownTo > 0 ? polyline(points.slice(0, flownTo + 1)) : '' }
      }

      return {
        facets,
        order: orderOf(plane.folds, places, pose, reader),
        shadow: footprint.length ? `${polyline(footprint)}Z` : '',
        crease,
        arrow,
        dial: dialFor(dial, targets, screen),
        path,
        nose: screen(apply(pose, [0, HALF_LENGTH, 0])),
      }
    },
  }
}
