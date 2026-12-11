// Frontend's render: its diagram drawn the way a browser draws a page
// (page-stages.ts). The skills arrive first as the document's bare text,
// streamed in as an unstyled list in the browser's default serif; the
// stylesheet lands and the font swaps; layout lifts each skill off its line
// into its box, which inks round it as it lands; paint inks the rest of the
// drawing, every mark flashing as it paints, as a browser's paint flashing
// shows it; and the page hydrates, pulses running up its edges, after which
// the graph answers the pointer (graph-trace.ts). While a skill is laid
// out, guides run from its box's edges across the sheet and the tag rides
// over it, reading where the box is. Where the skills sit in a list under
// the drawing, they stay in it.
import { VIEW } from './diagram'
import { easeInOut } from './film-sequence'
import { inkInTurn, setAll, svg, within, type Context, type Painter, type Pt } from './film-paint'
import { graphTrace } from './graph-trace'
import { pageStages } from './page-stages'

/** Where the document's first line starts, in the diagram's units: in the margin, clear of the boxes. */
const DOCUMENT: Pt = [56, 142]
/** The document's line height, in ems. */
const LINE = 1.55
/** How high a skill lifts on its way to its box, as a share of the way. */
const LIFT = 0.2
/** How much it grows at the top of its lift. */
const GROW = 0.08
/** How long a mark's paint flash lasts, as a share of the render. */
const FLASH = 0.05
/** How long a pulse takes to run its edge while the page hydrates, as a share of the render. */
const PULSE = 0.09

/** How far each skill sits from its line of the document, in pixels: unstyled, and once styled. */
interface Lines {
  raw: Pt
  styled: Pt
  /** Over the skill's styled text in its box, for the tag to ride at, in pixels. */
  over: Pt
}

const STILL: Lines = { raw: [0, 0], styled: [0, 0], over: [0, 0] }
/** The tag's height and the gap under it, in pixels, as it rides over a skill. */
const RIDE = 22

export function page(context: Context): Painter {
  const { art, nodes, timed, scan, scale, label } = context
  const stages = pageStages(nodes.length)
  const labels = nodes.map(({ split }) => split.block)
  const list = labels[0]?.parentElement
  const diagram = list?.closest<HTMLElement>('[data-diagram]')
  const boxes = [...art.querySelectorAll<SVGGElement>(':scope > .dg-node')]
  if (!list || !diagram || boxes.length !== nodes.length) throw new Error('Every skill on the page needs its box')
  const trace = graphTrace(diagram, labels, art)

  // The rest of the drawing inks as the other films' marks do, in its own windows.
  const marks = inkInTurn({ ...context, nodes: [] })
  const edges = timed.filter(({ length }) => length !== null)
  const pulses = edges.map(() => svg('circle', { class: 'dg-scan__pulse', r: '5' }))
  const hydrate = (k: number): [number, number] => {
    const [from, to] = stages.hydrate
    const step = edges.length > 1 ? (to - from - PULSE) / (edges.length - 1) : 0
    return [from + k * step, from + k * step + PULSE]
  }

  // A flash over each box as it lands and each mark as it paints. Marks drawn
  // turned have their boxes in turned units, so they paint without one.
  const painted = [
    ...boxes.map((el, k) => ({ el, at: stages.layout[k][1] })),
    ...timed.filter(({ el }) => !el.hasAttribute('transform')).map(({ el, at }) => ({ el, at: at[1] })),
  ]
  const flashes = painted.map(({ el, at }) => {
    const { x, y, width, height } = el.getBBox()
    const rect = svg('rect', { class: 'dg-scan__flash' })
    setAll(rect, { x: x - 4, y: y - 4, width: width + 8, height: height + 8 })
    return { rect, at }
  })
  // The document flashes too, as the stylesheet repaints it.
  const swap = svg('rect', { class: 'dg-scan__flash' })
  flashes.push({ rect: swap, at: stages.style })
  // Each skill's guides, run out from the edges of its box.
  const guides = nodes.map(({ box: { x, y, w, h } }) =>
    svg('path', {
      class: 'dg-scan__guide',
      d: `M${x} 0V${VIEW.height}M${x + w} 0V${VIEW.height}M0 ${y}H${VIEW.width}M0 ${y + h}H${VIEW.width}`,
    })
  )
  scan.append(...guides, ...flashes.map(({ rect }) => rect), ...pulses)

  let lines: Lines[] = nodes.map(() => STILL)
  /** The skills sit in a list under the drawing, and stay there. */
  let listed = false
  /** Where each skill is now, in pixels from its box. */
  const offsets: Pt[] = nodes.map(() => [0, 0])

  /** Puts skill k `[x, y]` pixels from its box, `lift` of the way up its arc; lifted, it passes over the tag. */
  const place = (k: number, [x, y]: Pt, lift = 0) => {
    offsets[k] = [x, y]
    const { style } = labels[k]
    style.translate = x || y ? `${x.toFixed(1)}px ${y.toFixed(1)}px` : ''
    style.scale = lift ? (1 + lift * GROW).toFixed(3) : ''
    style.zIndex = lift ? '3' : ''
  }
  const unstyled = (raw: boolean) => labels.forEach((el) => el.classList.toggle('is-raw', raw))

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
      if (listed) return label(text, [x, y - 24])
      const [dx, dy] = offsets[k]
      const [ox, oy] = lines[k].over
      return label(text, [(ox + dx) / scale(), (oy + dy) / scale()])
    }
    if (share < stages.hydrate[0]) {
      const inked = timed.filter(({ at }) => share >= at[1]).length
      return label(`paint · ${inked}/${timed.length}`, [VIEW.width - 10, 10])
    }
    return label('hydrate · interactive', [VIEW.width - 10, 10])
  }

  return {
    measure() {
      listed = getComputedStyle(list).position === 'static'
      swap.style.display = listed ? 'none' : ''
      if (listed) {
        lines = nodes.map(() => STILL)
        return
      }
      // Where each skill's text sits in its box, in either face, against where its line is.
      const raw = labels.map((el) => el.classList.contains('is-raw'))
      const names = labels.map((el) => el.querySelector<HTMLElement>('.split-ink .dg-label__name'))
      const read = () =>
        labels.map((el, k): Pt => [el.offsetLeft + (names[k]?.offsetLeft ?? 0), el.offsetTop + (names[k]?.offsetTop ?? 0)])
      unstyled(true)
      const plain = read()
      unstyled(false)
      const styled = read()
      labels.forEach((el, k) => el.classList.toggle('is-raw', raw[k]))
      const line = parseFloat(getComputedStyle(labels[0]).fontSize) * LINE
      const wide = Math.max(...names.map((name) => name?.offsetWidth ?? 0))
      const [left, top] = DOCUMENT
      setAll(swap, { x: left - 8, y: top - 6, width: wide / scale() + 16, height: (labels.length * line) / scale() + 4 })
      lines = labels.map((_, k) => {
        const [x, y] = [DOCUMENT[0] * scale(), DOCUMENT[1] * scale() + k * line]
        return {
          raw: [x - plain[k][0], y - plain[k][1]],
          styled: [x - styled[k][0], y - styled[k][1]],
          over: [styled[k][0], styled[k][1] - RIDE],
        }
      })
    },

    paint(share) {
      marks.paint(share)
      trace.live(false)
      const raw = share < stages.style
      unstyled(raw)
      nodes.forEach(({ split }, k) => {
        split.set(within(share, stages.parse[k]))
        const [start, end] = stages.layout[k]
        const line = raw ? lines[k].raw : lines[k].styled
        const t = within(share, [start, end])
        if (t <= 0 || t >= 1) place(k, t >= 1 ? [0, 0] : line)
        else {
          // Lifted off its line and set down in its box, an arc on the way.
          const away = 1 - easeInOut(t)
          const arc = Math.sin(Math.PI * t)
          place(k, [line[0] * away, line[1] * away - arc * LIFT * Math.hypot(...line)], arc)
        }
        guides[k].style.opacity = Math.sin(Math.PI * t).toFixed(3)
        // The box inks round the skill as it comes in to land.
        boxes[k].style.opacity = within(share, [end - (end - start) * 0.4, end]).toFixed(3)
      })
      flashes.forEach(({ rect, at }) => {
        const t = within(share, [at, at + FLASH])
        rect.style.opacity = t > 0 && t < 1 ? (1 - t).toFixed(3) : '0'
      })
      edges.forEach(({ el, length }, k) => {
        const done = within(share, hydrate(k))
        const live = done > 0 && done < 1
        pulses[k].style.visibility = live ? '' : 'hidden'
        if (!live || length === null) return
        const { x, y } = (el as SVGGeometryElement).getPointAtLength(length * done)
        setAll(pulses[k], { cx: x, cy: y })
      })
      tag(share)
    },

    rest(done) {
      marks.rest()
      unstyled(!done)
      labels.forEach((_, k) => place(k, done ? [0, 0] : lines[k].raw))
      boxes.forEach((box) => (box.style.opacity = ''))
      flashes.forEach(({ rect }) => (rect.style.opacity = '0'))
      guides.forEach((guide) => (guide.style.opacity = '0'))
      pulses.forEach((pulse) => (pulse.style.visibility = 'hidden'))
      trace.live(done)
    },
  }
}
