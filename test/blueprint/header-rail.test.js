import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  carriageAt,
  distanceLabel,
  railState,
  sheetNumber,
  statusOf,
} from '../../src/components/blueprint/header-rail.ts'

// A header 64px tall over a 900px viewport, and three sheets laid end to end.
const LINE = 64
const VIEWPORT = 900
const sheetsAt = (scroll, heights = [2000, 5000, 1200], start = 1000) => {
  let top = start - scroll
  return heights.map((height) => {
    const box = { top, height }
    top += height
    return box
  })
}

describe('rail state', () => {
  it('is on the cover until the first sheet reaches the header', () => {
    const state = railState(sheetsAt(500), LINE, VIEWPORT, false)
    assert.equal(state.active, -1)
    assert.deepEqual(state.fills, [0, 0, 0])
  })

  it('starts a sheet at nothing rendered when its top meets the header', () => {
    const state = railState(sheetsAt(1000 - LINE), LINE, VIEWPORT, false)
    assert.equal(state.active, 0)
    assert.equal(state.fills[0], 0)
  })

  it('renders a sheet until its foot meets the foot of the viewport', () => {
    // The first sheet's foot is at 3000 in the page.
    const travel = 2000 - (VIEWPORT - LINE)
    const half = railState(sheetsAt(1000 - LINE + travel / 2), LINE, VIEWPORT, false)
    assert.equal(half.active, 0)
    assert.ok(Math.abs(half.fills[0] - 0.5) < 1e-9)

    const done = railState(sheetsAt(3000 - VIEWPORT), LINE, VIEWPORT, false)
    assert.equal(done.fills[0], 1)
  })

  it('holds a finished sheet at full until the next one takes the header', () => {
    const state = railState(sheetsAt(3000 - VIEWPORT + 200), LINE, VIEWPORT, false)
    assert.equal(state.active, 0)
    assert.deepEqual(state.fills, [1, 0, 0])
  })

  it('counts every sheet above the active one as rendered', () => {
    const state = railState(sheetsAt(5000), LINE, VIEWPORT, false)
    assert.equal(state.active, 1)
    assert.equal(state.fills[0], 1)
    assert.ok(state.fills[1] > 0 && state.fills[1] < 1)
    assert.equal(state.fills[2], 0)
  })

  it('renders the whole set at the end of the page, a short last sheet included', () => {
    const boxes = sheetsAt(7000, [2000, 5000, 400])
    assert.equal(railState(boxes, LINE, VIEWPORT, false).active, 1)
    const end = railState(boxes, LINE, VIEWPORT, true)
    assert.equal(end.active, 2)
    assert.deepEqual(end.fills, [1, 1, 1])
  })

  it('counts a sheet shorter than the space under the header as rendered once it is active', () => {
    const state = railState(sheetsAt(1000 - LINE, [500, 2000]), LINE, VIEWPORT, false)
    assert.equal(state.active, 0)
    assert.equal(state.fills[0], 1)
  })
})

describe('carriage', () => {
  const spans = [
    { left: 0, width: 100 },
    { left: 100, width: 200 },
    { left: 300, width: 50 },
  ]

  it('waits at the start of the rail on the cover', () => {
    assert.equal(carriageAt({ active: -1, fills: [0, 0, 0] }, spans), 0)
  })

  it('rides at the head of the active sheet ink', () => {
    assert.equal(carriageAt({ active: 1, fills: [1, 0.25, 0] }, spans), 150)
  })

  it('meets the next cell where a finished sheet ends', () => {
    assert.equal(carriageAt({ active: 1, fills: [1, 1, 0] }, spans), spans[2].left)
  })
})

describe('labels', () => {
  const state = { active: 1, fills: [1, 0.42, 0, 0] }

  it('measures the distance to another sheet in sheets', () => {
    assert.equal(distanceLabel(state, 3), '2 sheets ahead')
    assert.equal(distanceLabel(state, 2), '1 sheet ahead')
    assert.equal(distanceLabel(state, 0), '1 sheet back')
    assert.equal(distanceLabel({ active: -1, fills: [0, 0] }, 0), '1 sheet ahead')
  })

  it('reads how far the active sheet has rendered', () => {
    assert.equal(distanceLabel(state, 1), '42% rendered')
  })

  it('gives each sheet a status', () => {
    assert.equal(statusOf(state, 0), 'Rendered')
    assert.equal(statusOf(state, 1), '42%')
    assert.equal(statusOf(state, 2), '—')
    assert.equal(statusOf({ active: 1, fills: [1, 1] }, 1), 'Rendered')
  })

  it('numbers the sheet in the title block', () => {
    assert.equal(sheetNumber(state), '02 / 04')
    assert.equal(sheetNumber({ active: -1, fills: [0, 0] }), '00 / 02')
  })
})
