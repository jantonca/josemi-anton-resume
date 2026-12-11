// How each Skills film renders from pencil to ink, in the way of its layer.
// The film's diagram is inked over a pencil copy of itself, its skills laid
// over their boxes as text (Diagram.astro); what every render paints with
// is in film-paint.ts. Frontend renders as a browser renders a page: the
// skills stream in as bare text and are laid out into the graph, which
// paints and hydrates (page-render.ts). Architecture & Quality checks a
// change: pushed, failed fast, fixed and taken all the way to production,
// inking only what has been checked (ci-render.ts). 3D & Visual renders
// one frame from the JSX down to the pixels, and out to a headset
// (raster-render.ts). Supporting serves: a push deploys, its first requests
// are told one at a time, a cache missed and then kept, and the traffic's
// response times pile up under the layers that answered them
// (serve-render.ts). A tag rides with each.
import { split } from '../split'
import { VIEW, type Window } from './diagram'
import {
  NOTES,
  clamp01,
  f1,
  setAll,
  svg,
  windowOf,
  type Context,
  type Node,
  type Painter,
  type Pt,
  type Timed,
} from './film-paint'
import { ci } from './ci-render'
import { page } from './page-render'
import { raster } from './raster-render'
import { serve } from './serve-render'

export type RunKind = 'page' | 'ci' | 'raster' | 'request'

/** How long each way of rendering takes, against the others: a change's story, a frame's and the stack's take longer to tell. */
export const RUN_LENGTH: Record<RunKind, number> = { page: 1, ci: 2.2, raster: 2, request: 2.2 }

export interface FilmRun {
  /** Reads the diagram's size; call after layout changes. */
  measure(): void
  /** Renders `share` of the way: 0 shows the pencil, 1 the ink. */
  set(share: number): void
  /** Takes off everything a render set, leaving the ink. */
  clear(): void
}

const PAINTERS: Record<RunKind, (context: Context) => Painter> = { page, ci, raster, request: serve }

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
  const timed: Timed[] = [...art.querySelectorAll<SVGGraphicsElement>('[data-at]')].map((el) => {
    const drawn = el.classList.contains('dg-edge') && getComputedStyle(el).strokeDasharray === 'none'
    return { el, at: windowOf(el) as Window, length: drawn ? (el as SVGGeometryElement).getTotalLength() : null }
  })

  let scale = 1
  // Sizes read once per layout, and the tag's once per text, rather than
  // every frame: a read after a write would lay the page out again.
  let room: Pt = [0, 0]
  let shown: string | null = null
  let size: Pt = [0, 0]
  const label = (text: string, [x, y]: Pt) => {
    if (text !== shown) {
      tag.textContent = text
      shown = text
      size = [tag.offsetWidth, tag.offsetHeight]
    }
    const left = Math.min(Math.max(x * scale, 0), room[0] - size[0])
    const top = Math.min(Math.max(y * scale, 0), room[1] - size[1])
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

  // Only the grid reads how far the film is inked: set on the film, it would restyle all of it every frame.
  const grid = film.querySelector<HTMLElement>('.film__grid') ?? film

  let current = -1
  const set = (share: number) => {
    const p = clamp01(share)
    if (p === current) return
    current = p
    const done = p >= 1
    const between = p > 0 && !done
    texts.forEach((text) => text.set(p / NOTES))
    grid.style.setProperty('--film-inked', p.toFixed(3))
    ink.style.visibility = p > 0 ? '' : 'hidden'
    pencil.style.visibility = done ? 'hidden' : ''
    ;[scan, tag].forEach((el) => (el.style.visibility = between ? 'visible' : 'hidden'))
    if (between) painter.paint(p)
    else {
      painter.rest(done)
      nodes.forEach(({ split: node }) => node.set(done ? 1 : 0))
    }
  }

  const measure = () => {
    room = [diagram.offsetWidth, diagram.offsetHeight]
    scale = room[0] / VIEW.width
    shown = null
    painter.measure?.()
    const at = current
    current = -1
    if (at >= 0) set(at)
  }

  const clear = () => {
    painter.rest(true)
    texts.forEach((text) => text.set(1))
    grid.style.removeProperty('--film-inked')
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
