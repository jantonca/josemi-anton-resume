// The location plan's annotations: the coast outlines for the plotter, a
// frame with the graticule's labels, a scale bar with the plan's measured
// ratio, a north arrow, and the target locked on home. Every number shown is
// measured from the map as rendered, so it changes with the viewport.
import type { Box } from './hero-overlay'
import { traceContour, type Contour } from './plot-path'
import { drawn, label, line2, rect, svgEl } from './svg-marks'

export interface Target {
  x: number
  y: number
  /** Cross hairs from home out to the frame, drawn along their length. */
  hairs: SVGGeometryElement[]
  /** Ring and ticks, scaled in around home. */
  reticle: SVGGElement
  /** Typed in once the target locks. */
  labels: SVGTextElement[]
}

export interface PlaceMarks {
  /** The coast in plotting order: the mainland from home, then the islands. */
  coast: Contour[]
  /** Graticule lines, drawn along their length (dash offset 1 → 0). */
  graticule: SVGGeometryElement[]
  target: Target
  /** The line from home to the caption, grown from home once the target locks. */
  leader: HTMLElement | null
}

/** Shared lists the rest of the overlay animates. */
interface Shared {
  strokes: SVGGeometryElement[]
  labels: SVGTextElement[]
}

/** CSS pixels to millimetres, for the plan's representative fraction. */
const MM_PER_PX = 25.4 / 96

export function annotatePlace(
  svg: SVGSVGElement,
  place: HTMLElement,
  rel: (el: Element) => Box,
  shared: Shared,
  poster: boolean
): PlaceMarks | null {
  const map = place.querySelector<SVGSVGElement>('[data-bp-map]')
  if (!map) return null

  const box = rel(map)
  const units = map.viewBox.baseVal
  const k = box.w / units.width
  const toSheet = (x: number, y: number) => ({ x: box.x + x * k, y: box.y + y * k })
  // Keep the map's outlines about one pixel wide at any size.
  map.style.setProperty('--bp-stroke', String(1.1 / k))

  const [homeX, homeY] = (map.dataset.home ?? '0 0').split(' ').map(Number)
  const home = toSheet(homeX, homeY)

  shared.strokes.push(drawn(rect(svg, box.x, box.y, box.w, box.h)))
  const graticule = [...map.querySelectorAll<SVGPathElement>('.bp-place__graticule path')]
  if (poster) {
    labelGraticule(svg, graticule, box, shared)
    drawScale(svg, box, Number(map.dataset.unitsPerKm) * k, shared)
    drawNorth(svg, box, shared)
  }

  return {
    coast: [...map.querySelectorAll<SVGPathElement>('.bp-place__coast path')].map((path) =>
      traceContour(path, k, toSheet)
    ),
    graticule,
    target: drawTarget(svg, home, box, map.dataset),
    leader: place.querySelector<HTMLElement>('.bp-place__leader'),
  }
}

/** Each line's degree where it leaves the frame: meridians above, parallels to the left. */
function labelGraticule(svg: SVGSVGElement, lines: SVGPathElement[], box: Box, shared: Shared) {
  lines.forEach((line) => {
    const at = Number(line.dataset.at)
    const text = line.dataset.label ?? ''
    shared.labels.push(
      line.dataset.edge === 'left'
        ? label(svg, box.x - 6, box.y + at * box.h + 3, text, 'small', 'end')
        : label(svg, box.x + at * box.w, box.y - 6, text, 'small', 'middle')
    )
  })
}

/** A scale bar of a round distance under the frame, and the plan's ratio at this size. */
function drawScale(svg: SVGSVGElement, box: Box, pxPerKm: number, shared: Shared) {
  if (!(pxPerKm > 0)) return
  const km = [2000, 1000, 500, 250].find((value) => value * pxPerKm <= box.w * 0.45) ?? 250
  const length = km * pxPerKm
  const x = box.x
  const y = box.y + box.h + 14
  const tick = (at: number, height: number) => drawn(line2(svg, at, y - height, at, y, 'bp-mark'))

  shared.strokes.push(
    drawn(line2(svg, x, y, x + length, y, 'bp-mark')),
    tick(x, 6),
    tick(x + length / 2, 3),
    tick(x + length, 6)
  )

  const ratio = (km * 1_000_000) / (length * MM_PER_PX)
  const rounded = Number(ratio.toPrecision(2)).toLocaleString('en-AU')
  shared.labels.push(
    label(svg, x, y + 13, '0', 'small', 'middle'),
    label(svg, x + length, y + 13, `${km} km`, 'small', 'middle'),
    label(svg, box.x + box.w, y + 4, `1:${rounded}`, 'strong', 'end')
  )
}

/** A north arrow in the frame's top right corner, over open sea. */
function drawNorth(svg: SVGSVGElement, box: Box, shared: Shared) {
  const x = box.x + box.w - 16
  const top = box.y + 22
  const length = Math.min(28, box.h * 0.12)
  shared.strokes.push(
    drawn(line2(svg, x, top + length, x, top, 'bp-mark')),
    drawn(line2(svg, x - 4, top + 6, x, top, 'bp-mark')),
    drawn(line2(svg, x + 4, top + 6, x, top, 'bp-mark'))
  )
  shared.labels.push(label(svg, x, top - 5, 'N', 'strong', 'middle'))
}

/** Cross hairs through home to the frame, a reticle, and the reading off each axis. */
function drawTarget(svg: SVGSVGElement, home: { x: number; y: number }, box: Box, data: DOMStringMap): Target {
  const { x, y } = home
  const hair = (x2: number, y2: number) => drawn(line2(svg, x, y, x2, y2, 'bp-mark bp-mark--target'))
  const hairs = [hair(box.x, y), hair(box.x + box.w, y), hair(x, box.y), hair(x, box.y + box.h)]

  const reticle = svgEl(svg, 'g', { class: 'bp-reticle' })
  const r = 9
  svgEl(reticle, 'circle', { cx: x, cy: y, r, class: 'bp-mark bp-mark--accent' })
  ;[0, 90, 180, 270].forEach((angle) => {
    const a = (angle * Math.PI) / 180
    line2(reticle, x + Math.cos(a) * (r - 4), y + Math.sin(a) * (r - 4), x + Math.cos(a) * (r + 5), y + Math.sin(a) * (r + 5), 'bp-mark bp-mark--accent')
  })

  // Home's latitude and longitude, read off where the hairs meet the frame.
  const [latitude = '', longitude = ''] = (data.homeCoordinates ?? '').split(' ')
  const labels = [
    label(svg, x + 13, y - 12, (data.homeName ?? '').toUpperCase(), 'strong'),
    label(svg, box.x + 4, y - 5, latitude, 'small'),
    label(svg, x + 5, box.y + box.h - 5, longitude, 'small'),
  ]

  return { x, y, hairs, reticle, labels }
}
