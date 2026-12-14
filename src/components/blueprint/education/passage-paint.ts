// Paints the Education drawing (scene.ts) into its SVG for a view and a
// year: the marks' path data, how far the opening scan has printed the map,
// the seals stamping in, the labels, the name of the view in both
// languages, and the traveller, followed by the carriage: crosshairs across
// the drawing, markers on its rulers and a readout of where and when.
import { labelRulers } from '../hero-overlay'
import { formatKm, PLACES, type LonLat } from './chart'
import { createScene, type Drawing, type MarkName, type SceneData } from './scene'
import type { View } from './views'

/**
 * Room round the drawing for its labels and rulers, in pixels. Narrower than
 * NARROW, the rulers and the time axis's years are not shown (passage.css,
 * passage-art.css: the same width), so the drawing takes the room.
 */
const NARROW = 640
const roomFor = (width: number) =>
  width < NARROW ? { left: 48, top: 22, right: 10, bottom: 14 } : { left: 84, top: 40, right: 28, bottom: 28 }
/** Pixels between the rulers' numbers, as on the hero. */
const RULER_STEP = 160

const VIEWS: { below: number; names: [string, string] }[] = [
  { below: 15, names: ['Plan', 'Planta'] },
  { below: 72, names: ['Isometric', 'Isométrica'] },
  { below: 91, names: ['Elevation', 'Alzado'] },
]

export interface Frame {
  view: View
  year: number
  /** How far across the drawing the opening scan has printed, in its pixels; Infinity once done. */
  printed: number
  /** Whether the drawing shows the scan line itself (not when the stage's own bar crosses it). */
  scanLine: boolean
}

export interface PassagePainter {
  /** Takes the drawing's size again; call after it may have changed. */
  measure(): void
  paint(frame: Frame): Drawing | null
  size(): { width: number; height: number }
}

const setXY = (el: SVGElement, [x, y]: number[]) => {
  el.setAttribute('x', x.toFixed(1))
  el.setAttribute('y', y.toFixed(1))
}

const degrees = (value: number, positive: string, negative: string) =>
  `${Math.abs(value).toFixed(2)}°${value >= 0 ? positive : negative}`
export const lonLatText = ([lon, lat]: LonLat) => `${degrees(lat, 'N', 'S')} ${degrees(lon, 'E', 'W')}`

export function createPainter(art: SVGSVGElement, data: SceneData, viewName: HTMLElement | null): PassagePainter {
  const scene = createScene(data)
  const all = <T extends Element>(selector: string, root: ParentNode = art) => [...root.querySelectorAll<T>(selector)]
  const one = <T extends Element>(selector: string, root: ParentNode = art) => root.querySelector<T>(selector)
  const marks = all<SVGPathElement>('[data-mark]').map((el) => ({ el, name: el.dataset.mark as MarkName }))
  const inks = all<SVGElement>('[data-ink]')
  const seals = all<SVGGElement>('[data-station]').map((group) => ({
    outline: one<SVGPathElement>('[data-seal-outline]', group),
    ring: one<SVGPathElement>('[data-seal-ring]', group),
    inner: one<SVGPathElement>('[data-seal-inner]', group),
    label: one<SVGTextElement>('[data-seal-label]', group),
  }))
  const labels = new Map(all<SVGTextElement>('[data-label]').map((el) => [el.dataset.label, el]))
  const rulerYears = new Map(all<SVGTextElement>('[data-ruler]').map((el) => [Number(el.dataset.ruler), el]))
  const floor = all<SVGElement>('[data-mark="dots"], [data-mark="grid"]')
  // Marks that stand up from the floor: points seen straight down, so shown only as the drawing tips.
  const upright = all<SVGPathElement>('[data-mark="ruler"], [data-mark="leaders"]')
  const plane = one<SVGGElement>('[data-plane]')
  const printed = one<SVGRectElement>('[data-printed]')
  const scan = one<SVGGElement>('[data-scan]')
  const scanLines = all<SVGLineElement>('[data-scan-line]')
  const now = one<SVGCircleElement>('[data-now]')
  const tag = one<SVGTextElement>('[data-tag]')
  const tagWhen = one<SVGTSpanElement>('[data-tag-when]')
  const tagWhere = one<SVGTSpanElement>('[data-tag-where]')
  // The carriage lives on the plot, round the drawing.
  const plot = art.closest<HTMLElement>('[data-passage-plot]')
  const rulers = plot ? all<HTMLElement>('.bp-ruler', plot) : []
  const markers = plot ? all<HTMLElement>('.bp-ruler__marker', plot) : []
  const hairs = plot ? all<HTMLElement>('.passage__hair', plot) : []
  const km = Number(art.dataset.km ?? 0)
  let size = { width: 0, height: 0 }
  let named = ''

  const tagText = (year: number, crossing: number) => {
    const shown = Math.min(Math.floor(year), Math.floor(data.today))
    if (crossing > 0 && crossing < 1) return `${shown} · ${formatKm(crossing * km)} km`
    const reached = data.stations.filter((station) => station.year <= year + 0.5).at(-1) ?? data.stations[0]
    return `${shown} · ${PLACES[reached.place].name}`
  }

  const nameView = (view: View) => {
    if (!viewName) return
    const { names } = VIEWS.find(({ below }) => view.tilt < below) ?? VIEWS[VIEWS.length - 1]
    if (names[0] === named) return
    named = names[0]
    viewName.innerHTML = `<span>${names[0]}</span> · <span lang="es">${names[1]}</span>`
  }

  /** The opening scan: everything left of `x` is printed, and the line stands at `x` while it crosses. */
  const print = (x: number, line: boolean) => {
    printed?.setAttribute('width', String(Number.isFinite(x) ? Math.max(0, x + 9999) : 99999))
    const crossing = line && x > 0 && x < size.width
    if (scan) scan.style.opacity = crossing ? '1' : '0'
    if (!crossing) return
    scanLines.forEach((el) => {
      el.setAttribute('x1', x.toFixed(1))
      el.setAttribute('x2', x.toFixed(1))
      el.setAttribute('y1', '0')
      el.setAttribute('y2', String(size.height))
    })
  }

  /** The traveller and the carriage that follows it. */
  const ride = (drawing: Drawing, year: number) => {
    const [x, y] = drawing.labels.now
    const riding = year > data.stations[0].year - 0.3 && year < data.today ? drawing.plane : 0
    if (now) {
      now.setAttribute('cx', x.toFixed(1))
      now.setAttribute('cy', y.toFixed(1))
      now.style.opacity = riding.toFixed(3)
    }
    if (tag && tagWhen && tagWhere) {
      tagWhen.textContent = tagText(year, drawing.inks.crossing)
      tagWhere.textContent = lonLatText(drawing.nowAt)
      setXY(tag, [x + 12, y - 22])
      tagWhere.setAttribute('x', (x + 12).toFixed(1))
      tag.style.opacity = riding.toFixed(3)
    }
    const [hairX, hairY] = hairs
    const [markerX, markerY] = markers
    if (hairX) hairX.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`
    if (hairY) hairY.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`
    if (markerX) markerX.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`
    if (markerY) markerY.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`
    plot?.style.setProperty('--riding', riding.toFixed(3))
  }

  return {
    size: () => size,
    measure() {
      size = { width: art.clientWidth, height: art.clientHeight }
      art.setAttribute('viewBox', `0 0 ${size.width} ${size.height}`)
      labelRulers(rulers, RULER_STEP)
    },
    paint({ view, year, printed: printedX, scanLine }) {
      if (!size.width) this.measure()
      const room = roomFor(size.width)
      const box = { left: room.left, top: room.top, right: size.width - room.right, bottom: size.height - room.bottom }
      if (box.right <= box.left || box.bottom <= box.top) return null
      const drawing = scene.draw(view, year, box)

      marks.forEach(({ el, name }) => el.setAttribute('d', drawing.marks[name]))
      inks.forEach((el) => {
        el.style.opacity = drawing.inks[el.dataset.ink as 'spain' | 'australia'].toFixed(3)
      })
      seals.forEach(({ outline, ring, inner, label }, k) => {
        const station = drawing.stations[k]
        outline?.setAttribute('d', station.outline)
        ring?.setAttribute('d', station.ring)
        inner?.setAttribute('d', station.inner)
        if (ring) ring.style.opacity = station.share.toFixed(3)
        if (inner) inner.style.opacity = station.share.toFixed(3)
        if (!label) return
        setXY(label, station.label)
        // Seen straight down the seals over one place lie on each other: their labels show as the drawing tips.
        label.style.opacity = ((0.5 + 0.5 * station.share) * drawing.rise).toFixed(3)
      })
      Object.entries(drawing.labels).forEach(([name, at]) => {
        const el = labels.get(name)
        if (el) setXY(el, at)
      })
      labels.get('distance')?.style.setProperty('opacity', (drawing.inks.crossing > 0 ? 1 : 0.5).toFixed(2))
      labels.get('today')?.style.setProperty('opacity', ((year >= data.today - 0.05 ? 1 : 0.4) * drawing.rise).toFixed(3))
      floor.forEach((el) => {
        el.style.opacity = (1 - 0.7 * drawing.level).toFixed(3)
      })
      // Seen straight down the time axis is a point; it stands up as the drawing tips.
      upright.forEach((el) => {
        el.style.opacity = drawing.rise.toFixed(3)
      })
      drawing.ruler.forEach(({ year: y, at }) => {
        const el = rulerYears.get(y)
        if (!el) return
        setXY(el, at)
        el.style.opacity = drawing.rise.toFixed(3)
      })
      if (plane) plane.style.opacity = drawing.plane.toFixed(3)

      print(printedX, scanLine)
      ride(drawing, year)
      nameView(view)
      return drawing
    },
  }
}
