// Frontend's render: its diagram drawn the way a browser draws a page
// (page-stages.ts). The skills arrive first as the document's bare text,
// streamed in as an unstyled list in the browser's default serif
// (page-document.ts); the stylesheet lands and the font swaps; layout lifts
// each skill off its line into its box, which inks round it as it lands;
// paint inks the rest of the drawing, every mark flashing as it paints, as a
// browser's paint flashing shows it; and the page hydrates, a pulse running
// from the runtime through React into its island in Astro, which flashes as
// it arrives; from then the graph answers the pointer (graph-trace.ts).
// While a skill is laid out, guides run from its box's edges across the
// sheet and the tag rides over it, reading where the box is. Where the
// skills sit in a list under the drawing, they stay in it.
import { VIEW, type Window } from './diagram'
import { easeInOut } from './film-sequence'
import { inkInTurn, setAll, svg, within, type Context, type Painter } from './film-paint'
import { graphTrace } from './graph-trace'
import { DOCUMENT, pageDocument } from './page-document'
import { pageStages } from './page-stages'

/** How high a skill lifts on its way to its box, as a share of the way. */
const LIFT = 0.2
/** How long a mark's paint flash lasts, as a share of the render. */
const FLASH = 0.05

/** A browser's paint flashing: a rect over each mark, lit as it paints and fading. */
function paintFlashing(scan: SVGSVGElement) {
  const flashes: { rect: SVGRectElement; at: number }[] = []
  return {
    /** A flash at `at` of the render, over `el` if given, else placed by the caller. */
    add(at: number, el?: SVGGraphicsElement) {
      const rect = svg('rect', { class: 'dg-scan__flash' })
      if (el) {
        const { x, y, width, height } = el.getBBox()
        setAll(rect, { x: x - 4, y: y - 4, width: width + 8, height: height + 8 })
      }
      flashes.push({ rect, at })
      scan.append(rect)
      return rect
    },
    set(share: number) {
      flashes.forEach(({ rect, at }) => {
        const t = within(share, [at, at + FLASH])
        rect.style.opacity = t > 0 && t < 1 ? (1 - t).toFixed(3) : '0'
      })
    },
  }
}

/** One pulse running the route, edge after edge, within `span`, as the page hydrates. */
function hydration(scan: SVGSVGElement, route: SVGGeometryElement[], span: Window) {
  const pulse = svg('circle', { class: 'dg-scan__pulse', r: '5' })
  scan.append(pulse)
  const lengths = route.map((edge) => edge.getTotalLength())
  const total = lengths.reduce((sum, length) => sum + length, 0)
  const show = (share: number) => {
    const done = within(share, span)
    pulse.style.visibility = done > 0 && done < 1 ? '' : 'hidden'
    if (done <= 0 || done >= 1) return
    let along = easeInOut(done) * total
    let k = 0
    while (k < route.length - 1 && along > lengths[k]) along -= lengths[k++]
    const { x, y } = route[k].getPointAtLength(along)
    setAll(pulse, { cx: x, cy: y })
  }
  return { set: show, clear: () => show(0) }
}

export function page(context: Context): Painter {
  const { art, nodes, timed, scan, scale, label } = context
  const stages = pageStages(nodes.length)
  const labels = nodes.map(({ split }) => split.block)
  const list = labels[0]?.parentElement
  const diagram = list?.closest<HTMLElement>('[data-diagram]')
  const boxes = [...art.querySelectorAll<SVGGElement>(':scope > .dg-node')]
  if (!list || !diagram || boxes.length !== nodes.length) throw new Error('Every skill on the page needs its box')
  const doc = pageDocument(labels, list)
  const trace = graphTrace(diagram, labels, art)
  // The way the page hydrates, and the skill it hydrates into.
  const route = [...art.querySelectorAll<SVGGeometryElement>('[data-hydrates]')].sort(
    (a, b) => Number(a.dataset.hydrates) - Number(b.dataset.hydrates)
  )
  const island = boxes[labels.findIndex(({ dataset }) => dataset.no === route.at(-1)?.dataset.joins?.split(' ').at(-1))]
  if (!island) throw new Error('The page needs a way to hydrate, into a skill on it')

  // The rest of the drawing inks as the other films' marks do, in its own windows.
  const marks = inkInTurn({ ...context, nodes: [] })
  // Each skill's guides, run out from the edges of its box.
  const guides = nodes.map(({ box: { x, y, w, h } }) =>
    svg('path', {
      class: 'dg-scan__guide',
      d: `M${x} 0V${VIEW.height}M${x + w} 0V${VIEW.height}M0 ${y}H${VIEW.width}M0 ${y + h}H${VIEW.width}`,
    })
  )
  scan.append(...guides)
  // A flash over each box as it lands, each mark as it paints and the
  // document as the stylesheet repaints it. Marks drawn turned have their
  // boxes in turned units, so they paint without one.
  const flashing = paintFlashing(scan)
  boxes.forEach((el, k) => flashing.add(stages.layout[k][1], el))
  timed.filter(({ el }) => !el.hasAttribute('transform')).forEach(({ el, at }) => flashing.add(at[1], el))
  const swap = flashing.add(stages.style)
  flashing.add(stages.hydrate[1], island)
  const pulse = hydration(scan, route, stages.hydrate)

  const tag = (share: number) => {
    if (share < stages.style) {
      const streamed = stages.parse.filter(([, end]) => share >= end).length
      return label(`GET / · parse html · ${streamed}/${nodes.length}`, [DOCUMENT[0], DOCUMENT[1] - 30])
    }
    if (share < stages.layout[0][0]) {
      return label('cssom · font swap', [DOCUMENT[0], DOCUMENT[1] - 30])
    }
    const laid = stages.layout.filter(([, end]) => share >= end).length
    if (laid < nodes.length) {
      // Over the latest skill to leave its line, reading where its box is: the
      // lines above it have left already, so nothing it covers is still to come.
      const k = Math.max(0, stages.layout.filter(([start]) => share >= start).length - 1)
      const { x, y } = nodes[k].box
      const text = `layout ${laid}/${nodes.length} · x ${x} y ${y}`
      if (doc.listed()) return label(text, [x, y - 24])
      const [rx, ry] = doc.rideOver(k)
      return label(text, [rx / scale(), ry / scale()])
    }
    if (share < stages.hydrate[0]) {
      const inked = timed.filter(({ at }) => share >= at[1]).length
      return label(`paint · ${inked}/${timed.length}`, [VIEW.width - 10, 10])
    }
    return label(share < stages.hydrate[1] ? 'hydrate · react island' : 'interactive', [VIEW.width - 10, 10])
  }

  return {
    measure() {
      const size = doc.measure(scale())
      swap.style.display = size ? '' : 'none'
      if (!size) return
      const [left, top] = DOCUMENT
      setAll(swap, { x: left - 8, y: top - 6, width: size.width / scale() + 16, height: size.height / scale() + 4 })
    },

    paint(share) {
      marks.paint(share)
      trace.live(false)
      const raw = share < stages.style
      doc.unstyle(raw)
      nodes.forEach(({ split }, k) => {
        split.set(within(share, stages.parse[k]))
        const [start, end] = stages.layout[k]
        const line = doc.lineOf(k, raw)
        const t = within(share, [start, end])
        if (t <= 0 || t >= 1) doc.place(k, t >= 1 ? [0, 0] : line)
        else {
          // Lifted off its line and set down in its box, an arc on the way.
          const away = 1 - easeInOut(t)
          const arc = Math.sin(Math.PI * t)
          doc.place(k, [line[0] * away, line[1] * away - arc * LIFT * Math.hypot(...line)], arc)
        }
        guides[k].style.opacity = Math.sin(Math.PI * t).toFixed(3)
        // The box inks round the skill as it comes in to land.
        boxes[k].style.opacity = within(share, [end - (end - start) * 0.4, end]).toFixed(3)
      })
      flashing.set(share)
      pulse.set(share)
      tag(share)
    },

    rest(done) {
      marks.rest()
      doc.unstyle(!done)
      labels.forEach((_, k) => doc.place(k, done ? [0, 0] : doc.lineOf(k, true)))
      boxes.forEach((box) => (box.style.opacity = ''))
      guides.forEach((guide) => (guide.style.opacity = '0'))
      flashing.set(0)
      pulse.clear()
      trace.live(done)
    },
  }
}
