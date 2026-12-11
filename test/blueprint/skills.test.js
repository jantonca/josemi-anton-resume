import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  cornersAt,
  facing,
  frame,
  mixCameras,
  project,
  toCamera,
} from '../../src/components/blueprint/skills/film-camera.ts'
import { createFilmSequence } from '../../src/components/blueprint/skills/film-sequence.ts'
import {
  edgeFaces,
  facets,
  geodesic,
  hiddenEdges,
  toneOf,
} from '../../src/components/blueprint/skills/mesh.ts'
import { placeNodes } from '../../src/components/blueprint/skills/diagram.ts'
import { pageStages } from '../../src/components/blueprint/skills/page-stages.ts'

const near = (actual, expected, label, within = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < within, `${label}: ${actual} ≠ ${expected}`)

describe('film camera', () => {
  const P = 1000
  const size = { width: 800, height: 500 }

  it('shows the film it faces at full size, and one a perspective further off at half', () => {
    const camera = facing(-600)
    cornersAt(-600, size).forEach(([x, y, z]) => {
      const [sx, sy] = project(camera, [x, y, z], P)
      near(sx, x, 'x')
      near(sy, y, 'y')
    })
    const [sx, sy] = project(camera, [400, 250, -600 - P], P)
    near(sx, 200, 'far x')
    near(sy, 125, 'far y')
  })

  it('puts a film the camera has dived past between the reader and the film it faces', () => {
    const [, , z] = toCamera(facing(-1200), [0, 0, -600])
    near(z, 600, 'passed film depth')
  })

  it('turns the far side of the films away when it turns to the left', () => {
    const camera = { ...facing(0), yaw: 30 }
    const [, , right] = toCamera(camera, [400, 0, 0])
    const [, , left] = toCamera(camera, [-400, 0, 0])
    assert.ok(right < 0 && left > 0, 'the right edge goes back, the left edge comes forward')
  })

  it('frames a turned stack to fill its box, centred in it', () => {
    const points = [0, 1, 2, 3].flatMap((k) => cornersAt(-k * 600, size))
    const box = { left: -500, right: 700, top: -300, bottom: 300 }
    const camera = frame(points, box, { yaw: -40, pitch: -10 }, P)
    const seen = points.map((point) => project(camera, point, P))
    const xs = seen.map(([x]) => x)
    const ys = seen.map(([, y]) => y)
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    assert.ok(left >= box.left - 0.5 && right <= box.right + 0.5, 'inside across')
    assert.ok(top >= box.top - 0.5 && bottom <= box.bottom + 0.5, 'inside down')
    const fills = Math.max((right - left) / (box.right - box.left), (bottom - top) / (box.bottom - box.top))
    near(fills, 1, 'fills one way', 0.01)
    near((left + right) / 2, (box.left + box.right) / 2, 'centred across', 0.5)
    near((top + bottom) / 2, (box.top + box.bottom) / 2, 'centred down', 0.5)
  })

  it('mixes cameras from one to the other', () => {
    const a = facing(0)
    const b = { pivot: -900, distance: 1200, yaw: -40, pitch: -10, x: 30, y: -20 }
    assert.deepEqual(mixCameras(a, b, 0), a)
    assert.deepEqual(mixCameras(a, b, 1), b)
    near(mixCameras(a, b, 0.5).yaw, -20, 'half the turn')
  })
})

describe('film sequence', () => {
  const TIMING = { intro: 0.3, approach: 0.7, render: 0.9, hold: 0.4, orbit: 0.8, outro: 0.4 }
  const sequence = createFilmSequence(4, TIMING)
  const step = TIMING.approach + TIMING.render + TIMING.hold

  it('runs an intro, then a dive, render and hold per film, then stands back', () => {
    near(sequence.length, 0.3 + 4 * step + 0.8 + 0.4, 'length')
  })

  it('opens on the stack, every film in pencil, and closes on it inked', () => {
    const start = sequence.at(0)
    assert.deepEqual(start.renders, [0, 0, 0, 0])
    assert.equal(start.focus, -1)
    assert.equal(start.orbit, 0)
    assert.equal(start.current, -1)
    const end = sequence.at(1)
    assert.deepEqual(end.renders, [1, 1, 1, 1])
    assert.equal(end.orbit, 1)
    assert.equal(end.current, -1)
  })

  it('holds each film faced and inked, the ones before it inked and the ones after in pencil', () => {
    ;[0, 1, 2, 3].forEach((k) => {
      const beat = sequence.at(sequence.holdOf(k))
      near(beat.focus, k, `film ${k} faced`)
      assert.equal(beat.current, k)
      assert.equal(beat.orbit, 0)
      beat.renders.forEach((share, j) => assert.equal(share, j <= k ? 1 : 0, `film ${j} at film ${k}'s hold`))
    })
  })

  it('gives a film that takes longer to render more of the run, and still holds each faced and inked', () => {
    const renders = [0.9, 1.7, 0.9, 0.9]
    const uneven = createFilmSequence(4, { ...TIMING, render: renders })
    near(uneven.length, sequence.length + 0.8, 'longer by the extra render')
    ;[0, 1, 2, 3].forEach((k) => {
      const beat = uneven.at(uneven.holdOf(k))
      near(beat.focus, k, `film ${k} faced`)
      beat.renders.forEach((share, j) => assert.equal(share, j <= k ? 1 : 0, `film ${j} at film ${k}'s hold`))
    })
    const start = (TIMING.intro + step + TIMING.approach) / uneven.length
    near(uneven.at(start + (1.7 / 2) / uneven.length).renders[1], 0.5, 'halfway through its own render')
    assert.throws(() => createFilmSequence(4, { ...TIMING, render: [0.9, 0.9] }), /render it/)
  })

  it('renders a film only once the camera has reached it', () => {
    const arrive = (TIMING.intro + step + TIMING.approach) / sequence.length
    const before = sequence.at(arrive - 0.001)
    assert.equal(before.renders[1], 0)
    assert.ok(before.focus < 1 && before.focus > 0.99)
    assert.ok(sequence.at(arrive + 0.01).renders[1] > 0)
  })
})

describe('geodesic mesh', () => {
  const mesh = geodesic(1)
  const pose = { yaw: 24, pitch: 16 }
  const place = { cx: 0, cy: 0, r: 100 }

  it('splits the icosahedron into 80 faces on 42 vertices, every one on the sphere', () => {
    assert.equal(mesh.faces.length, 80)
    assert.equal(mesh.vertices.length, 42)
    mesh.vertices.forEach((v, k) => near(Math.hypot(...v), 1, `vertex ${k}`))
    assert.equal(edgeFaces(mesh).length, 120)
    edgeFaces(mesh).forEach(({ faces }) => assert.equal(faces.length, 2))
  })

  it('shows half the faces, those looking towards the reader, the brighter the squarer to the light', () => {
    const seen = facets(mesh, pose, place)
    assert.equal(seen.filter(({ front }) => front).length, 40)
    seen.forEach(({ light }) => assert.ok(light >= 0 && light <= 1))
  })

  it('hides only the edges between two faces that look away', () => {
    const seen = facets(mesh, pose, place)
    const hidden = edgeFaces(mesh).filter(({ faces }) => faces.every((k) => !seen[k].front)).length
    assert.equal((hiddenEdges(mesh, pose, place).match(/M/g) ?? []).length, hidden)
    assert.ok(hidden > 0 && hidden < 120)
  })

  it('inks a face more the more light it catches, never none', () => {
    assert.ok(toneOf(0) > 0)
    assert.ok(toneOf(1) > toneOf(0.5) && toneOf(0.5) > toneOf(0))
  })
})

describe('diagram nodes', () => {
  const places = { A: { x: 0, y: 0, w: 10, h: 10 }, B: { x: 20, y: 0, w: 10, h: 10 } }

  it('places a group’s skills in its order, numbered', () => {
    const nodes = placeNodes('test', ['B', 'A'], places)
    assert.deepEqual(
      nodes.map(({ name, no, x }) => [name, no, x]),
      [
        ['B', '01', 20],
        ['A', '02', 0],
      ]
    )
  })

  it('refuses a skill without a place, and a place without a skill', () => {
    assert.throws(() => placeNodes('test', ['A', 'B', 'C'], places), /no place for C/)
    assert.throws(() => placeNodes('test', ['A'], places), /places B/)
  })
})

describe('page stages', () => {
  const inOrder = (windows) => windows.every(([a, b], k) => a < b && (k === 0 || a > windows[k - 1][0]))

  it('streams the document in, then styles it, then lays it out, a line at a time in document order', () => {
    const { parse, style, layout, paint, hydrate } = pageStages(7)
    assert.equal(parse.length, 7)
    assert.equal(layout.length, 7)
    assert.ok(inOrder(parse) && inOrder(layout), 'lines take their turns in order')
    assert.ok(parse.at(-1)[1] < style, 'the stylesheet lands once the document is in')
    assert.ok(style < layout[0][0], 'nothing is laid out before it is styled')
    assert.ok(layout.at(-1)[1] <= paint[1], 'every line is laid out before paint ends')
    assert.ok(paint[0] < hydrate[0], 'the page hydrates last')
    assert.ok(hydrate[1] < 1, 'it has hydrated before the render ends, so its arrival is seen')
  })

  it('keeps every window inside the render', () => {
    const { parse, layout, paint, hydrate } = pageStages(7)
    ;[...parse, ...layout, paint, hydrate].forEach(([a, b]) => assert.ok(a >= 0 && b <= 1, `${a}–${b}`))
  })

  it('renders a one-line document, and refuses an empty one', () => {
    const { parse, layout } = pageStages(1)
    assert.deepEqual(parse, [[0.05, 0.1]])
    assert.equal(layout.length, 1)
    assert.throws(() => pageStages(0), /needs a line/)
  })
})

