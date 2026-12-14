// The Education drawing for any view and year, as SVG path data and label
// positions. The floor is the chart: its grid, the land as dots, Spain and
// Australia outlined, the great circle between Bilbao and Sydney. Above it
// stands the time axis, and the path I took through space and time: up
// over Bilbao from one diploma to the next, across to Sydney, and up again
// to today. A gridded plane rises through the years as the scanner;
// everything below it is inked. Pure, so the build draws the same drawing
// the browser does.
import { FLOOR, PLACES, greatCircle, heightOf, toFloor, type LonLat, type P3, type PlaceId } from './chart.ts'
import { boundsOf, fitInto, project, type Box, type Pt, type View } from './views.ts'

export interface Station {
  year: number
  place: PlaceId
}

export interface SceneData {
  dots: LonLat[]
  spain: LonLat[][]
  australia: LonLat[][]
  /** In the order they were reached. */
  stations: Station[]
  today: number
}

export interface Drawing {
  /** Path data for each mark, in the drawing's pixels. */
  marks: Record<MarkName, string>
  /**
   * Each seal at rest (its pencil outline), stamping in (ring and inner
   * ring), and how far it is stamped; its label sits on the side away from
   * the route, `end` anchored when that is the west.
   */
  stations: { outline: string; ring: string; inner: string; label: Pt; west: boolean; share: number }[]
  /** `now` is where the path meets the plane: the traveller, with the scanner's tag beside it. */
  labels: { bilbao: Pt; sydney: Pt; now: Pt; distance: Pt; today: Pt }
  /** Where the traveller is on the Earth. */
  nowAt: LonLat
  /** How far across the floor runs on screen, for reading a longitude off the plan. */
  floor: { left: number; right: number }
  ruler: { year: number; at: Pt }[]
  /** How far Spain, the crossing and Australia are inked, 0 to 1. */
  inks: { spain: number; crossing: number; australia: number }
  /** How much height shows: none seen straight down, all of it seen level. */
  rise: number
  /** How near level the view is, 0 to 1 over the last LEVELLING degrees: the floor, edge on, steps back. */
  level: number
  /** How much the scanner plane shows: as much as height does, until it fades on reaching today or as the view levels. */
  plane: number
}

export type MarkName =
  | 'frame'
  | 'grid'
  | 'dots'
  | 'spain'
  | 'australia'
  | 'route'
  | 'routeDone'
  | 'pathDone'
  | 'pathAhead'
  | 'drops'
  | 'leaders'
  | 'ruler'
  | 'plane'
  | 'planeGrid'
  | 'planeFront'

/** Degrees between grid lines. */
const GRID = 10
/** Floor units of a station's seal, and of its inner ring. */
const SEAL = 13
const SEAL_INNER = 7
/** Years a seal takes to stamp in once the plane reaches it. */
const STAMP = 0.45
/** Steps along the great circle. */
const CROSSING_STEPS = 48
const TICK = 7
/** Pixels between a mark and its label, and from a place to its name below it: kept whatever the scale. */
const LABEL_GAP = 7
const NAME_DROP = 13
/** The tilt at which the plane has gone, and over how many degrees before it that it fades. */
const LEVEL = 80
const LEVELLING = 20
/** Years past the last diploma that the plane rises, fading over the last FADE of them, its scan done. */
const PLANE_AFTER = 3
const FADE = 2

const f1 = (value: number) => (Math.round(value * 10) / 10).toString()
const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
const easeOut = (t: number) => 1 - (1 - t) ** 3

const onFloor = (lonLat: LonLat, z = 0): P3 => [...toFloor(lonLat), z]
const nudge = ([x, y]: Pt, dx: number, dy: number): Pt => [x + dx, y + dy]

export function createScene({ dots, spain, australia, stations, today }: SceneData) {
  if (stations.length < 2) throw new Error('The route needs at least two stations')
  const top = heightOf(today + 0.6)
  const planeTop = stations[stations.length - 1].year + PLANE_AFTER
  const corners = (z: number): P3[] => [
    [0, 0, z],
    [FLOOR.width, 0, z],
    [FLOOR.width, FLOOR.height, z],
    [0, FLOOR.height, z],
  ]
  const dotPoints = dots.map((dot) => onFloor(dot))
  const outlines = (rings: LonLat[][]) => rings.map((ring) => ring.map((point) => onFloor(point)))
  const [spainRings, australiaRings] = [outlines(spain), outlines(australia)]

  // The path through space and time: each leg in place goes straight up;
  // a move goes the shortest way round, rising through the years it took.
  const path: { point: P3; year: number; at: LonLat }[] = []
  stations.forEach((station, k) => {
    const at = PLACES[station.place].at
    const previous = stations[k - 1]
    if (previous && previous.place !== station.place) {
      const from = PLACES[previous.place].at
      greatCircle(from, at, CROSSING_STEPS).forEach((lonLat, step) => {
        const year = previous.year + ((station.year - previous.year) * step) / CROSSING_STEPS
        path.push({ point: onFloor(lonLat, heightOf(year)), year, at: lonLat })
      })
    } else path.push({ point: onFloor(at, heightOf(station.year)), year: station.year, at })
  })
  const last = stations[stations.length - 1]
  path.push({ point: onFloor(PLACES[last.place].at, heightOf(today)), year: today, at: PLACES[last.place].at })

  const moves = stations.flatMap((station, k) => {
    const previous = stations[k - 1]
    return previous && previous.place !== station.place ? [{ from: previous, to: station }] : []
  })
  const move = moves[0]
  const route = move ? greatCircle(PLACES[move.from.place].at, PLACES[move.to.place].at, CROSSING_STEPS).map((p) => onFloor(p)) : []

  /** The drawing's bounds in `view`, at a scale of one: the floor, the plane at its highest, the path and the time axis. */
  const boundsIn = (view: View) =>
    boundsOf(
      [...corners(0), ...corners(heightOf(planeTop)), ...path.map(({ point }) => point), [0, FLOOR.height, top] as P3].map((point) =>
        project(view, point)
      )
    )

  function draw(view: View, year: number, box: Box): Drawing {
    const fit = fitInto(boundsIn(view), box)
    const at = (point: P3): Pt => {
      const [x, y] = project(view, point)
      return [fit.x + x * fit.scale, fit.y + y * fit.scale]
    }
    // A seal's half width and half height on screen: turned, a circle stays a circle; tipped, it flattens.
    const sealAcross = SEAL * fit.scale
    const sealDown = sealAcross * Math.cos((view.tilt * Math.PI) / 180)
    /** A place's name, under its seal on the floor. */
    const nameOf = (lonLat: LonLat) => nudge(at(onFloor(lonLat)), 0, sealDown + NAME_DROP)
    const line = (points: P3[], closed = false) =>
      points.length ? points.map((point, k) => `${k ? 'L' : 'M'}${at(point).map(f1).join(' ')}`).join('') + (closed ? 'Z' : '') : ''
    const ring = (centre: P3, radius: number) =>
      line(
        Array.from({ length: 40 }, (_, k): P3 => {
          const angle = (k / 40) * Math.PI * 2
          return [centre[0] + Math.cos(angle) * radius, centre[1] + Math.sin(angle) * radius, centre[2]]
        }),
        true
      )
    const grid = (z: number) => {
      const lines: string[] = []
      for (let x = GRID * 5; x < FLOOR.width; x += GRID * 5) lines.push(line([[x, 0, z], [x, FLOOR.height, z]]))
      for (let y = FLOOR.height % (GRID * 5) || GRID * 5; y < FLOOR.height; y += GRID * 5) lines.push(line([[0, y, z], [FLOOR.width, y, z]]))
      return lines.join('')
    }

    // The path, cut where the plane is.
    const cut = path.findIndex((point) => point.year > year)
    const [done, ahead, nowAt] = ((): [P3[], P3[], LonLat] => {
      if (cut === -1) return [path.map(({ point }) => point), [], path[path.length - 1].at]
      if (cut === 0) return [[], path.map(({ point }) => point), path[0].at]
      const [a, b] = [path[cut - 1], path[cut]]
      const t = (year - a.year) / (b.year - a.year)
      const edge: P3 = [0, 1, 2].map((i) => a.point[i] + (b.point[i] - a.point[i]) * t) as P3
      const where: LonLat = [a.at[0] + (b.at[0] - a.at[0]) * t, a.at[1] + (b.at[1] - a.at[1]) * t]
      return [[...path.slice(0, cut).map(({ point }) => point), edge], [edge, ...path.slice(cut).map(({ point }) => point)], where]
    })()
    const rise = Math.sin((view.tilt * Math.PI) / 180)
    const level = clamp01((view.tilt - (LEVEL - LEVELLING)) / LEVELLING)
    const crossing = move ? clamp01((year - move.from.year) / (move.to.year - move.from.year)) : 0
    const travelled = route.slice(0, Math.max(0, Math.round(crossing * CROSSING_STEPS)) + 1)

    const z = heightOf(Math.min(planeTop, Math.max(year, stations[0].year - 1)))
    const years = Array.from({ length: Math.floor(today) - stations[0].year + 2 }, (_, k) => stations[0].year - 1 + k)
    const marked = new Set([...stations.map((station) => station.year), Math.floor(today)])

    return {
      marks: {
        frame: line(corners(0), true),
        grid: grid(0),
        dots: dotPoints.map((point) => `M${at(point).map(f1).join(' ')}h0`).join(''),
        spain: spainRings.map((points) => line(points, true)).join(''),
        australia: australiaRings.map((points) => line(points, true)).join(''),
        route: line(route),
        routeDone: travelled.length > 1 ? line(travelled) : '',
        pathDone: line(done),
        pathAhead: line(ahead),
        drops: stations
          .filter((station, k) => stations[k - 1]?.place !== station.place)
          .map((station) => line([onFloor(PLACES[station.place].at), onFloor(PLACES[station.place].at, heightOf(station.year))]))
          .join(''),
        // Each diploma's height carried across to the time axis, as heights are read in an axonometric drawing.
        leaders: stations
          .map((station) => {
            const [x, y] = toFloor(PLACES[station.place].at)
            const z = heightOf(station.year)
            return line([[x, y, z], [0, FLOOR.height, z]])
          })
          .join(''),
        ruler:
          line([[0, FLOOR.height, 0], [0, FLOOR.height, top]]) +
          years
            .map((y) => line([[0, FLOOR.height, heightOf(y)], [-(marked.has(y) ? TICK * 2 : TICK), FLOOR.height, heightOf(y)]]))
            .join(''),
        plane: line(corners(z), true),
        planeGrid: grid(z),
        planeFront: line([[0, FLOOR.height, z], [FLOOR.width, FLOOR.height, z], [FLOOR.width, 0, z]]),
      },
      stations: stations.map((station) => {
        const share = clamp01((year - station.year) / STAMP)
        // Stamped: the seal comes down large and settles to size.
        const press = 1 + 0.9 * (1 - easeOut(share))
        const centre = onFloor(PLACES[station.place].at, heightOf(station.year))
        // Labels go on the side the route does not leave by: west of a seal the route leaves eastward.
        const next = stations[stations.indexOf(station) + 1]
        const west = Boolean(next && next.place !== station.place)
        return {
          outline: ring(centre, SEAL),
          ring: ring(centre, SEAL * press),
          inner: ring(centre, SEAL_INNER * press),
          label: nudge(at(centre), (west ? -1 : 1) * (sealAcross + LABEL_GAP), 0),
          west,
          share,
        }
      }),
      labels: {
        bilbao: nameOf(PLACES.bilbao.at),
        sydney: nameOf(PLACES.sydney.at),
        now: at(done.at(-1) ?? path[0].point),
        distance: route.length ? at(route[Math.round(route.length * 0.4)]) : at([0, 0, 0]),
        today: nudge(at(onFloor(PLACES[last.place].at, heightOf(today))), 0, -(LABEL_GAP + 4)),
      },
      nowAt,
      floor: (() => {
        const xs = corners(0).map((point) => at(point)[0])
        return { left: Math.min(...xs), right: Math.max(...xs) }
      })(),
      ruler: [...marked].map((y) => ({ year: y, at: nudge(at([-TICK * 2, FLOOR.height, heightOf(y)]), -LABEL_GAP, 0) })),
      inks: {
        spain: clamp01((year - stations[0].year) / STAMP),
        crossing,
        australia: move ? clamp01((year - move.to.year + STAMP) / STAMP) : 0,
      },
      rise,
      level,
      plane: rise * (1 - level) * clamp01((planeTop - year) / FADE),
    }
  }

  /** Height over width of the drawing seen in `view`. */
  const aspectOf = (view: View) => {
    const { left, top: up, right, bottom } = boundsIn(view)
    return (bottom - up) / (right - left)
  }

  return { draw, aspectOf, top }
}
