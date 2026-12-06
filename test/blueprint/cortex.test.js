import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  COMMIT_DAYS,
  CURRENT,
  LOG,
  MIDWAY_COMMIT,
  MIN_COMMITS,
  OUTDATED,
  PENCIL_DASH,
  PENCIL_FADE,
  PROMPT,
  SCROLL,
  SCROLLBACK,
  STALE_DAYS,
  TERMINAL,
  THRESHOLD_DAYS,
  VALIDATE,
  commitXs,
  daysAt,
  docMarks,
  kindOf,
  logX,
  run,
  screen,
  verdict,
  wearAt,
  wornStroke,
} from '../../src/components/blueprint/plates/cortex-scene.ts'

const near = (actual, expected, label, within = 0.05) =>
  assert.ok(Math.abs(actual - expected) <= within, `${label}: ${actual} ≠ ${expected}`)

describe('Cortex TMS staleness, as the plate tells it', () => {
  it('uses Cortex TMS’s defaults: more than 30 days behind and at least 3 commits since', () => {
    assert.equal(THRESHOLD_DAYS, 30)
    assert.equal(MIN_COMMITS, 3)
    assert.deepEqual(verdict(45, 12), { days: true, commits: true, stale: true })
    assert.equal(verdict(30, 12).stale, false, 'exactly 30 days is not past the limit')
    assert.equal(verdict(33, 2).stale, false, 'old enough, but too few commits')
    assert.equal(verdict(16, 5).stale, false, 'enough commits, but recent enough')
  })

  it('tells the README’s worked example: PATTERNS.md 45 days and 12 commits behind', () => {
    assert.equal(STALE_DAYS, 45)
    assert.equal(COMMIT_DAYS.length, 12)
    assert.ok(verdict(STALE_DAYS, COMMIT_DAYS.length).stale)
  })

  it('checks part way while the doc is still current, and again once it is stale', () => {
    assert.equal(verdict(COMMIT_DAYS[MIDWAY_COMMIT - 1], MIDWAY_COMMIT).stale, false)
    const firstStale = COMMIT_DAYS.findIndex((days, k) => verdict(days, k + 1).stale)
    assert.ok(firstStale > MIDWAY_COMMIT - 1, 'the doc goes stale after the midway check')
  })

  it('lays the commits along the log in order, with the 30-day limit between two of them', () => {
    const xs = commitXs()
    xs.forEach((x, k) => assert.ok(k === 0 ? x > LOG.doc : x > xs[k - 1], `commit ${k} after the one before`))
    assert.equal(xs[xs.length - 1], LOG.newest)
    const limit = logX(THRESHOLD_DAYS)
    // A commit drawn on the limit line would hide it; r = 4.5 plus a gap.
    xs.forEach((x, k) => assert.ok(Math.abs(x - limit) > 8, `commit ${k} clear of the limit`))
  })

  it('reads days back from where they lie on the log', () => {
    COMMIT_DAYS.forEach((days) => near(daysAt(logX(days)), days, `${days} days`))
  })

  it('lands the doc’s new commit after the code’s newest, and scrolls it back to where the old one was', () => {
    assert.ok(LOG.head > LOG.newest, 'the updated doc is newer than the code')
    assert.ok(LOG.head + 5 <= LOG.right, 'and still on the log')
    assert.equal(LOG.head - SCROLL, LOG.doc)
  })
})

describe('Cortex plate ink', () => {
  it('wears from ink to the pencil layer’s line as the doc falls behind', () => {
    assert.equal(wearAt(0), 0)
    assert.equal(wearAt(STALE_DAYS), 1)
    assert.equal(wearAt(STALE_DAYS * 2), 1, 'held at pencil')
    const fresh = wornStroke(0)
    assert.equal(fresh.opacity, 1)
    assert.equal(fresh.dasharray.split(' ')[1], '0', 'unbroken')
    const pencil = wornStroke(1)
    assert.equal(pencil.dasharray, `${PENCIL_DASH} ${PENCIL_DASH}`, 'dashed like the pencil layer')
    near(pencil.opacity, 1 - PENCIL_FADE, 'as faint as the pencil layer')
  })

  it('draws a doc as strokes a pen can trace: a closed outline, its fold and four lines', () => {
    const { outline, fold, lines } = docMarks(100, 50)
    assert.deepEqual(outline[0], outline[outline.length - 1], 'the outline closes')
    assert.equal(lines.length, 4)
    fold.forEach(([x, y]) => assert.ok(x >= 100 && x <= 144 && y >= 50 && y <= 106, 'the fold is inside the doc'))
  })
})

describe('Cortex plate terminal', () => {
  it('rests on a check that passed, then the one that found the doc stale', () => {
    assert.deepEqual(SCROLLBACK, [PROMPT + VALIDATE, CURRENT, PROMPT + VALIDATE, OUTDATED])
    assert.deepEqual(screen(SCROLLBACK, '').slice(-2), [OUTDATED, PROMPT])
  })

  it('ends a round where it began, so the loop has no seam', () => {
    const after = [...SCROLLBACK, ...run(false), ...run(true)].slice(-SCROLLBACK.length)
    assert.deepEqual(after, SCROLLBACK)
  })

  it('shows the prompt last, with what has been typed', () => {
    const rows = screen(SCROLLBACK, 'cortex')
    assert.equal(rows.length, TERMINAL.rows)
    assert.equal(rows[rows.length - 1], `${PROMPT}cortex`)
  })

  it('tells commands from verdicts', () => {
    assert.equal(kindOf(PROMPT + VALIDATE), 'command')
    assert.equal(kindOf(CURRENT), 'pass')
    assert.equal(kindOf(OUTDATED), 'warn')
  })

  it('fits every line inside the terminal', () => {
    // 8px monospace runs about 0.6em a character; give it a little more.
    const advance = 8 * 0.62
    const room = TERMINAL.x + TERMINAL.width - TERMINAL.textX - 4
    for (const line of [...SCROLLBACK, PROMPT + VALIDATE]) {
      const chars = [...line.replace('︎', '')].length
      assert.ok(chars * advance <= room, `"${line}" fits: ${chars * advance} ≤ ${room}`)
    }
  })
})
