import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  FLAT_FOLDS,
  FOLDS,
  HALF_LENGTH,
  HALF_WIDTH,
  apply,
  creaseSheet,
  placeOf,
} from '../../src/components/blueprint/contact/fold.ts'
import {
  AIMING,
  DIAL,
  FACETS,
  FOLDING,
  PLAN,
  createScene,
  finishedFrame,
  flightAt,
  onDial,
} from '../../src/components/blueprint/contact/scene.ts'
import { createSendSequence, foldsAt } from '../../src/components/blueprint/contact/send-sequence.ts'

const near = (actual, expected, label, within = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < within, `${label}: ${actual} ≠ ${expected}`)

const area = (outline) =>
  outline.reduce((sum, [x, y], k) => {
    const [nx, ny] = outline[(k + 1) % outline.length]
    return sum + x * ny - y * nx
  }, 0) / 2

const ALL = FOLDS.map(() => 1)
const FLAT = FOLDS.map((_, k) => (k < FLAT_FOLDS ? 1 : 0))
const pointsOf = (shares) =>
  FACETS.flatMap((facet) => facet.outline.map(([x, y]) => apply(placeOf(facet, shares), [x, y, 0])))

describe('contact fold', () => {
  it('cuts the whole sheet into facets, none lost or doubled', () => {
    const total = creaseSheet().reduce((sum, facet) => sum + area(facet.outline), 0)
    near(total, 4 * HALF_WIDTH * HALF_LENGTH, 'area')
    FACETS.forEach((facet) => assert.ok(area(facet.outline) > 0, 'each facet runs anticlockwise'))
  })

  it('moves each facet rigidly, whatever the folds', () => {
    const shares = [0.3, 0.8, 1, 0.45, 0.2, 0.6, 0.9, 0.1]
    FACETS.forEach((facet) => {
      const place = placeOf(facet, shares)
      facet.outline.forEach(([ax, ay], k) => {
        const [bx, by] = facet.outline[(k + 1) % facet.outline.length]
        const [a, b] = [apply(place, [ax, ay, 0]), apply(place, [bx, by, 0])]
        near(Math.hypot(...a.map((v, i) => v - b[i])), Math.hypot(ax - bx, ay - by), 'side length')
      })
    })
  })

  it('lays the sheet flat into a dart once the corners and edges are folded', () => {
    const points = pointsOf(FLAT)
    points.forEach(([, , z]) => near(z, 0, 'on the desk'))
    // The nose is the sheet's centre top, and the dart is no wider than the sheet.
    assert.ok(points.some(([x, y]) => Math.abs(x) < 1e-9 && Math.abs(y - HALF_LENGTH) < 1e-9))
    points.forEach(([x]) => assert.ok(Math.abs(x) <= HALF_WIDTH + 1e-9))
  })

  it('stacks a flap over the paper it is folded onto', () => {
    // Once the first corner is folded, the paper it turned lies above the rest.
    const flap = FACETS.filter((facet) => facet.moves[0])
    const rest = FACETS.filter((facet) => !facet.moves[0])
    const top = Math.max(...rest.map((facet) => facet.layers[1]))
    flap.forEach((facet) => assert.ok(facet.layers[1] > top))
  })

  it('folds a plane that sits on its keel, symmetrical, with its wings near level', () => {
    const points = pointsOf(ALL)
    near(Math.min(...points.map(([, , z]) => z)), 0, 'keel on the desk')
    const xs = points.map(([x]) => x)
    near(Math.max(...xs), -Math.min(...xs), 'as wide each side')
    // The wing tips at the tail stand within a few hundredths of each other.
    const tips = points.filter(([x]) => Math.abs(Math.abs(x) - Math.max(...xs)) < 0.05)
    const heights = tips.map(([, , z]) => z)
    assert.ok(Math.max(...heights) - Math.min(...heights) < 0.08, `wings level: ${heights}`)
  })
})

describe('contact scene', () => {
  const scene = createScene()
  const box = { left: 0, top: 0, right: 1000, bottom: 750 }
  const headings = [0, -60, -30, 30, 60]
  const frameOf = (folds, view, guide = null) => ({
    view,
    plane: { folds, at: [0, 0, 0], heading: 0, pitch: 0 },
    zoom: 0,
    dial: 0,
    guide,
    aim: null,
  })

  it('shows the whole sheet face up in the plan before it is folded', () => {
    const drawing = scene.draw(frameOf(FOLDS.map(() => 0), PLAN), box, headings)
    drawing.facets.forEach(({ front }) => assert.ok(front))
    assert.equal(drawing.order.length, FACETS.length)
  })

  it('draws a corner being folded over the paper it lands on, its back showing', () => {
    const folds = FOLDS.map((_, k) => (k === 0 ? 0.95 : 0))
    const drawing = scene.draw(frameOf(folds, FOLDING, 0), box, headings)
    const at = (k) => drawing.order.indexOf(k)
    const flap = FACETS.map((facet, k) => (facet.moves[0] ? k : -1)).filter((k) => k >= 0)
    const rest = FACETS.map((facet, k) => (facet.moves[0] ? -1 : k)).filter((k) => k >= 0)
    flap.forEach((k) => {
      assert.ok(!drawing.facets[k].front, 'flap shows its back')
      rest.forEach((j) => assert.ok(at(k) > at(j), `flap ${k} over ${j}`))
    })
    assert.equal(drawing.crease?.kind, 'valley')
  })

  it('draws the wings over the body they stand on, seen from behind the plane', () => {
    const drawing = scene.draw(finishedFrame(0), box, headings)
    const at = (k) => drawing.order.indexOf(k)
    const [wingLeft, halfLeft] = [4, 6]
    const wing = FACETS.map((facet, k) => (facet.moves[wingLeft] ? k : -1)).filter((k) => k >= 0)
    const body = FACETS.map((facet, k) => (facet.moves[halfLeft] && !facet.moves[wingLeft] ? k : -1)).filter(
      (k) => k >= 0
    )
    wing.forEach((w) => body.forEach((b) => assert.ok(at(w) > at(b), `wing ${w} over body ${b}`)))
  })

  it('sets the headings round the protractor, north straight ahead', () => {
    const [x, y] = onDial(0, DIAL.radius)
    near(x, 0, 'east')
    near(y, DIAL.radius, 'north')
    const drawing = scene.draw(finishedFrame(0), box, headings)
    const [email, , , , web] = drawing.dial.marks
    assert.ok(web[0] > email[0], 'east of north is to the right')
    assert.ok(drawing.path && drawing.path.ahead.length > 0, 'the way to the aimed heading is drawn')
  })

  it('lands the plane on its mark, shrunk, and keeps its climb and dive shallow', () => {
    const start = [0, 0, 0.3]
    const landed = flightAt(start, 30, 1)
    const mark = onDial(30, DIAL.radius)
    landed.at.forEach((v, k) => near(v, mark[k], `landed ${k}`))
    assert.ok(landed.scale < 1)
    for (let t = 0; t <= 1; t += 0.1) assert.ok(Math.abs(flightAt(start, 30, t).pitch) <= 22 + 1e-9)
  })
})

describe('contact sequence', () => {
  const sequence = createSendSequence()

  it('opens on the blank sheet seen straight down, and ends on the plane aimed on its protractor', () => {
    const first = sequence.at(0)
    assert.equal(first.scan, 0)
    assert.deepEqual(first.view, PLAN)
    first.folds.forEach((share) => assert.equal(share, 0))
    assert.equal(first.step, -1)

    const last = sequence.at(1)
    last.folds.forEach((share) => assert.equal(share, 1))
    assert.deepEqual(last.view, AIMING)
    assert.equal(last.dial, 1)
    assert.equal(last.zoom, 1)
    assert.equal(last.step, 4)
  })

  it('makes the folds in order: corners, edges, the halves, then the wings', () => {
    let previous = sequence.at(0).folds
    const order = [
      [0, 1],
      [2, 3],
      [6, 7],
      [4, 5],
    ]
    for (let p = 0; p <= 1; p += 0.005) {
      const { folds } = sequence.at(p)
      order.forEach((pair, stage) => {
        if (pair.some((k) => folds[k] > 0)) {
          order.slice(0, stage).flat().forEach((k) => assert.equal(folds[k], 1, `fold ${k} made before ${pair}`))
        }
      })
      folds.forEach((share, k) => assert.ok(share >= previous[k] - 1e-12, 'folds never unmake going forward'))
      previous = folds
    }
  })

  it('folds each pair of corners and edges a little apart, the halves and wings together', () => {
    const folds = foldsAt({ corners: 0.5, edges: 0, halves: 0.5, wings: 0 })
    assert.ok(folds[0] > folds[1], 'the left corner leads')
    assert.equal(folds[6], folds[7])
  })
})
