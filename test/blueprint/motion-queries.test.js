import assert from 'node:assert/strict'
import { it } from 'node:test'
import { NAV_STRIP_QUERY, PINNED_QUERY } from '../../src/components/blueprint/motion-queries.ts'

it('selects pinned sheets and the navigation strip by viewport width alone', () => {
  assert.equal(PINNED_QUERY, '(min-width: 1024px)')
  assert.equal(NAV_STRIP_QUERY, PINNED_QUERY)
})
