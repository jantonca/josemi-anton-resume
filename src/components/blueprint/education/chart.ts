// The Education sheet's chart: the stretch of the world from Bilbao to
// Sydney as a plain longitude/latitude grid, the floor of the drawing. Floor
// units run east from the chart's west edge and south from its north edge;
// heights above the floor are years. Pure, so the build, the extract script
// and the browser all place things the same way.

export type LonLat = [number, number]
/** A point on or above the floor: east, south, up, in floor units. */
export type P3 = [number, number, number]

/** The chart's window, in degrees. */
export const WINDOW = { west: -20, east: 180, south: -48, north: 62 }
/** Floor units per degree. */
export const SCALE = 5
export const FLOOR = {
  width: (WINDOW.east - WINDOW.west) * SCALE,
  height: (WINDOW.north - WINDOW.south) * SCALE,
}
/** Spacing of the land dots, in degrees. */
export const DOT_STEP = 2

/** The year the floor stands for; everything above it is later. */
export const FLOOR_YEAR = 2002
/** Floor units per year up the time axis. */
export const PER_YEAR = 18

export const PLACES = {
  bilbao: { name: 'Bilbao', country: 'Spain', at: [-2.935, 43.263] as LonLat },
  sydney: { name: 'Sydney', country: 'Australia', at: [151.209, -33.869] as LonLat },
} as const
export type PlaceId = keyof typeof PLACES

const RAD = Math.PI / 180
const EARTH_KM = 6371

export function toFloor([lon, lat]: LonLat): [number, number] {
  return [(lon - WINDOW.west) * SCALE, (WINDOW.north - lat) * SCALE]
}

export const heightOf = (year: number) => (year - FLOOR_YEAR) * PER_YEAR

function toVector([lon, lat]: LonLat): P3 {
  const [l, p] = [lon * RAD, lat * RAD]
  return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)]
}

/** The angle between two places, in degrees, seen from the centre of the Earth. */
export function arcDegrees(a: LonLat, b: LonLat): number {
  const [u, v] = [toVector(a), toVector(b)]
  const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2]
  return Math.acos(Math.min(1, Math.max(-1, dot))) / RAD
}

export const distanceKm = (a: LonLat, b: LonLat) => arcDegrees(a, b) * RAD * EARTH_KM

/** Kilometres as the drawing writes them: whole, thousands set off by a space. */
export const formatKm = (km: number) => Math.round(km).toLocaleString('en-AU').replace(/,/g, ' ')

/** The shortest way round the Earth from `a` to `b`, as `steps` + 1 places. */
export function greatCircle(a: LonLat, b: LonLat, steps: number): LonLat[] {
  const [u, v] = [toVector(a), toVector(b)]
  const angle = arcDegrees(a, b) * RAD
  return Array.from({ length: steps + 1 }, (_, k) => {
    const t = k / steps
    const [p, q] = [Math.sin((1 - t) * angle) / Math.sin(angle), Math.sin(t * angle) / Math.sin(angle)]
    const [x, y, z] = [p * u[0] + q * v[0], p * u[1] + q * v[1], p * u[2] + q * v[2]]
    return [Math.atan2(y, x) / RAD, Math.asin(Math.max(-1, Math.min(1, z))) / RAD] as LonLat
  })
}
