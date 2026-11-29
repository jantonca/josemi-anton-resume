// How each Selected Work drawing renders from blueprint to ink. The finished
// face lies over its blueprint on grid paper (set-draft.ts) and a scanner
// uncovers one or the other, as the About and Experience scans do, but each
// scanner moves in the way of the work: for Cortex TMS it steps down the
// sheet a row at a time behind a print head, like a terminal; for the
// author's site it runs along the crease of a turning page; for Madrid it
// spreads out from Km 0 in rings; for the configurators it sweeps round
// like a turntable. Its light trails over the ink it has just rendered, and
// its tag rides with it.
import { peel, printed, type Pt } from './reveal-geometry'

export type RevealKind = 'print' | 'peel' | 'radial' | 'turn'

export interface RevealParts {
  sheet: HTMLElement
  ink: HTMLElement
  draft: HTMLElement
  /** The sheet's drawing, which may mark where a render starts. */
  plate: HTMLElement | null
}

export interface Reveal {
  /** Reads the sheet's size and where its drawing is; call after layout changes. */
  measure(): void
  /** Renders `share` of the way: 0 shows the blueprint, 1 the ink. */
  set(share: number): void
  /** Takes off everything a render set. */
  clear(): void
}

interface Context {
  ink: HTMLElement
  draft: HTMLElement
  /** The scanner and its marks, over both faces. */
  edge: SVGSVGElement
  /** The scanner's light, over the ink it has just rendered. */
  trail: HTMLElement
  plate: HTMLElement | null
  /** Unique on the page, for the edge's gradients and filters. */
  id: string
  size(): { width: number; height: number }
  /** Where the drawing says the render starts, in sheet pixels. */
  origin(): Pt
  /** Sheet pixels per unit of the drawing. */
  unit(): number
  /** Writes the tag and puts it beside the scanner at `at`. */
  label(text: string, at: Pt): void
  /** A scanner line: a glow under a bright core. */
  scanner(): { set(a: Pt, b: Pt): void }
}

interface Painter {
  paint(share: number): void
  /** Takes the render's clip off the faces. */
  rest(): void
}

/** The height of a printed row, in pixels. */
const ROW = 30
/** How far the scanners' light trails behind them, in pixels. */
const TRAIL = 110
/** How far the turntable's beam and Madrid's roads reach past the render. */
const AHEAD = 56
/** The scanner's light, as the scan bars on the other sheets have it. */
const LIGHT = 'rgb(var(--bp-accent) / 0.16)'

/** The blueprint paper's grid, as .bp-paper rules it, in pixels. */
const GRID = { minor: 16, major: 80 }

const SVG_NS = 'http://www.w3.org/2000/svg'
const f1 = (value: number) => value.toFixed(1)
const percent = (share: number) => `${Math.round(share * 100)}%`
const polygonOf = (points: Pt[]) =>
  points.length > 2 ? `polygon(${points.map(([x, y]) => `${f1(x)}px ${f1(y)}px`).join(', ')})` : 'inset(50%)'
const pointsOf = (points: Pt[]) => points.map(([x, y]) => `${f1(x)},${f1(y)}`).join(' ')
/** Lines every `step` across one major cell of the grid, on its top and left edges. */
const gridPath = (step: number) => {
  const at = Array.from({ length: GRID.major / step }, (_, k) => k * step + 0.5)
  return at.map((v) => `M0 ${v}H${GRID.major}M${v} 0V${GRID.major}`).join('')
}

function svg<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string> = {}): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, name)
  Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value))
  return el
}

function setAll(el: Element, attrs: Record<string, number | string>) {
  Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, typeof value === 'number' ? f1(value) : value))
}

/** Where `el` sits inside `within`, by layout alone, so transforms don't count. */
function offsetWithin(el: HTMLElement, within: HTMLElement): Pt {
  let [x, y] = [0, 0]
  let at: HTMLElement | null = el
  while (at && at !== within) {
    x += at.offsetLeft
    y += at.offsetTop
    at = at.offsetParent as HTMLElement | null
  }
  return [x, y]
}

/** The distance from `at` to the furthest corner of a box. */
const reachFrom = ([x, y]: Pt, width: number, height: number) =>
  Math.max(Math.hypot(x, y), Math.hypot(width - x, y), Math.hypot(x, height - y), Math.hypot(width - x, height - y))

/** A point `r` from `at`, `degrees` clockwise from straight up. */
const around = ([x, y]: Pt, degrees: number, r: number): Pt => {
  const a = (degrees * Math.PI) / 180
  return [x + Math.sin(a) * r, y - Math.cos(a) * r]
}

/** A line printer: the scanner steps down a row at a time behind a print head. */
const print = ({ ink, edge, trail, size, label, scanner }: Context): Painter => {
  const line = scanner()
  const head = svg('rect', { class: 'set-edge__head' })
  edge.append(head)
  return {
    paint(share) {
      const { width, height } = size()
      const rows = Math.max(10, Math.round(height / ROW))
      const { shape, caret } = printed(width, height, rows, share)
      const foot = caret.y + caret.height
      ink.style.clipPath = polygonOf(shape)
      line.set([0, foot], [width, foot])
      setAll(head, {
        x: caret.x + 2,
        y: caret.y + caret.height * 0.16,
        width: caret.height * 0.46,
        height: caret.height * 0.68,
      })
      trail.style.background = `linear-gradient(to bottom, transparent ${f1(foot - TRAIL)}px, ${LIGHT} ${f1(foot)}px, transparent ${f1(foot)}px)`
      label(`cortex-tms validate · ${percent(share)}`, [caret.x + caret.height, foot + 8])
    },
    rest() {
      ink.style.clipPath = ''
    },
  }
}

/** The blueprint turned over like a book's page, a scanner along its crease. */
const page = ({ draft, edge, id, size, label, scanner }: Context): Painter => {
  const defs = svg('defs')
  defs.innerHTML = `
    <linearGradient id="${id}-flap" gradientUnits="userSpaceOnUse">
      <stop offset="0" class="set-edge__flap-crease"></stop>
      <stop offset="0.1" class="set-edge__flap-near"></stop>
      <stop offset="1" class="set-edge__flap-far"></stop>
    </linearGradient>
    <linearGradient id="${id}-light" gradientUnits="userSpaceOnUse">
      <stop offset="0" class="set-edge__light-near"></stop>
      <stop offset="1" class="set-edge__light-far"></stop>
    </linearGradient>
    <filter id="${id}-soft" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="9"></feGaussianBlur>
    </filter>
    <pattern id="${id}-grid" patternUnits="userSpaceOnUse" width="${GRID.major}" height="${GRID.major}">
      <path class="set-edge__grid-minor" d="${gridPath(GRID.minor)}"></path>
      <path class="set-edge__grid-major" d="${gridPath(GRID.major)}"></path>
    </pattern>`
  const light = svg('polygon', { class: 'set-edge__light', fill: `url(#${id}-light)` })
  const shadow = svg('polygon', { class: 'set-edge__shadow', filter: `url(#${id}-soft)` })
  const flap = svg('polygon', { class: 'set-edge__flap', fill: `url(#${id}-flap)` })
  // The blueprint's grid, seen through the back of the turned page.
  const ruled = svg('polygon', { fill: `url(#${id}-grid)` })
  const [flapPaint, lightPaint, grid] = ['flap', 'light', 'grid'].map(
    (name) => defs.querySelector(`#${id}-${name}`) as Element,
  )
  edge.append(defs, light, shadow, flap, ruled)
  const crease = scanner()

  return {
    paint(share) {
      const { width, height } = size()
      const turned = peel(width, height, share)
      const [dx, dy] = turned.heading
      draft.style.zIndex = '2'
      draft.style.clipPath = polygonOf(turned.flat)

      const corner: Pt = [width, height]
      const [a, b] = turned.fold.length === 2 ? turned.fold : [corner, corner]
      const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      const line = a[0] * dx + a[1] * dy
      // The back of the page, shading from its crease to its edge.
      const depth = Math.max(1, ...turned.flap.map(([x, y]) => x * dx + y * dy - line))
      setAll(flapPaint, { x1: mx, y1: my, x2: mx + dx * depth, y2: my + dy * depth })
      flap.setAttribute('points', pointsOf(turned.flap))
      ruled.setAttribute('points', pointsOf(turned.flap))
      // The grid folds over with the page: reflected across the crease.
      const mirror = [1 - 2 * dx * dx, -2 * dx * dy, -2 * dx * dy, 1 - 2 * dy * dy, 2 * line * dx, 2 * line * dy]
      grid.setAttribute('patternTransform', `matrix(${mirror.map((v) => v.toFixed(4)).join(' ')})`)
      shadow.setAttribute('points', pointsOf(turned.flap.map(([x, y]): Pt => [x + dx * 10, y + dy * 10])))

      // The scanner runs along the crease; its light trails over the ink behind it.
      crease.set(a, b)
      const back = (p: Pt): Pt => [p[0] - dx * TRAIL, p[1] - dy * TRAIL]
      light.setAttribute('points', turned.fold.length === 2 ? pointsOf([a, b, back(b), back(a)]) : '')
      setAll(lightPaint, { x1: mx, y1: my, x2: mx - dx * TRAIL, y2: my - dy * TRAIL })

      // The page is gone once it has turned right over.
      edge.style.opacity = Math.min(1, (1 - share) / 0.12).toFixed(3)
      const top = a[1] < b[1] ? a : b
      label(`turning the page · ${percent(share)}`, [top[0] + 14, top[1] + 14])
    },
    rest() {
      draft.style.zIndex = ''
      draft.style.clipPath = ''
      edge.style.opacity = ''
    },
  }
}

/** A ring scanner spreading out from Km 0, the roads running on ahead of it. */
const radial = ({ ink, edge, trail, plate, id, size, origin, unit, label }: Context): Painter => {
  const roads = (plate?.querySelector<SVGElement>('[data-roads]')?.dataset.roads ?? '')
    .split(' ')
    .filter(Boolean)
    .map(Number)
  const rootKm = Number(plate?.querySelector<SVGElement>('[data-root-km]')?.dataset.rootKm ?? 0)
  const rays = roads.map(() => svg('line', { class: 'set-edge__ray' }))
  const echoes = [1, 2].map((k) => svg('circle', { class: `set-edge__ring set-edge__ring--${k}` }))
  const glow = svg('circle', { class: 'set-edge__glow', filter: `url(#${id}-glow)` })
  const ring = svg('circle', { class: 'set-edge__scan' })
  edge.append(...rays, ...echoes, glow, ring)
  return {
    paint(share) {
      const { width, height } = size()
      const at = origin()
      const [x, y] = at
      const r = share * (reachFrom(at, width, height) + 24)
      ink.style.clipPath = `circle(${f1(r)}px at ${f1(x)}px ${f1(y)}px)`
      ;[glow, ring].forEach((circle) => setAll(circle, { cx: x, cy: y, r }))
      echoes.forEach((echo, k) => setAll(echo, { cx: x, cy: y, r: Math.max(0, r - (k + 1) * 8) }))
      roads.forEach((degrees, k) => {
        const [x1, y1] = around(at, degrees, r)
        const [x2, y2] = around(at, degrees, r + AHEAD)
        setAll(rays[k], { x1, y1, x2, y2 })
      })
      trail.style.background = `radial-gradient(circle at ${f1(x)}px ${f1(y)}px, transparent ${f1(Math.max(0, r - TRAIL))}px, ${LIGHT} ${f1(r)}px, transparent ${f1(r)}px)`
      // The radius in the drawing's own kilometres: it measures their square root.
      const km = rootKm ? (r / unit() / rootKm) ** 2 : 0
      label(rootKm ? `km 0 · r ${km.toFixed(1)} km` : `km 0 · ${percent(share)}`, around(at, 45, r + 10))
    },
    rest() {
      ink.style.clipPath = ''
    },
  }
}

/** A beam swept a full turn round the turntable's centre, like the 360° spin. */
const turn = ({ ink, edge, trail, size, origin, label, scanner }: Context): Painter => {
  const beam = scanner()
  const arc = svg('path', { class: 'set-edge__arc' })
  const head = svg('path', { class: 'set-edge__head' })
  edge.append(arc, head)
  const mask = (value: string) => {
    ink.style.setProperty('mask-image', value)
    ink.style.setProperty('-webkit-mask-image', value)
  }
  return {
    paint(share) {
      const { width, height } = size()
      const at = origin()
      const [x, y] = at
      const degrees = share * 360
      const centre = `at ${f1(x)}px ${f1(y)}px`
      mask(`conic-gradient(from 0deg ${centre}, #000 ${f1(degrees)}deg, transparent ${f1(degrees)}deg)`)
      beam.set(at, around(at, degrees, reachFrom(at, width, height) + AHEAD))
      // The beam's light trails round behind it.
      const lag = Math.min(40, degrees)
      trail.style.background = `conic-gradient(from ${f1(degrees - lag)}deg ${centre}, transparent 0deg, ${LIGHT} ${f1(lag)}deg, transparent ${f1(lag)}deg)`
      // An arrow round the centre, showing which way it turns.
      const r = 54
      const [ax, ay] = around(at, Math.max(0, degrees - 50), r)
      const [bx, by] = around(at, degrees, r)
      arc.setAttribute('d', `M${f1(ax)} ${f1(ay)}A${r} ${r} 0 0 1 ${f1(bx)} ${f1(by)}`)
      const tip = [around(at, degrees + 8, r), around(at, degrees - 2, r - 6), around(at, degrees - 2, r + 6)]
      head.setAttribute('d', `M${tip.map(([px, py]) => `${f1(px)} ${f1(py)}`).join('L')}Z`)
      label(`spin ${Math.round(degrees)}°`, around(at, degrees + 6, 150))
    },
    rest() {
      mask('')
    },
  }
}

const PAINTERS: Record<RevealKind, (context: Context) => Painter> = { print, peel: page, radial, turn }

let made = 0

export function createReveal(kind: RevealKind, { sheet, ink, draft, plate }: RevealParts): Reveal {
  made += 1
  const id = `set-reveal-${made}`
  const trail = document.createElement('div')
  trail.className = 'set-trail'
  trail.setAttribute('aria-hidden', 'true')
  const edge = svg('svg', { class: 'set-edge', 'aria-hidden': 'true', focusable: 'false' })
  const glowDefs = svg('defs')
  glowDefs.innerHTML = `
    <filter id="${id}-glow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="4"></feGaussianBlur>
    </filter>`
  edge.append(glowDefs)
  const tag = document.createElement('span')
  tag.className = 'set-tag'
  tag.setAttribute('aria-hidden', 'true')
  sheet.append(trail, edge, tag)

  let width = 0
  let height = 0
  let origin: Pt = [0, 0]
  let unit = 1

  const label = (text: string, [x, y]: Pt) => {
    tag.textContent = text
    const left = Math.min(Math.max(x, 16), width - tag.offsetWidth - 16)
    const top = Math.min(Math.max(y, 16), height - tag.offsetHeight - 16)
    tag.style.transform = `translate(${f1(left)}px, ${f1(top)}px)`
  }
  const scanner = () => {
    const glow = svg('line', { class: 'set-edge__glow', filter: `url(#${id}-glow)` })
    const core = svg('line', { class: 'set-edge__scan' })
    edge.append(glow, core)
    return {
      set([x1, y1]: Pt, [x2, y2]: Pt) {
        ;[glow, core].forEach((line) => setAll(line, { x1, y1, x2, y2 }))
      },
    }
  }

  const painter = PAINTERS[kind]({
    ink,
    draft,
    edge,
    trail,
    plate,
    id,
    size: () => ({ width, height }),
    origin: () => origin,
    unit: () => unit,
    label,
    scanner,
  })

  let current = -1
  const set = (share: number) => {
    const p = Math.min(1, Math.max(0, share))
    if (p === current) return
    current = p
    const done = p >= 1
    const between = p > 0 && !done
    ink.style.visibility = p > 0 ? '' : 'hidden'
    draft.style.visibility = done ? 'hidden' : ''
    ;[edge, trail, tag].forEach((el) => (el.style.visibility = between ? 'visible' : 'hidden'))
    if (between) painter.paint(p)
    else painter.rest()
  }

  const measure = () => {
    width = ink.offsetWidth
    height = ink.offsetHeight
    edge.setAttribute('viewBox', `0 0 ${width} ${height}`)
    const marked = plate?.querySelector<SVGElement>('[data-origin]')
    if (plate && marked) {
      const [px, py] = offsetWithin(plate, sheet)
      unit = plate.offsetWidth / 640
      const [x, y] = (marked.dataset.origin ?? '0 0').split(' ').map(Number)
      origin = [px + x * unit, py + y * unit]
    } else origin = [width / 2, height / 2]
    // Repaint at the new size.
    const at = current
    current = -1
    if (at >= 0) set(at)
  }

  const clear = () => {
    painter.rest()
    ink.style.visibility = ''
    draft.style.visibility = ''
    ;[edge, trail, tag].forEach((el) => (el.style.visibility = 'hidden'))
    current = -1
  }

  return { measure, set, clear }
}
