// Shared by the scripts that extract map data for the sheets from Natural
// Earth's 1:50m Admin 0 – Countries GeoJSON (public domain). Areas and
// distances are taken on a plane fitted at one latitude, good enough at the
// scale of one country.
import { readFileSync } from 'node:fs'

export const KM_PER_DEG = 111.2

/** The countries' features, from the GeoJSON at `path`. */
export function readCountries(path) {
  if (!path) throw new Error('Pass the path to ne_50m_admin_0_countries.geojson')
  return JSON.parse(readFileSync(path, 'utf8')).features
}

/** A country's polygons as [outer, ...holes] rings, whether stored as a Polygon or a MultiPolygon. */
export function polygonsOf(features, code) {
  const country = features.find((feature) => feature.properties.ADM0_A3 === code)
  if (!country) throw new Error(`Country ${code} not found`)
  const { type, coordinates } = country.geometry
  return type === 'Polygon' ? [coordinates] : coordinates
}

/** Area and simplification for rings near `midLatDeg`, in km. */
export function planeAt(midLatDeg) {
  const shrink = Math.cos((midLatDeg * Math.PI) / 180)
  const planar = ([lon, lat]) => [lon * shrink * KM_PER_DEG, lat * KM_PER_DEG]

  function areaKm2(ring) {
    let sum = 0
    ring.forEach((point, index) => {
      const [x1, y1] = planar(point)
      const [x2, y2] = planar(ring[(index + 1) % ring.length])
      sum += x1 * y2 - x2 * y1
    })
    return Math.abs(sum / 2)
  }

  function distanceToSegment(point, start, end) {
    const [px, py] = planar(point)
    const [ax, ay] = planar(start)
    const [bx, by] = planar(end)
    const dx = bx - ax
    const dy = by - ay
    const lengthSq = dx * dx + dy * dy
    const t = lengthSq ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq)) : 0
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
  }

  /** Douglas–Peucker, iterative so a long ring cannot overflow the stack. */
  function simplify(points, toleranceKm) {
    const keep = new Uint8Array(points.length)
    keep[0] = 1
    keep[points.length - 1] = 1
    const stack = [[0, points.length - 1]]
    while (stack.length) {
      const [first, last] = stack.pop()
      let furthest = -1
      let distance = toleranceKm
      for (let index = first + 1; index < last; index += 1) {
        const d = distanceToSegment(points[index], points[first], points[last])
        if (d > distance) {
          distance = d
          furthest = index
        }
      }
      if (furthest !== -1) {
        keep[furthest] = 1
        stack.push([first, furthest], [furthest, last])
      }
    }
    return points.filter((_, index) => keep[index])
  }

  return { areaKm2, simplify }
}

/** A country's outer rings over `minAreaKm2`, largest first, simplified to `simplifyDeg` and rounded to two decimals. */
export function outlinesOf(features, code, { midLatDeg, minAreaKm2, simplifyDeg }) {
  const { areaKm2, simplify } = planeAt(midLatDeg)
  const round = (value) => Math.round(value * 100) / 100
  return polygonsOf(features, code)
    .map(([outer]) => outer.slice(0, -1))
    .filter((ring) => areaKm2(ring) >= minAreaKm2)
    .sort((a, b) => areaKm2(b) - areaKm2(a))
    .map((ring) => simplify([...ring, ring[0]], simplifyDeg * KM_PER_DEG).slice(0, -1))
    .map((ring) => ring.map(([lon, lat]) => [round(lon), round(lat)]))
}
