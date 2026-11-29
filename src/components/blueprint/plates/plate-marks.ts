// Path data for the Experience plates' drafting marks: arrowheads, leader and
// flow lines, dimension lines with end ticks, the isometric projection the
// blocks plate is drawn in, and the configurator's orbit and camera. Worked
// out at build time, and again in the browser by the plates' motion.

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

/** Spokes from `inner` to `outer` around (cx, cy), the first straight up. */
export function spokes(count: number, inner: number, outer: number, cx = 0, cy = 0): string {
  return Array.from({ length: count }, (_, k) => {
    const a = (k * 2 * Math.PI) / count - Math.PI / 2
    return `M${r1(cx + inner * Math.cos(a))} ${r1(cy + inner * Math.sin(a))}L${r1(cx + outer * Math.cos(a))} ${r1(cy + outer * Math.sin(a))}`
  }).join('')
}

export interface Orbit {
  cx: number
  cy: number
  rx: number
  ry: number
}

/** The point at `degrees` round an elliptical orbit, `out` units beyond it. */
export function orbitPoint(orbit: Orbit, degrees: number, out = 0): Pt {
  const a = (degrees * Math.PI) / 180
  return [orbit.cx + (orbit.rx + out) * Math.cos(a), orbit.cy + (orbit.ry + out * 0.2) * Math.sin(a)]
}

/** The direction from one point to another, in degrees clockwise from +x. */
export function heading(from: Pt, to: Pt): number {
  return (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI
}

/**
 * A camera's view of a target: its two sight lines and the wedge between
 * them, `spread` degrees either side, reaching `reach` of the way there.
 */
export function viewCone(from: Pt, target: Pt, spread = 13, reach = 1): { lines: string; wedge: string } {
  const [x, y] = from
  const length = Math.hypot(target[0] - x, target[1] - y) * reach
  const ahead = heading(from, target)
  const side = (sign: number): Pt => {
    const a = ((ahead + sign * spread) * Math.PI) / 180
    return [x + length * Math.cos(a), y + length * Math.sin(a)]
  }
  const [a, b] = [side(-1), side(1)]
  return { lines: poly([from, a]) + poly([from, b]), wedge: `${poly([from, a, b])}Z` }
}
