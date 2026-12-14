import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  cornersOf,
  deskTransform,
  drawingTransform,
  frame,
  mixViews,
  project,
} from '../../src/components/blueprint/set-camera.ts'
import { createSetSequence } from '../../src/components/blueprint/set-sequence.ts'

const near = (actual, expected, label, within = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < within, `${label}: ${actual} ≠ ${expected}`)

const TIMING = { intro: 0.3, lift: 0.8, render: 0.8, hold: 0.5, lower: 0.6, outro: 0.3 }

describe('set sequence', () => {
  const sequence = createSetSequence(3, TIMING)
  const step = TIMING.lift + TIMING.render + TIMING.hold
  const at = (run) => sequence.at(run / sequence.length)

  it('runs an intro, a lift, render and hold per drawing, then lowers the last and an outro', () => {
    near(sequence.length, 0.3 + 3 * step + 0.6 + 0.3, 'length')
  })

  it('opens and closes on the desk, the drawings unrendered at the start and inked at the end', () => {
    const start = sequence.at(0)
    assert.equal(start.current, -1)
    assert.deepEqual(
      start.drawings.map(({ lift, render }) => [lift, render]),
      [
        [0, 0],
        [0, 0],
        [0, 0],
      ]
    )
    const end = sequence.at(1)
    assert.equal(end.current, -1)
    end.drawings.forEach(({ lift, render }, index) => {
      near(lift, 0, `lift ${index}`)
      near(render, 1, `render ${index}`)
    })
  })

  it('renders a drawing only once it is fully lifted, and holds it there', () => {
    const lifted = TIMING.intro + step + TIMING.lift
    const beat = at(lifted + 0.01)
    assert.equal(beat.current, 1)
    near(beat.drawings[1].lift, 1, 'lifted')
    assert.ok(beat.drawings[1].render > 0 && beat.drawings[1].render < 0.05)
    near(at(lifted - 0.01).drawings[1].render, 0, 'not rendered while rising')
    near(at(lifted + TIMING.render + 0.25).drawings[1].render, 1, 'held rendered')
  })

  it('lays the drawing before back down while the next one rises', () => {
    const lifting = TIMING.intro + step
    const early = at(lifting + TIMING.lift * 0.2).drawings
    assert.ok(early[0].lift < 1 && early[0].lift > 0, 'the first is going down')
    near(early[1].lift, 0, 'the next waits a moment')
    const late = at(lifting + TIMING.lift * 0.7).drawings
    near(late[0].lift, 0, 'the first is down')
    assert.ok(late[1].lift > 0, 'the next is rising')
  })

  it('never has more than two drawings off the desk', () => {
    for (let run = 0; run <= sequence.length; run += 0.01) {
      const up = at(run).drawings.filter(({ lift }) => lift > 0).length
      assert.ok(up <= 2, `${up} drawings up at ${run}`)
    }
  })

  it('puts each hold mid-way through the drawing fully lifted and rendered', () => {
    for (let index = 0; index < 3; index += 1) {
      const beat = sequence.at(sequence.holdOf(index))
      assert.equal(beat.current, index)
      near(beat.drawings[index].lift, 1, `lift ${index}`)
      near(beat.drawings[index].render, 1, `render ${index}`)
    }
  })
})

describe('set camera', () => {
  const view = { tilt: 50, turn: -20, scale: 0.4, x: 100, y: -50 }
  const size = { width: 1200, height: 700 }
  const place = { x: 600, y: 300, rotate: 3 }

  it('shows the desk point the view is on at the stage centre', () => {
    const [x, y] = project(view, [view.x, view.y], 2000)
    near(x, 0, 'x')
    near(y, 0, 'y')
  })

  it('lays a drawing on the desk with the desk transform, and lifts it to face the reader square', () => {
    // On the desk: the desk's own tilt, turn and scale, then its place there.
    const resting = drawingTransform(view, place, size, 0, 2000)
    assert.ok(resting.includes(deskTransform(view, 2000).split(' translate(')[0].replace('perspective(2000px) ', '')), resting)
    assert.ok(resting.includes('translate(500.000px, 350.000px) rotate(3.000deg)'), resting)
    assert.equal(
      drawingTransform(view, place, size, 1, 2000, 300),
      'perspective(2000px) translateZ(0.000px) rotateX(0.000deg) rotateZ(0.000deg) scale(1.000) translate(0.000px, 0.000px) rotate(0.000deg) translate(-600.000px, -350.000px)'
    )
  })

  it('brings the near half of a tipped desk closer, so it shows larger', () => {
    const near = project(view, [view.x, view.y + 100], 2000)
    const far = project(view, [view.x, view.y - 100], 2000)
    assert.ok(Math.hypot(...near) > Math.hypot(...far))
  })

  it('frames a set of drawings to fill a box, centred in it', () => {
    const points = [
      cornersOf({ x: -700, y: -400, rotate: -2 }, size),
      cornersOf({ x: 700, y: -380, rotate: 2 }, size),
      cornersOf({ x: -650, y: 420, rotate: 1 }, size),
      cornersOf({ x: 680, y: 400, rotate: -1 }, size),
    ].flat()
    const box = { left: -300, top: -400, right: 700, bottom: 380 }
    const framed = frame(points, box, { tilt: 50, turn: -20 }, 2400)
    const seen = points.map((point) => project(framed, point, 2400))
    const xs = seen.map(([x]) => x)
    const ys = seen.map(([, y]) => y)
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    assert.ok(left >= box.left - 0.5 && right <= box.right + 0.5, `x ${left}..${right}`)
    assert.ok(top >= box.top - 0.5 && bottom <= box.bottom + 0.5, `y ${top}..${bottom}`)
    // Touching the box on one axis, centred on both.
    assert.ok(Math.abs(right - left - 1000) < 1 || Math.abs(bottom - top - 780) < 1)
    near((left + right) / 2, 200, 'centre x', 0.5)
    near((top + bottom) / 2, -10, 'centre y', 0.5)
  })

  it('mixes views, scaling in proportion', () => {
    const a = { tilt: 40, turn: -10, scale: 0.25, x: 0, y: 0 }
    const b = { tilt: 50, turn: 10, scale: 1, x: 100, y: -100 }
    const mid = mixViews(a, b, 0.5)
    near(mid.tilt, 45, 'tilt')
    near(mid.turn, 0, 'turn')
    near(mid.scale, 0.5, 'scale')
    near(mid.x, 50, 'x')
  })
})

describe('reveal geometry', async () => {
  const { clipToSide, peel, printed } = await import('../../src/components/blueprint/reveal-geometry.ts')
  /** Signed area by the shoelace formula; its size is the polygon's area. */
  const area = (points) =>
    Math.abs(points.reduce((sum, [x, y], i) => {
      const [nx, ny] = points[(i + 1) % points.length]
      return sum + x * ny - nx * y
    }, 0)) / 2

  it('keeps the side of a polygon a line faces', () => {
    const square = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ]
    near(area(clipToSide(square, [1, 0], 4)), 60, 'right of x = 4')
    assert.deepEqual(clipToSide(square, [1, 0], 20), [])
    near(area(clipToSide(square, [1, 0], -5)), 100, 'all of it')
  })

  it('prints row by row, the caret at the edge of what is printed', () => {
    const half = printed(400, 100, 10, 0.55)
    near(area(half.shape), 400 * 100 * 0.55, 'printed area')
    assert.deepEqual(half.caret, { x: 200, y: 50, height: 10 })
    near(area(printed(400, 100, 10, 1).shape), 40000, 'all printed')
    near(area(printed(400, 100, 10, 0).shape), 0, 'nothing printed')
  })

  it('peels a page from its corner, the flap the same size as what lifted', () => {
    const [width, height] = [800, 500]
    for (const share of [0.1, 0.35, 0.6, 0.9]) {
      const { flat, flap, fold } = peel(width, height, share)
      const lifted = width * height - area(flat)
      near(area(flap), lifted, `flap at ${share}`, 1e-3)
      assert.ok(lifted > 0, `something lifted at ${share}`)
      assert.equal(fold.length, 2, `the fold crosses the page at ${share}`)
    }
    near(area(peel(width, height, 0).flat), width * height, 'flat to start')
    assert.ok(area(peel(width, height, 1).flat) < 1e-6, 'all turned at the end')
  })

  it('folds the flap back over the page, away from the corner', () => {
    const { flap, heading } = peel(800, 500, 0.3)
    const line = Math.min(...peel(800, 500, 0.3).fold.map(([x, y]) => x * heading[0] + y * heading[1]))
    flap.forEach(([x, y]) => assert.ok(x * heading[0] + y * heading[1] >= line - 1e-6))
  })
})
