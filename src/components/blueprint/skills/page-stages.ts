// When each stage of Frontend's render runs (page-render.ts), as shares of
// the film's render from 0 to 1, in the order a browser runs them: the
// document streams in and is parsed, the stylesheet lands, layout places
// each element, paint inks the rest, and the page hydrates, done a moment
// before the render is, so it is seen to arrive. Lines stream in and are
// laid out one after another, in document order.
import type { Window } from './diagram'

export interface PageStages {
  /** When each line of the document streams in. */
  parse: Window[]
  /** When the stylesheet lands and the font swaps. */
  style: number
  /** When each line is laid out: lifted off the document into its box. */
  layout: Window[]
  /** The marks the drawing times for paint lie in here. */
  paint: Window
  /** When the page hydrates; at its end the page answers the pointer. */
  hydrate: Window
}

/** The stages for a document of `lines` lines. */
export function pageStages(lines: number): PageStages {
  if (lines < 1) throw new Error('A page needs a line to render')
  const inTurn = ([from, to]: Window, each: number): Window[] => {
    const step = lines > 1 ? (to - from - each) / (lines - 1) : 0
    return Array.from({ length: lines }, (_, k) => [from + k * step, from + k * step + each] as Window)
  }
  return {
    parse: inTurn([0.05, 0.23], 0.05),
    style: 0.26,
    layout: inTurn([0.3, 0.64], 0.11),
    paint: [0.6, 0.86],
    hydrate: [0.84, 0.95],
  }
}
