// The Education sheet's run along the scroll, as steps: each takes its share
// of the scroll to move the opening scan, the view and the year to new
// values, easing in and out, and holds whatever it does not move. Pure.
import { mixViews, type View } from './views.ts'

export interface RouteState {
  /** How far the opening scan has crossed the stage, 0 to 1. */
  scan: number
  view: View
  year: number
}

export interface RouteStep {
  /** Scroll the step takes, in viewport heights. */
  span: number
  scan?: number
  view?: View
  year?: number
}

export interface RouteSequence {
  /** Total scroll, in viewport heights. */
  length: number
  /** The state at `progress`, 0 to 1 along the whole run. */
  at(progress: number): RouteState
  /** Progress where each step ends. */
  ends: number[]
}

export const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

export function createRouteSequence(start: RouteState, steps: RouteStep[]): RouteSequence {
  if (!steps.length) throw new Error('A route needs at least one step')
  const length = steps.reduce((sum, { span }) => sum + span, 0)
  // The state each step starts from: whatever the steps before it left.
  const starts: RouteState[] = []
  steps.reduce((state, step) => {
    starts.push(state)
    return { scan: step.scan ?? state.scan, view: step.view ?? state.view, year: step.year ?? state.year }
  }, start)
  const ends = steps.map((_, k) => steps.slice(0, k + 1).reduce((sum, { span }) => sum + span, 0) / length)

  return {
    length,
    ends,
    at(progress) {
      const at = Math.min(1, Math.max(0, progress)) * length
      let before = 0
      const k = steps.findIndex(({ span }) => {
        if (at <= before + span) return true
        before += span
        return false
      })
      const index = k === -1 ? steps.length - 1 : k
      const step = steps[index]
      const from = starts[index]
      const share = step.span ? Math.min(1, Math.max(0, (at - before) / step.span)) : 1
      const t = easeInOut(share)
      return {
        // A scan sweeps at an even pace, like the other sheets' scanners.
        scan: step.scan === undefined ? from.scan : from.scan + (step.scan - from.scan) * share,
        view: step.view ? mixViews(from.view, step.view, t) : from.view,
        year: step.year === undefined ? from.year : from.year + (step.year - from.year) * t,
      }
    },
  }
}
