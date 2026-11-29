// The Skills sheet's pinned scroll, shared out between its films. It opens
// on the stack of films seen from one side. The camera swings square to it
// and dives to the first film; each film in turn is rendered and held, and
// the camera dives on through it to the next. After the last it stands back
// and swings round to see the stack from the other side, every film inked.
// Lengths are in any one unit; the caller scales them to pixels of scroll.

export interface FilmTiming {
  /** The stack on show before the dive. */
  intro: number
  /** Diving to a film, from the opening view or through the film before. */
  approach: number
  render: number
  hold: number
  /** Standing back from the last film to see the stack. */
  orbit: number
  /** The finished stack on show. */
  outro: number
}

export interface FilmBeat {
  /** How far each film is rendered to ink, 0 to 1. */
  renders: number[]
  /**
   * Where the camera is: -1 at the opening view, k facing film k, fractions
   * diving between them; eased.
   */
  focus: number
  /** How far it has stood back from the last film to the closing view, 0 to 1; eased. */
  orbit: number
  /** The film being dived to, rendered or held, or -1 while the stack shows. */
  current: number
}

export interface FilmSequence {
  /** The whole run, in the timing's unit. */
  length: number
  at(progress: number): FilmBeat
  /** The progress halfway through film `index`'s hold. */
  holdOf(index: number): number
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

export function createFilmSequence(count: number, timing: FilmTiming): FilmSequence {
  const { intro, approach, render, hold, orbit, outro } = timing
  if (count < 1 || approach <= 0 || render <= 0 || orbit <= 0) {
    throw new Error('A stack needs a film, and time to dive to it, render it and stand back')
  }
  const step = approach + render + hold
  const length = intro + count * step + orbit + outro
  const startOf = (index: number) => intro + index * step

  return {
    length,
    at(progress) {
      const run = clamp01(progress) * length
      const renders = Array.from({ length: count }, (_, index) =>
        clamp01((run - startOf(index) - approach) / render)
      )
      const dove = Math.min(count - 1, Math.max(0, Math.floor((run - intro) / step)))
      const diving = clamp01((run - startOf(dove)) / approach)
      const focus = run < intro ? -1 : dove - 1 + easeInOut(diving)
      const standing = clamp01((run - startOf(count)) / orbit)
      const current = run >= intro && run < startOf(count) ? dove : -1
      return { renders, focus, orbit: easeInOut(standing), current }
    },
    holdOf(index) {
      const at = Math.min(count - 1, Math.max(0, index))
      return (startOf(at) + approach + render + hold / 2) / length
    },
  }
}
