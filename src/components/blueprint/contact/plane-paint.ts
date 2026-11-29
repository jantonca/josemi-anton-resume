// Paints the Contact drawing (scene.ts) into its SVG for a moment: lays
// each facet of the sheet with its matrix and shows its front or back,
// draws the facets far to near, inks each crease once its fold begins,
// shows the fold being made, draws the protractor as far as it is drawn,
// and hangs the readout off the plane's nose.
import { createScene, type Drawing, type Frame } from './scene'

/** Room round the drawing, in pixels. */
const ROOM = 10
/**
 * Narrower than this, the protractor's numbers and all but the aimed
 * heading's name are not shown (plane-art.css), so the labels never collide.
 */
const NARROW = 560

export interface PlanePainter {
  /** Takes the drawing's size again; call after it may have changed. */
  measure(): void
  /** `printed` is how far across the opening scan has printed the sheet, in the drawing's pixels. */
  paint(frame: Frame, printed?: number): Drawing | null
  size(): { width: number; height: number }
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
const heading3 = (h: number) => `${String(Math.round((h + 360) % 360)).padStart(3, '0')}°`

export function createPainter(art: SVGSVGElement, headings: number[], names: string[]): PlanePainter {
  const scene = createScene()
  const all = <T extends Element>(selector: string) => [...art.querySelectorAll<T>(selector)]
  const one = <T extends Element>(selector: string) => art.querySelector<T>(selector)
  const sheet = one<SVGGElement>('[data-send-sheet]')
  const facets = new Map(all<SVGGElement>('[data-facet]').map((el) => [Number(el.dataset.facet), el]))
  const creases = all<SVGPathElement>('.sd-facet__crease').map((el) => ({ el, fold: Number(el.dataset.fold) }))
  const marks = new Map(all<SVGPathElement>('[data-send-mark]').map((el) => [el.dataset.sendMark, el]))
  const numbers = all<SVGTextElement>('[data-send-number]')
  const targets = all<SVGGElement>('[data-send-target]').map((el) => ({
    el,
    circles: [...el.querySelectorAll('circle')],
    name: el.querySelector('.sd-target__name'),
  }))
  const guide = one<SVGGElement>('[data-send-guide]')
  const printed = one<SVGRectElement>('[data-send-printed]')
  const readout = one<SVGTextElement>('[data-send-readout]')
  const readHeading = one<SVGTSpanElement>('[data-send-readout-heading]')
  const readTo = one<SVGTSpanElement>('[data-send-readout-to]')
  let size = { width: 0, height: 0 }
  let order = ''

  const setD = (name: string, d: string | undefined) => marks.get(name)?.setAttribute('d', d ?? '')
  const setAt = (el: Element | null, [x, y]: number[], keys = ['x', 'y']) => {
    el?.setAttribute(keys[0], x.toFixed(1))
    el?.setAttribute(keys[1], y.toFixed(1))
  }

  const layFacets = (drawing: Drawing, folds: number[]) => {
    drawing.facets.forEach(({ matrix, front }, k) => {
      const el = facets.get(k)
      if (!el) return
      el.setAttribute('transform', `matrix(${matrix.map((v) => v.toFixed(4)).join(' ')})`)
      el.classList.toggle('is-back', !front)
    })
    const next = drawing.order.join(',')
    if (sheet && next !== order) {
      order = next
      drawing.order.forEach((k) => {
        const el = facets.get(k)
        if (el) sheet.append(el)
      })
    }
    creases.forEach(({ el, fold }) => {
      el.style.opacity = clamp01(folds[fold] * 4).toFixed(3)
    })
  }

  const showGuide = (drawing: Drawing, frame: Frame) => {
    if (!guide) return
    const share = frame.guide === null ? 1 : frame.plane.folds[frame.guide]
    guide.style.opacity = drawing.crease ? clamp01((1 - share) / 0.2).toFixed(3) : '0'
    guide.classList.toggle('is-mountain', drawing.crease?.kind === 'mountain')
    setD('crease', drawing.crease?.d)
    setD('arrow', drawing.arrow ?? '')
    marks.get('arrow')?.style.setProperty('opacity', clamp01(1 - share * 1.6).toFixed(3))
  }

  const drawDesk = (drawing: Drawing, frame: Frame) => {
    const { dial } = drawing
    setD('shadow', drawing.shadow)
    setD('arc', dial.arc)
    setD('ticks', dial.ticks)
    setD('ahead', drawing.path?.ahead)
    setD('flown', drawing.path?.flown)
    marks.get('shadow')?.style.setProperty('opacity', clamp01(frame.zoom * 2).toFixed(3))
    numbers.forEach((el, k) => {
      setAt(el, dial.numbers[k].at)
      // Numbered every 30° from due west: each shows once the arc is drawn past it.
      el.style.opacity = clamp01((frame.dial * 180 - k * 30) / 12).toFixed(3)
    })
    targets.forEach(({ el, circles, name }, k) => {
      circles.forEach((circle) => setAt(circle, dial.marks[k], ['cx', 'cy']))
      setAt(name, dial.names[k])
      el.style.opacity = clamp01((frame.dial * 180 - (headings[k] + 90)) / 15).toFixed(3)
      el.classList.toggle('is-aimed', frame.aim !== null && headings[k] === frame.aim.heading)
    })
    if (readout && readHeading && readTo) {
      const [x, y] = drawing.nose
      setAt(readout, [x + 14, y - 18])
      readTo.setAttribute('x', (x + 14).toFixed(1))
      readHeading.textContent = `HDG ${heading3(frame.plane.heading)}`
      const aimed = frame.aim ? headings.indexOf(frame.aim.heading) : -1
      readTo.textContent = aimed >= 0 ? `→ ${names[aimed]}` : ''
      readout.style.opacity = clamp01(frame.dial * 3 - 2).toFixed(3)
    }
  }

  return {
    size: () => size,
    measure() {
      size = { width: art.clientWidth, height: art.clientHeight }
      art.setAttribute('viewBox', `0 0 ${size.width} ${size.height}`)
      art.classList.toggle('is-narrow', size.width < NARROW)
    },
    paint(frame, printedX = Infinity) {
      if (!size.width) this.measure()
      const box = { left: ROOM, top: ROOM, right: size.width - ROOM, bottom: size.height - ROOM }
      if (box.right <= box.left || box.bottom <= box.top) return null
      const drawing = scene.draw(frame, box, headings)
      layFacets(drawing, frame.plane.folds)
      showGuide(drawing, frame)
      drawDesk(drawing, frame)
      printed?.setAttribute('width', String(Number.isFinite(printedX) ? Math.max(0, printedX + 9999) : 99999))
      if (sheet) sheet.style.opacity = (frame.fade ?? 1).toFixed(3)
      return drawing
    },
  }
}
