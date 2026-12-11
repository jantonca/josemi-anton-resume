// The session the configurators plate acts out, as a function of time, for
// its two products in turn. Lexus Crafted NX spins a car of
// pre-rendered stills: the camera stays at the gate while a cursor drags the
// viewer and the platter clicks round a still at a time; a new paint shows
// in the viewer at once and echoes round the ring, every still remade. Then
// the stills clear for Toyota For You's HiLux, drawn live: the car stays put,
// the camera leaves the gate and orbits it as the cursor drags, and a new
// paint changes the one view there is. The stills come back and the round
// ends as it began. Every value is worked out from the time alone, so the
// round loops without a seam and reduced motion shows its first moment.
// Pure.
import { retype, type Pt } from './plate-marks.ts'
import { DISC, PAINTS, REST_TURN, STEP, STILLS, VIEWER, VIEWER_CENTRE, gateOf, onDisc, swatchAt } from './spin-scene.ts'

export type Product = 'nx' | 'hilux'
export const PRODUCTS: Record<Product, { brand: string; name: string; method: string }> = {
  nx: { brand: 'lexus', name: 'Crafted NX', method: 'pre-rendered stills' },
  hilux: { brand: 'toyota', name: 'For You · HiLux', method: 'rendered live' },
}

/** Pixels of drag for each still the platter clicks on, and degrees of orbit for each pixel. */
const PER_STILL = 18
const ORBIT_PER_PX = 1.25
/** Seconds between neighbouring stills as a wave runs round the ring, and for each to fade. */
const ECHO = 0.06
const CLEAR = 0.05
const FADE = 0.25
/** Seconds a still's frame stays lit as it is remade. */
const LIT = 0.3

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))
const share = (t: number, from: number, to: number) => clamp01((t - from) / (to - from))
const smooth = (u: number) => u * u * (3 - 2 * u)
const easeInOut = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2)
/** A hand's drag: gentler than a move, so a live car never swings too fast to follow. */
const dragEase = (u: number) => (1 - Math.cos(Math.PI * u)) / 2
const lerp = (a: number, b: number, u: number) => a + (b - a) * u
const mix = (a: Pt, b: Pt, u: number): Pt => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)]
/** Up between `from` and `to`, held, then down between `downFrom` and `downTo`. */
const bump = (t: number, from: number, to: number, downFrom: number, downTo: number) =>
  smooth(share(t, from, to)) * (1 - smooth(share(t, downFrom, downTo)))
/** Steps apart round the ring. */
const apart = (a: number, b: number) => {
  const d = Math.abs(a - b) % STILLS
  return Math.min(d, STILLS - d)
}

// ---------- The script ----------

/** Where the cursor drags from in the viewer, right and left of its middle. */
const GRAB = { right: [592, 176] as Pt, left: [470, 176] as Pt }

interface Drag {
  product: Product
  from: number
  to: number
  /** Pixels, right positive. */
  dx: number
}

/** The drags, each a whole number of stills for the NX. */
const DRAGS: Drag[] = [
  { product: 'nx', from: 1.8, to: 3.2, dx: -4 * PER_STILL },
  { product: 'nx', from: 5.3, to: 7.3, dx: 8 * PER_STILL },
  { product: 'hilux', from: 11.9, to: 13.5, dx: -120 },
  { product: 'hilux', from: 15.3, to: 17.2, dx: 150 },
]

/** The paints chosen, and when each swatch is clicked. */
const CHOICES: { product: Product; at: number; paint: number }[] = [
  { product: 'nx', at: 4.0, paint: 0 },
  { product: 'nx', at: 8.2, paint: 2 },
  { product: 'hilux', at: 14.3, paint: 0 },
  { product: 'hilux', at: 18.1, paint: 1 },
]
/** The paint each car is shown in as it comes on. */
const OPENING_PAINT: Record<Product, number> = { nx: 1, hilux: 3 }

/** The gate's still flying to the viewer as the round opens, with the camera's flash. */
const HANDOFF = { from: 0.6, to: 1.5 }
/** Over to the HiLux, and back to the NX. */
const TO_LIVE = { clear: 9.6, turnBack: [9.8, 10.8], plan: [10.0, 10.4, 10.8], titles: [9.8, 10.8], unlock: [9.8, 10.2], live: [10.2, 10.6] }
const TO_STILLS = { camera: [19.2, 20.0], plan: [19.6, 20.0, 20.4], titles: [19.4, 20.4], live: [19.6, 20.0], refill: 20.0, lock: [19.9, 20.3] }
/** The whole round, in seconds. */
export const ROUND = 21.4

type Key = [t: number, at: Pt]
/** The cursor's path, eased between keys; it rests where two keys share a point. */
const CURSOR: Key[] = [
  [0, GRAB.right],
  [1.8, GRAB.right],
  [3.2, [GRAB.right[0] + DRAGS[0].dx, GRAB.right[1]]],
  [3.4, [GRAB.right[0] + DRAGS[0].dx, GRAB.right[1]]],
  [3.9, swatchAt(CHOICES[0].paint)],
  [4.4, swatchAt(CHOICES[0].paint)],
  [5.0, GRAB.left],
  [5.3, GRAB.left],
  [7.3, [GRAB.left[0] + DRAGS[1].dx, GRAB.left[1]]],
  [7.6, [GRAB.left[0] + DRAGS[1].dx, GRAB.left[1]]],
  [8.1, swatchAt(CHOICES[1].paint)],
  // Out of sight, it goes back to the viewer.
  [11.2, swatchAt(CHOICES[1].paint)],
  [11.3, GRAB.right],
  [11.9, GRAB.right],
  [13.5, [GRAB.right[0] + DRAGS[2].dx, GRAB.right[1]]],
  [13.7, [GRAB.right[0] + DRAGS[2].dx, GRAB.right[1]]],
  [14.2, swatchAt(CHOICES[2].paint)],
  [14.5, swatchAt(CHOICES[2].paint)],
  [15.0, GRAB.left],
  [15.3, GRAB.left],
  [17.2, [GRAB.left[0] + DRAGS[3].dx, GRAB.left[1]]],
  [17.5, [GRAB.left[0] + DRAGS[3].dx, GRAB.left[1]]],
  [18.0, swatchAt(CHOICES[3].paint)],
  // Out of sight again, it goes back to where the round starts it.
  [19.1, swatchAt(CHOICES[3].paint)],
  [19.2, GRAB.right],
  [ROUND, GRAB.right],
]
/** When the cursor is on show: fading in, and out. */
const CURSOR_SHOWN = [
  [1.2, 1.5, 8.9, 9.3],
  [11.3, 11.6, 18.6, 19.0],
]
/** When it presses: through each drag, and a moment for each click. */
const PRESSES: [number, number][] = [
  ...DRAGS.map(({ from, to }): [number, number] => [from - 0.1, to + 0.1]),
  ...CHOICES.map(({ at }): [number, number] => [at, at + 0.15]),
]

// ---------- Where everything is at a time ----------

/** The drag's distance at `t`. */
const dragged = (drag: Drag, t: number) => drag.dx * dragEase(share(t, drag.from, drag.to))

/**
 * Stills turned on by a drag of `stills`: the platter rests on each still
 * until the drag is most of the way to the next, then clicks on to it.
 */
const clicked = (stills: number) => {
  const whole = Math.floor(Math.abs(stills))
  return Math.sign(stills) * (whole + smooth(clamp01((Math.abs(stills) - whole - 0.7) / 0.3)))
}

/** The NX's drags turn the platter, dragging left clockwise; it turns back to rest as the stills clear. */
export function turnAt(t: number): number {
  const drags = DRAGS.filter(({ product }) => product === 'nx')
  const turned = drags.reduce((sum, drag) => sum - clicked(dragged(drag, t) / PER_STILL), 0)
  const net = drags.reduce((sum, { dx }) => sum - dx / PER_STILL, 0)
  return REST_TURN + STEP * (turned - net * easeInOut(share(t, TO_LIVE.turnBack[0], TO_LIVE.turnBack[1])))
}

/** The HiLux's drags orbit the camera, dragging left anticlockwise; it comes back to the gate after. */
export function orbitAt(t: number): number {
  const drags = DRAGS.filter(({ product }) => product === 'hilux')
  const orbited = drags.reduce((sum, drag) => sum + ORBIT_PER_PX * dragged(drag, t), 0)
  const net = drags.reduce((sum, { dx }) => sum + ORBIT_PER_PX * dx, 0)
  return orbited - net * easeInOut(share(t, TO_STILLS.camera[0], TO_STILLS.camera[1]))
}

/** The paint a car is in at `t`, with the click it last changed at. */
function paintOf(product: Product, t: number) {
  const chosen = CHOICES.filter((choice) => choice.product === product && choice.at <= t)
  const last = chosen[chosen.length - 1]
  return last ? { paint: last.paint, at: last.at, was: chosen.length > 1 ? chosen[chosen.length - 2].paint : OPENING_PAINT[product] } : null
}

/** A car's coat on the plan, and in the live view: the new paint eased in over a moment from its click. */
function coatOf(product: Product, t: number): number {
  const last = paintOf(product, t)
  if (!last) return PAINTS[OPENING_PAINT[product]]
  return lerp(PAINTS[last.was], PAINTS[last.paint], smooth(share(t, last.at, last.at + 0.3)))
}

/** Each still of the NX: its paint, how much it shows, and whether its frame is lit as it is remade or put back. */
function stillAt(k: number, t: number): { tone: number; shown: number; lit: boolean } {
  let paint = OPENING_PAINT.nx
  let lit = false
  // Each new paint reaches the still at the gate first, then echoes round both ways.
  for (const { product, at, paint: chosen } of CHOICES) {
    const reached = at + ECHO * apart(k, gateOf(turnAt(at)))
    if (product !== 'nx' || t < reached) continue
    paint = chosen
    lit = t < reached + LIT
  }
  const cleared = TO_LIVE.clear + CLEAR * apart(k, gateOf(turnAt(TO_LIVE.clear)))
  const refilled = TO_STILLS.refill + CLEAR * apart(k, gateOf(REST_TURN))
  // Cleared, the stills wait in the paint the NX comes back in.
  if (t >= cleared + FADE) paint = OPENING_PAINT.nx
  return {
    tone: PAINTS[paint],
    shown: 1 - smooth(share(t, cleared, cleared + FADE)) + smooth(share(t, refilled, refilled + FADE)),
    lit: lit || (t >= refilled && t < refilled + LIT),
  }
}

function cursorAt(t: number): { at: Pt; shown: number; pressed: boolean } {
  let k = 1
  while (k < CURSOR.length - 1 && CURSOR[k][0] < t) k += 1
  const [[t0, a], [t1, b]] = [CURSOR[k - 1], CURSOR[k]]
  // Across the viewer it is eased as its drag is (dragged), so the platter keeps pace with the hand.
  const ease = DRAGS.some(({ from, to }) => from === t0 && to === t1) ? dragEase : easeInOut
  return {
    at: mix(a, b, ease(share(t, t0, t1))),
    shown: CURSOR_SHOWN.reduce((sum, [a0, a1, b0, b1]) => sum + bump(t, a0, a1, b0, b1), 0),
    pressed: PRESSES.some(([from, to]) => t >= from && t < to),
  }
}

/** The click ring the cursor sends out on a swatch, if one is spreading. */
function pingAt(t: number): { at: Pt; share: number } | null {
  const choice = CHOICES.find(({ at }) => t >= at && t < at + 0.45)
  return choice ? { at: swatchAt(choice.paint), share: (t - choice.at) / 0.45 } : null
}

/** A title line, retyped from one product's to the other's over `span`. */
function titleAt(line: 'brand' | 'name' | 'method', t: number): string {
  const over = (span: number[], from: Product, to: Product) => {
    const typed = retype(PRODUCTS[from][line], PRODUCTS[to][line])
    return typed.at(Math.round(share(t, span[0], span[1]) * typed.steps))
  }
  return t < TO_STILLS.titles[0] ? over(TO_LIVE.titles, 'nx', 'hilux') : over(TO_STILLS.titles, 'hilux', 'nx')
}

/**
 * The swatch lit: each click lights its own, and the next car's opening paint
 * lights as that car comes on, once the last has gone.
 */
function swatchOf(t: number): number {
  if (t >= TO_STILLS.plan[1]) return OPENING_PAINT.nx
  const product: Product = t >= TO_LIVE.plan[1] ? 'hilux' : 'nx'
  return paintOf(product, t)?.paint ?? OPENING_PAINT[product]
}

export interface Session {
  /** The platter's turn and the camera's place round its orbit, in degrees. */
  turn: number
  orbit: number
  /** The still at the gate, and the bearing the viewer shows the car from. */
  gate: number
  azimuth: number
  stills: { tone: number; shown: number; lit: boolean }[]
  /** How much each plan car shows, and its coat. */
  plans: Record<Product, { shown: number; tone: number }>
  /** 1 with the camera at the gate showing stills, 0 orbiting a car drawn live. */
  locked: number
  /** The live view: how much it shows, and its coat. */
  live: { shown: number; tone: number }
  /** The viewer's still, dimmed while the gate's still flies to it. */
  viewer: number
  /** The gate's still on its way to the viewer, 0 to 1, or null. */
  ghost: number | null
  flash: number
  swatch: number
  titles: Record<'brand' | 'name' | 'method', string>
  cursor: { at: Pt; shown: number; pressed: boolean }
  ping: { at: Pt; share: number } | null
}

export function sessionAt(time: number): Session {
  // Wrapped only when out of the round: wrapping shifts a time already in it by a rounding error.
  const t = time >= 0 && time < ROUND ? time : ((time % ROUND) + ROUND) % ROUND
  const turn = turnAt(t)
  const orbit = orbitAt(t)
  // One car leaves the platter before the other comes on.
  const out = (span: number[]) => smooth(share(t, span[0], span[1]))
  const on = (span: number[]) => smooth(share(t, span[1], span[2]))
  const nxShown = 1 - out(TO_LIVE.plan) + on(TO_STILLS.plan)
  const uteShown = on(TO_LIVE.plan) - out(TO_STILLS.plan)
  const flying = t > HANDOFF.from && t < HANDOFF.to
  // Out of sight, the HiLux waits in its opening paint.
  const uteTone = t < TO_LIVE.plan[0] || t >= TO_STILLS.plan[2] ? PAINTS[OPENING_PAINT.hilux] : coatOf('hilux', t)
  return {
    turn,
    orbit,
    gate: gateOf(turn),
    azimuth: orbit - turn,
    stills: Array.from({ length: STILLS }, (_, k) => stillAt(k, t)),
    plans: {
      // Once out of sight the NX is back in its opening paint, for its return.
      nx: { shown: nxShown, tone: t >= TO_LIVE.plan[1] ? PAINTS[OPENING_PAINT.nx] : coatOf('nx', t) },
      hilux: { shown: uteShown, tone: uteTone },
    },
    locked: 1 - bump(t, TO_LIVE.unlock[0], TO_LIVE.unlock[1], TO_STILLS.lock[0], TO_STILLS.lock[1]),
    live: { shown: bump(t, TO_LIVE.live[0], TO_LIVE.live[1], TO_STILLS.live[0], TO_STILLS.live[1]), tone: uteTone },
    viewer: 1 - 0.75 * bump(t, HANDOFF.from, HANDOFF.from + 0.12, HANDOFF.to - 0.15, HANDOFF.to),
    ghost: flying ? easeInOut(share(t, HANDOFF.from, HANDOFF.to)) : null,
    flash: bump(t, HANDOFF.from, HANDOFF.from + 0.12, HANDOFF.from + 0.15, HANDOFF.from + 0.5),
    swatch: swatchOf(t),
    titles: { brand: titleAt('brand', t), name: titleAt('name', t), method: titleAt('method', t) },
    cursor: cursorAt(t),
    ping: pingAt(t),
  }
}

/** Where the gate's still is drawn, and how large, `share` of the way from the gate to the viewer. */
export function ghostPlace(share: number): { at: Pt; scale: number } {
  return { at: mix(onDisc(90, DISC.ring), VIEWER_CENTRE, share), scale: lerp(1, VIEWER.zoom, share) }
}
