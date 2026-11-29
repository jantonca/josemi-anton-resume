// The Experience sheet's pinned scroll, shared out between its plates. The
// first plate holds; then, for each plate after it, the scan sweeps it in over
// the one before and it holds in turn. Lengths are in any one unit; the
// caller scales them to pixels of scroll.

export interface Beat {
  /** The plate on show, or the one the scan is sweeping in. */
  index: number
  /** How far the scan has swept `index` in, 0 to 1; 1 while it holds. */
  t: number
}

export interface Sequence {
  /** The whole run: the first hold, then a sweep and a hold per later plate. */
  length: number
  /** The beat at `progress`, 0 to 1 along the whole run. */
  at(progress: number): Beat
  /** The progress halfway through plate `index`'s hold. */
  holdOf(index: number): number
}

export function createSequence(count: number, hold: number, sweep: number): Sequence {
  if (count < 1 || hold < 0 || sweep <= 0) throw new Error('A sequence needs a plate, a hold and a sweep')
  const length = hold + (count - 1) * (sweep + hold)

  return {
    length,
    at(progress) {
      const run = Math.min(1, Math.max(0, progress)) * length - hold
      if (run <= 0) return { index: 0, t: 1 }
      const index = Math.min(count - 1, Math.floor(run / (sweep + hold)) + 1)
      const into = run - (index - 1) * (sweep + hold)
      return { index, t: Math.min(1, into / sweep) }
    },
    holdOf(index) {
      const at = Math.min(count - 1, Math.max(0, index))
      const start = at === 0 ? 0 : hold + (at - 1) * (sweep + hold) + sweep
      return length ? (start + hold / 2) / length : 0
    },
  }
}
