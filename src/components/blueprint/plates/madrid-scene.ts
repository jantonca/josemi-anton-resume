// The Madrid plate's drawing, worked out at build time and again in the
// browser: where Km 0 and the seven stops sit on the plate, the walk's legs
// and how far along them the roundel has gone, the card each stop shows, and
// where the six radial roads leave the map's edge.
import { MAP_KM, bearing, project, radiusOf } from './madrid-geo.ts'
import { GLIMPSES, ROADS, stopNo } from './madrid-glimpses.ts'
import { r1, type Pt } from './plate-marks.ts'

/** Where Km 0 sits on the plate. */
export const KM0: Pt = [290, 222]
/** The map's edge, MAP_KM from Km 0. */
export const MAP_R = radiusOf(MAP_KM)
/** The rings drawn inside it, in km: as far as every street is drawn, and about where the M-30 runs. */
export const RINGS = [1, 4]

/** A point given in plate units from Km 0, on the plate. */
export const onPlate = ([x, y]: Pt): Pt => [r1(KM0[0] + x), r1(KM0[1] + y)]

/** The seven stops, in route order. */
export const STOPS: Pt[] = GLIMPSES.map((glimpse) => onPlate(project(glimpse)))

/** How far round the roundel its lantern inks the map. */
export const LANTERN_R = 50

// ---------- The walk ----------

/** One leg of the walk: a quadratic arc from one point to the next. */
export interface Leg {
  from: Pt
  via: Pt
  to: Pt
}

/**
 * One arc per leg, Km 0 → 01 → … → 07, bowing to alternate sides by the same
 * share of its length as the site's (MadridMap.astro there). The site bows
 * them on its plain map; here they bow between the projected stops.
 */
export const LEGS: Leg[] = STOPS.map((to, k) => {
  const from = k ? STOPS[k - 1] : KM0
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
  const bow = (k % 2 === 0 ? 1 : -1) * 0.16
  return { from, via: [r1((from[0] + to[0]) / 2 - dy * bow), r1((from[1] + to[1]) / 2 + dx * bow)], to }
})

/** The arc's blossom: with a = b it is the point at a; with a ≠ b, the control point of the stretch between them. */
function blossom({ from, via, to }: Leg, a: number, b: number): Pt {
  const [wf, wv, wt] = [(1 - a) * (1 - b), (1 - a) * b + a * (1 - b), a * b]
  return [wf * from[0] + wv * via[0] + wt * to[0], wf * from[1] + wv * via[1] + wt * to[1]]
}

/** The point `t` of the way along a leg. */
export const pointOn = (leg: Leg, t: number): Pt => blossom(leg, t, t)

/** Path data for the stretch of a leg from `t0` to `t1`, itself a quadratic arc; empty when it has no length. */
export function arcOf(leg: Leg, t0 = 0, t1 = 1): string {
  const [a, b] = [Math.max(0, t0), Math.min(1, t1)]
  if (b <= a) return ''
  const [p, q, s] = [blossom(leg, a, a), blossom(leg, a, b), blossom(leg, b, b)]
  return `M${r1(p[0])} ${r1(p[1])}Q${r1(q[0])} ${r1(q[1])} ${r1(s[0])} ${r1(s[1])}`
}

/**
 * Where the walk is when it has come `at` legs from Km 0 (0 to 7): the leg it
 * is on, and how far along it. At a stop it is at the end of the leg that
 * reached it.
 */
export function walkAt(at: number): { leg: number; t: number } {
  const held = Math.min(LEGS.length, Math.max(0, at))
  if (held === 0) return { leg: 0, t: 0 }
  const leg = Math.ceil(held) - 1
  return { leg, t: held - leg }
}

/** Where the roundel is when the walk has come `at` legs. */
export function roundelAt(at: number): Pt {
  if (at <= 0) return KM0
  const { leg, t } = walkAt(at)
  return pointOn(LEGS[leg], t)
}

// ---------- The card ----------

/** The card a stop opens, in the plate's bottom-right corner, clear of the map. */
export const CARD = { x: 480, y: 330, width: 148, height: 118, pad: 8 }
/** The photo's frame: as tall either way, as wide as its orientation makes it. */
const PHOTO = { height: 44, landscape: 59, portrait: 33 }
/** Characters of the title that fit across the card. */
const TITLE_CHARS = 24
/** The progress bar beside the photo, as long as the seven legs. */
export const PROGRESS = { x: CARD.x + CARD.pad + PHOTO.landscape + 10, y: CARD.y + 30, width: 63 }

export interface CardFace {
  /** The photo's frame, and the cross that stands in for the picture. */
  frame: string
  cross: string
  /** "07 · Centre", as the site's eyebrow sets it. */
  eyebrow: string
  title: string[]
  counter: string
}

/** Words set in lines of at most `width` characters; a longer word gets a line to itself. */
export function wrap(text: string, width: number): string[] {
  const lines: string[] = []
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines.at(-1)
    if (last !== undefined && last.length + 1 + word.length <= width) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  return lines
}

export function cardOf(index: number): CardFace {
  const glimpse = GLIMPSES[index]
  const [x, y] = [CARD.x + CARD.pad, CARD.y + CARD.pad]
  const [w, h] = [PHOTO[glimpse.orientation], PHOTO.height]
  return {
    frame: `M${x} ${y}h${w}v${h}h${-w}Z`,
    cross: `M${x} ${y}l${w} ${h}M${x + w} ${y}l${-w} ${h}`,
    eyebrow: `${stopNo(index)} · ${glimpse.area}`,
    title: wrap(glimpse.title, TITLE_CHARS),
    counter: `${stopNo(index)} / ${stopNo(GLIMPSES.length - 1)}`,
  }
}

/** Path data for the progress bar's ink when the walk has come `at` legs. */
export function progressAt(at: number): string {
  const share = Math.min(1, Math.max(0, at / LEGS.length))
  return share ? `M${PROGRESS.x} ${PROGRESS.y}h${r1(PROGRESS.width * share)}` : ''
}

/** The progress bar's track, with a tick at each stop. */
export const PROGRESS_TRACK =
  `M${PROGRESS.x} ${PROGRESS.y}h${PROGRESS.width}` +
  LEGS.map((_, k) => `M${r1(PROGRESS.x + (PROGRESS.width * (k + 1)) / LEGS.length)} ${PROGRESS.y - 2}v4`).join('')

/**
 * The text `from` becomes `to` as typed, `step` keystrokes in: erased back to
 * what the two share, then typed on, in `steps` keystrokes in all.
 */
export function retype(from: string, to: string) {
  let shared = 0
  while (shared < Math.min(from.length, to.length) && from[shared] === to[shared]) shared += 1
  const erase = from.length - shared
  return {
    steps: erase + to.length - shared,
    at: (step: number) => (step <= erase ? from.slice(0, from.length - step) : to.slice(0, shared + step - erase)),
  }
}

// ---------- The radial roads ----------

/** A point `r` from Km 0, `degrees` clockwise from north. */
export function around(degrees: number, r: number): Pt {
  const a = (degrees * Math.PI) / 180
  return [r1(KM0[0] + Math.sin(a) * r), r1(KM0[1] - Math.cos(a) * r)]
}

/**
 * Each road leaves the map's edge at its bearing to the city it reaches; its
 * label sits beyond, or beside the mark for a road heading north or south,
 * where the plate has no room past the edge.
 */
export const ROAD_MARKS = ROADS.map((road) => {
  const degrees = Math.round(bearing(road) * 10) / 10
  const side = Math.sin((degrees * Math.PI) / 180)
  const tick: [Pt, Pt] = [around(degrees, MAP_R + 3), around(degrees, MAP_R + 11)]
  const beside = Math.abs(side) <= 0.3
  return {
    ...road,
    degrees,
    tick,
    label: beside ? ([tick[1][0] + 7, tick[1][1] + 4] as Pt) : around(degrees, MAP_R + 17),
    anchor: side < -0.3 ? 'end' : 'start',
  }
})
