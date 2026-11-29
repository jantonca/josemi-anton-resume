// The geometry of the About sheet's gear train: spur gears that share one
// module, laid out from a driver so that each meshes with the one it hangs
// from, tooth into gap. Angles are in degrees, clockwise on screen (SVG's y
// points down), with 0 pointing right.

export interface GearSpec {
  teeth: number
  /** Index of an earlier gear this one meshes with. The first gear drives. */
  meshes?: number
  /** Direction from that gear's centre to this one's. */
  at?: number
}

export interface Gear {
  teeth: number
  x: number
  y: number
  pitch: number
  tip: number
  root: number
  /** Turn that puts a gap where this gear meets the one it meshes with. */
  phase: number
  /** Turns per turn of the driver; negative turns the other way. */
  ratio: number
  /** Index of the gear this one meshes with, or -1 for the driver. */
  meshes: number
}

/** Pressure angle of the straight flanks; lower than 20° keeps small gears' roots open. */
const PRESSURE = (14.5 * Math.PI) / 180
/** Tooth thickness at the pitch circle, as a share of the circular pitch. */
const THICKNESS = 0.48

const rad = (deg: number) => (deg * Math.PI) / 180
const deg = (rad: number) => (rad * 180) / Math.PI
const frac = (value: number) => value - Math.floor(value)

export function radii(teeth: number, module: number) {
  const pitch = (module * teeth) / 2
  return { pitch, tip: pitch + module, root: pitch - 1.25 * module }
}

export function layoutTrain(specs: GearSpec[], module: number): Gear[] {
  const gears: Gear[] = []
  specs.forEach((spec, index) => {
    const own = { teeth: spec.teeth, ...radii(spec.teeth, module) }
    if (index === 0) {
      gears.push({ ...own, x: 0, y: 0, phase: 0, ratio: 1, meshes: -1 })
      return
    }
    const parent = spec.meshes === undefined ? undefined : gears[spec.meshes]
    if (!parent || spec.meshes === undefined) {
      throw new Error(`Gear ${index} must mesh with an earlier gear`)
    }
    const at = rad(spec.at ?? 0)
    const distance = parent.pitch + own.pitch
    // Where the parent's teeth sit at the contact point, in teeth: 0 is a
    // tooth's centre. This gear turns so a gap's centre faces that tooth.
    const offset = frac(((at - rad(parent.phase)) * parent.teeth) / (2 * Math.PI))
    const phase = at + Math.PI - ((2 * Math.PI) / spec.teeth) * (0.5 - offset)
    gears.push({
      ...own,
      x: parent.x + distance * Math.cos(at),
      y: parent.y + distance * Math.sin(at),
      phase: deg(phase),
      ratio: (-parent.ratio * parent.teeth) / spec.teeth,
      meshes: spec.meshes,
    })
  })
  return gears
}

/** The toothed outline of a gear centred on 0,0, with a tooth centred at 0°. */
export function toothOutline(teeth: number, module: number): string {
  const { tip, root } = radii(teeth, module)
  const step = (2 * Math.PI) / teeth
  const thickness = THICKNESS * Math.PI * module
  const flank = Math.tan(PRESSURE) * module
  const tipHalf = (thickness - 2 * flank) / 2 / tip
  const rootHalf = (thickness + 2 * 1.25 * flank) / 2 / root
  const point = (r: number, a: number) => `${round(r * Math.cos(a))} ${round(r * Math.sin(a))}`

  let d = ''
  for (let k = 0; k < teeth; k++) {
    const c = k * step
    d += `${k === 0 ? 'M' : 'L'}${point(root, c - rootHalf)}`
    d += `L${point(tip, c - tipHalf)}`
    d += `A${round(tip)} ${round(tip)} 0 0 1 ${point(tip, c + tipHalf)}`
    d += `L${point(root, c + rootHalf)}`
    d += `A${round(root)} ${round(root)} 0 0 1 ${point(root, c + step - rootHalf)}`
  }
  return `${d}Z`
}

/** A point `beyond` past the gear's tips, in direction `at`: where its balloon sits. */
export function beyondTips(gear: Gear, at: number, beyond: number) {
  const a = rad(at)
  return { x: gear.x + (gear.tip + beyond) * Math.cos(a), y: gear.y + (gear.tip + beyond) * Math.sin(a) }
}

/** Bounding box of the train's tips. */
export function bounds(gears: Gear[]) {
  const xs = gears.flatMap((g) => [g.x - g.tip, g.x + g.tip])
  const ys = gears.flatMap((g) => [g.y - g.tip, g.y + g.tip])
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) }
}

const round = (value: number) => Math.round(value * 100) / 100
