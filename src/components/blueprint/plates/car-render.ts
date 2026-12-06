// Draws the configurator's car (car-model.ts) as the plate shows it: seen
// through the sheets' parallel projection, faces turned away dropped, the
// rest laid far to near so nearer ones hide what is behind, each followed by
// the edges that show on it and its panel lines. Comes back as a list of
// marks, path data with a pen class and, for faces, how much ink is mixed
// into the paper; the plate writes them into a pool of paths in order. Also
// draws the turntable the car stands on, and the section a plane cuts
// through it. Pure, so the build draws what the browser draws.
import { boundsOf, fitInto, projectView, towardReader, type Box, type Pt, type V3, type View } from '../projection.ts'
import { sectionAt, type CarModel, type Face } from './car-model.ts'

export interface Camera extends View {
  /** Where the turntable's centre, on the ground, is drawn. */
  origin: Pt
  scale: number
}

export interface Look {
  /** Paint along the car, 0 bare to 1: how much ink it lays on a face at `east`. */
  paint(east: number): number
  /** How strongly the form is shaded at `east`, 0 (a line drawing) to 1. */
  shading(east: number): number
  /** The rims: how many spokes, how far they have turned, in degrees, and whether they are lit as they go on. */
  spokes: number
  spin: number
  rimsLit?: boolean
}

export interface Mark {
  cls: string
  d: string
  /** Ink mixed into the paper, in percent, for a face. */
  shade?: number
}

export const BARE: Look = { paint: () => 0, shading: () => 0, spokes: 5, spin: 0 }

const RIM = 24
const HUB = 7
const ROUND = 28

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (v: V3): V3 => {
  const length = Math.hypot(...v) || 1
  return [v[0] / length, v[1] / length, v[2] / length]
}
const f1 = (n: number) => (Math.round(n * 10) / 10).toString()

/** Projects model points onto the plate. */
export function projector(camera: Camera) {
  const [ox, oy] = camera.origin
  return (p: V3): Pt => {
    const [x, y] = projectView(camera, p)
    return [ox + x * camera.scale, oy + y * camera.scale]
  }
}

const pathOf = (points: Pt[], close = true) =>
  points.map(([x, y], k) => `${k ? 'L' : 'M'}${f1(x)} ${f1(y)}`).join('') + (close ? 'Z' : '')

/** The key light, over the reader's left shoulder, turning with the reader. */
function lightFor({ azimuth, tilt }: View): V3 {
  const reader = towardReader({ azimuth, tilt })
  const a = (azimuth * Math.PI) / 180
  const left: V3 = [-Math.cos(a), Math.sin(a), 0]
  return unit([reader[0] * 0.6 + left[0] * 0.45, reader[1] * 0.6 + left[1] * 0.45, reader[2] * 0.6 + 0.7])
}

function shadeOf(face: Face, light: V3, look: Look): number {
  const lit = Math.max(0, dot(face.normal, light))
  const east = face.centre[0]
  if (face.kind === 'glass') return 6 + look.shading(east) * (3 + 10 * lit)
  const form = look.shading(east) * (5 + 13 * lit)
  const coat = look.paint(east) * (22 + 34 * lit)
  return Math.min(88, form + coat)
}

/** The convex hull of `points`, by the monotone chain. */
function hull(points: Pt[]): Pt[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: Pt[]) => {
    const out: Pt[] = []
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop()
      out.push(p)
    }
    return out.slice(0, -1)
  }
  return [...half(sorted), ...half([...sorted].reverse())]
}

interface Item {
  depth: number
  marks: () => Mark[]
}

/** What shows from `camera`: each face's place on the plate, whether it faces the reader, how near it is, and the edges drawn on it. */
function seen(model: CarModel, camera: Camera) {
  const reader = towardReader(camera)
  const at = projector(camera)
  const screen = model.vertices.map(at)
  const shows = model.faces.map((face) => dot(face.normal, reader) > 1e-6)
  const depths = model.faces.map((face) => dot(face.centre, reader))
  // Each edge that shows is drawn after the nearer of its faces that shows.
  const lines: string[] = model.faces.map(() => '')
  for (const { a, b, faces, feature } of model.edges) {
    const [p, q] = faces
    if (shows[p] === shows[q] && !(shows[p] && feature)) continue
    const owner = !shows[q] || (shows[p] && depths[p] > depths[q]) ? p : q
    lines[owner] += pathOf([screen[a], screen[b]], false)
  }
  const outline = (face: Face) => pathOf(face.points.map((i) => screen[i]))
  return { reader, at, shows, depths, lines, outline }
}

export function drawCar(model: CarModel, camera: Camera, look: Look): Mark[] {
  const { reader, at, shows, depths, lines, outline } = seen(model, camera)
  const light = lightFor(camera)
  const items: Item[] = []
  model.faces.forEach((face, f) => {
    if (!shows[f]) return
    items.push({
      depth: depths[f],
      marks: () => {
        const marks: Mark[] = [{ cls: `pl-face pl-face--${face.kind}`, d: outline(face), shade: shadeOf(face, light, look) }]
        if (lines[f]) marks.push({ cls: 'pl-edge', d: lines[f] })
        if (face.details.length) marks.push({ cls: 'pl-panel', d: face.details.map((line) => pathOf(line.map(at), false)).join('') })
        return marks
      },
    })
  })
  model.wells.forEach((well) => {
    const centre = well.reduce((sum, p) => sum + p[0], 0) / well.length
    items.push({ depth: dot([centre, 0, 50], reader), marks: () => [{ cls: 'pl-face pl-face--under', d: pathOf(well.map(at)) }] })
  })
  model.wheels.forEach((wheel) => items.push(tyre(wheel, reader, at, look)))

  items.sort((a, b) => a.depth - b.depth)
  // An underfill behind the whole body, so the hairlines where faces meet show paint, not paper.
  const body = model.faces.filter((face, f) => shows[f] && face.kind !== 'under')
  const under: Mark = {
    cls: 'pl-face pl-face--fill',
    d: body.map(outline).join(''),
    shade: body.length ? body.reduce((sum, face) => sum + shadeOf(face, light, look), 0) / body.length : 0,
  }
  return [under, ...items.flatMap((item) => item.marks())]
}

/**
 * The order marks of each pen are laid in once flattened. No underfill: a
 * pen's faces in one path leave no hairlines between them to hide.
 */
const LAYERS = ['pl-face pl-face--under', 'pl-face pl-face--paint', 'pl-face pl-face--glass', 'pl-edge', 'pl-panel', 'pl-tyre', 'pl-rim']

/**
 * The marks merged into one path per pen, in a fixed order: the same
 * drawing in a handful of paths, for a view in which nothing but the tyres
 * overlaps, as in the side elevation. Every mark of a pen must share its shade.
 */
export function flatten(marks: Mark[]): Mark[] {
  return LAYERS.flatMap((cls) => {
    const layer = marks.filter((mark) => mark.cls === cls)
    if (!layer.length) return []
    const shades = new Set(layer.map(({ shade }) => shade?.toFixed(0)))
    if (shades.size > 1) throw new Error(`Can't flatten ${cls}: its marks are shaded differently`)
    return [{ cls, d: layer.map(({ d }) => d).join(''), shade: layer[0].shade }]
  })
}

/** The camera that sets the whole car, seen as `view`, as large as fits in `box`. */
export function fitCamera(model: CarModel, view: View, box: Box): Camera {
  const ground = model.wheels.map(({ hub }) => [hub[0], hub[1], 0] as V3)
  const bounds = boundsOf([...model.vertices, ...ground].map((p) => projectView(view, p)))
  const { scale, x, y } = fitInto(bounds, box)
  return { ...view, origin: [x, y], scale }
}

export interface Thumbnail {
  coat: string
  glass: string
  under: string
  lines: string
  tyres: string
  rims: string
}

/**
 * The car as a screen shows it, small enough for a few paths: its paint,
 * glass and wells each as one, the edges that show, and the near wheels on
 * top. Seen from the front three-quarters, nothing it draws is hidden.
 */
export function drawThumbnail(model: CarModel, camera: Camera, look: Look): Thumbnail {
  const { reader, at, shows, lines, outline } = seen(model, camera)
  const showing = (kind: Face['kind']) => model.faces.filter((face, f) => shows[f] && face.kind === kind).map(outline).join('')
  const near = model.wheels.filter((wheel) => dot([0, wheel.side, 0], reader) > 0).map((wheel) => tyre(wheel, reader, at, look).marks())
  return {
    coat: showing('paint'),
    glass: showing('glass'),
    under: showing('under') + model.wells.map((well) => pathOf(well.map(at))).join(''),
    lines: lines.join(''),
    tyres: near.map(([hull]) => hull.d).join(''),
    rims: near.map(([, rim]) => rim.d).join(''),
  }
}

/** A tyre: the solid round both its faces, then the face towards the reader, with the rim on the outer one. */
function tyre(wheel: CarModel['wheels'][number], reader: V3, at: (p: V3) => Pt, look: Look): Item {
  const [x, north, z] = wheel.hub
  const inner = north - wheel.side * wheel.width
  const circle = (n: number, r: number, count = ROUND, turn = 0) =>
    Array.from({ length: count }, (_, k) => {
      const a = turn + (k * 2 * Math.PI) / count
      return at([x + r * Math.sin(a), n, z + r * Math.cos(a)])
    })
  const outerShows = dot([0, wheel.side, 0], reader) > 0
  const face = outerShows ? north : inner
  return {
    depth: dot([x, (north + inner) / 2, z], reader),
    marks: () => {
      const rim: string[] = []
      if (outerShows) {
        const turn = (look.spin * Math.PI) / 180
        rim.push(pathOf(circle(north, RIM)), pathOf(circle(north, HUB, 14)))
        for (let k = 0; k < look.spokes; k += 1) {
          const a = turn + (k * 2 * Math.PI) / look.spokes
          const point = (r: number) => at([x + r * Math.sin(a), north, z + r * Math.cos(a)])
          rim.push(pathOf([point(HUB + 1), point(RIM - 1)], false))
        }
      }
      return [
        { cls: 'pl-tyre', d: pathOf(hull([...circle(north, wheel.radius), ...circle(inner, wheel.radius)])) },
        { cls: look.rimsLit && outerShows ? 'pl-rim is-lit' : 'pl-rim', d: pathOf(circle(face, wheel.radius)) + rim.join('') },
      ]
    },
  }
}

/**
 * The turntable: its rim, the ticks round it, which turn with it, the car's
 * footprint on it, and an arrow along its near edge the way it turns.
 */
export function drawStage(model: CarModel, camera: Camera, radius: number) {
  const at = projector(camera)
  const onFloor = (r: number, radians: number) => at([r * Math.cos(radians), r * Math.sin(radians), 0])
  const rim = Array.from({ length: 96 }, (_, k) => onFloor(radius, (k * 2 * Math.PI) / 96))
  const ticks = Array.from({ length: 24 }, (_, k) => {
    const a = (k * 15 * Math.PI) / 180
    return pathOf([onFloor(radius, a), onFloor(k % 6 ? radius - 7 : radius - 16, a)], false)
  }).join('')
  const sides = [0, 7].map((k) =>
    model.stations.map((_, i) => {
      const [x, n] = model.vertices[i * 8 + k]
      return at([x, n * 1.04, 0])
    })
  )
  // The arrow stays on the reader's side as the turntable turns under it: from
  // 118° to 62° round the near edge, in the reader's frame.
  const a = (camera.azimuth * Math.PI) / 180
  const turn = Array.from({ length: 9 }, (_, k) => {
    const phi = ((118 - k * 7) * Math.PI) / 180
    const [across, away] = [(radius + 16) * Math.cos(phi), -(radius + 16) * Math.sin(phi)]
    return at([across * Math.cos(a) + away * Math.sin(a), -across * Math.sin(a) + away * Math.cos(a), 0])
  })
  return {
    rim: pathOf(rim),
    ticks,
    footprint: pathOf([...sides[0], ...sides[1].reverse()]),
    turn: pathOf(turn, false),
  }
}

/**
 * The section a plane at `east` cuts through the car: the cut, and the
 * stretch of its outline that faces the reader and the stretch behind.
 */
export function drawSection(camera: Camera, east: number) {
  const reader = towardReader(camera)
  const at = projector(camera)
  const ring = sectionAt(east)
  const cut = pathOf(ring.map(([n, z]) => at([east, n, z])))
  let near = ''
  let far = ''
  ring.forEach(([n, z], k) => {
    const [n1, z1] = ring[(k + 1) % ring.length]
    const facing = -(z1 - z) * reader[1] + (n1 - n) * reader[2] > 0
    const d = pathOf([at([east, n, z]), at([east, n1, z1])], false)
    if (facing) near += d
    else far += d
  })
  return { cut, near, far }
}
