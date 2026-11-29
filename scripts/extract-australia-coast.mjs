// Extracts Australia's coastline for the hero's location plan.
//
// Source: Natural Earth 1:50m Admin 0 – Countries (public domain),
// https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_0_countries.geojson
//
// Keeps the mainland and every island over MIN_AREA_KM2, simplifies each ring
// to SIMPLIFY_DEG and rounds to two decimals (about 1 km). The download is not
// committed; only the output is.
//
// Usage: node scripts/extract-australia-coast.mjs <ne_50m_admin_0_countries.geojson>
import { readFileSync, writeFileSync } from 'node:fs'

const OUTPUT = 'src/components/blueprint/australia-coast.json'
const MIN_AREA_KM2 = 1000
const SIMPLIFY_DEG = 0.035
/** Mid-latitude used to make degrees of longitude and latitude comparable. */
const MID_LAT = (-27 * Math.PI) / 180
const KM_PER_DEG = 111.2

const [source] = process.argv.slice(2)
if (!source) {
  console.error('Usage: node scripts/extract-australia-coast.mjs <ne_50m_admin_0_countries.geojson>')
  process.exit(1)
}

const countries = JSON.parse(readFileSync(source, 'utf8'))
const australia = countries.features.find((feature) => feature.properties.ADM0_A3 === 'AUS')
if (!australia || australia.geometry.type !== 'MultiPolygon') {
  throw new Error('Australia (ADM0_A3 AUS) not found as a MultiPolygon')
}

/** Planar position in km, good enough for areas and simplification at this scale. */
const planar = ([lon, lat]) => [lon * Math.cos(MID_LAT) * KM_PER_DEG, lat * KM_PER_DEG]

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

/** Douglas–Peucker, iterative so the mainland's ring cannot overflow the stack. */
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

const round = (value) => Math.round(value * 100) / 100

const rings = australia.geometry.coordinates
  .map(([outer]) => outer.slice(0, -1))
  .filter((ring) => areaKm2(ring) >= MIN_AREA_KM2)
  .sort((a, b) => areaKm2(b) - areaKm2(a))
  .map((ring) => simplify([...ring, ring[0]], SIMPLIFY_DEG * KM_PER_DEG).slice(0, -1))
  .map((ring) => ring.map(([lon, lat]) => [round(lon), round(lat)]))

writeFileSync(OUTPUT, `${JSON.stringify({ rings })}\n`)
console.log(`${OUTPUT}: ${rings.length} rings, ${rings.reduce((sum, ring) => sum + ring.length, 0)} points`)
