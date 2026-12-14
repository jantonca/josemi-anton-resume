// The configurators plate's scene. A turntable in plan, the car on its
// platter, and round the platter a ring of stills, one every 20°, each the
// car as seen from that bearing, fanned with their ground lines outward like
// views folded out round a plan. A camera stands at six o'clock: the still in
// front of it, at the gate, is the one the viewer beside the disc shows. The
// camera can also leave the gate and orbit the car, for a car drawn live.
// Shared by the build (TurntablePlate.astro), the session the plate acts out
// (spin-session.ts) and its motion (turntable-motion.ts). Pure.
import { projectView, type Pt, type V3 } from '../projection.ts'
import type { CarModel } from './car-model.ts'
import type { Camera } from './car-render.ts'
import { r1 } from './plate-marks.ts'

export const DISC = { centre: [200, 222] as Pt, platter: 146, ring: 174, rim: 196, orbit: 216 }
export const STILLS = 18
export const STEP = 360 / STILLS
/** A still's frame, centred on the turntable's centre, and how far above level its camera looks down. */
export const STILL = { width: 58, height: 30, tilt: 82, pad: 2 }
/** The platter's turn at rest, in degrees clockwise: the gate shows the car from the front three-quarters. */
export const REST_TURN = -40
/** The stills' ids, which the viewer and the still in flight to it use. */
export const stillId = (k: number) => `plate-configurators-still-${k}`

/** The viewer: its screen, and how much larger than a still it shows one. */
export const VIEWER = { left: 424, top: 108, width: 204, height: 132, zoom: 3.3 }
export const VIEWER_CENTRE: Pt = [VIEWER.left + VIEWER.width / 2, VIEWER.top + VIEWER.height / 2]
/** The dial under the viewer that shows the bearing seen. */
export const DIAL = { cx: VIEWER_CENTRE[0], cy: 262, rx: 46, ry: 8 }

/** The paints, as how much ink each lays on, and where their swatches sit. */
export const PAINTS = [0.86, 0.58, 0.32, 0.1]
export const SWATCH = { left: 438, y: 344, gap: 30, r: 10 }
export const swatchAt = (k: number): Pt => [SWATCH.left + k * SWATCH.gap, SWATCH.y]

const RAD = Math.PI / 180
const mod = (n: number, m: number) => ((n % m) + m) % m

/** The point `r` from the turntable's centre, `angle` degrees clockwise from three o'clock. */
export function onDisc(angle: number, r: number): Pt {
  const [cx, cy] = DISC.centre
  return [r1(cx + r * Math.cos(angle * RAD)), r1(cy + r * Math.sin(angle * RAD))]
}

/**
 * Where still `k` sits on the platter before it turns, and its own turn:
 * taken from bearing `k` steps round, it sits on that side of the car, so
 * the still at six o'clock is the one taken from there, upright.
 */
export function stillPlace(k: number): { at: Pt; turn: number } {
  const azimuth = k * STEP
  return { at: onDisc(90 + azimuth, DISC.ring), turn: azimuth }
}

/** The still at the gate with the platter turned `turn` degrees. */
export const gateOf = (turn: number) => mod(Math.round(-turn / STEP), STILLS)

/** Where the camera stands `offset` degrees round its orbit from six o'clock, and the way it faces. */
export function cameraAt(offset: number): { at: Pt; heading: number } {
  return { at: onDisc(90 + offset, DISC.orbit), heading: 270 + offset }
}

/** The bearing the camera sees the car from, `offset` degrees round its orbit, the platter at rest. */
export const liveAzimuth = (offset: number) => offset - REST_TURN

/**
 * The camera every still is taken with: one scale for every bearing and for
 * every car given, and the turntable's centre in the middle of the frame, so
 * the car turns in place from still to still and keeps its size against the
 * other car.
 */
export function stillCamera(models: CarModel[]): (azimuth: number) => Camera {
  const points = models.flatMap((model) => [
    ...model.vertices,
    ...model.wheels.map(({ hub }) => [hub[0], hub[1], 0] as V3),
  ])
  let across = 0
  let top = Infinity
  let bottom = -Infinity
  for (let azimuth = 0; azimuth < 360; azimuth += 5) {
    for (const p of points) {
      const [x, y] = projectView({ azimuth, tilt: STILL.tilt }, p)
      across = Math.max(across, Math.abs(x))
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  }
  const scale = Math.min((STILL.width / 2 - STILL.pad) / across, (STILL.height - 2 * STILL.pad) / (bottom - top))
  const origin: Pt = [0, -scale * ((top + bottom) / 2)]
  return (azimuth) => ({ azimuth, tilt: STILL.tilt, origin, scale })
}

/** How a still is placed in the viewer. */
export const VIEWER_PLACE = `translate(${VIEWER_CENTRE[0]} ${VIEWER_CENTRE[1]}) scale(${VIEWER.zoom})`

/** The point on the dial for a view from `azimuth`, the dial's near edge being the view from six o'clock. */
export function dialPoint(azimuth: number): Pt {
  const a = (90 + azimuth + REST_TURN) * RAD
  return [r1(DIAL.cx + DIAL.rx * Math.cos(a)), r1(DIAL.cy + DIAL.ry * Math.sin(a))]
}
