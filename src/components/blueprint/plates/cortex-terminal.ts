// The Cortex TMS plate's terminal in motion: its scrollback, the prompt and
// its caret, and the agent running validate, a key at a time, until the
// verdict prints. What it shows comes from cortex-scene.ts.
import { PROMPT, SCROLLBACK, TERMINAL, VALIDATE, kindOf, run, screen } from './cortex-scene'
import { all, one } from './plate-motion'

/** Seconds a character takes to type, and from the last one to the output. */
const KEY = 0.028
const ENTER = 0.18
/** Drawing units a character takes until a row has been measured. */
const ADVANCE = 4.8

export interface Terminal {
  /** Shows the scrollback the plate rests on, with nothing typed. */
  pose(): void
  /** Types validate into `tl` from `at`; its verdict on the doc prints at the time returned. */
  validate(tl: gsap.core.Timeline, at: number, stale: boolean): number
  caret: Element
}

export function createTerminal(art: SVGGElement): Terminal {
  const rows = all<SVGTextElement>(art, '[data-term-row]')
  const caret = one(art, '[data-caret]')
  const state = { history: [...SCROLLBACK], typed: '' }
  let advance = 0

  const show = () => {
    screen(state.history, state.typed).forEach((line, k) => {
      const row = rows[k]
      if (!row) return
      row.textContent = line
      row.classList.toggle('pl-label--soft', kindOf(line) === 'pass')
      row.classList.toggle('pl-label--accent', kindOf(line) === 'warn')
      // Rows are monospaced: a whole command, measured once on screen, gives the width of a character.
      if (!advance && line === PROMPT + VALIDATE) advance = row.getComputedTextLength() / line.length
    })
    const prompt = rows[rows.length - 1]?.textContent ?? ''
    caret.setAttribute('x', (TERMINAL.textX + (advance || ADVANCE) * prompt.length + 1).toFixed(1))
  }

  return {
    caret,
    pose() {
      state.history = [...SCROLLBACK]
      state.typed = ''
      show()
    },
    validate(tl, at, stale) {
      const keys = { n: 0 }
      const typed = at + VALIDATE.length * KEY
      tl.to(
        keys,
        {
          n: VALIDATE.length,
          duration: typed - at,
          ease: 'none',
          onUpdate: () => {
            state.typed = VALIDATE.slice(0, Math.round(keys.n))
            show()
          },
        },
        at
      ).call(
        () => {
          state.history = [...state.history, ...run(stale)].slice(-SCROLLBACK.length)
          state.typed = ''
          show()
        },
        [],
        typed + ENTER
      )
      return typed + ENTER
    },
  }
}
