import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { KM_ZERO, MAP_KM, ROOT_KM, bearing, kmFromKm0, project, projectKm, radiusOf } from '../../src/components/blueprint/plates/madrid-geo.ts'
import { GLIMPSES, JOURNEY_ROUTE, ROADS, routeOf } from '../../src/components/blueprint/plates/madrid-glimpses.ts'
import {
  CARD,
  KM0,
  LEGS,
  MAP_R,
  PROGRESS,
  ROAD_MARKS,
  STOPS,
  arcOf,
  cardOf,
  pointOn,
  progressAt,
  roundelAt,
  walkAt,
} from '../../src/components/blueprint/plates/madrid-scene.ts'
import { retype } from '../../src/components/blueprint/plates/plate-marks.ts'

const map = JSON.parse(readFileSync(new URL('../../src/components/blueprint/plates/madrid-map.json', import.meta.url), 'utf8'))

const near = (actual, expected, label, within = 0.15) =>
  assert.ok(Math.abs(actual - expected) <= within, `${label}: ${actual} ≠ ${expected}`)
const nearPt = (actual, expected, label, within) => {
  near(actual[0], expected[0], `${label} x`, within)
  near(actual[1], expected[1], `${label} y`, within)
}

/** The lines of path data written as "M x y l dx dy …", each as absolute points. */
function linesOf(d) {
  const lines = []
  for (const [, command, body] of d.matchAll(/([Mlz])([^Mlz]*)/g)) {
    const numbers = (body.match(/-?\d*\.?\d+/g) ?? []).map(Number)
    if (command === 'M') lines.push([[numbers[0], numbers[1]]])
    else if (command === 'l') {
      const line = lines.at(-1)
      for (let k = 0; k + 1 < numbers.length; k += 2) {
        const [x, y] = line.at(-1)
        line.push([x + numbers[k], y + numbers[k + 1]])
      }
    }
  }
  return lines
}

/** The quadratic arc that path data "M p Q q s" draws, evaluated at t. */
function onArc(d, t) {
  const [px, py, qx, qy, sx, sy] = d.match(/-?\d*\.?\d+/g).map(Number)
  const u = 1 - t
  return [u * u * px + 2 * u * t * qx + t * t * sx, u * u * py + 2 * u * t * qy + t * t * sy]
}

describe('Madrid measured from Km 0', () => {
  it('puts Km 0 at the centre and north at the top', () => {
    assert.deepEqual(project(KM_ZERO), [0, 0])
    const north = projectKm([0, 1])
    near(north[0], 0, 'due north stays on the meridian')
    assert.ok(north[1] < 0, 'north is up the plate')
  })

  it('sets each place at the square root of its distance, along its true bearing', () => {
    for (const km of [0.25, 1, 4, 9]) {
      const [x, y] = projectKm([km * 0.6, km * 0.8])
      near(Math.hypot(x, y), ROOT_KM * Math.sqrt(km), `${km} km out`)
      near(Math.atan2(x, -y), Math.atan2(0.6, 0.8), `${km} km bearing`, 1e-9)
    }
  })

  it('reckons kilometres as the site does, from its own Km 0', () => {
    assert.deepEqual(KM_ZERO, { lat: 40.4166, lng: -3.7038 })
    const [east, north] = kmFromKm0({ lat: 40.4166 + 1 / 111.19, lng: -3.7038 })
    near(east, 0, 'east', 1e-9)
    near(north, 1, 'north', 1e-9)
  })

  it('aims the six radial roads clockwise from the north, A-1 to A-6', () => {
    const degrees = ROADS.map(bearing)
    assert.deepEqual(
      ROADS.map((road) => road.id),
      ['A-1', 'A-2', 'A-3', 'A-4', 'A-5', 'A-6']
    )
    degrees.slice(1).forEach((d, k) => assert.ok(d > degrees[k], `${ROADS[k + 1].id} is clockwise of ${ROADS[k].id}`))
    assert.ok(degrees[0] < 1, 'A-1 runs due north to Burgos')
  })
})

describe('The site’s seven glimpses', () => {
  it('holds the stops in route order, each opening a page of its own', () => {
    assert.deepEqual(
      GLIMPSES.map(routeOf),
      [
        '/glimpses/plaza-de-espana/',
        '/glimpses/fiesta-de-los-mayos/',
        '/glimpses/colonia-de-la-prensa/',
        '/glimpses/justicia-popular/',
        '/glimpses/palacio-de-cristal/',
        '/glimpses/palacio-real/',
        '/glimpses/monumento-mauthausen/',
      ]
    )
    assert.equal(JOURNEY_ROUTE, '/#glimpses')
  })

  it('frames each photo the way it was taken', () => {
    assert.deepEqual(
      GLIMPSES.map((glimpse) => glimpse.orientation[0]),
      ['p', 'p', 'l', 'p', 'l', 'p', 'l']
    )
    const widthOf = (index) => Number(cardOf(index).frame.match(/h(\d+)/)[1])
    assert.ok(widthOf(2) > widthOf(0), 'a landscape photo is framed wider than a portrait')
  })
})

describe('The walk on the plate', () => {
  it('sets every stop inside the map, the five central ones near the old town', () => {
    STOPS.forEach((stop, k) => assert.ok(Math.hypot(stop[0] - KM0[0], stop[1] - KM0[1]) < MAP_R - 8, `stop ${k + 1} clear of the edge`))
    const central = STOPS.filter((stop) => Math.hypot(stop[0] - KM0[0], stop[1] - KM0[1]) < radiusOf(2))
    assert.equal(central.length, 5, '01, 02, 05, 06 and 07 lie within 2 km')
  })

  it('walks Km 0 → 01 → … → 07, one arc a leg', () => {
    assert.equal(LEGS.length, GLIMPSES.length)
    assert.deepEqual(LEGS[0].from, KM0)
    LEGS.forEach((leg, k) => {
      assert.deepEqual(leg.to, STOPS[k])
      if (k) assert.deepEqual(leg.from, STOPS[k - 1])
    })
  })

  it('bows its legs to alternate sides, as the site’s do', () => {
    const side = ({ from, via, to }) => Math.sign((to[0] - from[0]) * (via[1] - from[1]) - (to[1] - from[1]) * (via[0] - from[0]))
    LEGS.slice(1).forEach((leg, k) => assert.notEqual(side(leg), side(LEGS[k]), `leg ${k + 2} bows the other way`))
  })

  it('draws a stretch of a leg exactly on the leg', () => {
    const leg = LEGS[2]
    const stretch = arcOf(leg, 0.2, 0.7)
    nearPt(onArc(stretch, 0), pointOn(leg, 0.2), 'start')
    nearPt(onArc(stretch, 1), pointOn(leg, 0.7), 'end')
    nearPt(onArc(stretch, 0.5), pointOn(leg, 0.45), 'middle')
    assert.equal(arcOf(leg, 0.5, 0.5), '', 'no stretch, no path')
    nearPt(onArc(arcOf(leg, -0.2, 0.3), 0), leg.from, 'held to the leg’s start')
  })

  it('has the roundel at Km 0 before it sets out, and at each stop when it arrives', () => {
    assert.deepEqual(roundelAt(0), KM0)
    STOPS.forEach((stop, k) => nearPt(roundelAt(k + 1), stop, `at ${k + 1}`, 0.11))
    assert.deepEqual(walkAt(LEGS.length), { leg: LEGS.length - 1, t: 1 }, 'the walk ends at the last stop')
    assert.deepEqual(walkAt(2.25), { leg: 2, t: 0.25 })
    assert.deepEqual(walkAt(99), walkAt(LEGS.length), 'held to the end')
  })

  it('fills the progress bar as the legs are walked', () => {
    assert.equal(progressAt(0), '')
    assert.equal(progressAt(LEGS.length), `M${PROGRESS.x} ${PROGRESS.y}h${PROGRESS.width}`)
  })
})

describe('The card each stop opens', () => {
  it('fits every title inside the card in at most three lines', () => {
    GLIMPSES.forEach((glimpse, k) => {
      const { title } = cardOf(k)
      assert.ok(title.length >= 1 && title.length <= 3, `${glimpse.slug}: ${title.length} lines`)
      title.forEach((line) => assert.ok(line.length <= 24, `${glimpse.slug}: “${line}” is too long`))
      assert.equal(title.join(' '), glimpse.title, `${glimpse.slug}: no word lost`)
    })
  })

  it('numbers the stops as the site’s counter does, and keeps the photo inside the card', () => {
    assert.equal(cardOf(2).counter, '03 / 07')
    assert.equal(cardOf(2).eyebrow, '03 · Carabanchel')
    GLIMPSES.forEach((_, k) => {
      const [x, y, w, h] = cardOf(k).frame.match(/-?\d+(?:\.\d+)?/g).map(Number)
      assert.ok(x >= CARD.x && x + w <= CARD.x + CARD.width && y >= CARD.y && y + h <= CARD.y + CARD.height)
    })
  })

  it('retypes the page’s route through the walk and back, ending where the round began', () => {
    const pages = [routeOf(GLIMPSES.at(-1)), JOURNEY_ROUTE, ...GLIMPSES.map(routeOf)]
    pages.slice(1).forEach((to, k) => {
      const from = pages[k]
      const typed = retype(from, to)
      assert.equal(typed.at(0), from)
      assert.equal(typed.at(typed.steps), to)
      for (let step = 1; step < typed.steps; step += 1) {
        const text = typed.at(step)
        assert.ok(from.startsWith(text) || to.startsWith(text), `“${text}” is on the way from ${from} to ${to}`)
      }
    })
    assert.equal(pages.at(-1), pages[0])
  })
})

describe('The radial roads at the map’s edge', () => {
  it('marks each road outside the map, its label on the plate', () => {
    for (const { id, tick, label } of ROAD_MARKS) {
      tick.forEach((point) => assert.ok(Math.hypot(point[0] - KM0[0], point[1] - KM0[1]) > MAP_R, `${id} mark outside`))
      assert.ok(label[0] > 0 && label[0] < 640 && label[1] > 8 && label[1] < 480, `${id} label on the plate`)
    }
  })
})

describe('The sketch map from OpenStreetMap', () => {
  it('was extracted with the projection the plate draws in', () => {
    assert.equal(map.rootKm, ROOT_KM, 'regenerate madrid-map.json: the projection has changed')
    assert.equal(map.mapKm, MAP_KM)
  })

  it('carries OpenStreetMap’s credit and the licence it is shared under', () => {
    assert.match(map.source, /© OpenStreetMap contributors/)
    assert.match(map.source, /Open Database Licence/)
  })

  it('keeps every line inside the map’s disc, and the old town’s streets inside its ring', () => {
    const reach = (d) => Math.max(...linesOf(d).flat().map(([x, y]) => Math.hypot(x, y)))
    for (const layer of ['river', 'm30', 'm30Hidden', 'named', 'roads']) {
      assert.ok(map[layer].length > 0, `${layer} is drawn`)
      assert.ok(reach(map[layer]) <= radiusOf(MAP_KM) + 0.1, `${layer} inside the disc`)
    }
    assert.ok(reach(map.streets) <= radiusOf(map.streetsKm) + 0.1, 'streets inside the old town’s ring')
  })

  it('draws the parks and squares as closed outlines', () => {
    for (const layer of ['parks', 'squares']) {
      const rings = map[layer].split('M').filter(Boolean)
      assert.ok(rings.length >= 4, `${layer}: ${rings.length} outlines`)
      rings.forEach((ring) => assert.ok(ring.endsWith('z'), `${layer} outline is closed`))
    }
  })

  it('stays light enough to ship inline', () => {
    const bytes = Object.values(map)
      .filter((value) => typeof value === 'string')
      .reduce((sum, d) => sum + d.length, 0)
    assert.ok(bytes < 40_000, `${bytes} bytes of path data`)
  })
})
