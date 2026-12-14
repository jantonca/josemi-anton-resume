// The Selected Work sheet's pinned scroll, shared out between its drawings.
// The set opens on the desk with every drawing a blueprint. One by one, each
// drawing is lifted off the desk to face the reader, rendered, and held; it
// is laid back down while the next one rises. The last is laid back before
// the whole set shows again, inked. Lengths are in any one unit; the caller
// scales them to pixels of scroll.

export interface SetTiming {
  /** The desk on show before the first lift. */
  intro: number
  /** Lifting a drawing; the one before is laid back during its first part. */
  lift: number
  render: number
  hold: number
  /** Laying the last drawing back. */
  lower: number
  /** The finished set on show. */
  outro: number
}

export interface DrawingState {
  /** 0 lying on the desk, 1 facing the reader; eased. */
  lift: number
  /** How far the drawing is rendered to ink, 0 to 1. */
  render: number
}

export interface SetBeat {
  drawings: DrawingState[]
  /** The drawing being lifted, rendered or held, or -1 while the set shows. */
  current: number
}

export interface SetSequence {
  /** The whole run, in the timing's unit. */
  length: number
  at(progress: number): SetBeat
  /** The progress halfway through drawing `index`'s hold. */
  holdOf(index: number): number
}

/** The share of a lift the drawing before takes to lie back down. */
const LOWER_SHARE = 0.55
/** How far into a lift the new drawing starts to rise, so the two cross rather than collide. */
const RISE_DELAY = 0.3

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

export function createSetSequence(count: number, timing: SetTiming): SetSequence {
  const { intro, lift, render, hold, lower, outro } = timing
  if (count < 1 || lift <= 0 || render <= 0 || lower <= 0) {
    throw new Error('A set needs a drawing, and time to lift, render and lower it')
  }
  const step = lift + render + hold
  const length = intro + count * step + lower + outro
  const liftOf = (index: number) => intro + index * step

  return {
    length,
    at(progress) {
      const run = clamp01(progress) * length
      let current = -1
      const drawings = Array.from({ length: count }, (_, index) => {
        const start = liftOf(index)
        const rendering = start + lift
        const done = rendering + render + hold
        if (run >= start && run < start + step) current = index

        const rising = clamp01((run - start) / lift)
        const risen = index === 0 ? rising : clamp01((rising - RISE_DELAY) / (1 - RISE_DELAY))
        const laying = clamp01((run - done) / (index < count - 1 ? lift * LOWER_SHARE : lower))
        return {
          lift: easeInOut(risen) * (1 - easeInOut(laying)),
          render: clamp01((run - rendering) / render),
        }
      })
      return { drawings, current }
    },
    holdOf(index) {
      const at = Math.min(count - 1, Math.max(0, index))
      return (liftOf(at) + lift + render + hold / 2) / length
    },
  }
}
