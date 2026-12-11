// The gates of Architecture & Quality's render (ci-render.ts), and the track
// between them. Each gate's box and skill ink as its job runs, its ring fills
// and its foot fills with it, and it shows the state the job is in: running,
// failed, skipped, passed. The track inks behind the change as it goes, and
// a gate's arrowhead once the change has come in.
import { FAILS_AT, RUNS, shownOf, type JobId } from './ci-run'
import { GATES, LEGS, STRIPS, legInked } from './ci-drawing'
import { easeInOut } from './film-sequence'
import { clamp01, f1, type Context } from './film-paint'
import { all, nameOf, one, stateful, type Part } from './ci-parts'
import { measurePoly } from '../plates/plate-marks'

/** How far into a running job its box is fully inked, as a share of the job. */
const INKS = 0.12

export function gatesPart({ art, nodes, scale }: Context): Part {
  const boxes = all<SVGGElement>(art, ':scope > .dg-node')
  if (boxes.length !== nodes.length) throw new Error('Every skill needs its box')
  const gates = nodes.flatMap((node, k) => {
    const job = GATES[nameOf(node)]
    if (!job) return []
    const ring = one<SVGGElement>(art, `[data-gate="${job}"]`)
    const progress = one<SVGCircleElement>(ring, '.ci-gate__progress')
    const round = Number(progress.dataset.round)
    return [{ job, node, box: boxes[k], ring, progress, round, boxIs: stateful(boxes[k]), ringIs: stateful(ring) }]
  })
  if (gates.length !== Object.keys(GATES).length) throw new Error('Every gate needs its skill')

  // Along each gate's foot: its marks, on as far as its job has gone; and the performance check's measure.
  const strips = (['lint', 'vitest', 'jest', 'e2e'] as const).map((job) => ({
    job,
    marks: all(art, `[data-strip="${job}"] .ci-mark`).map(stateful),
  }))
  const measure = one<SVGPathElement>(art, '[data-measure]')
  const measured = measure.getAttribute('d') ?? ''

  return {
    paint(scene) {
      gates.forEach(({ job, node, box, ring, progress, round, boxIs, ringIs }) => {
        const { state, done } = scene.jobs[job]
        node.split.set(shownOf(scene, job))
        const inked = state === 'running' ? clamp01(done / INKS) : state === 'failed' ? scene.failure : shownOf(scene, job)
        box.style.opacity = inked.toFixed(3)
        boxIs(state === 'pending' ? '' : state)
        ringIs(state)
        // The ring fills as the job runs, and keeps what it had when it failed.
        const filled = state === 'running' ? done : state === 'failed' ? FAILS_AT : 0
        const px = round * scale()
        progress.style.strokeDasharray = `${f1(px * filled)} ${f1(px)}`
        ring.style.setProperty('--ci-failure', scene.failure.toFixed(3))
      })
      strips.forEach(({ job, marks }) => {
        // The end-to-end run clicks each step a little after its pointer gets there (ci-marks.ts).
        const on = Math.floor(shownOf(scene, job) * marks.length + (job === 'e2e' ? 0.6 : 1e-6))
        marks.forEach((is, k) => is(k < on ? '' : 'off'))
      })
      const perf = scene.jobs.perf
      const far = perf.state === 'passed' ? 1 : perf.state === 'running' ? easeInOut(perf.done) : 0
      const { from, to, y, measured: share } = STRIPS.perf
      measure.setAttribute('d', far > 0 ? `M${from} ${y}H${f1(from + (to - from) * share * far)}` : '')
    },
    rest() {
      gates.forEach(({ box, ring, progress, boxIs, ringIs }) => {
        box.style.opacity = ''
        boxIs('')
        ringIs('')
        progress.style.strokeDasharray = ''
        ring.style.removeProperty('--ci-failure')
      })
      strips.forEach(({ marks }) => marks.forEach((is) => is('')))
      measure.setAttribute('d', measured)
    },
  }
}

export function trackPart({ art }: Context): Part {
  const track = one<SVGGElement>(art, '[data-track]')
  const legs = all<SVGPathElement>(art, '[data-leg]').map((el, k) => ({ el, line: measurePoly(LEGS[k].points) }))
  const heads = all<SVGPathElement>(art, '[data-head]').map((el) => ({ el, to: el.dataset.head as JobId }))
  if (legs.length !== LEGS.length) throw new Error('Every leg of the track needs its line')

  return {
    paint({ run }) {
      // The whole track waits in pencil; each leg inks behind the change.
      track.style.opacity = '0'
      const inked = LEGS.map(({ from }, k) => {
        if (!run) return 0
        // The push's way in stays inked from the first run on.
        if (from === 'push' && run.no === RUNS.passed) return 1
        return legInked(k, run.t)
      })
      legs.forEach(({ el, line }, k) => {
        const d = line.slice(0, line.length * inked[k])
        el.setAttribute('d', d)
        el.style.visibility = d ? 'visible' : 'hidden'
      })
      heads.forEach(({ el, to }) => {
        const arrived = LEGS.some((leg, k) => leg.to === to && inked[k] >= 1)
        el.style.opacity = arrived ? '1' : '0'
      })
    },
    rest() {
      track.style.opacity = ''
      legs.forEach(({ el }) => {
        el.setAttribute('d', '')
        el.style.visibility = ''
      })
      heads.forEach(({ el }) => (el.style.opacity = ''))
    },
  }
}
