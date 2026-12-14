import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { placeNodes } from '../../src/components/blueprint/skills/diagram.ts'
import {
  BOXES,
  CACHES,
  CHART,
  DOOR,
  LAYERS,
  PLACES,
  SKILL_OF,
  TICKS,
  alongOf,
  boxAt,
  columnX,
  leavesBack,
  middleOf,
  msOf,
  rowY,
  turnOf,
  xOf,
} from '../../src/components/blueprint/skills/serve-drawing.ts'
import {
  FALL,
  FINAL,
  NODE_AT,
  REQUESTS,
  SLOT_TIMES,
  STAGES,
  TOLD,
  alongAt,
  droppedAt,
  percentile,
  statsAt,
  toldCaption,
  toldOf,
  whenAlong,
} from '../../src/components/blueprint/skills/serve-run.ts'
import { skillsContent } from '../../src/content/skills.ts'

const near = (actual, expected, label, within = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < within, `${label}: ${actual} ≠ ${expected}`)
const supporting = skillsContent.groups.find(({ id }) => id === 'platform')
/** The captions a told request reads on its way, each once, in order. */
const captionsOf = (name) => {
  const read = []
  for (let along = 0; along < 1; along += 0.002) {
    const caption = toldCaption(name, along)
    if (read.at(-1) !== caption) read.push(caption)
  }
  return read
}

describe('Supporting drawing', () => {
  it('places every skill in the group, and renders each as the deploy brings it up', () => {
    const places = Object.fromEntries(Object.entries(PLACES).map(([name, place]) => [name, { ...place, at: NODE_AT[name] }]))
    const nodes = placeNodes('Supporting', supporting.tags, places)
    assert.equal(nodes.length, supporting.tags.length)
    nodes.forEach(({ name, at }) => assert.ok(at && at[0] < at[1] && at[1] <= STAGES.up[1], `${name} renders by the time the stack is up`))
  })

  it('reads the chart on a log scale pinned under the layers: 10 ms under Node.js, 75 ms under WordPress', () => {
    near(xOf(10), middleOf('Node.js'), 'Node.js')
    near(xOf(75), middleOf('WordPress'), 'WordPress')
    const mysql = msOf(middleOf('MySQL'))
    assert.ok(mysql > 200 && mysql < 300, `MySQL's middle reads ${mysql} ms`)
    near(msOf(xOf(123)), 123, 'round trip', 1e-9)
    TICKS.forEach((tick) => assert.ok(xOf(tick) > CHART.left && xOf(tick) < CHART.right, `${tick} ms is on the axis`))
  })

  it('sends a request out on one lane to the box that answers it, and back on the other', () => {
    LAYERS.forEach((layer) => {
      near(alongOf(layer, DOOR, false), 0, `${layer} leaves the client`)
      near(alongOf(layer, DOOR, true), 1, `${layer} is back at the client`)
      const turn = turnOf(layer)
      assert.ok(turn > 0.45 && turn < 0.55, `${layer} turns halfway`)
      assert.ok(leavesBack(layer, 'Node.js') > turn && leavesBack(layer, 'Node.js') < 1, `${layer} passes back out of Node.js`)
      assert.equal(boxAt([middleOf(SKILL_OF[layer]), 0]), SKILL_OF[layer])
    })
    assert.equal(boxAt([DOOR + 1, 0]), null)
    assert.deepEqual(
      BOXES.map(({ skill }) => skill),
      ['Node.js', 'REST APIs', 'WordPress', 'MySQL']
    )
  })
})

describe('Supporting run', () => {
  it('deploys, tells three requests, then brings the traffic, all within the render and after the notes', () => {
    const order = ['commits', 'deploy', 'up', 'first', 'again', 'traffic', 'you'].map((name) => STAGES[name])
    order.forEach(([a, b], k) => {
      assert.ok(a >= 0 && a < b && b <= 1, `stage ${k} is a window of the render`)
      if (k) assert.ok(a >= order[k - 1][0], `stage ${k} starts after the one before`)
    })
    assert.ok(STAGES.again[0] > toldOf('first').end, 'the new post is asked for again once it is back')
    assert.ok(STAGES.traffic[0] >= toldOf('again').end + FALL.told - 1e-9, 'the traffic comes once the told requests have landed')
  })

  it('reads the new post from MySQL, missing both caches, and the same post next from the page cache', () => {
    assert.equal(TOLD.first.path, TOLD.again.path)
    assert.equal(toldOf('first').layer, 'mysql')
    assert.equal(toldOf('again').layer, 'node')
    assert.deepEqual(captionsOf('first'), [
      'GET /journal/new-post',
      'page cache · miss',
      'GET /wp-json/wp/v2/posts?slug=new-post',
      'object cache · miss',
      'post lookup · SELECT … FROM wp_posts',
      'post lookup · 1 row',
      '200 · json · kept in the object cache',
      '200 · application/json',
      'html rendered · kept in the page cache',
      '200 · text/html',
    ])
    assert.deepEqual(captionsOf('again'), ['GET /journal/new-post · again', 'page cache · hit', '200 · from the page cache', '200 · text/html'])
  })

  it('lets a later request for the index overtake the new post while the database reads', () => {
    const [first, overtake] = [toldOf('first'), toldOf('overtake')]
    assert.ok(overtake.start > first.start && overtake.end + FALL.told < first.end, 'it leaves later and lands first')
    const waiting = [whenAlong(first, turnOf('mysql')), whenAlong(first, turnOf('mysql') + 1e-9)]
    assert.ok(overtake.start >= waiting[0] && overtake.end <= waiting[1], 'all while the new post waits in MySQL')
    near(alongAt(first, (waiting[0] + waiting[1]) / 2), turnOf('mysql'), 'the new post waits where it turns')
    assert.ok(captionsOf('overtake').includes('object cache · hit'))
  })

  it('travels each request there and back evenly but for its wait, and knows when it is where', () => {
    REQUESTS.forEach((request) => {
      assert.equal(alongAt(request, request.start - 1e-6), null)
      near(alongAt(request, request.start), 0, 'leaves')
      assert.equal(alongAt(request, request.end), null)
      ;[0.1, 0.3, 0.7, 0.9].forEach((along) => near(alongAt(request, whenAlong(request, along)), along, 'when and where agree', 1e-9))
    })
  })

  it('stacks every dot in its column in the order they land, none on another, all inside the chart', () => {
    const taken = new Set()
    const heights = new Map()
    REQUESTS.forEach(({ column, row, end }, k) => {
      const key = `${column}:${row}`
      assert.ok(!taken.has(key), `two dots at ${key}`)
      taken.add(key)
      assert.equal(row, heights.get(column) ?? 0, 'each lands on the ones before it')
      heights.set(column, row + 1)
      if (k) assert.ok(end >= REQUESTS[k - 1].end, 'in the order they land')
      assert.ok(columnX(column) - CHART.dot >= CHART.left && columnX(column) + CHART.dot <= CHART.right)
      assert.ok(rowY(row) - CHART.dot >= CHART.top, 'under the chart’s top')
    })
  })

  it('lands every dot by the end of the traffic, dropping from the cloud and gathering speed', () => {
    REQUESTS.filter(({ told }) => !told).forEach((request) => {
      assert.ok(request.end + FALL.traffic <= STAGES.traffic[1] + 1e-9, 'lands by the end of the traffic')
      assert.equal(droppedAt(request, request.end - 1e-6), null)
      near(droppedAt(request, request.end), 0, 'starts at the cloud')
      assert.ok(droppedAt(request, request.end + FALL.traffic / 2) < 0.5, 'slow at first')
      near(droppedAt(request, request.end + FALL.traffic), 1, 'landed')
    })
  })

  it('answers most of the traffic from the page cache, some from the object cache, a few from MySQL', () => {
    const { count, answered } = FINAL
    assert.equal(count, REQUESTS.length)
    assert.ok(answered.node / count > 0.6, `page cache ${answered.node}`)
    assert.ok(answered.wordpress / count > 0.08 && answered.wordpress < answered.node)
    assert.ok(answered.mysql / count > 0.05 && answered.mysql < answered.wordpress)
    // Each pile falls under its own layer, about its middle.
    LAYERS.forEach((layer) => {
      const xs = REQUESTS.filter((request) => request.layer === layer).map(({ ms }) => xOf(ms)).sort((a, b) => a - b)
      const { x, w } = PLACES[SKILL_OF[layer]]
      const middle = xs[Math.floor(xs.length / 2)]
      assert.ok(middle > x && middle < x + w, `${layer}'s median falls under its box`)
    })
  })

  it('counts only what is back, never taking a request, a kept page or a landed dot back as the scroll goes on', () => {
    let before = statsAt(0)
    assert.equal(before.count, 0)
    assert.equal(before.p50, null)
    assert.deepEqual(before.kept, { node: 0, wordpress: 6 })
    for (let share = 0; share <= 1; share += 0.005) {
      const now = statsAt(share)
      assert.ok(now.count >= before.count)
      assert.ok(now.kept.node >= before.kept.node && now.kept.wordpress >= before.kept.wordpress)
      before = now
    }
    assert.deepEqual(FINAL.kept, { node: CACHES.node.slots, wordpress: CACHES.wordpress.slots })
  })

  it('counts at every share what a count of every request back by then would', () => {
    for (let share = 0; share <= 1; share += 0.0025) {
      const back = REQUESTS.filter(({ end }) => end <= share)
      const times = back.map(({ ms }) => ms).sort((a, b) => a - b)
      const { count, answered, p50, p95 } = statsAt(share)
      assert.equal(count, back.length)
      LAYERS.forEach((layer) => assert.equal(answered[layer], back.filter((request) => request.layer === layer).length))
      assert.equal(p50, percentile(times, 0.5))
      assert.equal(p95, percentile(times, 0.95))
    }
  })

  it('keeps the new post in each cache as it passes back out of it, not before', () => {
    const first = toldOf('first')
    const object = whenAlong(first, leavesBack('mysql', 'WordPress'))
    assert.ok(SLOT_TIMES.wordpress.includes(object), 'the object cache keeps it on its way back')
    assert.equal(statsAt(object - 1e-6).kept.wordpress, 6)
    assert.equal(statsAt(object).kept.wordpress, 7)
    const page = whenAlong(first, leavesBack('mysql', 'Node.js'))
    assert.ok(SLOT_TIMES.node.includes(page), 'the page cache keeps it too')
    assert.ok(page < toldOf('again').start, 'before it is asked for again')
  })

  it('reads percentiles by nearest rank', () => {
    assert.equal(percentile([], 0.5), null)
    assert.equal(percentile([5], 0.95), 5)
    const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    assert.equal(percentile(ten, 0.5), 5)
    assert.equal(percentile(ten, 0.95), 10)
    assert.equal(percentile(ten, 0.1), 1)
    assert.ok(FINAL.p50 < 20 && FINAL.p95 > 150, `p50 ${FINAL.p50}, p95 ${FINAL.p95}`)
  })
})
