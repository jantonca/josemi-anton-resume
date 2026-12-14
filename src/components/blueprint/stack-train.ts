// The About sheet's stack, drawn as a gear train: Frontend Architecture
// drives, and every other technology meshes into it. `part` is the item in
// the skills list; `note` is the direction of its numbered balloon.
import type { GearSpec } from './gear-train'

/** Drawing units per module: every gear's pitch radius is 3 × its teeth. */
export const STACK_MODULE = 6
/** A balloon's radius, and how far past its gear's tips it sits. */
export const BALLOON_R = 11
export const BALLOON_GAP = 30

export const STACK_TRAIN: (GearSpec & { part: number; note: number })[] = [
  { part: 5, teeth: 32, note: 38 },
  { part: 0, teeth: 22, meshes: 0, at: 195, note: 195 },
  { part: 1, teeth: 20, meshes: 0, at: -38, note: -78 },
  { part: 2, teeth: 14, meshes: 2, at: 35, note: -20 },
  { part: 3, teeth: 14, meshes: 1, at: 255, note: 205 },
  { part: 4, teeth: 12, meshes: 1, at: 135, note: 110 },
  { part: 6, teeth: 18, meshes: 0, at: 108, note: 165 },
  { part: 7, teeth: 12, meshes: 3, at: 100, note: 40 },
]
