// Build time only. Projects Australia's coastline (australia-coast.json, see
// scripts/extract-australia-coast.mjs) for the hero's location plan: the
// outlines the plotter draws, a 10° graticule, the dot grid of the finished
// map and where home sits on it. Coordinates are in a viewBox WIDTH wide.
import coast from './australia-coast.json'

interface LonLat {
  longitude: number
  latitude: number
}

export interface GraticuleLine {
  d: string
  label: string
  /** The sheet edge the line is labelled on, and where along it (0 to 1). */
  edge: 'left' | 'top'
  at: number
}

export interface PlaceMap {
  width: number
  height: number
  /** Closed outlines in plotting order: the mainland from home, then the islands nearest first. */
  coast: string[]
  graticule: GraticuleLine[]
  /** Rows of dots on land, drawn with a dash of 0 every dotPitch and round caps. */
  dots: string
  dotPitch: number
  home: { x: number; y: number }
  /** Distance from home to the furthest dot. */
  reach: number
  unitsPerKm: number
}

/** Lambert conformal conic with the standard parallels Geoscience Australia uses. */
const PARALLELS = [-18, -36]
const CENTRAL_MERIDIAN = 134
const EARTH_RADIUS_KM = 6371

const WIDTH = 1000
const PAD = 36
const DOT_PITCH = 20
const GRATICULE_STEP = 10

type Vec = [number, number]

const rad = (degrees: number) => (degrees * Math.PI) / 180
const cone = (phi: number) => Math.tan(Math.PI / 4 + phi / 2)
const [phi1, phi2] = PARALLELS.map(rad)
const N = Math.log(Math.cos(phi1) / Math.cos(phi2)) / Math.log(cone(phi2) / cone(phi1))
const F = (Math.cos(phi1) * cone(phi1) ** N) / N

/** Projected position on a unit sphere, x east and y south, so it maps straight to SVG. */
function lcc(longitude: number, latitude: number): Vec {
  const rho = F / cone(rad(latitude)) ** N
  const theta = N * rad(longitude - CENTRAL_MERIDIAN)
  return [rho * Math.sin(theta), rho * Math.cos(theta)]
}

const rings = coast.rings.map((ring) => ring.map(([lon, lat]) => lcc(lon, lat)))
const all = rings.flat()
const minX = Math.min(...all.map(([x]) => x))
const maxX = Math.max(...all.map(([x]) => x))
const minY = Math.min(...all.map(([, y]) => y))
const maxY = Math.max(...all.map(([, y]) => y))
const SCALE = (WIDTH - PAD * 2) / (maxX - minX)
const HEIGHT = Math.round((maxY - minY) * SCALE + PAD * 2)

const toView = ([x, y]: Vec): Vec => [(x - minX) * SCALE + PAD, (y - minY) * SCALE + PAD]
const project = (longitude: number, latitude: number) => toView(lcc(longitude, latitude))

const num = (value: number) => String(Math.round(value * 10) / 10)
const pt = ([x, y]: Vec) => `${num(x)} ${num(y)}`
const dist = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Starts a closed ring at its vertex nearest `from`. */
function startNear(ring: Vec[], from: Vec): Vec[] {
  let best = 0
  ring.forEach((point, index) => {
    if (dist(point, from) < dist(ring[best], from)) best = index
  })
  return [...ring.slice(best), ...ring.slice(0, best)]
}

/** The mainland from home, heading up the coast, then each nearest island in turn. */
function plotOrder(home: Vec): string[] {
  const [mainland, ...islands] = rings.map((ring) => ring.map(toView))
  let route = startNear(mainland, home)
  // Up the coast first: north is towards smaller y.
  if (route[1][1] > route[0][1]) route = [route[0], ...route.slice(1).reverse()]
  const ordered = [route]

  let pen = home
  const left = [...islands]
  while (left.length) {
    left.sort((a, b) => Math.min(...a.map((p) => dist(p, pen))) - Math.min(...b.map((p) => dist(p, pen))))
    const next = startNear(left.shift() as Vec[], pen)
    ordered.push(next)
    pen = next[0]
  }
  return ordered.map((ring) => `M${ring.map(pt).join('L')}Z`)
}

const inside = (point: Vec) => point[0] >= 0 && point[0] <= WIDTH && point[1] >= 0 && point[1] <= HEIGHT

/** The point where a line crosses the map's edge between two parameters, one on each side. */
function edgePoint(sample: (s: number) => Vec, outside: number, onMap: number): Vec {
  let [a, b] = [outside, onMap]
  for (let i = 0; i < 24; i += 1) {
    const mid = (a + b) / 2
    if (inside(sample(mid))) b = mid
    else a = mid
  }
  return sample(b)
}

/** Samples a line of the graticule, keeps the part on the map, and finds where it leaves `edge`. */
function graticuleLine(sample: (s: number) => Vec, from: number, to: number, label: string, edge: GraticuleLine['edge']) {
  const steps = 100
  const at = (i: number) => from + ((to - from) * i) / steps
  const points: Vec[] = []
  for (let i = 0; i <= steps; i += 1) {
    const here = inside(sample(at(i)))
    const before = i > 0 && inside(sample(at(i - 1)))
    if (here && i > 0 && !before) points.push(edgePoint(sample, at(i - 1), at(i)))
    if (here) points.push(sample(at(i)))
    if (!here && before) points.push(edgePoint(sample, at(i), at(i - 1)))
  }
  if (points.length < 2) return null

  const crossing = [points[0], points.at(-1) as Vec].find((p) => (edge === 'left' ? p[0] : p[1]) < 0.5)
  if (!crossing) return null

  return {
    d: `M${points.map(pt).join('L')}`,
    label,
    edge,
    at: Math.round((edge === 'left' ? crossing[1] / HEIGHT : crossing[0] / WIDTH) * 1000) / 1000,
  }
}

function graticule(): GraticuleLine[] {
  const lines: (GraticuleLine | null)[] = []
  for (let lon = 110; lon <= 160; lon += GRATICULE_STEP) {
    lines.push(graticuleLine((lat) => project(lon, lat), 0, -50, `${lon}°E`, 'top'))
  }
  for (let lat = -10; lat >= -40; lat -= GRATICULE_STEP) {
    lines.push(graticuleLine((lon) => project(lon, lat), 100, 170, `${-lat}°S`, 'left'))
  }
  return lines.filter((line): line is GraticuleLine => line !== null)
}

function onLand([x, y]: Vec): boolean {
  let crossings = 0
  for (const ring of rings) {
    const view = ring.map(toView)
    for (let i = 0, j = view.length - 1; i < view.length; j = i, i += 1) {
      const [xi, yi] = view[i]
      const [xj, yj] = view[j]
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) crossings += 1
    }
  }
  return crossings % 2 === 1
}

/** Each row's runs of land as one segment; a dash of 0 every pitch draws the dots. */
function landDots(home: Vec) {
  const runs: string[] = []
  let reach = 0
  for (let y = DOT_PITCH / 2; y < HEIGHT; y += DOT_PITCH) {
    let start: number | null = null
    let end = 0
    for (let x = DOT_PITCH / 2; x <= WIDTH; x += DOT_PITCH) {
      if (onLand([x, y])) {
        start ??= x
        end = x
        reach = Math.max(reach, dist([x, y], home))
      } else if (start !== null) {
        runs.push(`M${num(start)} ${num(y)}H${num(end)}`)
        start = null
      }
    }
    if (start !== null) runs.push(`M${num(start)} ${num(y)}H${num(end)}`)
  }
  return { dots: runs.join(''), reach: Math.ceil(reach) }
}

export function placeMap(home: LonLat): PlaceMap {
  const point = project(home.longitude, home.latitude)
  const { dots, reach } = landDots(point)
  return {
    width: WIDTH,
    height: HEIGHT,
    coast: plotOrder(point),
    graticule: graticule(),
    dots,
    dotPitch: DOT_PITCH,
    home: { x: Math.round(point[0] * 10) / 10, y: Math.round(point[1] * 10) / 10 },
    reach,
    // The scale is true on the standard parallels and within about 1% between them.
    unitsPerKm: SCALE / EARTH_RADIUS_KM,
  }
}

/** Degrees and whole minutes, as in 33°52′S 151°12′E. */
export function formatCoordinates({ latitude, longitude }: LonLat): string {
  const dm = (value: number, positive: string, negative: string) => {
    const abs = Math.abs(value)
    const degrees = Math.floor(abs)
    const minutes = Math.floor((abs - degrees) * 60)
    return `${degrees}°${String(minutes).padStart(2, '0')}′${value < 0 ? negative : positive}`
  }
  return `${dm(latitude, 'N', 'S')} ${dm(longitude, 'E', 'W')}`
}
