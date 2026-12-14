import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { towardReader } from '../../src/components/blueprint/projection.ts'
import { HALF_WIDTH, WHEEL, buildCar } from '../../src/components/blueprint/plates/car-model.ts'
import { BARE, drawCar, drawSection, drawStage, drawThumbnail, fitCamera, flatten, projector } from '../../src/components/blueprint/plates/car-render.ts'
import {
  ELEVATION,
  PLATTER,
  ROOF_MARK,
  SCREENS,
  SHOWROOM,
  THUMBNAIL,
  flood,
  floodReach,
  liftedTo,
  screenBox,
} from '../../src/components/blueprint/plates/configurator-scene.ts'

const near = (actual, expected, label, within = 0.6) =>
  assert.ok(Math.abs(actual - expected) <= within, `${label}: ${actual} ≠ ${expected}`)
const pointsOf = (d) => [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)])
const boundsOf = (points) => ({
  left: Math.min(...points.map(([x]) => x)),
  right: Math.max(...points.map(([x]) => x)),
  top: Math.min(...points.map(([, y]) => y)),
  bottom: Math.max(...points.map(([, y]) => y)),
})
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const model = buildCar()

describe('configurator car model', () => {
  it('has a closed skin: every edge is shared by exactly two faces', () => {
    const sides = model.faces.reduce((sum, face) => sum + face.points.length, 0)
    assert.equal(model.edges.length * 2, sides)
  })

  it('turns every face out of the body', () => {
    for (const { normal, centre, kind } of model.faces) {
      // Well clear of the middle, a face on a side faces that side; the underside faces down.
      if (Math.abs(centre[1]) > HALF_WIDTH * 0.6) assert.equal(Math.sign(normal[1]), Math.sign(centre[1]), `side face at ${centre}`)
      if (kind === 'under') assert.ok(normal[2] < 0, `underside at ${centre}`)
    }
  })

  it('keeps each piece of a panel line on the face it is drawn after, so no neighbour hides part of it', () => {
    const ring = 8
    model.faces.forEach((face, f) => {
      const gap = Math.floor(f / ring)
      if (gap + 1 >= model.stations.length) return
      for (const line of face.details) {
        for (const [x] of line) {
          assert.ok(x >= model.stations[gap] - 1e-6 && x <= model.stations[gap + 1] + 1e-6, `piece at ${x} off face ${f}`)
        }
      }
    })
  })
})

describe('configurator car drawing', () => {
  it('draws the side elevation to the plate: nose 98, tail 540, roof 167, standing on the ground line', () => {
    const marks = drawCar(model, ELEVATION, BARE)
    const bounds = boundsOf(marks.filter(({ cls }) => !cls.includes('pl-panel')).flatMap(({ d }) => pointsOf(d)))
    near(bounds.left, 98, 'nose')
    near(bounds.right, 540, 'tail')
    near(bounds.top, 167, 'roof', 1)
    near(bounds.bottom, ELEVATION.origin[1], 'ground')
    // Wheel centres as dimensioned: the wheelbase from 189 to 446.
    const at = projector(ELEVATION)
    assert.deepEqual(
      WHEEL.centres.map((x) => Math.round(at([x, 0, WHEEL.radius])[0])),
      [189, 446]
    )
  })

  it('draws only the faces that face the reader, plus the wells and an underfill', () => {
    const view = liftedTo(1, 40)
    const reader = towardReader(view)
    const facing = model.faces.filter(({ normal }) => dot(normal, reader) > 1e-6).length
    const faces = drawCar(model, view, BARE).filter(({ cls }) => cls.startsWith('pl-face'))
    assert.equal(faces.length, facing + model.wells.length + 1)
  })

  it('draws each wheel on the reader side after the one behind it on the same axle', () => {
    const view = liftedTo(1, 30)
    const at = projector(view)
    const marks = drawCar(model, view, BARE)
    const tyres = marks.flatMap(({ cls, d }, k) => (cls === 'pl-tyre' ? [{ k, centre: centreOf(pointsOf(d)) }] : []))
    const indexOf = (wheel) => {
      const [x, y] = at(wheel.hub)
      return tyres.reduce((best, tyre) => (Math.hypot(tyre.centre[0] - x, tyre.centre[1] - y) < Math.hypot(best.centre[0] - x, best.centre[1] - y) ? tyre : best)).k
    }
    for (const axle of WHEEL.centres) {
      const [south, north] = [-1, 1].map((side) => model.wheels.find((w) => w.hub[0] === axle && w.side === side))
      assert.ok(indexOf(south) > indexOf(north), `axle at ${axle}`)
    }
  })

  it('shades a painted car, and only where the paint has reached', () => {
    const look = { ...BARE, paint: (east) => (east < 0 ? 1 : 0) }
    const shades = drawCar(model, liftedTo(1, 0), look).filter(({ cls }) => cls === 'pl-face pl-face--paint')
    assert.ok(shades.some(({ shade }) => shade > 20))
    assert.ok(shades.some(({ shade }) => shade === 0))
  })

  it('cuts a section with all eight sides of the outline, near and far', () => {
    const { cut, near: front, far: back } = drawSection(liftedTo(1, 30), 0)
    assert.equal(pointsOf(cut).length, 8)
    assert.equal(pointsOf(front).length / 2 + pointsOf(back).length / 2, 8)
    assert.ok(front.length > 0 && back.length > 0)
  })

  it('opens the turntable from the ground line into an ellipse as the view lifts', () => {
    const flat = boundsOf(pointsOf(drawStage(model, ELEVATION, PLATTER).rim))
    near(flat.bottom - flat.top, 0, 'edge on')
    near(flat.right - flat.left, 2 * PLATTER, 'across')
    const open = boundsOf(pointsOf(drawStage(model, liftedTo(1, 0), PLATTER).rim))
    assert.ok(open.bottom - open.top > 100)
  })

  it('flattens the elevation into one path per pen, the same lines, faces under edges under tyres', () => {
    const marks = drawCar(model, ELEVATION, BARE).filter(({ cls }) => cls !== 'pl-face pl-face--fill')
    const flat = flatten(marks)
    assert.equal(new Set(flat.map(({ cls }) => cls)).size, flat.length)
    const order = flat.map(({ cls }) => cls)
    assert.ok(order.indexOf('pl-face pl-face--paint') < order.indexOf('pl-edge'))
    assert.ok(order.indexOf('pl-edge') < order.indexOf('pl-tyre'))
    assert.equal(flat.reduce((n, { d }) => n + pointsOf(d).length, 0), marks.reduce((n, { d }) => n + pointsOf(d).length, 0))
  })

  it('refuses to flatten marks of one pen shaded differently', () => {
    const painted = drawCar(model, liftedTo(1, 0), { ...BARE, paint: (east) => (east < 0 ? 1 : 0) })
    assert.throws(() => flatten(painted), /shaded differently/)
  })

  it('fits the car inside each screen it is shown on', () => {
    for (const screen of SCREENS) {
      const box = screenBox(screen)
      const thumb = drawThumbnail(model, fitCamera(model, THUMBNAIL, box), BARE)
      const bounds = boundsOf(pointsOf(thumb.coat + thumb.tyres))
      assert.ok(bounds.left >= box.left - 0.5 && bounds.right <= box.right + 0.5, `${screen.id} across`)
      assert.ok(bounds.top >= box.top - 0.5 && bounds.bottom <= box.bottom + 0.5, `${screen.id} down`)
    }
  })
})

describe('configurator scene', () => {
  it('lifts from the side elevation to the showroom view', () => {
    assert.deepEqual(liftedTo(0, 0), ELEVATION)
    const lifted = liftedTo(1, 25)
    assert.deepEqual([lifted.tilt, lifted.origin, lifted.scale, lifted.azimuth], [SHOWROOM.tilt, SHOWROOM.origin, SHOWROOM.scale, 25])
  })

  it('floods paint out from where it starts, softly, and covers the car by its full reach', () => {
    const paint = flood(0, 1, 0, 100, 40)
    assert.equal(paint(0), 1)
    assert.equal(paint(400), 0)
    assert.ok(paint(-100) > 0.4 && paint(-100) < 0.6)
    assert.ok(paint(90) >= paint(110) && paint(110) >= paint(130))
    const covered = flood(0, 1, ROOF_MARK, floodReach(ROOF_MARK))
    assert.equal(covered(-222), 1)
    assert.equal(covered(220), 1)
  })
})

function centreOf(points) {
  const { left, right, top, bottom } = boundsOf(points)
  return [(left + right) / 2, (top + bottom) / 2]
}
