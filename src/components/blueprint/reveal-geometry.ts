// Shapes for the Selected Work renders that aren't a plain circle or sweep:
// a terminal printing its output line by line, and a page peeled back from
// its corner. Sizes are a sheet's pixels; points run from its top left.

export type Pt = [number, number]

const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1]

/** The part of a convex `polygon` where n · p ≥ c, its points in the same order. */
export function clipToSide(polygon: Pt[], n: Pt, c: number): Pt[] {
  const out: Pt[] = []
  polygon.forEach((point, index) => {
    const next = polygon[(index + 1) % polygon.length]
    const [a, b] = [dot(n, point) - c, dot(n, next) - c]
    if (a >= 0) out.push(point)
    if ((a >= 0) !== (b >= 0)) {
      const t = a / (a - b)
      out.push([point[0] + (next[0] - point[0]) * t, point[1] + (next[1] - point[1]) * t])
    }
  })
  return out
}

export interface Printout {
  /** Everything printed: the rows done and the current one up to the caret. */
  shape: Pt[]
  caret: { x: number; y: number; height: number }
}

/** A sheet printed `share` of the way, a row at a time, left to right. */
export function printed(width: number, height: number, rows: number, share: number): Printout {
  const run = Math.min(1, Math.max(0, share)) * rows
  const row = Math.min(rows - 1, Math.floor(run))
  const across = (run - row) * width
  const tall = height / rows
  const [top, bottom] = [row * tall, (row + 1) * tall]
  return {
    shape: [
      [0, 0],
      [width, 0],
      [width, top],
      [across, top],
      [across, bottom],
      [0, bottom],
    ],
    caret: { x: across, y: top, height: tall },
  }
}

export interface Peel {
  /** What of the page still lies flat. */
  flat: Pt[]
  /** The part peeled back, folded over onto the page. */
  flap: Pt[]
  /** Where the fold crosses the page, if it does. */
  fold: Pt[]
  /** The way the fold travels, from the corner across the page. */
  heading: Pt
}

/**
 * Which way the fold travels, in degrees up from straight left, as the turn
 * starts and ends: the foot of the page leads, like a page turned in a book.
 */
const FOLD_START = 16
const FOLD_END = 5

/** A page `share` of the way turned over from its right edge, foot first. */
export function peel(width: number, height: number, share: number): Peel {
  const p = Math.min(1, Math.max(0, share))
  const angle = ((FOLD_START + (FOLD_END - FOLD_START) * p) * Math.PI) / 180
  const heading: Pt = [-Math.cos(angle), -Math.sin(angle)]
  const corner: Pt = [width, height]
  // The far corner is the last to go.
  const reach = width * Math.cos(angle) + height * Math.sin(angle)
  const line = dot(heading, corner) + p * reach
  const page: Pt[] = [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ]
  const flat = clipToSide(page, heading, line)
  const peeled = clipToSide(page, [-heading[0], -heading[1]], -line)
  const flap = peeled.map(([x, y]): Pt => {
    const across = 2 * (line - dot(heading, [x, y]))
    return [x + across * heading[0], y + across * heading[1]]
  })
  const fold = flat.filter((point) => Math.abs(dot(heading, point) - line) < 1e-6)
  return { flat, flap, fold, heading }
}
