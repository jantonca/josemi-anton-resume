// Supporting's render: the stack's first requests told one at a time, then
// everyone's (serve-run.ts), on the drawing (RequestRoute.astro). The push
// deploys and the stack comes up, its page cache empty. Each request is a
// dot out on the upper lane and back on the lower, out of sight while a box
// works on it, the box lit meanwhile; a cache it missed keeps the answer,
// filling a slot. Back at the client, its dot drops out of the cloud into
// the chart at its response time, and the counters and the percentiles'
// marks follow. The tag tells the told requests hop by hop. Every frame is
// worked out from the share alone; only the footnote is read from the
// browser, once: how long this page took to reach the reader.
import { CHART, ROUTES, boxAt, columnX, rowY, xOf, type Layer } from './serve-drawing'
import {
  FALL,
  LANDED,
  REQUESTS,
  STAGES,
  alongAt,
  droppedAt,
  statsAt,
  toldCaption,
  toldOf,
  within,
  type Request,
  type Told,
} from './serve-run'
import { f1, inkInTurn, nameOf, setAll, svg, type Context, type Painter } from './film-paint'

/** Where the tag rides: over the row of boxes, at the told request's place across. */
const OVER = 88
/** Where the traffic's tag reads: between the page cache's pile and the object cache's. */
const GAP_X = 360
/** How long a told dot's landing ripples, and how far, in the drawing's units. */
const RIPPLE = { lasts: 0.03, reach: 16 }
/** The boxes lit while a request is in them; PHP runs WordPress, REST API and all. */
const WORKS: Record<string, string[]> = { PHP: ['REST APIs', 'WordPress'] }

/**
 * How long this page took to reach the reader: from the navigation's start,
 * or a prerender's activation, to the first byte of its response, as web
 * vitals measures it. None where the browser has no such timing, or where
 * it came to under a millisecond: the page came from a cache or a prerender.
 */
function firstByte(): number | null {
  const [entry] = performance.getEntriesByType('navigation') as (PerformanceNavigationTiming & { activationStart?: number })[]
  if (!entry) return null
  const ms = entry.responseStart - (entry.activationStart ?? 0)
  return Math.round(ms) >= 1 ? ms : null
}

/** Runs `then` once the page is shown: at once, or when a prerendered page is activated, so its timing is known. */
function whenShown(then: () => void) {
  if ((document as Document & { prerendering?: boolean }).prerendering) {
    document.addEventListener('prerenderingchange', then, { once: true })
  } else then()
}

/** The most requests of the traffic on their way at once. */
function busiest(requests: Request[]): number {
  const edges = requests.flatMap(({ start, end }) => [
    [start, 1],
    [end, -1],
  ])
  edges.sort(([a, da], [b, db]) => a - b || da - db)
  let [now, most] = [0, 0]
  edges.forEach(([, d]) => {
    now += d
    most = Math.max(most, now)
  })
  return most
}

const all = <T extends Element>(root: ParentNode, selector: string) => [...root.querySelectorAll<T>(selector)]
function one<T extends Element>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector)
  if (!el) throw new Error(`Supporting's drawing has no ${selector}`)
  return el
}
const ms = (value: number | null) => (value === null ? '–' : `${Math.round(value)} ms`)

export function serve(context: Context): Painter {
  const { art, scan, nodes, label } = context
  const marks = inkInTurn(context)
  const boxes = all<SVGGElement>(art, ':scope > .dg-node')
  if (boxes.length !== nodes.length) throw new Error('Every skill needs its box')
  const boxOf = new Map(nodes.map((node, k) => [nameOf(node), boxes[k]]))
  const dots = all<SVGCircleElement>(art, '.sv-dot')
  if (dots.length !== REQUESTS.length) throw new Error('Every request needs its dot')
  const landedAt = dots.map((dot) => dot.getAttribute('cy') ?? '0')
  const slots = { node: all<SVGRectElement>(art, '[data-slot="node"]'), wordpress: all<SVGRectElement>(art, '[data-slot="wordpress"]') }
  const stats = new Map(all<SVGTextElement>(art, '[data-stat]').map((el) => [el.dataset.stat ?? '', el]))
  const finals = new Map([...stats].map(([name, el]) => [name, el.textContent ?? '']))
  const shares = new Map(all<SVGTSpanElement>(art, '[data-share]').map((el) => [el.dataset.share as Layer, el]))
  const shareFinals = new Map([...shares].map(([layer, el]) => [layer, el.textContent ?? '']))
  const markers = all<SVGGElement>(art, '[data-marker]').map((el) => ({
    el,
    name: el.dataset.marker as 'p50' | 'p95',
    x: Number(el.dataset.x),
  }))
  const you = one<SVGTextElement>(art, '[data-you]')

  // The reader's own request, timed once the page is shown. It shows from
  // its stage on, and at rest once inked; a page restored from the
  // back-forward cache keeps an old timing, so drops it.
  let timed: number | null = null
  let restored = false
  const youShown = () => timed !== null && !restored
  let footnoteAt = 0
  const footnote = (share: number) => {
    footnoteAt = share
    const on = youShown() && share >= STAGES.you[0]
    you.classList.toggle('is-timed', on)
    you.style.opacity = on && share < 1 ? within(share, STAGES.you).toFixed(3) : ''
  }
  whenShown(() => {
    timed = firstByte()
    if (timed !== null) one<SVGTSpanElement>(you, '[data-you-ms]').textContent = `${Math.round(timed)} ms to first byte`
    footnote(footnoteAt)
  })
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return
    restored = true
    footnote(footnoteAt)
  })

  // The dots on their way: one for each told request, and enough for the busiest moment of the traffic.
  const told = new Map(
    (['first', 'overtake', 'again'] as Told[]).map((name) => [name, svg('circle', { class: 'dg-scan__pulse dg-scan__pulse--packet', r: '6' })])
  )
  const flights = Array.from({ length: busiest(REQUESTS.filter((request) => !request.told)) }, () =>
    svg('circle', { class: 'sv-flight', r: '3.4' })
  )
  const ripples = new Map([...told.keys()].map((name) => [name, svg('circle', { class: 'sv-ripple' })]))
  scan.append(...flights, ...told.values(), ...ripples.values())

  const write = (el: Element | undefined, value: string) => {
    if (el && el.textContent !== value) el.textContent = value
  }
  // Attributes and visibility written only when they change, as each write restyles the drawing.
  const setIf = (el: Element, name: string, value: string) => {
    if (el.getAttribute(name) !== value) el.setAttribute(name, value)
  }
  const showIf = (el: SVGElement | HTMLElement, on: boolean) => {
    const value = on ? '' : 'hidden'
    if (el.style.visibility !== value) el.style.visibility = value
  }

  // Each dot is out of sight until its request is back, then drops out of
  // the cloud to its place. Where each was last put: null not yet, '' out of sight.
  const shown: (string | null)[] = dots.map(() => null)
  const paintDots = (share: number) => {
    REQUESTS.forEach((request, k) => {
      const dropped = droppedAt(request, share)
      const y = dropped === null ? '' : f1(CHART.from + (rowY(request.row) - CHART.from) * dropped)
      if (y === shown[k]) return
      shown[k] = y
      showIf(dots[k], Boolean(y))
      if (y) dots[k].setAttribute('cy', y)
    })
  }

  /** The dots on their way, and the boxes lit while they work on one. */
  const paintFlights = (share: number) => {
    const working = new Set<string>()
    let used = 0
    REQUESTS.forEach((request) => {
      const along = alongAt(request, share)
      if (along === null) return
      const dot = request.told ? told.get(request.told) : flights[used++]
      if (!dot) return
      const route = ROUTES[request.layer]
      const at = route.at(along * route.length)
      const box = boxAt(at)
      if (box) working.add(box)
      showIf(dot, !box)
      if (!box) setAll(dot, { cx: at[0], cy: at[1] })
    })
    flights.slice(used).forEach((dot) => showIf(dot, false))
    told.forEach((dot, name) => {
      if (alongAt(toldOf(name), share) === null) showIf(dot, false)
    })
    // Where a told dot lands, a ring spreads and fades.
    ripples.forEach((ring, name) => {
      const request = toldOf(name)
      const landed = request.end + FALL.told
      const t = share >= landed ? within(share, [landed, landed + RIPPLE.lasts]) : 0
      showIf(ring, t > 0 && t < 1)
      if (t > 0 && t < 1) {
        setAll(ring, { cx: columnX(request.column), cy: rowY(request.row), r: CHART.dot + RIPPLE.reach * t })
        ring.style.opacity = (1 - t).toFixed(3)
      }
    })
    boxOf.forEach((box, name) => {
      const busy = working.has(name) || (WORKS[name] ?? []).some((other) => working.has(other))
      box.classList.toggle('is-busy', busy)
    })
  }

  /** The counters, the piles' shares, the percentiles' marks and the caches' slots, as counted at `share`. */
  const paintCounts = (share: number) => {
    const { count, answered, p50, p95, kept } = statsAt(share)
    const percent = (part: number) => (count ? `${Math.round((100 * part) / count)}%` : '–')
    write(stats.get('count'), String(count))
    write(stats.get('cached'), percent(answered.node + answered.wordpress))
    write(stats.get('p50'), ms(p50))
    write(stats.get('p95'), ms(p95))
    shares.forEach((el, layer) => write(el, percent(answered[layer])))
    markers.forEach(({ el, name, x }) => {
      const value = name === 'p50' ? p50 : p95
      setIf(el, 'transform', value === null ? '' : `translate(${f1(xOf(value) - x)} 0)`)
    })
    ;(['node', 'wordpress'] as const).forEach((layer) =>
      slots[layer].forEach((slot, k) => showIf(slot, k < kept[layer]))
    )
  }

  /** The tag: on a told request's way, or reading out its landing; otherwise what the stack is doing. */
  const tag = (share: number) => {
    const flying = (name: Told) => {
      const request = toldOf(name)
      const along = alongAt(request, share)
      if (along === null) return false
      const route = ROUTES[request.layer]
      label(toldCaption(name, along), [route.at(along * route.length)[0] - 10, OVER])
      return true
    }
    // While a told dot falls, the tag rides over it; as it lands, its callout takes over.
    const landing = (name: Told) => {
      const request = toldOf(name)
      const dropped = droppedAt(request, share)
      if (dropped === null || share >= request.end + FALL.told) return false
      const y = CHART.from + (rowY(request.row) - CHART.from) * dropped
      label(LANDED[name], [columnX(request.column) - 100, y - 34])
      return true
    }
    if (flying('again') || flying('overtake')) return
    if ((['overtake', 'first', 'again'] as Told[]).some(landing)) return
    if (flying('first')) return
    if (share < STAGES.deploy[0]) return label('git push · main', [126, 46])
    if (share < STAGES.up[0]) return label('deploy · aws or azure', [352, 46])
    if (share < STAGES.first[0]) return label('up · page cache empty · object cache warm', [150, OVER])
    if (share >= STAGES.you[0] && youShown()) {
      return label('timed by your browser, just now', [CHART.right - 520, CHART.top - 22])
    }
    // Between the piles, where nothing falls.
    label('traffic, simulated · GET /journal/*', [GAP_X, CHART.top - 14])
  }

  return {
    paint(share) {
      marks.paint(share)
      paintFlights(share)
      paintDots(share)
      paintCounts(share)
      footnote(share)
      tag(share)
    },

    rest(done) {
      marks.rest()
      dots.forEach((dot, k) => {
        dot.style.visibility = ''
        dot.setAttribute('cy', landedAt[k])
      })
      shown.fill(null)
      ;[...flights, ...told.values(), ...ripples.values()].forEach((dot) => (dot.style.visibility = 'hidden'))
      boxOf.forEach((box) => box.classList.remove('is-busy'))
      finals.forEach((value, name) => write(stats.get(name), value))
      shareFinals.forEach((value, layer) => write(shares.get(layer), value))
      markers.forEach(({ el }) => el.removeAttribute('transform'))
      Object.values(slots).forEach((row) => row.forEach((slot) => (slot.style.visibility = '')))
      ripples.forEach((ring) => (ring.style.opacity = ''))
      footnote(done ? 1 : 0)
    },
  }
}
