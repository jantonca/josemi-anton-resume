// How each Skills film renders from pencil to ink, in the way of its layer.
// The film's diagram is inked over a pencil copy of itself, its skills laid
// over their boxes as text (Diagram.astro). Frontend builds: the graph
// compiles a tier at a time from the foot, pulses carrying the build up its
// edges. Architecture & Quality runs CI: a cursor works along the pipeline,
// inking what it has passed and ticking each gate. 3D & Visual rasterises:
// a scanline runs down the viewport, shading every face it crosses.
// Supporting serves a request: a push deploys, the cloud comes up, and a
// packet runs out to the database and back. A tag rides with each.
import { split, type Axis, type Split } from '../split'
import { VIEW, type Box, type Window } from './diagram'

export type RunKind = 'build' | 'ci' | 'raster' | 'request'

export interface FilmRun {
  /** Reads the diagram's size; call after layout changes. */
  measure(): void
  /** Renders `share` of the way: 0 shows the pencil, 1 the ink. */
  set(share: number): void
  /** Takes off everything a render set, leaving the ink. */
  clear(): void
}

type Pt = [number, number]

interface Node {
  split: Split
  box: Box
  at: Window | null
}

interface Timed {
  el: SVGGraphicsElement
  at: Window
  /** For a line drawn as it renders, its length; others fade in. */
  length: number | null
}

interface Context {
  /** Unique on the page, for the marks' gradients and filters. */
  id: string
  ink: SVGSVGElement
  pencil: SVGSVGElement
  art: SVGGElement
  nodes: Node[]
  timed: Timed[]
  /** Marks over the diagram, in its units. */
  scan: SVGSVGElement
  /** Pixels per unit of the diagram, as it is laid out. */
  scale(): number
  /** Writes the tag and puts it beside `at`, in the diagram's units. */
  label(text: string, at: Pt): void
  /** A scanner line: a glow under a bright core. */
  scanner(): { set(a: Pt, b: Pt): void }
}

interface Painter {
  paint(share: number): void
  rest(): void
}

/** How far a sweep starts before the diagram and ends past it, in its units. */
const OVERRUN = 16
/** How far the sweeps' light trails behind them, in the diagram's units. */
const TRAIL = 70
/** The share of the render the film's notes take to render, before the diagram gets going. */
const NOTES = 0.14

const SVG_NS = 'http://www.w3.org/2000/svg'
const f1 = (value: number) => value.toFixed(1)
const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
const within = (share: number, [a, b]: Window) => clamp01((share - a) / (b - a || 1))
const windowOf = (el: Element): Window | null => {
  const value = el.getAttribute('data-at')
  if (!value) return null
  const [a, b] = value.split(' ').map(Number)
  return [a, b]
}

function svg<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string> = {}): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, name)
  Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value))
  return el
}

function setAll(el: Element, attrs: Record<string, number | string>) {
  Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, typeof value === 'number' ? f1(value) : value))
}

/** Shows the ink before `edge` (a share across or down) and the pencil after it. */
function cut(ink: SVGSVGElement, pencil: SVGSVGElement, edge: number, axis: Axis) {
  const at = (clamp01(edge) * 100).toFixed(3)
  const rest = (100 - clamp01(edge) * 100).toFixed(3)
  ink.style.clipPath = axis === 'x' ? `inset(0 ${rest}% 0 0)` : `inset(0 0 ${rest}% 0)`
  pencil.style.clipPath = axis === 'x' ? `inset(0 0 0 ${at}%)` : `inset(${at}% 0 0 0)`
}

/** A cursor swept across (x) or down (y) the diagram, inking what it has passed. */
function sweep(axis: Axis, describe: (at: number) => string) {
  return ({ id, ink, pencil, nodes, scan, label, scanner }: Context): Painter => {
    const span = axis === 'x' ? VIEW.width : VIEW.height
    // The light fades back from the cursor over what it has passed.
    const fade = svg('linearGradient', axis === 'x' ? { id: `${id}-light`, x1: '1', x2: '0', y1: '0', y2: '0' } : { id: `${id}-light`, x1: '0', x2: '0', y1: '1', y2: '0' })
    fade.innerHTML = '<stop offset="0" class="dg-scan__light-near"></stop><stop offset="1" class="dg-scan__light-far"></stop>'
    const light = svg('rect', { fill: `url(#${id}-light)` })
    scan.append(fade, light)
    const line = scanner()
    return {
      paint(share) {
        const at = -OVERRUN + share * (span + 2 * OVERRUN)
        cut(ink, pencil, at / span, axis)
        nodes.forEach(({ split: node, box }) => {
          const [start, size] = axis === 'x' ? [box.x, box.w] : [box.y, box.h]
          node.set((at - start) / size, axis)
        })
        if (axis === 'x') {
          line.set([at, 0], [at, VIEW.height])
          setAll(light, { x: at - TRAIL, y: 0, width: TRAIL, height: VIEW.height })
          label(describe(at), [at + 10, 10])
        } else {
          line.set([0, at], [VIEW.width, at])
          setAll(light, { x: 0, y: at - TRAIL, width: VIEW.width, height: TRAIL })
          label(describe(at), [VIEW.width - 10, at + 10])
        }
      },
      rest() {
        ink.style.clipPath = ''
        pencil.style.clipPath = ''
      },
    }
  }
}

/** A CI run: the cursor works along the pipeline, the tag naming the stage it is on. */
const ci = (context: Context): Painter => {
  const gates = [...context.art.querySelectorAll<SVGElement>('[data-gate]')].map((gate) => ({
    stage: gate.dataset.gate ?? '',
    x: Number(gate.dataset.x ?? 0),
  }))
  return sweep('x', (at) => {
    const passed = gates.filter(({ x }) => x < at).length
    const stage = gates[passed]?.stage ?? 'deploy'
    return `ci #418 · ${stage} · ${passed}/${gates.length} passed`
  })(context)
}

/** A rasteriser: a scanline down the viewport, counting the faces it has shaded. */
const raster = (context: Context): Painter => {
  const faces = [...context.art.querySelectorAll<SVGElement>('[data-cy]')].map((face) => Number(face.dataset.cy))
  return sweep('y', (at) => `raster · ${faces.filter((y) => y < at).length}/${faces.length} tris`)(context)
}

/**
 * Inks each timed mark, and each node, within its own window of the render;
 * the rest of the drawing inks with the film's notes.
 */
function inkInTurn({ ink, nodes, timed, scale }: Context) {
  return {
    paint(share: number) {
      ink.style.opacity = clamp01(share / NOTES).toFixed(3)
      timed.forEach(({ el, at, length }) => {
        const done = within(share, at)
        if (length === null) {
          el.style.opacity = done.toFixed(3)
          return
        }
        // The pens don't scale their strokes, so dashes are measured in pixels.
        const drawn = length * scale()
        el.style.strokeDasharray = `${f1(drawn)} ${f1(drawn)}`
        el.style.strokeDashoffset = f1(drawn * (1 - done))
      })
      nodes.forEach(({ split: node, at }) => node.set(at ? within(share, at) : 1))
    },
    rest() {
      ink.style.opacity = ''
      timed.forEach(({ el }) => {
        el.style.opacity = ''
        el.style.strokeDasharray = ''
        el.style.strokeDashoffset = ''
      })
    },
  }
}

/** A build: tiers compile from the foot, pulses running up the edges that carry it. */
const build = (context: Context): Painter => {
  const marks = inkInTurn(context)
  const edges = context.timed.filter(({ length }) => length !== null)
  const pulses = edges.map(() => svg('circle', { class: 'dg-scan__pulse', r: '5' }))
  context.scan.append(...pulses)
  return {
    paint(share) {
      marks.paint(share)
      edges.forEach(({ el, at, length }, k) => {
        const done = within(share, at)
        const live = done > 0 && done < 1
        pulses[k].style.visibility = live ? '' : 'hidden'
        if (!live || length === null) return
        const { x, y } = (el as SVGGeometryElement).getPointAtLength(length * done)
        setAll(pulses[k], { cx: x, cy: y })
      })
      const built = context.nodes.filter(({ at }) => at && share >= at[1]).length
      const latest = context.nodes.reduce<Node | null>(
        (last, node) => (node.at && share >= node.at[0] && (!last?.at || node.at[0] >= last.at[0]) ? node : last),
        null
      )
      const box = latest?.box ?? { x: 0, y: VIEW.height, w: 0, h: 0 }
      context.label(`pnpm build · ${built}/${context.nodes.length}`, [box.x + box.w + 8, box.y - 22])
    },
    rest: marks.rest,
  }
}

/** A request: deployed from Git, served from the cloud, a packet out to the database and back. */
const request = (context: Context): Painter => {
  const marks = inkInTurn(context)
  const route = context.art.querySelector<SVGGeometryElement>('[data-route]')
  const trip = route ? windowOf(route) : null
  const length = route?.getTotalLength() ?? 0
  const packet = svg('circle', { class: 'dg-scan__pulse dg-scan__pulse--packet', r: '7' })
  context.scan.append(packet)
  return {
    paint(share) {
      marks.paint(share)
      if (!route || !trip) return
      const done = within(share, trip)
      const live = done > 0 && done < 1
      packet.style.visibility = live ? '' : 'hidden'
      const { x, y } = route.getPointAtLength(length * done)
      setAll(packet, { cx: x, cy: y })
      if (share < 0.2) context.label('git push · deploy', [490, 410])
      else if (share < trip[0]) context.label('provision · aws · azure', [410, 132])
      else if (done < 0.5) context.label('GET /wp-json/wp/v2/posts', [x + 12, y - 34])
      else context.label('200 OK · 48 ms', [x + 12, y + 18])
    },
    rest: marks.rest,
  }
}

const PAINTERS: Record<RunKind, (context: Context) => Painter> = { build, ci, raster, request }

let made = 0

/** The render for `film`, its diagram drawn in `kind`'s way. */
export function createFilmRun(kind: RunKind, film: HTMLElement): FilmRun {
  const diagram = film.querySelector<HTMLElement>('[data-diagram]')
  const ink = diagram?.querySelector<SVGSVGElement>('.diagram__ink')
  const art = ink?.querySelector<SVGGElement>('[data-art]')
  if (!diagram || !ink || !art) throw new Error(`Film ${film.id} has no diagram`)
  made += 1
  const id = `film-run-${made}`

  // The pencil: a still copy of the drawing, so the ink's motion costs it nothing.
  const pencil = svg('svg', {
    class: 'plate__layer plate__pencil diagram__pencil',
    viewBox: `0 0 ${VIEW.width} ${VIEW.height}`,
    'aria-hidden': 'true',
    focusable: 'false',
  })
  const copy = art.cloneNode(true) as SVGGElement
  copy.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'))
  pencil.append(copy)
  ink.before(pencil)

  const scan = svg('svg', {
    class: 'diagram__scan',
    viewBox: `0 0 ${VIEW.width} ${VIEW.height}`,
    'aria-hidden': 'true',
    focusable: 'false',
  })
  const defs = svg('defs')
  defs.innerHTML = `
    <filter id="${id}-glow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="4"></feGaussianBlur>
    </filter>`
  scan.append(defs)
  const tag = document.createElement('span')
  tag.className = 'diagram__tag'
  tag.setAttribute('aria-hidden', 'true')
  diagram.append(scan, tag)

  const texts = [...film.querySelectorAll<HTMLElement>('[data-film-text]')].map((block) => split(block))
  const nodes: Node[] = [...diagram.querySelectorAll<HTMLElement>('[data-node]')].map((el) => {
    const [x, y, w, h] = (el.dataset.box ?? '0 0 0 0').split(' ').map(Number)
    return { split: split(el), box: { x, y, w, h }, at: windowOf(el) }
  })
  const timed: Timed[] = [...art.querySelectorAll<SVGGraphicsElement>('[data-at]:not([data-route])')].map((el) => {
    const drawn = el.classList.contains('dg-edge') && getComputedStyle(el).strokeDasharray === 'none'
    return { el, at: windowOf(el) as Window, length: drawn ? (el as SVGGeometryElement).getTotalLength() : null }
  })

  let scale = 1
  const label = (text: string, [x, y]: Pt) => {
    tag.textContent = text
    const width = diagram.offsetWidth
    const height = diagram.offsetHeight
    const left = Math.min(Math.max(x * scale, 0), width - tag.offsetWidth)
    const top = Math.min(Math.max(y * scale, 0), height - tag.offsetHeight)
    tag.style.transform = `translate(${f1(left)}px, ${f1(top)}px)`
  }
  const scanner = () => {
    const glow = svg('line', { class: 'dg-scan__glow', filter: `url(#${id}-glow)` })
    const core = svg('line', { class: 'dg-scan__core' })
    scan.append(glow, core)
    return {
      set([x1, y1]: Pt, [x2, y2]: Pt) {
        ;[glow, core].forEach((line) => setAll(line, { x1, y1, x2, y2 }))
      },
    }
  }

  const painter = PAINTERS[kind]({ id, ink, pencil, art, nodes, timed, scan, scale: () => scale, label, scanner })

  let current = -1
  const set = (share: number) => {
    const p = clamp01(share)
    if (p === current) return
    current = p
    const done = p >= 1
    const between = p > 0 && !done
    texts.forEach((text) => text.set(p / NOTES))
    film.style.setProperty('--film-inked', p.toFixed(3))
    ink.style.visibility = p > 0 ? '' : 'hidden'
    pencil.style.visibility = done ? 'hidden' : ''
    ;[scan, tag].forEach((el) => (el.style.visibility = between ? 'visible' : 'hidden'))
    if (between) painter.paint(p)
    else {
      painter.rest()
      nodes.forEach(({ split: node }) => node.set(done ? 1 : 0))
    }
  }

  const measure = () => {
    scale = diagram.offsetWidth / VIEW.width
    const at = current
    current = -1
    if (at >= 0) set(at)
  }

  const clear = () => {
    painter.rest()
    texts.forEach((text) => text.set(1))
    film.style.removeProperty('--film-inked')
    nodes.forEach(({ split: node }) => node.set(1))
    ink.style.visibility = ''
    pencil.style.visibility = 'hidden'
    ;[scan, tag].forEach((el) => (el.style.visibility = 'hidden'))
    current = -1
  }

  measure()
  set(0)
  return { measure, set, clear }
}
