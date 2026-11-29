// How the Education drawing is seen: the sheets' parallel projection
// (projection.ts), centred on the chart's floor. Pure.
import { FLOOR, type P3 } from './chart.ts'
import { projectView, type Pt, type View } from '../projection.ts'

export { boundsOf, fitInto, mixViews, type Box, type Pt, type View } from '../projection.ts'

/** The three views the drawing is turned through. */
export const PLAN: View = { azimuth: 0, tilt: 0 }
export const ISOMETRIC: View = { azimuth: -24, tilt: 57 }
export const ELEVATION: View = { azimuth: 0, tilt: 80 }

/** Screen position of a point, in floor units from the floor's centre, y down. */
export function project(view: View, [x, y, z]: P3): Pt {
  return projectView(view, [x - FLOOR.width / 2, FLOOR.height / 2 - y, z])
}
