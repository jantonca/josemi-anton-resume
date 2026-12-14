// The configurator plates' cars as 3D models: a body (car-bodies.ts) lofted
// from cross-sections along its length, its underside rising into an arch
// over each wheel, with the panel lines drawn on its skin. Built in the
// plates' own units, so that seen straight from the side it is the body's
// side elevation: east along the car from the turntable's centre (nose
// west), north across it (the near side is south), up from the ground. Pure,
// so the build draws what the browser draws (car-render.ts).
import type { V3 } from '../projection.ts'
import { CROSSOVER, type Body, type Profile } from './car-bodies.ts'

/** What a face is made of, which sets how it is shaded. */
export type FaceKind = 'paint' | 'glass' | 'under'

export interface Face {
  /** Indices into the vertices, in order round the face. */
  points: number[]
  kind: FaceKind
  /** Outward, unit length. */
  normal: V3
  centre: V3
  /** Lines drawn on the face: panel cuts, handles, lamps. */
  details: V3[][]
}

export interface Edge {
  a: number
  b: number
  /** The faces either side. */
  faces: [number, number]
  /** Drawn whenever it shows: the faces meet at an angle or change material. */
  feature: boolean
}

export interface Wheel {
  /** The hub, on the outer face of the tyre. */
  hub: V3
  /** -1 on the near (south) side, 1 on the far side. */
  side: number
  radius: number
  width: number
}

export interface CarModel {
  vertices: V3[]
  faces: Face[]
  edges: Edge[]
  wheels: Wheel[]
  /**
   * The wheel wells: a dark panel down the middle of each arch, so the arch
   * never shows the paper through it. Seen from either side.
   */
  wells: V3[][]
  /** Where each station stands along the car, nose to tail. */
  stations: number[]
  body: Body
}

/** The crossover's, which the Experience plate is drawn to. */
export const HALF_WIDTH = CROSSOVER.halfWidth
export const WHEEL = CROSSOVER.wheel
/** Faces that meet at more than this many degrees show their edge. */
const CREASE = 22

/** Piecewise linear through `profile`, held at its ends. */
function along(profile: Profile, x: number): number {
  if (x <= profile[0][0]) return profile[0][1]
  for (let k = 1; k < profile.length; k += 1) {
    const [x1, y1] = profile[k]
    if (x <= x1) {
      const [x0, y0] = profile[k - 1]
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1)
    }
  }
  return profile[profile.length - 1][1]
}

const within = ([from, to]: number[], x: number) => x > from && x < to

/** The underside: at the body's clearance, rising round each wheel's arch. */
function bottomAt({ wheel, nose, tail, clearance }: Body, x: number): number {
  for (const c of wheel.centres) {
    const dx = Math.abs(x - c)
    if (dx <= wheel.arch) return wheel.radius + Math.sqrt(wheel.arch ** 2 - dx ** 2)
  }
  if (x <= nose.x + 6) return nose.bottom + ((along(clearance, nose.x + 6) - nose.bottom) * (x - nose.x)) / 6
  if (x >= tail.x - 2) return tail.bottom
  return along(clearance, x)
}

/** Where the stations stand: the profiles' corners, and closer round the arches. */
function stationsOf({ wheel, top, pillar }: Body): number[] {
  const arches = wheel.centres.flatMap((c) => [-1.06, -0.92, -0.62, 0, 0.62, 0.92, 1.06].map((k) => c + k * wheel.arch))
  const keys = [...top.map(([x]) => x), ...pillar]
  const kept = keys.filter((x) => arches.every((a) => Math.abs(a - x) >= 4))
  return [...arches, ...kept].sort((a, b) => a - b)
}

/** The cross-section at `x`, south to north: rocker, shoulder, belt, roof edge, and back down the far side. */
export function sectionAt(x: number, body: Body = CROSSOVER): [number, number][] {
  const w = body.halfWidth * along(body.plan, x)
  const top = along(body.top, x)
  const belt = Math.min(top - 2, along(body.belt, x))
  const bottom = Math.min(bottomAt(body, x), belt - 4)
  const shoulder = Math.max(bottom + 2, belt - 14)
  const crown = along(body.crown, x) * w
  const near: [number, number][] = [
    [-0.92 * w, bottom],
    [-w, shoulder],
    [-0.97 * w, belt],
    [-crown, top],
  ]
  return [...near, ...near.map(([n, z]) => [-n, z] as [number, number]).reverse()]
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (v: V3): V3 => {
  const length = Math.hypot(...v) || 1
  return [v[0] / length, v[1] / length, v[2] / length]
}

/** Newell's normal of a polygon, and its centre. */
function planeOf(points: V3[]): { normal: V3; centre: V3 } {
  const n: V3 = [0, 0, 0]
  const c: V3 = [0, 0, 0]
  points.forEach((p, k) => {
    const q = points[(k + 1) % points.length]
    n[0] += (p[1] - q[1]) * (p[2] + q[2])
    n[1] += (p[2] - q[2]) * (p[0] + q[0])
    n[2] += (p[0] - q[0]) * (p[1] + q[1])
    c[0] += p[0] / points.length
    c[1] += p[1] / points.length
    c[2] += p[2] / points.length
  })
  return { normal: unit(n), centre: c }
}

export function buildCar(body: Body = CROSSOVER): CarModel {
  const stations = stationsOf(body)
  const ring = 8
  const vertices: V3[] = stations.flatMap((x) => sectionAt(x, body).map(([north, up]) => [x, north, up] as V3))
  const faces: Face[] = []
  /** `inside` is a point within the body, to tell which way is out. */
  const add = (points: number[], kind: FaceKind, inside: V3) => {
    const plane = planeOf(points.map((i) => vertices[i]))
    const normal = dot(plane.normal, sub(plane.centre, inside)) < 0 ? (plane.normal.map((v) => -v) as V3) : plane.normal
    faces.push({ points, kind, normal, centre: plane.centre, details: [] })
  }

  for (let i = 0; i + 1 < stations.length; i += 1) {
    const middle = (stations[i] + stations[i + 1]) / 2
    // The axis the body is lofted round, halfway up this stretch of it.
    const heights = vertices.slice(i * ring, (i + 2) * ring).map(([, , z]) => z)
    const axis = (Math.min(...heights) + Math.max(...heights)) / 2
    for (let k = 0; k < ring; k += 1) {
      const next = (k + 1) % ring
      const points = [i * ring + k, i * ring + next, (i + 1) * ring + next, (i + 1) * ring + k]
      const side = k === 2 || k === 4
      const glass =
        (k === 3 && (within(body.windscreen, middle) || within(body.backlight, middle))) ||
        (side && body.sideGlass.some((range) => within(range, middle)))
      // The floor is underside, but for the lower bumper either end; so is an open tray's floor.
      const end = i === 0 || i + 2 === stations.length
      const tray = k === 3 && body.tray !== undefined && within(body.tray, middle)
      const kind: FaceKind = (k === 7 && !end) || tray ? 'under' : glass ? 'glass' : 'paint'
      add(points, kind, [middle, 0, axis])
    }
  }

  // Each end closed by a fan round its middle, so no face spans the car.
  ;[0, stations.length - 1].forEach((i) => {
    const centre = vertices.length
    const section = sectionAt(stations[i], body)
    const middle = section.reduce((sum, [, z]) => sum + z, 0) / section.length
    vertices.push([stations[i], 0, middle])
    const inside: V3 = [stations[i] + (i === 0 ? 40 : -40), 0, middle]
    for (let k = 0; k < ring; k += 1) add([centre, i * ring + k, i * ring + ((k + 1) % ring)], 'paint', inside)
  })

  placeDetails(faces, vertices, stations, body.panelLines)
  return { vertices, faces, edges: edgesOf(faces), wheels: wheelsOf(body), wells: wellsOf(body), stations, body }
}

function wellsOf({ wheel, clearance }: Body): V3[][] {
  return wheel.centres.map((c) =>
    Array.from({ length: 13 }, (_, k) => {
      const a = Math.PI * (1 - k / 12)
      const x = c + wheel.arch * 1.06 * Math.cos(a)
      return [x, 0, Math.max(along(clearance, x), wheel.radius + wheel.arch * Math.sin(a))] as V3
    })
  )
}

function edgesOf(faces: Face[]): Edge[] {
  const open = new Map<string, { a: number; b: number; face: number }>()
  const edges: Edge[] = []
  faces.forEach(({ points }, f) => {
    points.forEach((a, k) => {
      const b = points[(k + 1) % points.length]
      const key = a < b ? `${a} ${b}` : `${b} ${a}`
      const other = open.get(key)
      if (!other) {
        open.set(key, { a, b, face: f })
        return
      }
      open.delete(key)
      const [p, q] = [faces[other.face], faces[f]]
      const angle = (Math.acos(Math.max(-1, Math.min(1, dot(p.normal, q.normal)))) * 180) / Math.PI
      edges.push({ a, b, faces: [other.face, f], feature: angle > CREASE || p.kind !== q.kind })
    })
  })
  if (open.size) throw new Error(`The car's skin is open at ${open.size} edges`)
  return edges
}

/**
 * Lays each panel line on the skin, both sides, cut where it crosses from
 * one station to the next and in short pieces between, each piece on the
 * face it crosses, so no nearer face is drawn over part of it.
 */
function placeDetails(faces: Face[], vertices: V3[], stations: number[], panelLines: Profile[]) {
  const ring = 8
  const STEP = 3
  const gapOf = (x: number) => {
    let i = 0
    while (i + 2 < stations.length && stations[i + 1] < x) i += 1
    return i
  }
  for (const side of [-1, 1]) {
    for (const line of panelLines) {
      for (let k = 1; k < line.length; k += 1) {
        const [[x0, z0], [x1, z1]] = [line[k - 1], line[k]]
        const crossings = stations.filter((x) => x > Math.min(x0, x1) && x < Math.max(x0, x1)).map((x) => (x - x0) / (x1 - x0))
        const cuts = [0, ...crossings.sort((a, b) => a - b), 1]
        for (let c = 1; c < cuts.length; c += 1) {
          const pieces = Math.max(1, Math.ceil((Math.hypot(x1 - x0, z1 - z0) * (cuts[c] - cuts[c - 1])) / STEP))
          for (let p = 0; p < pieces; p += 1) {
            const ends = [p / pieces, (p + 1) / pieces].map((u) => {
              const t = cuts[c - 1] + (cuts[c] - cuts[c - 1]) * u
              return [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]
            })
            const [mx, mz] = [(ends[0][0] + ends[1][0]) / 2, (ends[0][1] + ends[1][1]) / 2]
            const i = gapOf(mx)
            const seg = segmentAt(vertices, ring, i, mx, stations, mz)
            faces[i * ring + (side < 0 ? seg : 6 - seg)].details.push(ends.map(([x, z]) => skinPoint(vertices, stations, ring, x, z, side)))
          }
        }
      }
    }
  }
  // Pieces of one line on one face join up again.
  faces.forEach((face) => {
    face.details = face.details.reduce<V3[][]>((joined, piece) => {
      const last = joined[joined.length - 1]
      const end = last?.[last.length - 1]
      if (end && Math.hypot(end[0] - piece[0][0], end[1] - piece[0][1], end[2] - piece[0][2]) < 1e-6) last.push(piece[1])
      else joined.push([...piece])
      return joined
    }, [])
  })
}

/** Which of the near side's three segments (rocker to shoulder, to belt, to roof) height `z` is on. */
function segmentAt(vertices: V3[], ring: number, i: number, x: number, stations: number[], z: number): number {
  const t = (x - stations[i]) / (stations[i + 1] - stations[i] || 1)
  const height = (k: number) => vertices[i * ring + k][2] * (1 - t) + vertices[(i + 1) * ring + k][2] * t
  if (z < height(1)) return 0
  return z < height(2) ? 1 : 2
}

/** The point on the skin at east `x` and height `z` on one side. */
function skinPoint(vertices: V3[], stations: number[], ring: number, x: number, z: number, side: number): V3 {
  let i = 0
  while (i + 2 < stations.length && stations[i + 1] < x) i += 1
  const t = Math.min(1, Math.max(0, (x - stations[i]) / (stations[i + 1] - stations[i] || 1)))
  const at = (k: number): [number, number] => {
    const [a, b] = [vertices[i * ring + k], vertices[(i + 1) * ring + k]]
    return [Math.abs(a[1] * (1 - t) + b[1] * t), a[2] * (1 - t) + b[2] * t]
  }
  const profile = [0, 1, 2, 3].map(at)
  let north = profile[0][0]
  for (let k = 1; k < profile.length; k += 1) {
    const [[n0, z0], [n1, z1]] = [profile[k - 1], profile[k]]
    if (z <= z1 || k === profile.length - 1) {
      north = n0 + ((n1 - n0) * (z - z0)) / (z1 - z0 || 1)
      break
    }
  }
  return [x, side * north, z]
}

function wheelsOf({ wheel }: Body): Wheel[] {
  return wheel.centres.flatMap((c) =>
    [-1, 1].map((side) => ({ hub: [c, side * wheel.track, wheel.radius] as V3, side, radius: wheel.radius, width: wheel.width }))
  )
}
