// When things happen in Supporting's render (serve-render.ts), as shares of
// the film's render from 0 to 1. A push deploys the stack; its Node.js
// instances come up with their page cache empty, while WordPress's object
// cache, shared, stays warm. Three requests are told one at a time. A new
// post is in no cache yet: Node.js misses, WordPress misses, and MySQL
// reads it, each cache keeping the answer on its way back. While that one
// is still out, a request for the journal's index leaves later, is answered
// from the object cache, and lands first. Then the new post again, kept by
// Node.js now: a hit. Then the traffic, simulated, a dot a request, each
// landing in the chart at its response time; the page cache fills as it
// goes and answers ever more of it. Worked out here, free of the page, so
// every share can be reached directly.
import type { Window } from './diagram.ts'
import { BOXES, CACHES, PLACES, RANGE, ROUTES, boxAt, columnOf, leavesBack, turnOf, type Layer } from './serve-drawing.ts'

export const STAGES = {
  /** The commits, then the push that deploys them. */
  commits: [0.02, 0.09],
  deploy: [0.08, 0.12],
  /** The cloud and the stack in it come up. */
  up: [0.11, 0.2],
  /** The three told requests: the new post, the index that overtakes it while the database reads, the new post again. */
  first: [0.21, 0.47],
  overtake: [0.3, 0.34],
  again: [0.5, 0.54],
  /** Everyone else's. */
  traffic: [0.57, 0.9],
  /** The reader's own request for this page, as their browser timed it, footnoted. */
  you: [0.91, 0.96],
} as const satisfies Record<string, Window>

/** When each skill's box renders: Git as it is committed to, the rest as the deploy brings them up. */
export const NODE_AT: Record<string, Window> = {
  Git: [0.02, 0.08],
  AWS: [0.11, 0.15],
  Azure: [0.12, 0.16],
  'Node.js': [0.13, 0.17],
  'REST APIs': [0.14, 0.18],
  WordPress: [0.15, 0.19],
  PHP: [0.16, 0.19],
  MySQL: [0.16, 0.2],
}

/** How long a finished request's dot takes to drop into the chart: a told one slowly enough to follow. */
export const FALL = { traffic: 0.014, told: 0.03 }

export type Told = 'first' | 'overtake' | 'again'

/**
 * The told requests: what each asks for, what answers it, how long it
 * takes, and the share of its time it waits where it turns: the new post
 * waits on the database's read.
 */
export const TOLD: Record<Told, { path: string; layer: Layer; ms: number; waits: number }> = {
  first: { path: '/journal/new-post', layer: 'mysql', ms: 340, waits: 0.4 },
  overtake: { path: '/journal', layer: 'wordpress', ms: 74, waits: 0 },
  again: { path: '/journal/new-post', layer: 'node', ms: 8, waits: 0 },
}

export interface Request {
  layer: Layer
  /** Its response time, from the client and back, in milliseconds. */
  ms: number
  /** When it leaves the client and when it is back, as shares of the render. */
  start: number
  end: number
  /** Its dot's place in the chart: the column its time falls in, and how far up it. */
  column: number
  row: number
  told?: Told
  /** The share of its time it waits where it turns, out of sight. */
  waits: number
}

/** How many requests the traffic brings, and the seed they are drawn from, so every load draws the same. */
const TRAFFIC = 300
const SEED = 0x5eed

/** Each layer's response times in milliseconds: the median, and the spread as the deviation of their log. */
const LATENCY: Record<Layer, { median: number; spread: number }> = {
  node: { median: 10, spread: 0.24 },
  wordpress: { median: 75, spread: 0.2 },
  mysql: { median: 260, spread: 0.2 },
}

/**
 * How likely a request is to find its page in Node.js's cache, as the
 * traffic starts and as it ends, the cache filling between; and, missing
 * it, to find its data in WordPress's.
 */
const PAGE_HIT = { from: 0.35, to: 0.88 }
const OBJECT_HIT = 0.6

/** A traffic dot's trip to MySQL and back takes this share of the render; nearer trips, as much less as they are shorter. */
const TRIP = 0.055
const PACE = TRIP / ROUTES.mysql.length

/** The object cache's slots kept from before the deploy. */
const WARM_SLOTS = 6

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
export const within = (share: number, [a, b]: Window) => clamp01((share - a) / (b - a || 1))

/** A seeded generator of numbers from 0 to 1 (mulberry32). */
function random(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** How long a traffic request answered by `layer` takes to travel there and back, as a share of the render. */
export const tripOf = (layer: Layer) => ROUTES[layer].length * PACE

/** The golden ratio's fractional part: stepping by it spreads points evenly over 0 to 1, however many there are. */
const GOLDEN = (Math.sqrt(5) - 1) / 2

/**
 * The traffic: requests coming ever faster, each answered by a layer, with
 * its response time. Times are drawn evenly over each layer's spread rather
 * than at random, so its pile grows as a bell, not as a sample's noise.
 */
function traffic(): Omit<Request, 'column' | 'row'>[] {
  const next = random(SEED)
  const drawn: Record<Layer, number> = { node: 0, wordpress: 0, mysql: 0 }
  // The `n`th of a layer's times, as deviations of a logistic spread, which tails like response times do.
  const deviate = (layer: Layer) => {
    const u = (0.5 + drawn[layer]++ * GOLDEN) % 1
    return (Math.sqrt(3) / Math.PI) * Math.log(u / (1 - u))
  }
  const [from, to] = STAGES.traffic
  const last = to - TRIP - FALL.traffic
  return Array.from({ length: TRAFFIC }, (_, k) => {
    // The rate rises steadily, so arrivals crowd towards the end.
    const due = Math.sqrt((k + 0.5) / TRAFFIC)
    const start = Math.min(last, Math.max(from, from + (last - from) * due + (next() - 0.5) * 0.002))
    const hit = PAGE_HIT.from + (PAGE_HIT.to - PAGE_HIT.from) * due
    const layer: Layer = next() < hit ? 'node' : next() < OBJECT_HIT ? 'wordpress' : 'mysql'
    const { median, spread } = LATENCY[layer]
    const ms = Math.min(RANGE[1], Math.max(RANGE[0], median * Math.exp(spread * deviate(layer))))
    return { layer, ms, start, end: start + tripOf(layer), waits: 0 }
  })
}

/** Every request in the order they finish, each dot stacked on those that landed in its column before it. */
function stack(requests: Omit<Request, 'column' | 'row'>[]): Request[] {
  const heights = new Map<number, number>()
  return [...requests]
    .sort((a, b) => a.end - b.end)
    .map((request) => {
      const column = columnOf(request.ms)
      const row = heights.get(column) ?? 0
      heights.set(column, row + 1)
      return { ...request, column, row }
    })
}

const told = (Object.keys(TOLD) as Told[]).map((name) => {
  const [start, end] = STAGES[name]
  const { layer, ms, waits } = TOLD[name]
  return { layer, ms, start, end, told: name, waits }
})

export const REQUESTS: Request[] = stack([...told, ...traffic()])

/** The told request named `name`. */
export const toldOf = (name: Told) => REQUESTS.find(({ told }) => told === name) as Request

/**
 * How far along its way a request is at `share`, 0 to 1, or null when it is
 * not on it: travelling evenly, but for its wait where it turns.
 */
export function alongAt({ start, end, layer, waits }: Request, share: number): number | null {
  if (share < start || share >= end) return null
  const time = (share - start) / (end - start)
  const turn = turnOf(layer)
  const travel = 1 - waits
  if (time < turn * travel) return time / travel
  if (time < turn * travel + waits) return turn
  return (time - waits) / travel
}

/** When a request is `along` its way, as a share of the render: the first moment, where it waits. */
export function whenAlong({ start, end, layer, waits }: Request, along: number): number {
  const travel = 1 - waits
  const time = along <= turnOf(layer) ? along * travel : along * travel + waits
  return start + (end - start) * time
}

/** How far a finished request's dot has dropped into the chart: 0 as it leaves the cloud, 1 landed; null before. */
export function droppedAt({ end, told }: Request, share: number): number | null {
  if (share < end) return null
  const t = clamp01((share - end) / (told ? FALL.told : FALL.traffic))
  // It falls, gathering speed.
  return t * t
}

/** The time below which `share` of the times `sorted` (in order) fall, by nearest rank. */
export function percentile(sorted: number[], share: number): number | null {
  if (!sorted.length) return null
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(share * sorted.length) - 1))]
}

/** How many of `sorted` (in order) are at or below `value`. */
function countUpTo(sorted: number[], value: number): number {
  let [low, high] = [0, sorted.length]
  while (low < high) {
    const middle = (low + high) >> 1
    if (sorted[middle] <= value) low = middle + 1
    else high = middle
  }
  return low
}

// ---------- The caches ----------

/** When a request passes back out of `skill`'s box with its answer, as a share of the render. */
const backOut = (request: Request, skill: string) => whenAlong(request, leavesBack(request.layer, skill))

/**
 * When each slot of a cache fills: the slots already kept at once, then
 * one for each of the first misses, then the rest spread over the misses
 * still to come, so the cache fills in step with them.
 */
function slotTimes(keeps: number[], slots: number, kept: number, singly: number): number[] {
  const times = Array<number>(kept).fill(-Infinity)
  const first = keeps.slice(0, Math.min(singly, slots - kept))
  times.push(...first)
  const rest = keeps.slice(first.length)
  const left = slots - times.length
  for (let k = 0; k < left && rest.length; k += 1) {
    times.push(rest[Math.round(((k + 1) * (rest.length - 1)) / left)])
  }
  return times
}

const sortedBy = (times: number[]) => [...times].sort((a, b) => a - b)

/** When each cache's slots fill: a miss on its way back keeps its answer. */
export const SLOT_TIMES: Record<'node' | 'wordpress', number[]> = {
  node: slotTimes(
    sortedBy(REQUESTS.filter(({ layer }) => layer !== 'node').map((request) => backOut(request, 'Node.js'))),
    CACHES.node.slots,
    0,
    2
  ),
  wordpress: slotTimes(
    sortedBy(REQUESTS.filter(({ layer }) => layer === 'mysql').map((request) => backOut(request, 'WordPress'))),
    CACHES.wordpress.slots,
    WARM_SLOTS,
    1
  ),
}

// ---------- What the counters read ----------

export interface ServeStats {
  /** Requests back at the client. */
  count: number
  /** How many each layer answered. */
  answered: Record<Layer, number>
  p50: number | null
  p95: number | null
  /** The slots each cache has filled. */
  kept: Record<'node' | 'wordpress', number>
}

/**
 * What the first `n` requests back read, for every `n`: as they come back
 * in order, worked out once rather than every frame.
 */
const BACK: Omit<ServeStats, 'kept'>[] = (() => {
  const answered: Record<Layer, number> = { node: 0, wordpress: 0, mysql: 0 }
  const sorted: number[] = []
  const back: Omit<ServeStats, 'kept'>[] = [{ count: 0, answered: { ...answered }, p50: null, p95: null }]
  REQUESTS.forEach(({ layer, ms }) => {
    answered[layer] += 1
    sorted.splice(countUpTo(sorted, ms), 0, ms)
    back.push({ count: sorted.length, answered: { ...answered }, p50: percentile(sorted, 0.5), p95: percentile(sorted, 0.95) })
  })
  return back
})()
const ENDS = REQUESTS.map(({ end }) => end)

/** What the chart and its counters read at `share`: every request back by then, counted. */
export function statsAt(share: number): ServeStats {
  const kept = { node: countUpTo(SLOT_TIMES.node, share), wordpress: countUpTo(SLOT_TIMES.wordpress, share) }
  return { ...BACK[countUpTo(ENDS, share)], kept }
}

/** The finished chart's numbers, as the drawing shows them at rest. */
export const FINAL = statsAt(1)

// ---------- What the tag reads ----------

/** What the tag reads about the told request `name`, `along` of its way: what is asked, missed, kept and sent back. */
export function toldCaption(name: Told, along: number): string {
  const { path, layer } = TOLD[name]
  const route = ROUTES[layer]
  const at = route.at(along * route.length)
  const box = boxAt(at)
  // Out to the turn, and waiting there on the answer.
  if (along <= turnOf(layer)) {
    if (box === 'Node.js') return name === 'again' ? 'page cache · hit' : 'page cache · miss'
    if (box === 'REST APIs' || box === 'WordPress') return name === 'overtake' ? 'object cache · hit' : 'object cache · miss'
    if (box === 'MySQL' || at[0] > PLACES.WordPress.x) return 'post lookup · SELECT … FROM wp_posts'
    if (at[0] > BOXES[0].to) return name === 'first' ? 'GET /wp-json/wp/v2/posts?slug=new-post' : 'GET /wp-json/wp/v2/posts'
    return name === 'again' ? `GET ${path} · again` : `GET ${path}`
  }
  if (box === 'MySQL' || at[0] > PLACES.WordPress.x + PLACES.WordPress.w) return 'post lookup · 1 row'
  if (box === 'REST APIs' || box === 'WordPress') return name === 'first' ? '200 · json · kept in the object cache' : '200 · json'
  if (box === 'Node.js') return name === 'again' ? '200 · from the page cache' : 'html rendered · kept in the page cache'
  if (at[0] > BOXES[0].to) return '200 · application/json'
  return '200 · text/html'
}

/** What the tag reads as a told request lands. */
export const LANDED: Record<Told, string> = {
  first: 'new post · 340 ms · read from mysql',
  overtake: '/journal · 74 ms · back before the new post',
  again: 'new post again · 8 ms · from the page cache',
}
