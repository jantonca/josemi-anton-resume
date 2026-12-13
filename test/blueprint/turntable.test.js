import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { projectView } from '../../src/components/blueprint/projection.ts'
import { UTE } from '../../src/components/blueprint/plates/car-bodies.ts'
import { buildCar } from '../../src/components/blueprint/plates/car-model.ts'
import { BARE, drawThumbnail } from '../../src/components/blueprint/plates/car-render.ts'
import {
  DISC,
  PAINTS,
  REST_TURN,
  STEP,
  STILL,
  STILLS,
  cameraAt,
  gateOf,
  liveAzimuth,
  onDisc,
  stillCamera,
  stillPlace,
  swatchAt,
  VIEWER,
} from '../../src/components/blueprint/plates/spin-scene.ts'
import { ROUND, orbitAt, sessionAt, turnAt } from '../../src/components/blueprint/plates/spin-session.ts'
import { THUMBNAIL_PARTS, stillDrawer } from '../../src/components/blueprint/plates/turntable-stills.ts'

const near = (actual, expected, label, within = 0.05) =>
  assert.ok(Math.abs(actual - expected) <= within, `${label}: ${actual} ≠ ${expected}`)
const mod = (n, m) => ((n % m) + m) % m
/** `point` turned `degrees` clockwise about the turntable's centre. */
const turned = ([x, y], degrees) => {
  const [cx, cy] = DISC.centre
  const a = (degrees * Math.PI) / 180
  return [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]
}
const pointsOf = (d) => [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)])
const nx = buildCar()
const ute = buildCar(UTE)
const still = stillCamera([nx, ute])
const inViewer = ([x, y]) => x > VIEWER.left && x < VIEWER.left + VIEWER.width && y > VIEWER.top && y < VIEWER.top + VIEWER.height

describe('the ute', () => {
  it('has a closed skin, every face turned out of it', () => {
    const sides = ute.faces.reduce((sum, face) => sum + face.points.length, 0)
    assert.equal(ute.edges.length * 2, sides)
    for (const { normal, centre } of ute.faces) {
      // Well clear of the middle, a face on a side faces that side; the faces closing either end face along the car.
      if (Math.abs(centre[1]) > UTE.halfWidth * 0.6 && Math.abs(normal[0]) < 0.7) assert.equal(Math.sign(normal[1]), Math.sign(centre[1]), `side face at ${centre}`)
    }
  })

  it('stands 5.3 m long and 1.8 m high, longer and taller than the crossover', () => {
    const extent = (model, axis) => model.vertices.map((v) => v[axis])
    near(Math.max(...extent(ute, 0)) - Math.min(...extent(ute, 0)), 504, 'length', 0.5)
    near(Math.max(...extent(ute, 2)), 171, 'roof', 0.5)
    assert.ok(Math.max(...extent(ute, 2)) > Math.max(...extent(nx, 2)))
  })

  it('shows its tray floor in shadow from above, and nothing else of its top', () => {
    const floor = ute.faces.filter((face) => face.kind === 'under' && face.normal[2] > 0)
    assert.ok(floor.length > 0)
    for (const { centre } of floor) assert.ok(centre[0] > UTE.tray[0] && centre[0] < UTE.tray[1], `under face up at ${centre}`)
  })
})

describe('configurators scene', () => {
  it('brings each still to the gate upright, and the platter turns to it a still at a time', () => {
    for (let k = 0; k < STILLS; k += 1) {
      const turn = -k * STEP
      assert.equal(gateOf(turn), k)
      const { at, turn: own } = stillPlace(k)
      const [x, y] = turned(at, turn)
      const gate = onDisc(90, DISC.ring)
      near(x, gate[0], `still ${k} x`, 0.2)
      near(y, gate[1], `still ${k} y`, 0.2)
      near(mod(own + turn, 360), 0, `still ${k} upright`)
    }
  })

  it('sees the car from the bearing of the still that stands where the camera is', () => {
    for (let offset = -180; offset <= 180; offset += STEP) {
      const k = mod(Math.round(liveAzimuth(offset) / STEP), STILLS)
      const [x, y] = turned(stillPlace(k).at, REST_TURN)
      const camera = cameraAt(offset).at
      const [cx, cy] = DISC.centre
      near(Math.atan2(y - cy, x - cx), Math.atan2(camera[1] - cy, camera[0] - cx), `offset ${offset}`, 1e-3)
    }
  })

  it('keeps the camera on its orbit, facing the turntable’s centre', () => {
    for (const offset of [0, 37, -150, 200]) {
      const { at, heading } = cameraAt(offset)
      const [cx, cy] = DISC.centre
      near(Math.hypot(at[0] - cx, at[1] - cy), DISC.orbit, `orbit at ${offset}`, 0.1)
      const off = mod((Math.atan2(cy - at[1], cx - at[0]) * 180) / Math.PI - heading, 360)
      near(Math.min(off, 360 - off), 0, `heading at ${offset}`, 0.2)
    }
  })

  it('fits both cars in a still from every bearing, the turntable’s centre in the middle', () => {
    for (let azimuth = 0; azimuth < 360; azimuth += 10) {
      const camera = still(azimuth)
      assert.equal(camera.origin[0], 0)
      for (const model of [nx, ute]) {
        const marks = drawThumbnail(model, camera, BARE)
        for (const [x, y] of pointsOf(marks.coat + marks.tyres)) {
          assert.ok(Math.abs(x) <= STILL.width / 2 && Math.abs(y) <= STILL.height / 2, `(${x}, ${y}) at ${azimuth}°`)
        }
      }
    }
  })

  it('keeps the projection’s sense: a still’s bearing is the side of the car it is taken from', () => {
    // Taken from six o'clock, the still shows the car's south side: its south edge nearer than its north.
    const [, south] = projectView({ azimuth: 0, tilt: STILL.tilt }, [0, -80, 0])
    const [, north] = projectView({ azimuth: 0, tilt: STILL.tilt }, [0, 80, 0])
    assert.ok(south > north)
  })
})

describe('configurators stills', () => {
  it('stacks every part a thumbnail draws, each once', () => {
    const marks = stillDrawer()(0)
    assert.deepEqual([...THUMBNAIL_PARTS].sort(), Object.keys(marks).sort())
  })

  it('draws a still in the browser exactly as the build would', () => {
    const [nx, ute] = [buildCar(), buildCar(UTE)]
    const camera = stillCamera([nx, ute])
    const draw = stillDrawer()
    for (let k = 0; k < STILLS; k += 1) {
      assert.deepEqual(draw(k), drawThumbnail(nx, camera(stillPlace(k).turn), BARE), `still ${k}`)
    }
  })
})

describe('configurators session', () => {
  const comparable = (s) => JSON.stringify(s, (key, value) => (typeof value === 'number' ? Math.round(value * 1000) / 1000 : value))

  it('ends each round exactly as it began, which is the pose', () => {
    assert.equal(comparable(sessionAt(ROUND - 1e-9)), comparable(sessionAt(0)))
    const pose = sessionAt(0)
    assert.equal(pose.turn, REST_TURN)
    assert.equal(pose.cursor.shown, 0)
    assert.equal(pose.ghost, null)
    assert.ok(pose.stills.every(({ shown }) => shown === 1))
    assert.equal(pose.titles.name, 'Crafted NX')
  })

  it('fades every part in and out, never cutting', () => {
    const fades = (s) => [s.viewer, s.locked, s.live.shown, s.plans.nx.shown, s.plans.hilux.shown, ...s.stills.map(({ shown }) => shown)]
    let was = fades(sessionAt(0))
    for (let t = 0.005; t < ROUND; t += 0.005) {
      const now = fades(sessionAt(t))
      now.forEach((value, k) => assert.ok(Math.abs(value - was[k]) < 0.1, `part ${k} cuts at ${t.toFixed(3)}`))
      was = now
    }
  })

  it('lights the swatch of the paint the car on the platter wears, once its paint has blended', () => {
    const blending = [4.0, 8.2, 14.3, 18.1]
    for (let t = 0; t < ROUND; t += 0.02) {
      if (blending.some((at) => t >= at && t < at + 0.3)) continue
      const { swatch, plans } = sessionAt(t)
      for (const plan of [plans.nx, plans.hilux]) {
        if (plan.shown > 0.01) near(plan.tone, PAINTS[swatch], `swatch at ${t.toFixed(2)}`, 1e-6)
      }
    }
  })

  it('takes a time already in the round as it is', () => {
    // Wrapping such a time anyway nudged it by a rounding error, across the end of a press.
    for (const at of [4.0, 8.2, 14.3, 18.1]) {
      assert.equal(sessionAt(at + 0.15).cursor.pressed, false, `press ends at ${at + 0.15}`)
      assert.equal(sessionAt(at + 0.149).cursor.pressed, true, `press holds at ${at + 0.149}`)
    }
  })

  it('clicks the platter on a still at a time, resting on whole stills', () => {
    let gate = sessionAt(0).gate
    for (let t = 0; t < ROUND; t += 0.01) {
      const next = sessionAt(t).gate
      assert.ok(Math.min(mod(next - gate, STILLS), mod(gate - next, STILLS)) <= 1, `gate jumps at ${t.toFixed(2)}`)
      gate = next
    }
    for (const t of [3.25, 7.35, 9.7]) near(mod(turnAt(t) - REST_TURN, STEP), 0, `rest at ${t}`, 1e-6)
  })

  it('never shows stills while the camera has left the gate, nor moves the camera while they show', () => {
    for (let t = 0; t < ROUND; t += 0.02) {
      const s = sessionAt(t)
      if (Math.abs(orbitAt(t)) > 0.01) assert.ok(s.stills.every(({ shown }) => shown === 0), `stills at ${t.toFixed(2)}`)
      if (s.stills.some(({ shown }) => shown > 0)) near(s.locked > 0 ? orbitAt(t) : 0, 0, `orbit at ${t.toFixed(2)}`, 0.01)
    }
  })

  it('turns the live car smoothly, with the platter at rest', () => {
    let azimuth = sessionAt(11.8).azimuth
    for (let t = 11.8; t < 18.5; t += 0.02) {
      const s = sessionAt(t)
      assert.equal(s.turn, REST_TURN)
      // Never a still's step in one frame's time, however fast the hand.
      assert.ok(Math.abs(s.azimuth - azimuth) < STEP / 4, `jump at ${t.toFixed(2)}`)
      azimuth = s.azimuth
    }
  })

  it('shows a new paint at the gate, and so in the viewer, before it echoes round the ring', () => {
    const before = sessionAt(3.99)
    const after = sessionAt(4.01)
    const opposite = (after.gate + STILLS / 2) % STILLS
    assert.notEqual(after.stills[after.gate].tone, before.stills[before.gate].tone)
    assert.equal(after.stills[opposite].tone, before.stills[opposite].tone)
    assert.ok(after.stills[after.gate].lit)
    assert.equal(sessionAt(5).stills[opposite].tone, after.stills[after.gate].tone)
  })

  it('drags inside the viewer and clicks on the swatches', () => {
    for (const t of [2.5, 6.3, 12.7, 16.2]) {
      const { cursor } = sessionAt(t)
      assert.ok(cursor.pressed && cursor.shown === 1 && inViewer(cursor.at), `drag at ${t}`)
    }
    for (const t of [4.05, 8.25, 14.35, 18.15]) {
      const { cursor, swatch } = sessionAt(t)
      assert.deepEqual(cursor.at.map(Math.round), swatchAt(swatch).map(Math.round), `click at ${t}`)
    }
  })

  it('names one product at a time in full outside its changeovers', () => {
    assert.deepEqual(sessionAt(5).titles, { brand: 'lexus', name: 'Crafted NX', method: 'pre-rendered stills' })
    assert.deepEqual(sessionAt(15).titles, { brand: 'toyota', name: 'For You · HiLux', method: 'rendered live' })
  })
})
