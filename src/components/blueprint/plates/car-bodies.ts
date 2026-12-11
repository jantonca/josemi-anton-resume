// The bodies the configurator plates' cars are lofted from (car-model.ts):
// each its roofline, beltline and plan read off a side elevation, its
// wheels, glass and panel lines. Units are the plates' own, about 95 to the
// metre, east along the car from the turntable's centre (nose west), up from
// the ground. Pure data.

/** Points along the car, east and a value there: read piecewise linear, held at the ends. */
export type Profile = [number, number][]

export interface Body {
  halfWidth: number
  wheel: { centres: number[]; radius: number; arch: number; track: number; width: number }
  /** The underside's height between the arches. */
  clearance: Profile
  /** Roofline and beltline in side elevation. */
  top: Profile
  belt: Profile
  /** How the body narrows to its ends in plan, as a share of its half width. */
  plan: Profile
  /** How wide the top is, as a share of the body: the hood's crown, then the cabin's tumblehome. */
  crown: Profile
  nose: { x: number; bottom: number }
  tail: { x: number; bottom: number }
  /** Stations either side of the B-pillar, so the side glass stops there. */
  pillar: number[]
  /** Glass, by where a face's middle lies along the car. */
  windscreen: number[]
  backlight: number[]
  sideGlass: number[][]
  /** An open tray, by where a face's middle lies along the car: its floor, seen from above, is in shadow. */
  tray?: number[]
  /** Panel lines in side elevation, east and up, drawn on both sides. */
  panelLines: Profile[]
}

/** The Lexus NX's kind of car: a crossover, 4.66 m long. */
export const CROSSOVER: Body = {
  halfWidth: 88,
  wheel: { centres: [-131, 126], radius: 34, arch: 44, track: 82, width: 24 },
  clearance: [[0, 18]],
  top: [
    [-222, 62], [-216, 74], [-206, 79], [-180, 83], [-150, 87], [-120, 91], [-88, 95], [-52, 124], [-16, 152],
    [20, 159], [60, 162], [110, 163], [156, 157], [182, 149], [200, 134], [210, 117], [217, 98], [220, 90],
  ],
  belt: [
    [-222, 58], [-216, 70], [-206, 76], [-180, 80], [-150, 84], [-120, 88], [-88, 93], [200, 97], [210, 97],
    [217, 95], [220, 86],
  ],
  plan: [
    [-222, 0.74], [-216, 0.86], [-206, 0.93], [-180, 0.98], [-150, 1], [180, 1], [200, 0.98], [210, 0.95],
    [217, 0.9], [220, 0.84],
  ],
  crown: [[-88, 0.84], [-52, 0.8], [-16, 0.73], [182, 0.73], [200, 0.76], [210, 0.82], [220, 0.84]],
  nose: { x: -222, bottom: 30 },
  tail: { x: 220, bottom: 26 },
  pillar: [28, 40],
  windscreen: [-88, -16],
  backlight: [156, 200],
  sideGlass: [[-52, 28], [40, 200]],
  panelLines: [
    [[-80, 92], [-80, 22]],
    [[34, 95], [34, 22]],
    [[128, 95], [126, 82], [116, 72], [100, 66], [90, 62]],
    [[2, 77], [18, 77]],
    [[98, 79], [114, 79]],
    [[-88, 27], [82, 27]],
    [[-214, 36], [-190, 36]],
    // Headlamp, tail lamp, mirror.
    [[-220, 64], [-206, 71], [-188, 74], [-178, 74], [-182, 66], [-198, 64], [-212, 61], [-220, 60]],
    [[208, 112], [218, 96], [219, 84], [206, 90], [208, 112]],
    [[-70, 94], [-64, 104], [-50, 102], [-52, 93]],
  ],
}

/**
 * The Toyota HiLux's kind of car: a double-cab ute, 5.3 m long, with an open
 * tray. Higher off the ground, with a flat hood, an upright cab and the
 * tray's rail well below the roof.
 */
export const UTE: Body = {
  halfWidth: 88,
  wheel: { centres: [-168, 124], radius: 37, arch: 47, track: 80, width: 26 },
  // Sills under the cab, and the tray's floor higher, over the chassis.
  clearance: [[-240, 34], [100, 34], [104, 50]],
  top: [
    [-253, 92], [-250, 104], [-244, 110], [-230, 113], [-180, 117], [-120, 120], [-104, 122], [-56, 166],
    [-40, 170], [40, 171], [92, 169], [98, 166], [102, 113], [106, 112], [246, 112], [251, 106],
  ],
  belt: [
    [-253, 88], [-250, 100], [-244, 106], [-230, 109], [-180, 113], [-120, 116], [-104, 118], [-60, 122],
    [98, 124], [102, 110], [246, 110], [251, 104],
  ],
  plan: [[-253, 0.88], [-248, 0.96], [-236, 1], [246, 1], [251, 0.98]],
  crown: [[-104, 0.9], [-56, 0.8], [98, 0.8], [101, 0.97]],
  nose: { x: -253, bottom: 36 },
  tail: { x: 251, bottom: 50 },
  pillar: [2, 8],
  windscreen: [-104, -56],
  // The cab's back window, on the face where the roof drops to the tray.
  backlight: [97, 103],
  sideGlass: [[-90, 2], [8, 92]],
  tray: [103, 252],
  panelLines: [
    [[-112, 118], [-112, 40]],
    [[5, 122], [5, 40]],
    [[96, 124], [96, 88], [86, 78]],
    [[104, 110], [104, 54]],
    [[-112, 40], [70, 40]],
    [[-40, 112], [-24, 112]],
    [[50, 114], [66, 114]],
    // Headlamp, tail lamp, mirror.
    [[-252, 96], [-240, 104], [-218, 108], [-214, 100], [-236, 94], [-252, 90]],
    [[246, 108], [250, 103], [250, 72], [246, 72], [246, 108]],
    [[-96, 124], [-90, 134], [-76, 132], [-78, 122]],
  ],
}
