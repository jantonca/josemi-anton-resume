// Measures the drawing sheet and draws its annotations: the name's outlines
// and type guides, each letter's width, element specs read from the live
// computed styles, and the avatar's compass construction. Every number shown
// is measured, so it changes with the viewport.
import { POSTER_QUERY } from './motion-queries'
import { placeGlyphs, type PlacedGlyph } from './name-plot'

const SVG_NS = 'http://www.w3.org/2000/svg'

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

export interface Compass {
  circle: SVGGeometryElement
  arm: SVGLineElement
  cx: number
  cy: number
  r: number
  /** Where the compass starts and ends, in radians, clockwise from 3 o'clock. */
  start: number
}

export interface OverlayMarks {
  glyphs: PlacedGlyph[]
  /** Ticks and width labels under each glyph, in the same order as glyphs. */
  glyphMarks: SVGElement[][]
  /** Full-width type guides, drawn from the left edge. */
  guides: SVGLineElement[]
  /** Outlines drawn along their length with a dash offset. */
  strokes: SVGGeometryElement[]
  /** Centre lines, grown from the middle. */
  centres: SVGLineElement[]
  compass: Compass | null
  /** Typed in one character at a time. */
  labels: SVGTextElement[]
}

type Measure = (el: Element) => Box

export function drawOverlay(
  stage: HTMLElement,
  drawing: HTMLElement,
  svg: SVGSVGElement,
  frame: Box
): OverlayMarks {
  const origin = stage.getBoundingClientRect()
  const rel: Measure = (el) => {
    const r = el.getBoundingClientRect()
    return { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height }
  }
  const part = (name: string) => {
    const el = drawing.querySelector<HTMLElement>(`[data-bp-part="${name}"]`)
    if (!el) throw new Error(`Blueprint hero: missing ${name}`)
    return el
  }

  svg.setAttribute('viewBox', `0 0 ${origin.width} ${origin.height}`)
  svg.replaceChildren()

  const poster = window.matchMedia(POSTER_QUERY).matches
  const marks: OverlayMarks = {
    glyphs: [],
    glyphMarks: [],
    guides: [],
    strokes: [],
    centres: [],
    compass: null,
    labels: [],
  }

  const name = part('name')
  // Guides go first so the outlines are drawn over them.
  annotateType(svg, name, frame, rel, marks, poster)
  marks.glyphs = placeGlyphs(name, svg, origin)
  annotateGlyphs(svg, marks, poster)
  annotateNameSpec(svg, name, marks)
  if (poster) annotateSpecBelow(svg, 'h2', part('tagline'), rel, marks)
  annotateBlock(svg, 'p', part('desc'), rel, marks)
  annotateAvatar(svg, part('avatar'), frame, rel, marks)

  return marks
}

/** Cap height, x-height and baseline across the sheet for each line of the name. */
function annotateType(
  svg: SVGSVGElement,
  name: HTMLElement,
  frame: Box,
  rel: Measure,
  marks: OverlayMarks,
  poster: boolean
) {
  const style = getComputedStyle(name)
  const cap = inkHeight(style, 'H', 0.706)
  const xHeight = inkHeight(style, 'x', 0.471)
  const left = frame.x
  const right = frame.x + frame.w
  const nameLeft = rel(name).x
  const baselines = [...new Set(
    [...name.querySelectorAll('.bp-probe')].map((probe) => Math.round(rel(probe).y))
  )]

  baselines.forEach((baseline) => {
    const lines: [number, string, string][] = [
      [baseline - cap, 'bp-mark bp-mark--faint bp-mark--dashed', 'cap'],
      [baseline - xHeight, 'bp-mark bp-mark--faint bp-mark--dashed', 'x'],
      [baseline, 'bp-mark', 'base'],
    ]
    lines.forEach(([y, className, tag]) => {
      marks.guides.push(line2(svg, left, y, right, y, className))
      // Tags sit in the gutter when it is wide enough to hold them.
      if (poster && nameLeft - left > 40) {
        marks.labels.push(label(svg, nameLeft - 8, y - 4, tag, 'small', 'end'))
      }
    })
  })
}

/** A tick at each letter's origin and its measured advance width underneath. */
function annotateGlyphs(svg: SVGSVGElement, marks: OverlayMarks, poster: boolean) {
  marks.glyphMarks = marks.glyphs.map((glyph, index) => {
    const { x, width, baseline } = glyph
    const items: SVGElement[] = [line2(svg, x, baseline + 5, x, baseline + 13, 'bp-mark')]
    const next = marks.glyphs[index + 1]
    if (!next || next.baseline !== baseline || next.x - (x + width) > 1) {
      items.push(line2(svg, x + width, baseline + 5, x + width, baseline + 13, 'bp-mark'))
    }
    // On two lines the second line's caps sit where these numbers would go.
    if (poster) {
      items.push(label(svg, x + width / 2, baseline + 24, String(Math.round(width)), 'small', 'middle'))
    }
    return items
  })
}

function annotateNameSpec(svg: SVGSVGElement, name: HTMLElement, marks: OverlayMarks) {
  const last = marks.glyphs.at(-1)
  const first = marks.glyphs[0]
  if (!first || !last) return

  const style = getComputedStyle(name)
  const size = Math.round(parseFloat(style.fontSize))
  const leading = Math.round(parseFloat(style.lineHeight))
  const tracking = parseFloat(style.letterSpacing) / parseFloat(style.fontSize)
  // On two lines the sheet is narrow, so the label drops the tracking.
  const twoLines = first.baseline !== last.baseline
  const spec = `h1 · ${family(style)} ${style.fontWeight} · ${size}/${leading}`
  marks.labels.push(
    label(
      svg,
      first.x,
      last.baseline + (twoLines ? 26 : 44),
      twoLines ? spec : `${spec} · tracking ${tracking.toFixed(3)}em`,
      'strong'
    )
  )
}

/** A spec line under a single-line element. */
function annotateSpecBelow(svg: SVGSVGElement, tag: string, el: HTMLElement, rel: Measure, marks: OverlayMarks) {
  const style = getComputedStyle(el)
  const box = rel(el.firstElementChild ?? el)
  marks.labels.push(
    label(
      svg,
      box.x,
      box.y + box.h + 18,
      `${tag} · ${family(style)} ${style.fontWeight} · ${Math.round(parseFloat(style.fontSize))}px`,
      'strong'
    )
  )
}

/** A bounding box with its spec above and its measured size below. */
function annotateBlock(svg: SVGSVGElement, tag: string, el: HTMLElement, rel: Measure, marks: OverlayMarks) {
  const style = getComputedStyle(el)
  const box = rel(el)
  const pad = 10
  const size = Math.round(parseFloat(style.fontSize))
  const leading = Math.round(parseFloat(style.lineHeight))

  marks.strokes.push(drawn(rect(svg, box.x - pad, box.y - pad, box.w + pad * 2, box.h + pad * 2)))
  marks.labels.push(
    label(svg, box.x - pad, box.y - pad - 8, `${tag} · ${family(style)} ${style.fontWeight} · ${size}/${leading}`, 'strong'),
    label(svg, box.x + box.w + pad, box.y + box.h + pad + 16, `${Math.round(box.w)} × ${Math.round(box.h)}`, 'plain', 'end')
  )
}

/** Centre lines, the compass arm with its radius, and the diameter when there is room. */
function annotateAvatar(svg: SVGSVGElement, avatar: HTMLElement, frame: Box, rel: Measure, marks: OverlayMarks) {
  const box = rel(avatar.querySelector('.bp-avatar__art') ?? avatar)
  const r = box.w / 2
  const cx = box.x + r
  const cy = box.y + r
  const reach = Math.max(12, r * 0.09)

  marks.centres.push(
    line2(svg, cx - r - reach, cy, cx + r + reach, cy, 'bp-mark bp-mark--centre'),
    line2(svg, cx, cy - r - reach, cx, cy + r + reach, 'bp-mark bp-mark--centre')
  )

  const circle = avatar.querySelector<SVGGeometryElement>('circle')
  if (circle) {
    const start = (-50 * Math.PI) / 180
    circle.style.transform = `rotate(${start}rad)`
    const arm = line2(svg, cx, cy, cx + r * Math.cos(start), cy + r * Math.sin(start), 'bp-mark bp-mark--accent')
    marks.compass = { circle, arm, cx, cy, r, start }
    marks.labels.push(
      label(svg, cx + (r / 2) * Math.cos(start) + 8, cy + (r / 2) * Math.sin(start) + 4, `r ${Math.round(r)}`, 'strong')
    )
  }

  // Diameter above the circle: extension lines, a dimension line with oblique
  // ticks, and the measured value. Skipped when the sheet's edge is too close.
  if (box.y - 30 < frame.y + 28) return
  const dy = box.y - 26
  const tick = 5
  marks.strokes.push(
    drawn(line2(svg, cx - r, cy, cx - r, dy - 6, 'bp-mark bp-mark--faint')),
    drawn(line2(svg, cx + r, cy, cx + r, dy - 6, 'bp-mark bp-mark--faint')),
    drawn(line2(svg, cx - r, dy, cx + r, dy, 'bp-mark')),
    drawn(line2(svg, cx - r - tick, dy + tick, cx - r + tick, dy - tick, 'bp-mark')),
    drawn(line2(svg, cx + r - tick, dy + tick, cx + r + tick, dy - tick, 'bp-mark'))
  )
  marks.labels.push(label(svg, cx, dy - 7, `Ø ${Math.round(box.w)}`, 'strong', 'middle'))
}

/** Writes ruler numbers at every `step` px along both rulers. */
export function labelRulers(rulers: HTMLElement[], step: number) {
  rulers.forEach((ruler) => {
    const vertical = ruler.classList.contains('bp-ruler--y')
    const length = vertical ? ruler.clientHeight : ruler.clientWidth
    ruler.querySelectorAll('.bp-ruler__label').forEach((el) => el.remove())

    for (let value = step; value < length - step / 3; value += step) {
      const tag = document.createElement('span')
      tag.className = 'bp-ruler__label'
      tag.textContent = String(value)
      tag.style[vertical ? 'top' : 'left'] = `${value}px`
      ruler.append(tag)
    }
  })
}

/** Height of a letter's ink above the baseline, measured in the live font. */
function inkHeight(style: CSSStyleDeclaration, letter: string, fallbackEm: number): number {
  const fallback = parseFloat(style.fontSize) * fallbackEm
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return fallback
  ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  return ctx.measureText(letter).actualBoundingBoxAscent || fallback
}

function family(style: CSSStyleDeclaration): string {
  return style.fontFamily.split(',')[0].replace(/["']/g, '').trim()
}

function svgEl<K extends keyof SVGElementTagNameMap>(
  svg: SVGSVGElement,
  tag: K,
  attrs: Record<string, string | number>
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag)
  Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, String(value)))
  svg.append(el)
  return el
}

function line2(svg: SVGSVGElement, x1: number, y1: number, x2: number, y2: number, className: string) {
  return svgEl(svg, 'line', { x1, y1, x2, y2, class: className })
}

function rect(svg: SVGSVGElement, x: number, y: number, width: number, height: number) {
  return svgEl(svg, 'rect', { x, y, width, height, class: 'bp-mark bp-mark--faint' })
}

/** Marks an outline to be drawn along its length (dash offset 1 → 0). */
function drawn<T extends SVGGeometryElement>(el: T): T {
  el.setAttribute('pathLength', '1')
  el.classList.add('bp-mark--drawn')
  return el
}

const LABEL_CLASS = {
  plain: 'bp-label',
  strong: 'bp-label bp-label--strong',
  small: 'bp-label bp-label--small',
} as const

function label(
  svg: SVGSVGElement,
  x: number,
  y: number,
  text: string,
  kind: keyof typeof LABEL_CLASS = 'plain',
  anchor: 'start' | 'middle' | 'end' = 'start'
) {
  const el = svgEl(svg, 'text', { x, y, class: LABEL_CLASS[kind], 'text-anchor': anchor })
  el.textContent = text
  return el
}
