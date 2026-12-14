// Extracts Australia's coastline for the hero's location plan.
//
// Source: Natural Earth 1:50m Admin 0 – Countries (public domain),
// https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_0_countries.geojson
//
// Keeps the mainland and every island over 1000 km², simplifies each ring
// to 0.035° and rounds to two decimals (about 1 km). The download is not
// committed; only the output is.
//
// Usage: node scripts/extract-australia-coast.mjs <ne_50m_admin_0_countries.geojson>
import { writeFileSync } from 'node:fs'
import { outlinesOf, readCountries } from './natural-earth.mjs'

const OUTPUT = 'src/components/blueprint/australia-coast.json'

const rings = outlinesOf(readCountries(process.argv[2]), 'AUS', {
  midLatDeg: -27,
  minAreaKm2: 1000,
  simplifyDeg: 0.035,
})

writeFileSync(OUTPUT, `${JSON.stringify({ rings })}\n`)
console.log(`${OUTPUT}: ${rings.length} rings, ${rings.reduce((sum, ring) => sum + ring.length, 0)} points`)
