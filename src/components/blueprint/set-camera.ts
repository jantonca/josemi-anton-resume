// Where the Selected Work drawings sit on screen. The desk is seen from
// above at an angle, through the stage's perspective, and a drawing on it
// lies at its place, turned a little. Lifting a drawing brings it off the
// desk to face the reader, square and at full size in the middle of the
// stage, so its type renders crisp. Transforms are CSS transforms whose
// origin is the stage's centre; desk positions are pixels on the desk.

export type Pt = [number, number]

export interface View {
  /** How far the desk tips back, in degrees about the stage's horizontal axis. */
  tilt: number
  /** How far it is turned on the desk's own plane, in degrees clockwise. */
  turn: number
  scale: number
  /** The desk point at the stage's centre. */
  x: number
  y: number
}

/** A drawing's centre on the desk and how far it is turned there, in degrees. */
export interface Place {
  x: number
  y: number
  rotate: number
}

export interface Size {
  width: number
  height: number
}

/** A box on the stage, in pixels from its centre. */
export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

const RAD = Math.PI / 180
const f3 = (value: number) => value.toFixed(3)

/** The transform that lays the desk's plane under `view`, seen through `depth` pixels of perspective. */
export function deskTransform(view: View, depth: number): string {
  const { tilt, turn, scale, x, y } = view
  return `perspective(${depth}px) rotateX(${f3(tilt)}deg) rotateZ(${f3(turn)}deg) scale(${f3(scale)}) translate(${f3(-x)}px, ${f3(-y)}px)`
}

/**
 * The transform for a drawing of `size` at `place`, `lift` of the way from
 * lying on the desk (0) to facing the reader (1), seen as the desk is. On
 * the way it rises towards the reader by up to `rise` pixels, clear of the
 * desk; at 1 it is square and at full size.
 */
export function drawingTransform(view: View, place: Place, size: Size, lift: number, depth: number, rise = 0): string {
  const k = 1 - lift
  const up = rise * Math.sin(Math.PI * lift)
  return [
    `perspective(${depth}px)`,
    `translateZ(${f3(up)}px)`,
    `rotateX(${f3(view.tilt * k)}deg)`,
    `rotateZ(${f3(view.turn * k)}deg)`,
    `scale(${f3(view.scale ** k)})`,
    `translate(${f3((place.x - view.x) * k)}px, ${f3((place.y - view.y) * k)}px)`,
    `rotate(${f3(place.rotate * k)}deg)`,
    `translate(${f3(-size.width / 2)}px, ${f3(-size.height / 2)}px)`,
  ].join(' ')
}

/** Where desk point `at` shows on the stage, seen through `depth` pixels of perspective. */
export function project(view: View, at: Pt, depth: number): Pt {
  const px = (at[0] - view.x) * view.scale
  const py = (at[1] - view.y) * view.scale
  const turn = view.turn * RAD
  const qx = px * Math.cos(turn) - py * Math.sin(turn)
  const qy = px * Math.sin(turn) + py * Math.cos(turn)
  const tilt = view.tilt * RAD
  // Tipping the desk back brings its near half towards the reader.
  const toward = qy * Math.sin(tilt)
  const grow = depth / (depth - toward)
  return [qx * grow, qy * Math.cos(tilt) * grow]
}

/** The corners of a drawing of `size` at `place` on the desk. */
export function cornersOf(place: Place, size: Size): Pt[] {
  const a = place.rotate * RAD
  const [c, s] = [Math.cos(a), Math.sin(a)]
  const [w, h] = [size.width / 2, size.height / 2]
  return [
    [-w, -h],
    [w, -h],
    [w, h],
    [-w, h],
  ].map(([x, y]) => [place.x + x * c - y * s, place.y + x * s + y * c])
}

function boundsOf(points: Pt[]): Box {
  const xs = points.map(([x]) => x)
  const ys = points.map(([, y]) => y)
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) }
}

/**
 * The view, at the given tilt and turn, that shows all of `points` as large
 * as fits in `box`, centred in it.
 */
export function frame(points: Pt[], box: Box, angles: Pick<View, 'tilt' | 'turn'>, depth: number): View {
  if (!points.length) throw new Error('Nothing to frame')
  const target = boundsOf(points)
  let view: View = { ...angles, scale: 1, x: (target.left + target.right) / 2, y: (target.top + target.bottom) / 2 }
  // Perspective makes this non-linear, so close in over a few passes.
  for (let pass = 0; pass < 24; pass += 1) {
    const seen = boundsOf(points.map((point) => project(view, point, depth)))
    const fit = Math.min(
      (box.right - box.left) / (seen.right - seen.left),
      (box.bottom - box.top) / (seen.bottom - seen.top)
    )
    // The miss from the box's centre, turned back onto the desk's plane.
    const mx = (box.left + box.right - seen.left - seen.right) / 2
    const my = (box.top + box.bottom - seen.top - seen.bottom) / 2 / Math.cos(view.tilt * RAD)
    const turn = -view.turn * RAD
    const dx = (mx * Math.cos(turn) - my * Math.sin(turn)) / view.scale
    const dy = (mx * Math.sin(turn) + my * Math.cos(turn)) / view.scale
    view = { ...view, scale: view.scale * fit, x: view.x - dx, y: view.y - dy }
  }
  return view
}

/** A view between `a` and `b`, `t` of the way; scale moves evenly in proportion. */
export function mixViews(a: View, b: View, t: number): View {
  const mix = (p: number, q: number) => p + (q - p) * t
  return {
    tilt: mix(a.tilt, b.tilt),
    turn: mix(a.turn, b.turn),
    scale: a.scale * (b.scale / a.scale) ** t,
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
  }
}
