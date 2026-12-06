// The configurator plate's scene: where the car is seen from as it rests
// and once lifted onto the turntable, the options it is configured with,
// how a new paint floods along it, and the screens it ships to. Shared by
// the build (ConfiguratorPlate.astro) and the motion (configurator-motion.ts).
// Pure.
import type { Pt, V3 } from '../projection.ts'
import { sectionAt, type Wheel } from './car-model.ts'
import type { Camera } from './car-render.ts'

/** At rest: the side elevation, standing on the drawing's ground line. */
export const ELEVATION: Camera = { azimuth: 0, tilt: 90, origin: [320, 330], scale: 1 }
/** Lifted: a little above the turntable, drawn smaller so it turns clear of the notes round it. */
export const SHOWROOM: Camera = { azimuth: 0, tilt: 72, origin: [320, 302], scale: 0.88 }
/** The turntable's radius, in the car's units. */
export const PLATTER = 262

/** The camera `share` of the way from the elevation to the showroom, turned to `azimuth`. */
export function liftedTo(share: number, azimuth: number): Camera {
  const mix = (a: number, b: number) => a + (b - a) * share
  return {
    azimuth,
    tilt: mix(ELEVATION.tilt, SHOWROOM.tilt),
    origin: [mix(ELEVATION.origin[0], SHOWROOM.origin[0]), mix(ELEVATION.origin[1], SHOWROOM.origin[1])],
    scale: mix(ELEVATION.scale, SHOWROOM.scale),
  }
}

/** The paint options, as how much ink each lays on, and the spokes on each wheel option. */
export const PAINTS = [0.92, 0.6, 0.32, 0.12]
export const RIMS = [5, 6, 10]

/** Where the leaders start, under the paint swatches and the wheel options. */
export const LEADERS = { paint: [401, 96] as Pt, rims: [106, 98] as Pt }

/** Where the paint leader meets the car: the middle of the roof, over the rear door. */
export const ROOF_MARK = 81
export const roofMark = (): V3 => [ROOF_MARK, 0, sectionAt(ROOF_MARK)[3][1]]

/** Where the wheels leader meets a wheel: its rim, up and ahead of the hub. */
export const rimMark = ({ hub: [x, north, z] }: Wheel): V3 => [x - 12, north, z + 21]

/**
 * A paint flooding along the car from `from` to `to`, out from `start`:
 * at `reach` it has spread that far either way, with a soft front.
 */
export function flood(from: number, to: number, start: number, reach: number, front = 40) {
  return (east: number) => {
    const ahead = (Math.abs(east - start) - reach) / front
    const share = Math.min(1, Math.max(0, 0.5 - ahead))
    const eased = share * share * (3 - 2 * share)
    return from + (to - from) * eased
  }
}

/** How far a flood must reach to cover the car from `start`. */
export const floodReach = (start: number, nose = -222, tail = 220) => Math.max(start - nose, tail - start) + 40

/** The screens the configurators run on: their frames, and the box the car is drawn in on each. */
export interface Screen {
  id: 'web' | 'kiosk' | 'tablet'
  at: Pt
  frame: { width: number; height: number; radius: number }
  view: { left: number; top: number; right: number; bottom: number }
}

export const SCREENS: Screen[] = [
  { id: 'web', at: [288, 394], frame: { width: 100, height: 58, radius: 2 }, view: { left: 6, top: 14, right: 94, bottom: 54 } },
  { id: 'kiosk', at: [404, 386], frame: { width: 38, height: 64, radius: 2 }, view: { left: 5, top: 8, right: 33, bottom: 40 } },
  { id: 'tablet', at: [458, 398], frame: { width: 94, height: 56, radius: 6 }, view: { left: 9, top: 9, right: 85, bottom: 47 } },
]

/** How the screens show the car: a three-quarter view from the front. */
export const THUMBNAIL = { azimuth: 34, tilt: 74 }

/** The box on the plate a screen draws the car in. */
export function screenBox({ at: [x, y], view }: Screen) {
  return { left: x + view.left, top: y + view.top, right: x + view.right, bottom: y + view.bottom }
}
