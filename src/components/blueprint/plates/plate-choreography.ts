// Each plate's motion, by the id its drawing gives Plate.astro.
import { blocks } from './blocks-motion'
import { configurator } from './configurator-motion'
import { layout } from './layout-motion'
import { migration } from './migration-motion'
import { pipeline } from './pipeline-motion'
import { createPlateMotion, type Choreographer, type PlateMotion } from './plate-motion'

const CHOREOGRAPHY: Record<string, Choreographer> = { blocks, configurator, layout, migration, pipeline }

/** The motion for `plate`, or null for a drawing that has none. */
export function plateMotion(plate: HTMLElement): PlateMotion | null {
  const choreographer = CHOREOGRAPHY[plate.dataset.plate ?? '']
  return choreographer ? createPlateMotion(plate, choreographer) : null
}
