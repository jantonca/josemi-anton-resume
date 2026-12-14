// What every Skills film's render paints with (film-runs.ts): the diagram's
// parts as its render sees them, the painter each way of rendering supplies,
// and the small SVG and timing helpers they share.
import type { Split } from '../split'
import type { Box, Window } from './diagram'

export type Pt = [number, number]

export interface Node {
  split: Split
  box: Box
  at: Window | null
}

export interface Timed {
  el: SVGGraphicsElement
  at: Window
  /** For a line drawn as it renders, its length; others fade in. */
  length: number | null
}

export interface Context {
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

export interface Painter {
  /** Renders a share of the way between pencil and ink, both ends excluded. */
  paint(share: number): void
  /** Takes off what paint set, leaving the film at its start (pencil) or its end (ink). */
  rest(done: boolean): void
  /** Reads what the painter needs from the diagram as laid out; called after layout changes. */
  measure?(): void
}

/** The skill a node is, as its label reads. */
export const nameOf = ({ split }: Node) => split.block.querySelector('.dg-label__name')?.textContent?.trim() ?? ''

/** The share of the render the film's notes take to render, before the diagram gets going. */
export const NOTES = 0.14

const SVG_NS = 'http://www.w3.org/2000/svg'
export const f1 = (value: number) => value.toFixed(1)
export const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
export const within = (share: number, [a, b]: Window) => clamp01((share - a) / (b - a || 1))
export const windowOf = (el: Element): Window | null => {
  const value = el.getAttribute('data-at')
  if (!value) return null
  const [a, b] = value.split(' ').map(Number)
  return [a, b]
}

export function svg<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string> = {}): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, name)
  Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value))
  return el
}

export function setAll(el: Element, attrs: Record<string, number | string>) {
  Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, typeof value === 'number' ? f1(value) : value))
}

/**
 * Inks each timed mark, and each node, within its own window of the render;
 * the rest of the drawing inks with the film's notes.
 */
export function inkInTurn({ ink, nodes, timed, scale }: Context) {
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
