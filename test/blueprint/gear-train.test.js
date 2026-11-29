import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { beyondTips, layoutTrain, toothOutline } from '../../src/components/blueprint/gear-train.ts'
import {
  BALLOON_GAP,
  BALLOON_R,
  STACK_MODULE,
  STACK_TRAIN,
} from '../../src/components/blueprint/stack-train.ts'

const frac = (value) => value - Math.floor(value)
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
/** Distance from point p to the segment from a to b. */
function toSegment(p, a, b) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)
}

/** Where each gear's teeth sit at the contact with its parent, in teeth (0 = a tooth's centre). */
function contact(parent, child, driverTurn) {
  const at = (Math.atan2(child.y - parent.y, child.x - parent.x) * 180) / Math.PI
  const parentAngle = parent.phase + parent.ratio * driverTurn
  const childAngle = child.phase + child.ratio * driverTurn
  return {
    parent: frac(((at - parentAngle) * parent.teeth) / 360),
    child: frac(((at + 180 - childAngle) * child.teeth) / 360),
  }
}

describe('layoutTrain', () => {
  const gears = layoutTrain(STACK_TRAIN, STACK_MODULE)

  it('places each gear at the sum of its and its parent pitch radii', () => {
    gears.slice(1).forEach((gear) => {
      const parent = gears[gear.meshes]
      assert.ok(Math.abs(distance(gear, parent) - (gear.pitch + parent.pitch)) < 1e-9)
    })
  })

  it('keeps gears that do not mesh clear of each other', () => {
    for (let i = 0; i < gears.length; i++) {
      for (let j = i + 1; j < gears.length; j++) {
        const [a, b] = [gears[i], gears[j]]
        if (a.meshes === j || b.meshes === i) continue
        assert.ok(distance(a, b) > a.tip + b.tip, `gears ${i} and ${j} overlap`)
      }
    }
  })

  it('faces a tooth into a gap at every contact, however far the driver turns', () => {
    for (const driverTurn of [0, 17, 90, 333, 540]) {
      gears.slice(1).forEach((gear) => {
        const { parent, child } = contact(gears[gear.meshes], gear, driverTurn)
        const offBy = Math.abs(frac(parent + child) - 0.5)
        assert.ok(offBy < 1e-6, `gear ${gears.indexOf(gear)} jams at ${driverTurn}°`)
      })
    }
  })

  it('turns each gear against its parent at the ratio of their teeth', () => {
    gears.slice(1).forEach((gear) => {
      const parent = gears[gear.meshes]
      assert.ok(Math.abs(gear.ratio + (parent.ratio * parent.teeth) / gear.teeth) < 1e-12)
    })
  })

  it('refuses a gear that meshes with one not laid out yet', () => {
    assert.throws(() => layoutTrain([{ teeth: 20 }, { teeth: 12, meshes: 2, at: 0 }, { teeth: 12, meshes: 0 }], 6))
  })
})

describe('the stack drawing balloons', () => {
  // A balloon, or the leader out to it, must stand this far clear of
  // anything else in the drawing, so none reads as touching another part.
  const CLEAR = 8
  const gears = layoutTrain(STACK_TRAIN, STACK_MODULE)
  const balloons = gears.map((gear, index) => beyondTips(gear, STACK_TRAIN[index].note, BALLOON_GAP))
  const name = (index) => `balloon ${STACK_TRAIN[index].part + 1}`
  const others = (index) => gears.map((gear, other) => ({ gear, other })).filter(({ other }) => other !== index)

  it('keeps every balloon clear of the other gears', () => {
    balloons.forEach((balloon, index) => {
      others(index).forEach(({ gear, other }) => {
        const gap = distance(balloon, gear) - gear.tip - BALLOON_R
        assert.ok(gap >= CLEAR, `${name(index)} is ${gap.toFixed(1)} from gear ${STACK_TRAIN[other].part + 1}`)
      })
    })
  })

  it('keeps every leader clear of the other gears past its own tips', () => {
    balloons.forEach((balloon, index) => {
      const from = beyondTips(gears[index], STACK_TRAIN[index].note, 0)
      others(index).forEach(({ gear, other }) => {
        const gap = toSegment(gear, from, balloon) - gear.tip
        assert.ok(gap >= CLEAR, `${name(index)}'s leader is ${gap.toFixed(1)} from gear ${STACK_TRAIN[other].part + 1}`)
      })
    })
  })

  it('keeps balloons apart', () => {
    balloons.forEach((balloon, index) => {
      balloons.slice(index + 1).forEach((other, offset) => {
        const gap = distance(balloon, other) - 2 * BALLOON_R
        assert.ok(gap >= CLEAR, `${name(index)} is ${gap.toFixed(1)} from ${name(index + offset + 1)}`)
      })
    })
  })
})

describe('toothOutline', () => {
  it('draws one closed outline with a tip and a root arc per tooth', () => {
    const outline = toothOutline(14, 6)
    assert.equal(outline.match(/A/g)?.length, 28)
    assert.ok(outline.startsWith('M') && outline.endsWith('Z'))
  })
})
