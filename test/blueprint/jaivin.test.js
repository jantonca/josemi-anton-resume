import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { BOOKS, NAV, NAV_CURRENT, OPEN_AT, bookAfter, routeOf, shelfCount } from '../../src/components/blueprint/plates/jaivin-books.ts'
import {
  PATCHES,
  REST_LIFT,
  drawLeaf,
  leafMarks,
  leafShadow,
  leafSurface,
  outline,
  outlinePath,
  pageSurface,
  restingLeafMarks,
} from '../../src/components/blueprint/plates/jaivin-book.ts'
import { PAGE, pageMarks } from '../../src/components/blueprint/plates/jaivin-spread.ts'

const near = (actual, expected, label, within = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= within, `${label}: ${actual} ≠ ${expected}`)

const grid = (count = 6) =>
  Array.from({ length: count + 1 }, (_, i) =>
    Array.from({ length: count + 1 }, (_, j) => [(i * PAGE.width) / count, (j * PAGE.height) / count])
  ).flat()

describe('Linda Jaivin’s books, as her site holds them', () => {
  it('has her fifteen books on the shelf in the order she published them, 1992 to 2026', () => {
    assert.equal(BOOKS.length, 15)
    assert.equal(BOOKS[0].year, 1992)
    assert.equal(BOOKS.at(-1).year, 2026)
    BOOKS.slice(1).forEach((book, k) => assert.ok(book.year >= BOOKS[k].year, `${book.slug} is out of order`))
    assert.equal(new Set(BOOKS.map((book) => book.slug)).size, BOOKS.length)
  })

  it('lies open at The Shortest History of China, and comes back to it after a turn for every book', () => {
    assert.equal(routeOf(BOOKS[OPEN_AT]), '/books/the-shortest-history-of-china/')
    assert.equal(bookAfter(OPEN_AT, BOOKS.length), OPEN_AT)
    assert.equal(bookAfter(BOOKS.length - 1), 0, 'the newest book is followed by the first')
    assert.equal(shelfCount(OPEN_AT), '[slug].astro · 13 / 15')
  })

  it('marks Books as the current page in the navigation', () => {
    assert.equal(NAV[NAV_CURRENT], 'Books')
  })
})

describe('A book’s page across the spread', () => {
  const closedOf = (strokes, points) => strokes.filter((stroke) => stroke.length === points)

  it('carries each book’s own buttons and praise', () => {
    for (const book of BOOKS) {
      const [verso, recto] = [pageMarks(book, 'verso'), pageMarks(book, 'recto')]
      // A pill is fifteen points round; the tag is the one that is not a button.
      assert.equal(closedOf(recto.thin, 15).length, book.buttons + 1, `${book.slug}: buttons`)
      // A quote has a red rule down its left; the navigation's current item is the one other red line.
      const rules = closedOf(verso.accent, 2).length + closedOf(recto.accent, 2).length - 1
      assert.equal(rules, book.praise, `${book.slug}: praise`)
    }
  })

  it('stays on its page', () => {
    for (const book of BOOKS) {
      for (const side of ['verso', 'recto']) {
        for (const stroke of Object.values(pageMarks(book, side)).flat()) {
          for (const [x, y] of stroke) {
            assert.ok(x >= 0 && x <= PAGE.width && y >= 0 && y <= PAGE.height, `${book.slug} ${side}: ${x}, ${y}`)
          }
        }
      }
    }
  })
})

describe('The turning leaf', () => {
  it('lifts off the right page and lands on the left exactly as they lie', () => {
    const [start, end] = [leafSurface(0), leafSurface(1)]
    const [recto, verso] = [pageSurface('recto'), pageSurface('verso')]
    for (const [s, v] of grid()) {
      start(s, v).forEach((value, k) => near(value, recto(s, v)[k], `t 0 at ${s}, ${v}`))
      end(s, v).forEach((value, k) => near(value, verso(s, v)[k], `t 1 at ${s}, ${v}`, 1e-9 + 1e-6))
    }
  })

  it('shows its front while it lies on the right and its back once it lies on the left', () => {
    const [front, back] = [pageMarks(BOOKS[0], 'recto'), pageMarks(BOOKS[1], 'verso')]
    for (const t of [0.01, REST_LIFT]) {
      const patches = drawLeaf(t, front, back)
      assert.equal(patches.length, PATCHES)
      assert.ok(patches.every((patch) => patch.face === 'front'), `t ${t}`)
    }
    assert.ok(drawLeaf(0.99, front, back).every((patch) => patch.face === 'back'))
    // As the corner rolls over, the curl shows some of each.
    const faces = new Set(drawLeaf(0.2, front, back).map((patch) => patch.face))
    assert.equal(faces.size, 2, 'part way, a curled leaf shows some of each face')
  })

  it('never folds through itself as it turns', () => {
    for (let t = 0; t <= 1; t += 0.05) {
      const surface = leafSurface(t)
      for (const [s, v] of grid(8)) {
        const point = surface(s, v)
        point.forEach((value) => assert.ok(Number.isFinite(value), `t ${t}: not finite at ${s}, ${v}`))
        assert.ok(Math.abs(point[1] - (PAGE.height / 2 - v)) < 1e-9, 'the leaf turns about the spine, keeping its height')
      }
    }
  })

  it('lies at rest without crossing itself, so it can ship as one path per pen', () => {
    const points = outline(leafSurface(REST_LIFT))
    const segments = points.map((point, k) => [point, points[(k + 1) % points.length]])
    const crosses = ([a, b], [c, d]) => {
      const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]))
      return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
    }
    segments.forEach((one, i) =>
      segments.slice(i + 2).forEach((other, k) => {
        if (i === 0 && i + 2 + k === segments.length - 1) return
        assert.ok(!crosses(one, other), `edges ${i} and ${i + 2 + k} cross`)
      })
    )
    // In the order a patch writes them, so the pool takes them over without changing a class.
    const front = pageMarks(BOOKS[OPEN_AT], 'recto')
    const resting = restingLeafMarks(REST_LIFT, front).map((mark) => mark.cls)
    const patch = leafMarks(drawLeaf(REST_LIFT, front, pageMarks(BOOKS[0], 'verso'))).slice(0, resting.length)
    assert.deepEqual(resting, ['pl-leaf', 'pl-line', 'pl-thin', 'pl-faint', 'pl-accent', 'pl-line'])
    assert.deepEqual(resting, patch.map((mark) => mark.cls))
  })

  it('casts no shadow while it lies flat', () => {
    assert.equal(leafShadow(0), outlinePath(leafSurface(0)))
  })
})
