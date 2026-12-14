// Where the Skills films sit on screen. The films hang one behind another
// down the stage's axis, a gap apart, every one square to it; the camera
// looks down that axis. It dives by moving its pivot along the axis, and
// stands back and turns about the pivot to see the films side on as a
// stack. Transforms are CSS transforms whose origin is the stage's centre;
// a film's points are pixels from its centre, its depth is pixels along the
// axis, negative away from the reader.

export type Pt = [number, number]
export type Pt3 = [number, number, number]

export interface Camera {
  /** The depth on the axis the camera turns about; a film there, with no distance, shows at full size. */
  pivot: number
  /** How far the camera stands back from the pivot, in pixels. */
  distance: number
  /** Turn about the vertical axis, in degrees; positive brings the films' right side towards the reader. */
  yaw: number
  /** Turn about the horizontal axis, in degrees; positive brings their top towards the reader. */
  pitch: number
  /** A shift across the stage, in pixels at the distance. */
  x: number
  y: number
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
/** How much of its miss a centring pass makes up, so near points can't make it overshoot. */
const CENTRING = 0.5
const f3 = (value: number) => value.toFixed(3)

/** The camera square to the axis with the film at `depth` filling the stage at full size. */
export function facing(depth: number): Camera {
  return { pivot: depth, distance: 0, yaw: 0, pitch: 0, x: 0, y: 0 }
}

/** The CSS transform for a film of `size` at `depth`, seen by `camera` through `perspective` pixels. */
export function filmTransform(camera: Camera, depth: number, size: Size, perspective: number): string {
  const { pivot, distance, yaw, pitch, x, y } = camera
  return [
    `perspective(${perspective}px)`,
    `translate3d(${f3(x)}px, ${f3(y)}px, ${f3(-distance)}px)`,
    `rotateX(${f3(pitch)}deg)`,
    `rotateY(${f3(yaw)}deg)`,
    `translateZ(${f3(depth - pivot)}px)`,
    `translate(${f3(-size.width / 2)}px, ${f3(-size.height / 2)}px)`,
  ].join(' ')
}

/** Where a film's point lands before perspective: across, down, and its depth from the reader's plane. */
export function toCamera(camera: Camera, [px, py, depth]: Pt3): Pt3 {
  const z = depth - camera.pivot
  const yaw = camera.yaw * RAD
  const x1 = px * Math.cos(yaw) + z * Math.sin(yaw)
  const z1 = -px * Math.sin(yaw) + z * Math.cos(yaw)
  const pitch = camera.pitch * RAD
  const y2 = py * Math.cos(pitch) - z1 * Math.sin(pitch)
  const z2 = py * Math.sin(pitch) + z1 * Math.cos(pitch)
  return [x1 + camera.x, y2 + camera.y, z2 - camera.distance]
}

/** Where a film's point shows on the stage, as the transform puts it. */
export function project(camera: Camera, point: Pt3, perspective: number): Pt {
  const [x, y, z] = toCamera(camera, point)
  const w = 1 - z / perspective
  return [x / w, y / w]
}

/** The corners of a film of `size` at `depth`. */
export function cornersAt(depth: number, size: Size): Pt3[] {
  const [w, h] = [size.width / 2, size.height / 2]
  return [
    [-w, -h, depth],
    [w, -h, depth],
    [w, h, depth],
    [-w, h, depth],
  ]
}

function boundsOf(points: Pt[]): Box {
  const xs = points.map(([x]) => x)
  const ys = points.map(([, y]) => y)
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) }
}

/**
 * The camera, turned by `yaw` and `pitch` about the middle of `points`, that
 * shows them all as large as fits in `box`, centred in it.
 */
export function frame(points: Pt3[], box: Box, angles: Pick<Camera, 'yaw' | 'pitch'>, perspective: number): Camera {
  if (!points.length) throw new Error('Nothing to frame')
  const depths = points.map(([, , depth]) => depth)
  const pivot = (Math.min(...depths) + Math.max(...depths)) / 2
  const [boxWidth, boxHeight] = [box.right - box.left, box.bottom - box.top]

  /** The camera standing `distance` back, shifted so what it sees is centred in the box. */
  const centred = (distance: number): Camera => {
    let camera: Camera = { ...angles, pivot, distance, x: 0, y: 0 }
    // A shift moves near points further than far ones, so close in on the
    // centre over a few passes, a little at a time.
    const step = (CENTRING * (perspective + distance)) / perspective
    for (let pass = 0; pass < 32; pass += 1) {
      const seen = boundsOf(points.map((point) => project(camera, point, perspective)))
      camera = {
        ...camera,
        x: camera.x + ((box.left + box.right - seen.left - seen.right) / 2) * step,
        y: camera.y + ((box.top + box.bottom - seen.top - seen.bottom) / 2) * step,
      }
    }
    return camera
  }
  /** How much of the box the stack fills, the way it fills most; past the reader counts as too close. */
  const fill = (camera: Camera) => {
    if (points.some((point) => toCamera(camera, point)[2] > perspective * 0.9)) return Infinity
    const seen = boundsOf(points.map((point) => project(camera, point, perspective)))
    return Math.max((seen.right - seen.left) / boxWidth, (seen.bottom - seen.top) / boxHeight)
  }

  // Standing back only ever shrinks the stack, so search for where it just fills the box.
  let [near, far] = [0, perspective]
  while (fill(centred(far)) > 1) far *= 2
  for (let pass = 0; pass < 40; pass += 1) {
    const middle = (near + far) / 2
    if (fill(centred(middle)) > 1) near = middle
    else far = middle
  }
  return centred(far)
}

/** A camera between `a` and `b`, `t` of the way. */
export function mixCameras(a: Camera, b: Camera, t: number): Camera {
  const mix = (p: number, q: number) => p + (q - p) * t
  return {
    pivot: mix(a.pivot, b.pivot),
    distance: mix(a.distance, b.distance),
    yaw: mix(a.yaw, b.yaw),
    pitch: mix(a.pitch, b.pitch),
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
  }
}
