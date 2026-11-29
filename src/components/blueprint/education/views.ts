// How the Education drawing is seen: a parallel projection, as in a
// technical drawing, turned about the vertical axis (azimuth) and tipped
// from straight down (tilt 0, the plan) towards level (tilt 90, an
// elevation). Pure.
import { FLOOR, type P3 } from './chart.ts'

export type Pt = [number, number]

export interface View {
  /** Turn about the vertical, in degrees; positive turns the floor's east edge away from the reader. */
  azimuth: number
  /** Tip from straight down, in degrees: 0 the plan, 90 level with the floor. */
  tilt: number
}

/** The three views the drawing is turned through. */
export const PLAN: View = { azimuth: 0, tilt: 0 }
export const ISOMETRIC: View = { azimuth: -24, tilt: 57 }
export const ELEVATION: View = { azimuth: 0, tilt: 80 }

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

/** Screen position of a point, in floor units from the floor's centre, y down. */
export function project({ azimuth, tilt }: View, [x, y, z]: P3): Pt {
  const [east, north] = [x - FLOOR.width / 2, FLOOR.height / 2 - y]
  const [a, t] = [(azimuth * Math.PI) / 180, (tilt * Math.PI) / 180]
  const across = east * Math.cos(a) - north * Math.sin(a)
  const away = east * Math.sin(a) + north * Math.cos(a)
  return [across, -(away * Math.cos(t)) - z * Math.sin(t)]
}

export function boundsOf(points: Pt[]): Box {
  const xs = points.map(([x]) => x)
  const ys = points.map(([, y]) => y)
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) }
}

/** The scale and shift that set `bounds` as large as fits in `box`, centred in it. */
export function fitInto(bounds: Box, box: Box) {
  const scale = Math.min(
    (box.right - box.left) / Math.max(1e-6, bounds.right - bounds.left),
    (box.bottom - box.top) / Math.max(1e-6, bounds.bottom - bounds.top)
  )
  return {
    scale,
    x: (box.left + box.right) / 2 - (scale * (bounds.left + bounds.right)) / 2,
    y: (box.top + box.bottom) / 2 - (scale * (bounds.top + bounds.bottom)) / 2,
  }
}

export function mixViews(a: View, b: View, t: number): View {
  return { azimuth: a.azimuth + (b.azimuth - a.azimuth) * t, tilt: a.tilt + (b.tilt - a.tilt) * t }
}
