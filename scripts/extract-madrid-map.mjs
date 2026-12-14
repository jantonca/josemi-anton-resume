// Extracts the sketch map of Madrid that the Madrid plate draws.
//
// Source: OpenStreetMap, © OpenStreetMap contributors, under the Open
// Database Licence (https://www.openstreetmap.org/copyright). The plate
// credits it wherever the map is shown, and the extract, a derived database,
// is under the same licence and says so in its `source`. Two read-only
// Overpass queries (https://overpass-api.de/api/interpreter), saved as JSON;
// the downloads are not committed, only the output is. The extract in use
// was run on 2026-12-10 (Overpass timestamp_osm_base 2026-12-10T10:46:36Z):
//
//   [out:json][timeout:180];
//   (
//     way["highway"~"^(motorway|trunk|primary|secondary)$"](40.355,-3.785,40.478,-3.622);
//     way["waterway"="river"]["name"~"Manzanares"](40.355,-3.785,40.478,-3.622);
//     way["highway"~"^(tertiary|residential|pedestrian|living_street|unclassified)$"](around:1500,40.4166,-3.7038);
//     nwr["leisure"~"^(park|garden)$"]["name"~"Retiro|Casa de Campo|Parque del Oeste|Madrid Río"](40.355,-3.785,40.478,-3.622);
//     way["place"="square"](around:1500,40.4166,-3.7038);
//   );
//   out geom;
//
//   [out:json][timeout:90];
//   (
//     nwr["name"~"^(Casa de Campo|Parque de la Casa de Campo)$"](40.355,-3.785,40.478,-3.622);
//     nwr["name"~"^(Plaza Mayor|Puerta del Sol|Plaza de Oriente|Plaza de España)$"](40.40,-3.73,40.43,-3.69);
//   );
//   out geom;
//
// Every line is projected as the plate projects it (madrid-geo.ts), clipped
// to the map's disc, simplified on the plate and written as path data in
// plate units from Km 0, one string per pen. Re-run it when the projection
// changes.
//
// Usage: node scripts/extract-madrid-map.mjs <roads.json> <places.json>
import { readFileSync, writeFileSync } from 'node:fs'
import { MAP_KM, ROOT_KM, kmFromKm0, projectKm, radiusOf } from '../src/components/blueprint/plates/madrid-geo.ts'

const OUTPUT = 'src/components/blueprint/plates/madrid-map.json'

/** The old town's streets are drawn out to this distance from Km 0, in km. */
const STREETS_KM = 1
/** Lines are cut into steps no longer than this before projecting, in km, so they bend as the projection does. */
const STEP_KM = 0.03
/** How far a simplified line may stray from the projected one, in plate units. */
const TOLERANCE = 0.35
/**
 * A line lying this close to one already drawn, along almost all of it, is
 * the other carriageway of the same road: drawn once, in plate units.
 */
const SAME_ROAD = 1.6

/** The streets the site's own map names (docs/map-source.md in its repository). */
const NAMED = new Set([
  'Gran Vía',
  'Calle de Alcalá',
  'Calle Mayor',
  'Calle de Bailén',
  'Paseo del Prado',
  'Paseo de Recoletos',
  'Paseo de la Castellana',
  'Calle de Toledo',
  'Calle de Atocha',
  'Calle de Segovia',
  'Calle de la Princesa',
  'Calle del General Ricardos',
  'Calle del Rollo',
])
const PARKS = new Set(['Parque del Retiro', 'Parque del Oeste', 'Madrid Río', 'Casa de Campo'])
const SQUARES = new Set(['Plaza Mayor', 'Puerta del Sol', 'Plaza de Oriente', 'Plaza de España'])
const STREET_TYPES = new Set(['tertiary', 'residential', 'pedestrian', 'living_street', 'unclassified'])
// Secondary roads come with the first query but are drawn only where they carry a major road's
// name: the rest add weight, not Madrid.
const MAJOR_TYPES = new Set(['motorway', 'trunk', 'primary'])

const [roadsPath, placesPath] = process.argv.slice(2)
if (!roadsPath || !placesPath) throw new Error('Pass the paths to the two Overpass JSON downloads')
const elements = [roadsPath, placesPath].flatMap((path) => JSON.parse(readFileSync(path, 'utf8')).elements)

// ---------- Geometry ----------

const toKm = (geometry) => geometry.map(({ lat, lon }) => kmFromKm0({ lat, lng: lon }))

/** A line in km, cut into short steps, then projected onto the plate. */
function projected(km) {
  const out = []
  km.forEach((point, k) => {
    if (k) {
      const [ax, ay] = km[k - 1]
      const steps = Math.ceil(Math.hypot(point[0] - ax, point[1] - ay) / STEP_KM)
      for (let s = 1; s < steps; s += 1) out.push(projectKm([ax + ((point[0] - ax) * s) / steps, ay + ((point[1] - ay) * s) / steps]))
    }
    out.push(projectKm(point))
  })
  return out
}

/** The stretches of a line inside a circle round Km 0 of radius `r`, cut where it crosses. */
function clipToCircle(line, r) {
  const inside = ([x, y]) => Math.hypot(x, y) <= r
  /** Where the segment a→b crosses the circle, as a share of the way along it. */
  const crossing = (a, b) => {
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
    const qa = dx * dx + dy * dy
    const qb = 2 * (a[0] * dx + a[1] * dy)
    const qc = a[0] * a[0] + a[1] * a[1] - r * r
    const root = Math.sqrt(Math.max(0, qb * qb - 4 * qa * qc))
    return [(-qb - root) / (2 * qa), (-qb + root) / (2 * qa)].filter((t) => t >= 0 && t <= 1)
  }
  const at = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  const runs = []
  let run = inside(line[0]) ? [line[0]] : null
  for (let k = 1; k < line.length; k += 1) {
    const [a, b] = [line[k - 1], line[k]]
    const ts = crossing(a, b)
    if (run && inside(b)) run.push(b)
    else if (run) {
      run.push(at(a, b, ts.at(-1) ?? 1))
      runs.push(run)
      run = null
    } else if (inside(b)) run = [at(a, b, ts[0] ?? 0), b]
    else if (ts.length === 2) runs.push([at(a, b, ts[0]), at(a, b, ts[1])])
  }
  if (run) runs.push(run)
  return runs.filter((stretch) => stretch.length > 1)
}

/** Douglas–Peucker, keeping both ends. */
function simplify(points, tolerance = TOLERANCE) {
  if (points.length < 3) return points
  const keep = new Uint8Array(points.length)
  keep[0] = keep[points.length - 1] = 1
  const stack = [[0, points.length - 1]]
  while (stack.length) {
    const [first, last] = stack.pop()
    const [ax, ay] = points[first]
    const [bx, by] = points[last]
    const length = Math.hypot(bx - ax, by - ay) || 1
    let [worst, at] = [0, -1]
    for (let k = first + 1; k < last; k += 1) {
      const [px, py] = points[k]
      const off = Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / length
      if (off > worst) [worst, at] = [off, k]
    }
    if (worst > tolerance) {
      keep[at] = 1
      stack.push([first, at], [at, last])
    }
  }
  return points.filter((_, k) => keep[k])
}

const lengthOf = (points) => points.reduce((sum, p, k) => (k ? sum + Math.hypot(p[0] - points[k - 1][0], p[1] - points[k - 1][1]) : 0), 0)

/** Path data for lines (or closed rings), each point rounded to a tenth and written relative to the last. */
function pathOf(lines, closed = false) {
  const tenth = (v) => Math.round(v * 10)
  const num = (v) => {
    const s = (v / 10).toString()
    return v < 0 ? s : ` ${s}`
  }
  return lines
    .map((line) => {
      const points = line.map(([x, y]) => [tenth(x), tenth(y)])
      let d = `M${points[0][0] / 10}${num(points[0][1])}`
      let segment = ''
      for (let k = 1; k < points.length; k += 1) {
        const [dx, dy] = [points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]]
        if (!dx && !dy) continue
        segment += `${num(dx)}${num(dy)}`
      }
      d += `l${segment.trimStart()}`
      return closed ? `${d}z` : d
    })
    .join('')
}

// ---------- Rings from multipolygons ----------

const same = (a, b) => a.lat === b.lat && a.lon === b.lon

/** The outer rings of a relation, stitched from its member ways. */
function outerRings(relation) {
  const pieces = relation.members.filter((m) => m.type === 'way' && m.role === 'outer' && m.geometry).map((m) => [...m.geometry])
  const rings = []
  while (pieces.length) {
    let ring = pieces.shift()
    let grown = true
    while (!same(ring[0], ring.at(-1)) && grown) {
      grown = false
      for (let k = 0; k < pieces.length; k += 1) {
        const piece = pieces[k]
        if (same(ring.at(-1), piece[0])) ring = ring.concat(piece.slice(1))
        else if (same(ring.at(-1), piece.at(-1))) ring = ring.concat([...piece].reverse().slice(1))
        else continue
        pieces.splice(k, 1)
        grown = true
        break
      }
    }
    if (same(ring[0], ring.at(-1))) rings.push(ring)
  }
  return rings
}

// ---------- Layers ----------

const layers = { river: [], m30: [], m30Hidden: [], named: [], roads: [], streets: [], squares: [], parks: [] }
const mapRadius = radiusOf(MAP_KM)
const streetRadius = radiusOf(STREETS_KM)

function addLine(layer, geometry, radius = mapRadius) {
  for (const stretch of clipToCircle(projected(toKm(geometry)), radius)) {
    const line = simplify(stretch)
    if (lengthOf(line) >= 1) layers[layer].push(line)
  }
}

function addRing(layer, geometry, tolerance = 0.5) {
  // A closed ring starts and ends on one point, which gives Douglas–Peucker no
  // baseline: simplify it as two halves, split at the point furthest from its start.
  const points = projected(toKm(geometry))
  const [x0, y0] = points[0]
  const far = points.reduce((best, [x, y], k) => (Math.hypot(x - x0, y - y0) > Math.hypot(points[best][0] - x0, points[best][1] - y0) ? k : best), 0)
  const ring = [...simplify(points.slice(0, far + 1), tolerance), ...simplify(points.slice(far), tolerance).slice(1)]
  const near = ring.some(([x, y]) => Math.hypot(x, y) < mapRadius + 20)
  if (near && ring.length > 3) layers[layer].push(ring.slice(0, -1))
}

/** Length of a way on the ground, in km. */
const kmLong = (geometry) => lengthOf(toKm(geometry))
/**
 * Where the M-30 runs underground for more than this, in km, it is drawn as
 * a hidden line, as it is along the Manzanares under Madrid Río; shorter
 * tunnels and every other road's underpasses are drawn as the road.
 */
const BURIED_KM = 0.4
/** A secondary way that carries a major road's name is that road, between two of its stretches. */
const majorNames = new Set(
  elements.filter((e) => e.type === 'way' && MAJOR_TYPES.has(e.tags?.highway) && e.tags?.name).map((e) => e.tags.name)
)

const seen = new Set()
for (const element of elements) {
  const key = `${element.type}${element.id}`
  if (seen.has(key)) continue
  seen.add(key)
  const tags = element.tags ?? {}
  const { highway, name } = tags

  if (element.type === 'relation') {
    const park = (tags.leisure === 'park' && PARKS.has(name)) || (name === 'Casa de Campo' && tags.landuse === 'forest')
    const square = tags.type === 'multipolygon' && SQUARES.has(name) && (tags.place === 'square' || highway === 'pedestrian')
    if (park || square) outerRings(element).forEach((ring) => addRing(park ? 'parks' : 'squares', ring))
    continue
  }
  if (element.type !== 'way' || !element.geometry) continue
  const geometry = element.geometry
  const closed = geometry.length > 3 && same(geometry[0], geometry.at(-1))

  if (tags.waterway === 'river') addLine('river', geometry)
  else if (tags.leisure === 'park' && PARKS.has(name) && closed) addRing('parks', geometry)
  else if (tags.place === 'square' && closed) addRing('squares', geometry, 0.3)
  else if (highway === 'motorway' && /\bM-30\b/.test(tags.ref ?? ''))
    addLine(tags.tunnel && kmLong(geometry) > BURIED_KM ? 'm30Hidden' : 'm30', geometry)
  else if (!highway || tags.area === 'yes') continue
  else if (NAMED.has(name)) addLine('named', geometry, STREET_TYPES.has(highway) ? streetRadius : mapRadius)
  else if (MAJOR_TYPES.has(highway) || (highway === 'secondary' && majorNames.has(name))) addLine('roads', geometry)
  else if (STREET_TYPES.has(highway)) addLine('streets', geometry, streetRadius)
}

/** Drops the stretches of lines that run alongside a longer one already kept, as a divided road's second carriageway does. */
function onceEach(lines, within = SAME_ROAD) {
  const cell = (x, y) => `${Math.floor(x / within)},${Math.floor(y / within)}`
  const grid = new Map()
  /** Points every plate unit along a line. */
  const samples = (line) =>
    line.flatMap((p, k) => {
      if (!k) return [p]
      const [a, n] = [line[k - 1], Math.ceil(Math.hypot(p[0] - line[k - 1][0], p[1] - line[k - 1][1]))]
      return Array.from({ length: n }, (_, s) => [a[0] + ((p[0] - a[0]) * (s + 1)) / n, a[1] + ((p[1] - a[1]) * (s + 1)) / n])
    })
  const near = ([x, y]) => {
    const [cx, cy] = [Math.floor(x / within), Math.floor(y / within)]
    for (let i = -1; i <= 1; i += 1)
      for (let j = -1; j <= 1; j += 1)
        for (const [qx, qy] of grid.get(`${cx + i},${cy + j}`) ?? []) if (Math.hypot(qx - x, qy - y) <= within) return true
    return false
  }
  const kept = []
  // Longest first: each line keeps only the stretches that are not already drawn,
  // each grown back by `within` so it still meets the line it leaves.
  for (const line of [...lines].sort((a, b) => lengthOf(b) - lengthOf(a))) {
    const points = samples(line)
    const free = points.map((p) => !near(p))
    const reach = Math.ceil(within)
    const keep = free.map((_, k) => free.slice(Math.max(0, k - reach), k + reach + 1).some(Boolean))
    let run = []
    const flush = () => {
      if (run.length > 1) {
        kept.push(simplify(run))
        run.forEach((p) => grid.set(cell(...p), [...(grid.get(cell(...p)) ?? []), p]))
      }
      run = []
    }
    points.forEach((p, k) => (keep[k] ? run.push(p) : flush()))
    flush()
  }
  return kept
}
for (const layer of ['m30', 'm30Hidden', 'named', 'roads']) layers[layer] = onceEach(layers[layer])

// The extract is a database derived from OpenStreetMap, so it is shared under
// the same licence and carries its notice with it.
const output = {
  source: '© OpenStreetMap contributors. This extract is available under the Open Database Licence 1.0: https://opendatacommons.org/licenses/odbl/1-0/',
  rootKm: ROOT_KM,
  mapKm: MAP_KM,
  streetsKm: STREETS_KM,
  ...Object.fromEntries(Object.entries(layers).map(([layer, lines]) => [layer, pathOf(lines, layer === 'parks' || layer === 'squares')])),
}
writeFileSync(OUTPUT, `${JSON.stringify(output, null, 2)}\n`)
const sizes = Object.entries(layers)
  .map(([layer]) => [layer, output[layer]])
  .map(([layer, d]) => `${layer} ${(d.length / 1024).toFixed(1)} KB`)
console.log(`${OUTPUT}: ${sizes.join(', ')}`)
