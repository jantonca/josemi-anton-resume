// Extracts the land for the Education sheet's chart: a dot on every grid
// point of the chart's window that falls on land, and Spain's outline (the
// chart takes Australia's from the hero's australia-coast.json).
//
// Source: Natural Earth 1:50m Admin 0 – Countries (public domain),
// https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_0_countries.geojson
// The download is not committed; only the output is.
//
// Usage: node scripts/extract-education-chart.mjs <ne_50m_admin_0_countries.geojson>
import { writeFileSync } from 'node:fs'
import { DOT_STEP, WINDOW } from '../src/components/blueprint/education/chart.ts'
import { outlinesOf, readCountries } from './natural-earth.mjs'

const OUTPUT = 'src/components/blueprint/education/chart-land.json'

const features = readCountries(process.argv[2])

/** Every outer ring of every country, with its bounding box to skip it quickly. */
const rings = features.flatMap(({ geometry }) =>
  (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates).map(([outer]) => {
    const lons = outer.map(([lon]) => lon)
    const lats = outer.map(([, lat]) => lat)
    return { outer, box: [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)] }
  })
)

/** Even–odd ray casting. */
function inside([x, y], ring) {
  let hit = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}

const onLand = (point) =>
  rings.some(({ outer, box: [w, s, e, n] }) => point[0] >= w && point[0] <= e && point[1] >= s && point[1] <= n && inside(point, outer))

// Dots sit in the middle of each grid cell, so none falls on the window's edge.
const dots = []
for (let lat = WINDOW.north - DOT_STEP / 2; lat > WINDOW.south; lat -= DOT_STEP) {
  for (let lon = WINDOW.west + DOT_STEP / 2; lon < WINDOW.east; lon += DOT_STEP) {
    if (onLand([lon, lat])) dots.push([lon, lat])
  }
}

const spain = outlinesOf(features, 'ESP', { midLatDeg: 40, minAreaKm2: 1000, simplifyDeg: 0.05 })

writeFileSync(OUTPUT, `${JSON.stringify({ dots, spain })}\n`)
console.log(`${OUTPUT}: ${dots.length} dots; Spain ${spain.length} rings, ${spain.reduce((sum, ring) => sum + ring.length, 0)} points`)
