// The Experience sheet's pinned scroll, shared out between its plates. Each
// plate gets a sweep, which feeds it in as a blueprint and scans it to ink,
// then a hold. The first plate is already a blueprint when the sheet pins, so
// its sweep only scans. Lengths are in any one unit; the caller scales them
// to pixels of scroll.

export interface Beat {
  /** The plate on show, or the one being swept in. */
  index: number
  /** How far the sweep has got, 0 to 1; 1 while the plate holds. */
  t: number
}

export interface Sequence {
  /** The whole run: a sweep and a hold per plate. */
  length: number
  /** The beat at `progress`, 0 to 1 along the whole run. */
  at(progress: number): Beat
  /** The progress halfway through plate `index`'s hold. */
  holdOf(index: number): number
}

export function createSequence(count: number, hold: number, sweep: number): Sequence {
  if (count < 1 || hold < 0 || sweep <= 0) throw new Error('A sequence needs a plate, a hold and a sweep')
  const beat = sweep + hold
  const length = count * beat

  return {
    length,
    at(progress) {
      const run = Math.min(1, Math.max(0, progress)) * length
      const index = Math.min(count - 1, Math.floor(run / beat))
      return { index, t: Math.min(1, (run - index * beat) / sweep) }
    },
    holdOf(index) {
      const at = Math.min(count - 1, Math.max(0, index))
      return (at * beat + sweep + hold / 2) / length
    },
  }
}

export interface Edges {
  /** Where the fresh sheet's leading edge is, as a share of the stage's height. */
  feed: number
  /** Where the scan bar is: ink above it, blueprint below. */
  scan: number
}

/**
 * The two edges of a sweep. The fresh sheet comes in ahead of the scan bar,
 * `lead` stage heights ahead, so the blueprint shows between them; the first
 * plate's sheet is already in, so only the bar moves.
 */
export function edgesOf({ index, t }: Beat, lead: number): Edges {
  const clamp = (value: number) => Math.min(1, Math.max(0, value))
  if (index === 0) return { feed: 1, scan: t }
  const travel = t * (1 + lead)
  return { feed: clamp(travel), scan: clamp(travel - lead) }
}
