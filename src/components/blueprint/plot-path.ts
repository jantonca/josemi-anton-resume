// An outline the plotter can trace: drawn along its length with a dash, and
// able to say where the pen is at any point along it.

export interface Point {
  x: number
  y: number
}

export interface Contour {
  path: SVGPathElement
  /** Length in the outline's own units, used for the dash. */
  length: number
  /** Length on screen, used to give every contour the same pen speed. */
  pixels: number
  /** Point at progress t (0 to 1) along the outline, in sheet coordinates. */
  at(t: number): Point
}

/**
 * Prepares `path` to be traced. `scale` is screen pixels per outline unit, and
 * `place` maps a point in the outline's units to sheet coordinates.
 */
export function traceContour(path: SVGPathElement, scale: number, place: (x: number, y: number) => Point): Contour {
  const length = path.getTotalLength()
  path.style.strokeDasharray = String(length + 2)

  return {
    path,
    length,
    pixels: length * scale,
    at: (t: number) => {
      const point = path.getPointAtLength(length * t)
      return place(point.x, point.y)
    },
  }
}
