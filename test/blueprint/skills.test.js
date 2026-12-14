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
import { edgeFaces, facets, geodesic } from '../../src/components/blueprint/skills/mesh.ts'
import { cellAt, cellsPath, coverage, frameOf } from '../../src/components/blueprint/skills/raster.ts'
import { CODE, NODE_AT, STAGES as RASTER, stageAt } from '../../src/components/blueprint/skills/raster-stages.ts'
import { placeNodes } from '../../src/components/blueprint/skills/diagram.ts'
import { pageStages } from '../../src/components/blueprint/skills/page-stages.ts'
import {
  FAILS,
  JOBS,
  SCHEDULE,
  STAGES,
  TRANSIT,
  captionOf,
  ciScene,
  scheduleOf,
} from '../../src/components/blueprint/skills/ci-run.ts'
import { GATES, LEGS, PLACES, legInked, tokensAt } from '../../src/components/blueprint/skills/ci-drawing.ts'
import { skillsContent } from '../../src/content/skills.ts'

const mid = ([a, b]) => (a + b) / 2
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

  it('drafts only the edges of a face that looks towards the reader', () => {
    const grid = { left: -110, top: -110, cell: 10, cols: 22, rows: 22 }
    const seen = facets(mesh, pose, place)
    const shown = edgeFaces(mesh).filter(({ faces }) => faces.some((k) => seen[k].front)).length
    const frame = frameOf(mesh, pose, place, grid)
    assert.equal((frame.seen.match(/M/g) ?? []).length, shown)
    assert.ok(shown > 0 && shown < 120)
  })

})

describe('rasteriser', () => {
  const mesh = geodesic(1)
  const place = { cx: 520, cy: 245, r: 185 }
  const grid = { left: 290, top: 28, cell: 11.8, cols: 39, rows: 40 }
  const poses = [
    { yaw: 24, pitch: 16 },
    { yaw: 0, pitch: 0 },
    { yaw: 137.5, pitch: -40 },
  ]
  const centreOf = (index) => [
    grid.left + ((index % grid.cols) + 0.5) * grid.cell,
    grid.top + (Math.floor(index / grid.cols) + 0.5) * grid.cell,
  ]

  it('writes each pixel once at most, and none for a face that looks away', () => {
    poses.forEach((pose) => {
      const { faces } = frameOf(mesh, pose, place, grid)
      const seen = facets(mesh, pose, place)
      const all = faces.flatMap(({ cells }) => cells)
      assert.equal(new Set(all).size, all.length, `a pixel written twice at ${JSON.stringify(pose)}`)
      faces.forEach(({ cells }, k) => seen[k].front || assert.equal(cells.length, 0))
    })
  })

  it('covers the sphere: every pixel well inside its outline, none outside it', () => {
    poses.forEach((pose) => {
      const written = new Set(frameOf(mesh, pose, place, grid).faces.flatMap(({ cells }) => cells))
      for (let index = 0; index < grid.cols * grid.rows; index += 1) {
        const [x, y] = centreOf(index)
        const off = Math.hypot(x - place.cx, y - place.cy)
        // A face's flat middle sits a little inside the sphere it is cut from.
        if (off < place.r * 0.88) assert.ok(written.has(index), `pixel ${index} unwritten`)
        if (off > place.r) assert.ok(!written.has(index), `pixel ${index} outside the sphere`)
      }
    })
  })

  it('gives a centre on an edge between two faces to one of them, by the top-left rule', () => {
    const square = { left: 0, top: 0, cell: 1, cols: 4, rows: 4 }
    // Two clockwise triangles sharing the diagonal through the centres (0.5, 0.5) … (3.5, 3.5).
    const upper = coverage(
      [
        [0, 0],
        [4, 0],
        [4, 4],
      ],
      square
    )
    const lower = coverage(
      [
        [0, 0],
        [4, 4],
        [0, 4],
      ],
      square
    )
    const both = [...upper, ...lower]
    assert.equal(new Set(both).size, both.length)
    assert.equal(both.length, 16)
  })

  it('gives a centre on a shared edge to one face even where rounding differs by direction', () => {
    // An edge whose test from one end rounds to a hair inside, and from the other to exactly on it.
    const one = { left: 0, top: 0, cell: 1, cols: 1, rows: 1 }
    const a = [2 ** -54, 0]
    const b = [1, 1]
    const both = [
      ...coverage([a, b, [0, 1]], one),
      ...coverage([b, a, [1, 0]], one),
    ]
    assert.equal(both.length, 1)
  })

  it('draws a pixel as a square inside its cell, and finds the cell under a point', () => {
    assert.equal(cellsPath([0, 40], grid, 1.4), 'M290.7 28.7h10.4v10.4h-10.4zM302.5 40.5h10.4v10.4h-10.4z')
    assert.equal(cellAt(grid, centreOf(41)), 41)
    assert.equal(cellAt(grid, [289, 30]), -1)
    assert.equal(cellAt(grid, [grid.left + grid.cols * grid.cell + 1, 30]), -1)
  })

  it('lights a face flat, the brighter the squarer it is to the light from the upper left', () => {
    const { faces } = frameOf(mesh, poses[0], place, grid)
    const lit = faces.filter(({ cells }) => cells.length)
    lit.forEach(({ light }) => assert.ok(light >= 0 && light <= 1))
    const middle = (k) => lit[k].points.reduce(([x, y], [px, py]) => [x + px / 3, y + py / 3], [0, 0])
    const brightest = lit.reduce((best, face, k) => (face.light > lit[best].light ? k : best), 0)
    const darkest = lit.reduce((worst, face, k) => (face.light < lit[worst].light ? k : worst), 0)
    const [bx, by] = middle(brightest)
    const [dx, dy] = middle(darkest)
    assert.ok(bx < dx && by < dy, 'the light falls on the upper left')
  })
})

describe('3D & Visual stages', () => {
  const windows = Object.values(RASTER)

  it('runs every stage within the render, after the notes, in order', () => {
    windows.forEach(([from, to]) => assert.ok(from >= 0.12 && from < to && to <= 1))
    windows.slice(1).forEach(([from], k) => assert.ok(from >= windows[k][0], `stage ${k + 1} starts before ${k}`))
  })

  it('makes the geometry before the mesh it is attached to, as React completes children first', () => {
    assert.ok(RASTER.geometry[1] <= RASTER.mesh[0])
    assert.ok(RASTER.mesh[1] <= RASTER.commit[0] && RASTER.commit[1] <= RASTER.render[0])
  })

  it('runs every line of the code in a stage of its own, and reads the latest stage where two overlap', () => {
    CODE.forEach(({ stage }) => assert.ok(RASTER[stage]))
    assert.equal(stageAt(mid(RASTER.light)), 'light')
    assert.equal(stageAt(RASTER.left[1] - 0.001), 'right')
    assert.equal(stageAt(0.05), null)
  })

  it('renders each skill as its layer takes part', () => {
    assert.deepEqual(Object.keys(NODE_AT).sort(), [...skillsContent.groups.find(({ id }) => id === 'visual').tags].sort())
    assert.ok(NODE_AT['React Three Fiber'][0] < NODE_AT['Three.js'][0])
    assert.ok(NODE_AT['Three.js'][0] < NODE_AT.WebGL[0] && NODE_AT.WebGL[0] < NODE_AT.XR[0])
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

describe('Architecture & Quality run', () => {
  const states = (share) => Object.fromEntries(Object.entries(ciScene(share).jobs).map(([id, { state }]) => [id, state]))

  it('runs cheap checks first and a person last, each job once what it needs has passed', () => {
    assert.equal(JOBS[0].id, 'lint')
    assert.deepEqual(JOBS.slice(-2).map(({ id }) => id), ['review', 'deploy'])
    JOBS.forEach(({ id, needs }) => {
      needs.forEach((need) => assert.ok(SCHEDULE[id][0] >= SCHEDULE[need][1] + TRANSIT, `${id} after ${need}`))
    })
    const [vitest, jest] = [SCHEDULE.vitest, SCHEDULE.jest]
    assert.ok(vitest[0] === jest[0] && jest[1] < vitest[1], 'the unit runners start together; jest finishes first')
    assert.equal(SCHEDULE.e2e[0], vitest[1] + TRANSIT, 'end to end waits for the slower of them')
    assert.throws(() => scheduleOf([{ id: 'e2e', needs: ['lint'], takes: 1 }]), /must come before it/)
  })

  it('opens with every gate pending and no change, and ends with every gate passed, the fix in and approved', () => {
    const start = ciScene(0)
    assert.equal(start.run, null)
    assert.equal(start.revision, 0)
    assert.ok(Object.values(start.jobs).every(({ state }) => state === 'pending'))
    const end = ciScene(1)
    assert.equal(end.run.no, 419)
    assert.ok(Object.values(end.jobs).every(({ state, done }) => state === 'passed' && done === 1))
    assert.equal(end.revision, 2)
    assert.equal(end.kept, 0, 'the wrong import is gone')
    assert.equal(end.right, 1, 'the right one is in')
    assert.equal(end.stamp, 1)
  })

  it('fails run #418 at lint, partway, skipping the rest, with the wrong import struck and named', () => {
    const share = mid(STAGES.failed)
    const scene = ciScene(share)
    assert.equal(scene.run.no, 418)
    assert.equal(scene.run.t, FAILS)
    assert.deepEqual(states(share), {
      lint: 'failed',
      vitest: 'skipped',
      jest: 'skipped',
      e2e: 'skipped',
      perf: 'skipped',
      review: 'skipped',
      deploy: 'skipped',
    })
    assert.ok(scene.jobs.lint.done > 0 && scene.jobs.lint.done < 1)
    assert.equal(scene.failure, 1)
    assert.equal(scene.struck, 1)
    assert.equal(scene.revision, 1)
    assert.match(captionOf(share), /lint failed · blocked import: ui → features/)
  })

  it('has fixed it, as revision 2, with the failure cleared, before run #419 takes it in', () => {
    const scene = ciScene(STAGES.second[0] - 1e-6)
    assert.equal(scene.revision, 2)
    assert.equal(scene.kept, 0)
    assert.equal(scene.right, 1)
    assert.equal(scene.failure, 0)
    assert.ok(Object.values(scene.jobs).every(({ state }) => state === 'pending'))
  })

  it('shows the chart’s clock while a run is on, and lets a failed run’s go as its marks clear, not after', () => {
    assert.equal(ciScene(mid(STAGES.first)).clock, 1)
    assert.equal(ciScene(mid(STAGES.failed)).clock, 1)
    for (let share = STAGES.fix[0]; share < STAGES.second[0]; share += 0.001) {
      const { clock, failure } = ciScene(share)
      assert.equal(clock, failure, `the clock goes with the failure at ${share}`)
    }
    assert.equal(ciScene(STAGES.second[0] - 1e-6).clock, 0)
    assert.equal(ciScene(mid(STAGES.second)).clock, 1)
  })

  it('never takes back a gate run #419 has passed, nor a job’s progress, as the scroll goes on', () => {
    let last = ciScene(STAGES.second[0]).jobs
    for (let share = STAGES.second[0]; share <= 1; share += 0.002) {
      const { jobs } = ciScene(share)
      Object.entries(jobs).forEach(([id, { state, done }]) => {
        assert.ok(done >= last[id].done, `${id} at ${share}`)
        if (last[id].state === 'passed') assert.equal(state, 'passed', `${id} at ${share}`)
      })
      last = jobs
    }
  })

  it('runs a job from the moment it starts to the moment it ends, and has the change somewhere throughout', () => {
    const [from, to] = STAGES.second
    for (let share = from; share < to; share += 0.0005) {
      const { run, jobs } = ciScene(share)
      JOBS.forEach(({ id }) => {
        const [start, end] = SCHEDULE[id]
        const expected = run.t >= end ? 'passed' : run.t >= start ? 'running' : 'pending'
        assert.equal(jobs[id].state, expected, `${id} at ${run.t} s`)
      })
      const somewhere = tokensAt(run.t).length > 0 || Object.values(jobs).some(({ state }) => state === 'running')
      assert.ok(somewhere, `the change is on its way or in a gate at ${run.t} s`)
    }
  })

  it('has the change in production at the run’s end, exactly', () => {
    const { run, jobs } = ciScene(STAGES.second[1])
    assert.equal(run.t, 174)
    assert.equal(jobs.deploy.state, 'passed')
    assert.equal(captionOf(STAGES.second[1]), 'ci #419 · passed · deployed')
  })

  it('names the gate that let the change go on, between gates', () => {
    const [from, to] = STAGES.second
    const share = from + ((SCHEDULE.vitest[1] + TRANSIT / 2) / 174) * (to - from)
    assert.equal(captionOf(share), 'ci #419 · vitest passed')
  })

  it('reads the same at any share whichever way it was reached', () => {
    const shares = Array.from({ length: 101 }, (_, k) => k / 100)
    const forward = shares.map((share) => JSON.stringify(ciScene(share)))
    const backward = [...shares].reverse().map((share) => JSON.stringify(ciScene(share))).reverse()
    assert.deepEqual(forward, backward)
  })
})

describe('Architecture & Quality drawing', () => {
  const quality = skillsContent.groups.find(({ id }) => id === 'quality')

  it('places every skill in the group, and makes a gate of each the pipeline runs', () => {
    assert.deepEqual(Object.keys(PLACES).sort(), [...quality.tags].sort())
    Object.keys(GATES).forEach((name) => assert.ok(PLACES[name], name))
    const gated = new Set(Object.values(GATES))
    JOBS.filter(({ id }) => id !== 'deploy').forEach(({ id }) => assert.ok(gated.has(id), `${id} has a gate`))
  })

  it('takes the change into every job by a leg, from the push or a job it needs', () => {
    JOBS.forEach(({ id, needs }) => {
      const into = LEGS.filter(({ to }) => to === id).map(({ from }) => from)
      assert.deepEqual(into.sort(), (needs.length ? needs : ['push']).sort(), id)
    })
  })

  it('sends the change out of a gate as its job passes and in as the next starts; out of sight inside', () => {
    const lint = LEGS.findIndex(({ to }) => to === 'lint')
    assert.deepEqual(tokensAt(0), [{ leg: lint, along: 0 }])
    assert.equal(tokensAt(mid(SCHEDULE.lint)).length, 0)
    const fork = tokensAt(SCHEDULE.lint[1] + TRANSIT / 2)
    assert.equal(fork.length, 2, 'one into each unit runner')
    fork.forEach(({ along }) => near(along, 0.5, 'halfway'))
  })

  it('holds the change that clears its gate first at the join, until the other comes', () => {
    const jest = LEGS.findIndex(({ from }) => from === 'jest')
    const waiting = [SCHEDULE.jest[1] + TRANSIT, SCHEDULE.vitest[1]].map(
      (t) => tokensAt(t).find(({ leg }) => leg === jest).along
    )
    assert.ok(waiting[0] > 0 && waiting[0] < 1)
    near(waiting[1], waiting[0], 'still at the join')
    near(legInked(jest, SCHEDULE.e2e[0]), 1, 'in by the time end to end starts')
    near(legInked(jest, SCHEDULE.jest[1] - 1), 0, 'not before it leaves')
  })
})
