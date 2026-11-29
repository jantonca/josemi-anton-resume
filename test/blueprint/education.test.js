import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  FLOOR,
  PLACES,
  arcDegrees,
  distanceKm,
  formatKm,
  greatCircle,
  heightOf,
  toFloor,
} from '../../src/components/blueprint/education/chart.ts'
import { ELEVATION, ISOMETRIC, PLAN, fitInto, project } from '../../src/components/blueprint/education/views.ts'
import { createRouteSequence } from '../../src/components/blueprint/education/route-sequence.ts'
import { createScene } from '../../src/components/blueprint/education/scene.ts'

const near = (actual, expected, label, within = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < within, `${label}: ${actual} ≠ ${expected}`)

const { bilbao, sydney } = PLACES

describe('education chart', () => {
  it('puts Sydney 17 550 km from Bilbao, 158° of the 180° to the far side of the world', () => {
    near(distanceKm(bilbao.at, sydney.at), 17550, 'km', 5)
    near(arcDegrees(bilbao.at, sydney.at), 157.8, 'degrees', 0.05)
    assert.equal(formatKm(17549.6), '17 550')
  })

  it('runs the great circle from one place to the other, inside the chart and always heading east', () => {
    const route = greatCircle(bilbao.at, sydney.at, 48)
    near(route[0][0], bilbao.at[0], 'start lon')
    near(route[0][1], bilbao.at[1], 'start lat')
    near(route[48][0], sydney.at[0], 'end lon')
    near(route[48][1], sydney.at[1], 'end lat')
    route.slice(1).forEach(([lon], k) => assert.ok(lon > route[k][0], `step ${k} heads east`))
    route.forEach((place) => {
      const [x, y] = toFloor(place)
      assert.ok(x >= 0 && x <= FLOOR.width && y >= 0 && y <= FLOOR.height, `${place} on the chart`)
    })
  })
})

describe('education views', () => {
  it('shows the plan as the chart itself, with no height', () => {
    assert.deepEqual(project(PLAN, [0, 0, 0]), [-FLOOR.width / 2, -FLOOR.height / 2])
    assert.deepEqual(project(PLAN, [0, 0, 300]), project(PLAN, [0, 0, 0]))
  })

  it('stands the years up in the elevation and nearly flattens the floor', () => {
    const [, low] = project(ELEVATION, [500, 275, 0])
    const [, high] = project(ELEVATION, [500, 275, 100])
    near(low - high, 100 * Math.sin((80 * Math.PI) / 180), 'a hundred units of height')
    const [, north] = project(ELEVATION, [500, 0, 0])
    const [, south] = project(ELEVATION, [500, FLOOR.height, 0])
    assert.ok(south - north < FLOOR.height * 0.2)
  })

  it('fits a drawing as large as its box allows, centred', () => {
    const fit = fitInto({ left: -100, top: -50, right: 100, bottom: 50 }, { left: 0, top: 0, right: 400, bottom: 400 })
    assert.equal(fit.scale, 2)
    assert.deepEqual([fit.x, fit.y], [200, 200])
  })
})

describe('education route sequence', () => {
  const sequence = createRouteSequence({ scan: 0, view: PLAN, year: 2002 }, [
    { span: 1, scan: 1 },
    { span: 1, view: ISOMETRIC },
    { span: 2, year: 2010 },
  ])

  it('scans, then turns the view, then climbs the years, each in its share of the scroll', () => {
    assert.equal(sequence.length, 4)
    assert.deepEqual(sequence.ends, [0.25, 0.5, 1])
    assert.deepEqual(sequence.at(0.25), { scan: 1, view: PLAN, year: 2002 })
    assert.deepEqual(sequence.at(0.5), { scan: 1, view: ISOMETRIC, year: 2002 })
    near(sequence.at(0.75).year, 2006, 'half way up')
    assert.deepEqual(sequence.at(1), { scan: 1, view: ISOMETRIC, year: 2010 })
  })

  it('sweeps the scan at an even pace while the view and the years ease', () => {
    near(sequence.at(0.05).scan, 0.2, 'a fifth across')
    near(sequence.at(0.125).scan, 0.5, 'half across')
    assert.ok(sequence.at(0.55).year - 2002 < (2010 - 2002) * 0.1, 'the climb starts slowly')
  })

  it('clamps progress outside 0 to 1', () => {
    assert.deepEqual(sequence.at(-1), sequence.at(0))
    assert.deepEqual(sequence.at(2), sequence.at(1))
  })
})

describe('education scene', () => {
  const scene = createScene({
    dots: [[0, 0]],
    spain: [[[-9, 43], [-2, 43], [-2, 37], [-9, 37]]],
    australia: [[[115, -20], [150, -20], [150, -38], [115, -38]]],
    stations: [
      { year: 2003, place: 'bilbao' },
      { year: 2013, place: 'bilbao' },
      { year: 2016, place: 'sydney' },
    ],
    today: 2026.9,
  })
  const box = { left: 0, top: 0, right: 1000, bottom: 600 }

  it('inks nothing before the first diploma, and everything by today', () => {
    const before = scene.draw(ISOMETRIC, 2002, box)
    assert.equal(before.marks.pathDone, '')
    assert.deepEqual(before.stations.map(({ share }) => share), [0, 0, 0])
    assert.deepEqual(before.inks, { spain: 0, crossing: 0, australia: 0 })
    const after = scene.draw(ISOMETRIC, 2026.9, box)
    assert.equal(after.marks.pathAhead, '')
    assert.deepEqual(after.stations.map(({ share }) => share), [1, 1, 1])
    assert.deepEqual(after.inks, { spain: 1, crossing: 1, australia: 1 })
  })

  it('stamps each diploma as the plane passes it, and puts the traveller on the plane', () => {
    const drawing = scene.draw(ISOMETRIC, 2014.5, box)
    assert.deepEqual(drawing.stations.map(({ share }) => share), [1, 1, 0])
    near(drawing.inks.crossing, 0.5, 'half way across')
    // The path is inked up to where it meets the plane, which is where the traveller is.
    const end = drawing.marks.pathDone.split(/[ML]/).filter(Boolean).at(-1).split(' ').map(Number)
    near(end[0], drawing.labels.now[0], 'traveller across', 0.06)
    near(end[1], drawing.labels.now[1], 'traveller down', 0.06)
    assert.ok(drawing.marks.pathAhead.length > 0)
    // Half way across, the traveller is somewhere over Asia.
    assert.ok(drawing.nowAt[0] > 60 && drawing.nowAt[0] < 110, `${drawing.nowAt}`)
  })

  it('labels each seal on the side the route does not leave by', () => {
    const [first, second, third] = scene.draw(ISOMETRIC, 2026.9, box).stations
    assert.deepEqual([first.west, second.west, third.west], [false, true, false])
  })

  // A place's name and the label of the seal just above it once ran into each other on phones.
  it('keeps a place name a line of text below the seal over it, however small it is drawn', () => {
    ;[box, { left: 0, top: 0, right: 300, bottom: 180 }].forEach((size) => {
      const drawing = scene.draw(ISOMETRIC, 2026.9, size)
      const [bilbaoName, firstSeal] = [drawing.labels.bilbao, drawing.stations[0].label]
      assert.ok(bilbaoName[1] - firstSeal[1] >= 12, `${size.right} wide: ${bilbaoName[1] - firstSeal[1]}`)
    })
  })

  it('shows the plane only while the drawing is tipped and the scan is under way', () => {
    assert.equal(scene.draw(PLAN, 2005, box).plane, 0)
    assert.ok(scene.draw(ISOMETRIC, 2005, box).plane > 0.8)
    assert.equal(scene.draw(ISOMETRIC, 2026.9, box).plane, 0)
    assert.equal(scene.draw(ELEVATION, 2005, box).plane, 0)
    assert.ok(scene.draw(ELEVATION, 2005, box).rise > 0.95)
  })

  // The ruler's ticks and labels hang west of the floor, into the room the painter leaves for them.
  it('stays inside its box in every view, but for the ruler', () => {
    ;[PLAN, ISOMETRIC, ELEVATION].forEach((view) => {
      const { ruler, ...marks } = scene.draw(view, 2026.9, box).marks
      const points = [...Object.values(marks).join('').matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)]
      const xs = points.map(([, x]) => Number(x))
      const ys = points.map(([, , y]) => Number(y))
      assert.ok(ruler.length > 0)
      assert.ok(Math.min(...xs) >= -0.5 && Math.max(...xs) <= 1000.5, `${view.tilt}° across`)
      assert.ok(Math.min(...ys) >= -0.5 && Math.max(...ys) <= 600.5, `${view.tilt}° down`)
    })
  })

  it('needs two stations to make a route', () => {
    assert.throws(() => createScene({ dots: [], spain: [], australia: [], stations: [{ year: 2003, place: 'bilbao' }], today: 2026 }))
  })
})

describe('education years', () => {
  it('raises a year PER_YEAR units above the one before', () => {
    assert.equal(heightOf(2003) - heightOf(2002), heightOf(2016) - heightOf(2015))
  })
})
