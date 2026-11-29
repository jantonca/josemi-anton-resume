// Path data for the Experience plates' drafting marks, worked out at build
// time: arrowheads, leader and flow lines, dimension lines with end ticks,
// and the isometric projection the blocks plate is drawn in.

export type Pt = [number, number]

export const r1 = (value: number) => Math.round(value * 10) / 10

/** Path data through `points`, open. */
export function poly(points: Pt[]): string {
  return points.map(([x, y], index) => `${index ? 'L' : 'M'}${r1(x)} ${r1(y)}`).join('')
}

/** A closed arrowhead with its tip at the end of `points`, pointing the way the last leg runs. */
export function headOf(points: Pt[], size = 7): string {
  const [x, y] = points[points.length - 1]
  const [px, py] = points[points.length - 2]
  const length = Math.hypot(x - px, y - py) || 1
  const ux = (x - px) / length
  const uy = (y - py) / length
  const bx = x - ux * size
  const by = y - uy * size
  const wx = -uy * size * 0.36
  const wy = ux * size * 0.36
  return `M${r1(x)} ${r1(y)}L${r1(bx + wx)} ${r1(by + wy)}L${r1(bx - wx)} ${r1(by - wy)}Z`
}

export interface Dimension {
  /** The line and the tick across each end. */
  d: string
  /** Where its value goes. */
  mid: { x: number; y: number }
}

/** A dimension line from a to b with a slanted tick across each end, as the sheets' notes draw them. */
export function dimension(a: Pt, b: Pt, tick = 4): Dimension {
  const [x1, y1] = a
  const [x2, y2] = b
  const length = Math.hypot(x2 - x1, y2 - y1) || 1
  // Ticks lean 45° across the line.
  const ux = (x2 - x1) / length
  const uy = (y2 - y1) / length
  const tx = (ux - uy) * tick * 0.7
  const ty = (uy + ux) * tick * 0.7
  const slash = (x: number, y: number) => `M${r1(x - tx)} ${r1(y - ty)}L${r1(x + tx)} ${r1(y + ty)}`
  return {
    d: `M${r1(x1)} ${r1(y1)}L${r1(x2)} ${r1(y2)}${slash(x1, y1)}${slash(x2, y2)}`,
    mid: { x: r1((x1 + x2) / 2), y: r1((y1 + y2) / 2) },
  }
}

const COS30 = Math.cos(Math.PI / 6)

/**
 * An isometric view with its ground origin at (ox, oy): x runs down to the
 * right, y down to the left, z straight up.
 */
export function isometric(ox: number, oy: number) {
  const at = (x: number, y: number, z = 0): Pt => [ox + (x - y) * COS30, oy + (x + y) * 0.5 - z]
  return {
    at,
    /** A transform that lays flat 2D drawing onto the ground plane, lifted by z. */
    plane: (z = 0) => `matrix(${r1(COS30 * 1000) / 1000} 0.5 ${-r1(COS30 * 1000) / 1000} 0.5 ${r1(ox)} ${r1(oy - z)})`,
  }
}
