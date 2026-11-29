import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  along,
  formatMonth,
  isoMonth,
  monthOf,
  parseMonth,
  tenure,
} from '../../src/components/blueprint/work-dates.ts'
import { createSequence } from '../../src/components/blueprint/work-sequence.ts'

describe('work dates', () => {
  it('reads, prints and round-trips a YYYY-MM month', () => {
    const month = parseMonth('2012-11')
    assert.equal(formatMonth(month), 'Nov 2012')
    assert.equal(isoMonth(month), '2012-11')
    assert.equal(parseMonth('2023-01') - parseMonth('2022-12'), 1)
  })

  it('rejects anything but a real YYYY-MM month', () => {
    for (const bad of ['2012-13', '2012-00', '2012-1', 'Nov 2012', '']) {
      assert.throws(() => parseMonth(bad), /YYYY-MM/, bad)
    }
  })

  it('takes the month of a date in local time', () => {
    assert.equal(monthOf(new Date(2026, 10, 29)), parseMonth('2026-11'))
  })

  it('counts tenure like a CV, first and last months included', () => {
    assert.equal(tenure(parseMonth('2016-11'), parseMonth('2018-07')), '1 yr 9 mos')
    assert.equal(tenure(parseMonth('2018-08'), parseMonth('2021-12')), '3 yrs 5 mos')
    assert.equal(tenure(parseMonth('2023-11'), parseMonth('2026-10')), '3 yrs')
    assert.equal(tenure(parseMonth('2024-01'), parseMonth('2024-01')), '1 mo')
    assert.equal(tenure(parseMonth('2024-01'), parseMonth('2024-08')), '8 mos')
  })

  it('places a month along a span', () => {
    const from = parseMonth('2012-01')
    const to = parseMonth('2022-01')
    assert.equal(along(from, from, to), 0)
    assert.equal(along(to, from, to), 1)
    assert.equal(along(parseMonth('2017-01'), from, to), 0.5)
    assert.equal(along(from, from, from), 0)
  })
})

describe('work sequence', () => {
  const sequence = createSequence(5, 0.5, 1)

  it('runs one hold, then a sweep and a hold for each later plate', () => {
    assert.equal(sequence.length, 0.5 + 4 * 1.5)
  })

  it('holds the first plate, then sweeps each next one in over its sweep', () => {
    const at = (units) => sequence.at(units / sequence.length)
    assert.deepEqual(at(0), { index: 0, t: 1 })
    assert.deepEqual(at(0.5), { index: 0, t: 1 })
    assert.deepEqual(at(1), { index: 1, t: 0.5 })
    assert.deepEqual(at(1.5), { index: 1, t: 1 })
    assert.deepEqual(at(1.75), { index: 1, t: 1 })
    assert.deepEqual(at(2.5), { index: 2, t: 0.5 })
    assert.deepEqual(at(sequence.length), { index: 4, t: 1 })
  })

  it('clamps progress outside 0 to 1', () => {
    assert.deepEqual(sequence.at(-1), { index: 0, t: 1 })
    assert.deepEqual(sequence.at(2), { index: 4, t: 1 })
  })

  it('puts each hold mark where that plate is fully shown', () => {
    for (let index = 0; index < 5; index += 1) {
      assert.deepEqual(sequence.at(sequence.holdOf(index)), { index, t: 1 })
    }
    assert.ok(sequence.holdOf(1) < sequence.holdOf(2))
  })

  it('works with a single plate', () => {
    const one = createSequence(1, 0.5, 1)
    assert.deepEqual(one.at(0.7), { index: 0, t: 1 })
    assert.equal(one.holdOf(0), 0.5)
  })
})
