// Architecture & Quality's render: one change's story (ci-run.ts), told on
// the drawing as it renders, so that only what has been checked is inked.
// The system inks; the change is pushed, ringed in its revision cloud, and
// imports against the grain. Run #418 takes it in and fails it fast at lint,
// crossing the gate and the import, skipping the rest; the fix erases the
// wrong import and draws the right one, as revision 2. Run #419 takes it all
// the way: the change travels the track and waits at the join, each gate
// fills as its job runs and inks as it passes (ci-gates.ts), the chart's
// bars grow under a clock, a pointer clicks through the end-to-end run,
// review's stamp lands, and the change rides its deploy into production
// (ci-marks.ts). Every frame is worked out from the share alone.
import { VIEW } from './diagram'
import { FAILS, RUNS, captionOf, ciScene, type CiScene } from './ci-run'
import { CLOUD, GATES, PLACES, RIG, SYSTEM, pointOnLeg, tokensAt } from './ci-drawing'
import { inkInTurn, within, type Context, type Painter, type Pt } from './film-paint'
import { nameOf } from './ci-parts'
import { gatesPart, trackPart } from './ci-gates'
import { changePart, chartPart, motionPart } from './ci-marks'

/** Where the tag runs along under the line every change runs on, while a run is on. */
const RAIL = 180
/** Where it reads under the top row, about the change. */
const UNDER: Pt = [CLOUD.left, 150]

export function ci(context: Context): Painter {
  const { nodes, label } = context
  // The drawing's timed marks ink in their windows, as the other films' do.
  const marks = inkInTurn({ ...context, nodes: [] })
  // The system's skills and the rig's ink in their stages; the gates' as their jobs run.
  const staged = nodes.filter((node) => [...SYSTEM, ...RIG].includes(nameOf(node)))
  const parts = [gatesPart, trackPart, changePart, chartPart, motionPart].map((part) => part(context))

  /**
   * The tag: in the corner before there is a change; under the top row while
   * it is pushed, while run #418's failure is on show and while it is fixed;
   * otherwise along the rail with the change, or over the gate working on it.
   */
  const tag = (share: number, { run, revision, jobs }: CiScene) => {
    const text = captionOf(share)
    if (!run) return label(text, revision ? UNDER : [VIEW.width, 4])
    if (run.no === RUNS.failed && run.t >= FAILS) return label(text, UNDER)
    // Between gates the change is always on its way, so the rail follows it, or the gate it is in.
    const [token] = tokensAt(run.t)
    const working = Object.keys(GATES).find((name) => jobs[GATES[name]].state === 'running')
    const x = token ? pointOnLeg(token.leg, token.along)[0] : working ? PLACES[working].x : VIEW.width
    label(text, [x - 10, RAIL])
  }

  return {
    paint(share) {
      marks.paint(share)
      staged.forEach(({ split, at }) => split.set(at ? within(share, at) : 1))
      const scene = ciScene(share)
      parts.forEach((part) => part.paint(scene))
      tag(share, scene)
    },
    rest() {
      marks.rest()
      parts.forEach((part) => part.rest())
    },
  }
}
