// How the sheets' 3D drawings are seen: a parallel projection, as in a
// technical drawing, turned about the vertical axis (azimuth) and tipped
// from straight down (tilt 0, the plan) towards level (tilt 90, an
// elevation). Points are east, north and up from the drawing's centre.
// Pure, so the build draws what the browser draws.

export type Pt = [number, number]
export type V3 = [number, number, number]

export interface View {
  /** Turn about the vertical, in degrees; positive turns the east edge away from the reader. */
  azimuth: number
  /** Tip from straight down, in degrees: 0 the plan, 90 level with the floor. */
  tilt: number
}

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

const RAD = Math.PI / 180

/** Screen position of a point, in the drawing's units from its centre, y down. */
export function projectView({ azimuth, tilt }: View, [east, north, up]: V3): Pt {
  const [a, t] = [azimuth * RAD, tilt * RAD]
  const across = east * Math.cos(a) - north * Math.sin(a)
  const away = east * Math.sin(a) + north * Math.cos(a)
  return [across, -(away * Math.cos(t)) - up * Math.sin(t)]
}

/** The unit vector from the drawing towards the reader: larger dot products are nearer. */
export function towardReader({ azimuth, tilt }: View): V3 {
  const [a, t] = [azimuth * RAD, tilt * RAD]
  // Straight up in the plan, swinging to the reader's side of the floor as the view tips.
  return [-Math.sin(t) * Math.sin(a), -Math.sin(t) * Math.cos(a), Math.cos(t)]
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
