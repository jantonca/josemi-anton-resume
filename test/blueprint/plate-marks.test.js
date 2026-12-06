import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { heading, measurePoly, measureStrokes, orbitPoint, pointsOf, poly, spokes, viewCone } from '../../src/components/blueprint/plates/plate-marks.ts'

const near = (actual, expected, label, within = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < within, `${label}: ${actual} ≠ ${expected}`)
const points = (d) => [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)])

describe('plate marks', () => {
  it('draws spokes evenly round a hub, the first straight up', () => {
    const d = spokes(4, 2, 10, 50, 50)
    assert.deepEqual(points(d), [
      [50, 48],
      [50, 40],
      [52, 50],
      [60, 50],
      [50, 52],
      [50, 60],
      [48, 50],
      [40, 50],
    ])
  })

  it('puts points round an elliptical orbit, and beyond it', () => {
    const orbit = { cx: 100, cy: 50, rx: 40, ry: 10 }
    const [x0, y0] = orbitPoint(orbit, 0)
    near(x0, 140, 'x at 0°')
    near(y0, 50, 'y at 0°')
    const [x90, y90] = orbitPoint(orbit, 90)
    near(x90, 100, 'x at 90°')
    near(y90, 60, 'y at 90°, the near side')
    const [xOut] = orbitPoint(orbit, 0, 5)
    near(xOut, 145, 'x 5 units out')
  })

  it('measures headings clockwise from +x, as the screen runs', () => {
    near(heading([0, 0], [10, 0]), 0, 'right')
    near(heading([0, 0], [0, 10]), 90, 'down')
    near(heading([0, 0], [-10, 0]), 180, 'left')
  })

  it('opens a view cone either side of the target, as far as it reaches', () => {
    const cone = viewCone([0, 0], [100, 0], 45, 0.5)
    const [from, a, , b] = points(cone.lines)
    assert.deepEqual(from, [0, 0])
    // Each sight line runs half way, 45° off the line to the target; path
    // data is rounded to tenths.
    near(Math.hypot(...a), 50, 'first line length', 0.1)
    near(Math.hypot(...b), 50, 'second line length', 0.1)
    assert.ok(a[1] < 0 && b[1] > 0, 'one line each side')
    near(a[0], -a[1], 'first line at 45°', 0.1)
    assert.match(cone.wedge, /Z$/)
  })
  it('reads back the points that poly wrote', () => {
    const corner = [
      [0, 0],
      [30, 0],
      [30, -40.5],
    ]
    assert.deepEqual(pointsOf(poly(corner)), corner)
    assert.deepEqual(pointsOf(''), [])
  })

  it('measures a polyline along its legs, and finds the point at a distance', () => {
    // Two legs: 30 along, then 40 down, 70 in all.
    const line = measurePoly([
      [0, 0],
      [30, 0],
      [30, 40],
    ])
    near(line.length, 70, 'length')
    assert.deepEqual(line.at(15), [15, 0])
    assert.deepEqual(line.at(30), [30, 0])
    assert.deepEqual(line.at(50), [30, 20])
    assert.deepEqual(line.at(-5), [0, 0], 'held to the start')
    assert.deepEqual(line.at(99), [30, 40], 'held to the end')
  })

  it('slices the stretch between two distances, turning the corners inside it', () => {
    const line = measurePoly([
      [0, 0],
      [30, 0],
      [30, 40],
    ])
    assert.deepEqual(points(line.slice(10, 50)), [
      [10, 0],
      [30, 0],
      [30, 20],
    ])
    assert.deepEqual(points(line.slice(0, 70)), [
      [0, 0],
      [30, 0],
      [30, 40],
    ])
    // A tail that starts before the line does is cut at the start.
    assert.deepEqual(points(line.slice(-20, 10)), [
      [0, 0],
      [10, 0],
    ])
    assert.equal(line.slice(20, 20), '', 'nothing to ink')
    assert.equal(line.slice(30, 10), '', 'backwards')
  })

  it('measures strokes as one run, lifting the pen between them', () => {
    // A 30-unit stroke, then a separate 40-unit one.
    const strokes = measureStrokes([
      [
        [0, 0],
        [30, 0],
      ],
      [
        [0, 10],
        [0, 50],
      ],
    ])
    near(strokes.length, 70, 'length')
    assert.deepEqual(strokes.at(10), [10, 0])
    assert.deepEqual(strokes.at(30), [30, 0], 'the end of the first stroke')
    assert.deepEqual(strokes.at(40), [0, 20], '10 into the second')
    assert.deepEqual(strokes.at(99), [0, 50], 'held to the end')
  })

  it('inks every stroke the pen has passed, and the part of the one it is on', () => {
    const strokes = measureStrokes([
      [
        [0, 0],
        [30, 0],
      ],
      [
        [0, 10],
        [0, 50],
      ],
    ])
    assert.deepEqual(points(strokes.inked(40)), [
      [0, 0],
      [30, 0],
      [0, 10],
      [0, 20],
    ])
    assert.deepEqual(points(strokes.inked(40, [1])), [
      [0, 10],
      [0, 20],
    ], 'only the strokes asked for')
    assert.equal(strokes.inked(0), '', 'nothing inked yet')
    assert.equal(strokes.inked(70), strokes.inked(99), 'all of it once the pen is done')
  })

  it('keeps the tail on the stroke the pen is drawing', () => {
    const strokes = measureStrokes([
      [
        [0, 0],
        [30, 0],
      ],
      [
        [0, 10],
        [0, 50],
      ],
    ])
    // 5 into the second stroke: the tail does not reach back onto the first.
    assert.deepEqual(points(strokes.tail(35, 20)), [
      [0, 10],
      [0, 15],
    ])
    assert.deepEqual(points(strokes.tail(20, 8)), [
      [12, 0],
      [20, 0],
    ])
  })
})
