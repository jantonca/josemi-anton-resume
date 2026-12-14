// Frontend's skills as the page's bare document (page-render.ts): a line
// each down the margin, in the browser's default serif until the stylesheet
// lands. Each skill is laid over its box (Diagram.astro), so its line is
// measured as how far it sits from there, unstyled and styled, and the
// render moves it that far and back. Where the skills sit in a list under
// the drawing they have no lines to leave, and stay where they are.
import type { Pt } from './film-paint'

/** Where the document's first line starts, in the diagram's units: in the margin, clear of the boxes. */
export const DOCUMENT: Pt = [56, 142]
/** The document's line height, in ems. */
const LINE = 1.55
/** How much a skill grows at the top of its lift. */
const GROW = 0.08
/** The tag's height and the gap under it, in pixels, as it rides over a skill. */
const RIDE = 22

/** How far each skill sits from its line, in pixels: unstyled, and once styled. */
interface Lines {
  raw: Pt
  styled: Pt
  /** Over the skill's styled text in its box, for the tag to ride at. */
  over: Pt
}

const STILL: Lines = { raw: [0, 0], styled: [0, 0], over: [0, 0] }

/** Where `el` lies in `label` as laid out, transforms aside, through however many boxes between. */
function offsetIn(el: HTMLElement | null, label: HTMLElement): Pt {
  let [x, y] = [0, 0]
  for (let at: Element | null = el; at instanceof HTMLElement && at !== label; at = at.offsetParent) {
    x += at.offsetLeft
    y += at.offsetTop
  }
  return [x, y]
}

export interface PageDocument {
  /** The skills sit in a list under the drawing, and stay there. */
  listed(): boolean
  /** Reads the lines off the skills as laid out; gives the document's size in pixels, or null when listed. */
  measure(scale: number): { width: number; height: number } | null
  /** Shows every skill unstyled, or styled. */
  unstyle(raw: boolean): void
  /** How far skill k's line is from its box, in pixels, unstyled or styled. */
  lineOf(k: number, raw: boolean): Pt
  /** Puts skill k `[x, y]` pixels from its box, `lift` of the way up its arc; lifted, it passes over the tag. */
  place(k: number, at: Pt, lift?: number): void
  /** Where the tag rides over skill k as it is now, in pixels. */
  rideOver(k: number): Pt
}

export function pageDocument(labels: HTMLElement[], list: HTMLElement): PageDocument {
  let lines: Lines[] = labels.map(() => STILL)
  let listed = false
  /** Where each skill is now, in pixels from its box. */
  const offsets: Pt[] = labels.map(() => [0, 0])
  const unstyle = (raw: boolean) => labels.forEach((el) => el.classList.toggle('is-raw', raw))

  return {
    listed: () => listed,
    unstyle,
    lineOf: (k, raw) => (raw ? lines[k].raw : lines[k].styled),

    measure(scale) {
      listed = getComputedStyle(list).position === 'static'
      if (listed) {
        lines = labels.map(() => STILL)
        return null
      }
      // Where each skill's text sits in its box, in either face, against where its line is.
      const raw = labels.map((el) => el.classList.contains('is-raw'))
      const names = labels.map((el) => el.querySelector<HTMLElement>('.split-ink .dg-label__name'))
      const read = () =>
        labels.map((el, k): Pt => {
          const [x, y] = offsetIn(names[k], el)
          return [el.offsetLeft + x, el.offsetTop + y]
        })
      unstyle(true)
      const plain = read()
      unstyle(false)
      const styled = read()
      // Its size is read styled, whatever face it is in now, so a resize
      // part-way through measures the same as one after.
      const line = parseFloat(getComputedStyle(labels[0]).fontSize) * LINE
      const width = Math.max(...names.map((name) => name?.offsetWidth ?? 0))
      labels.forEach((el, k) => el.classList.toggle('is-raw', raw[k]))
      lines = labels.map((_, k) => {
        const [x, y] = [DOCUMENT[0] * scale, DOCUMENT[1] * scale + k * line]
        return {
          raw: [x - plain[k][0], y - plain[k][1]],
          styled: [x - styled[k][0], y - styled[k][1]],
          over: [styled[k][0], styled[k][1] - RIDE],
        }
      })
      return { width, height: labels.length * line }
    },

    place(k, [x, y], lift = 0) {
      offsets[k] = [x, y]
      const { style } = labels[k]
      style.translate = x || y ? `${x.toFixed(1)}px ${y.toFixed(1)}px` : ''
      style.scale = lift ? (1 + lift * GROW).toFixed(3) : ''
      style.zIndex = lift ? '3' : ''
    },

    rideOver(k) {
      const [x, y] = lines[k].over
      return [x + offsets[k][0], y + offsets[k][1]]
    },
  }
}
