// The marks of Architecture & Quality's render (ci-render.ts) beyond its
// gates: the change itself, drawn, struck, erased and redrawn as revision 2;
// the chart of the run on, its bars growing under a clock, or the failed
// run cut short with what it skipped; and what moves over the drawing, the
// change on its way, the end-to-end run's pointer, lint's catch flashing,
// and review's stamp coming down.
import { FAILS_AT, RUNS, type JobId } from './ci-run'
import { CHART, PLACES, ROW, STRIKE, STRIPS, clockX, laneY, pointOnLeg, tokensAt } from './ci-drawing'
import { easeInOut } from './film-sequence'
import { clamp01, f1, setAll, svg, type Context, type Pt } from './film-paint'
import { all, drawn, one, show, unshow, type Part } from './ci-parts'

/** The pointer's outline, drawn at its tip. */
const POINTER = 'M0 0V12L3.2 9.2L5.6 14L7.6 13L5.3 8.4H9.6Z'
/** How much of each end-to-end step the pointer takes to get there; it clicks for the rest. */
const REACH = 0.4

/** The change: its cloud, the wrong import drawn, struck and erased, the right one drawn, and the delta. */
export function changePart({ art, scale }: Context): Part {
  const cloud = drawn(one(art, '[data-cloud]'))
  const wrongLine = one<SVGPathElement>(art, '[data-wrong]')
  const wrong = drawn(wrongLine)
  const wrongHead = one<SVGPathElement>(art, '[data-wrong-head]')
  const strike = one<SVGPathElement>(art, '[data-strike]')
  const right = drawn(one(art, '[data-right]'))
  const rightHead = one<SVGPathElement>(art, '[data-right-head]')
  const delta = one<SVGGElement>(art, '[data-delta]')
  const deltaNo = one<SVGTextElement>(delta, '[data-delta-no]')
  const finished = deltaNo.textContent ?? ''

  return {
    paint(scene) {
      const s = scale()
      cloud.set(scene.cloud, s)
      const left = scene.wrong * scene.kept
      show(wrongLine, left > 0)
      wrong.set(left, s)
      show(wrongHead, scene.wrong >= 1 && scene.kept >= 1)
      show(strike, scene.struck > 0, scene.struck * scene.kept)
      right.set(scene.right, s)
      rightHead.style.opacity = scene.right >= 1 ? '1' : '0'
      delta.style.opacity = scene.revision ? '1' : '0'
      const no = String(scene.revision || 1)
      if (deltaNo.textContent !== no) deltaNo.textContent = no
    },
    rest() {
      ;[cloud, wrong, right].forEach((line) => line.rest())
      unshow(wrongLine, wrongHead, strike)
      rightHead.style.opacity = ''
      delta.style.opacity = ''
      deltaNo.textContent = finished
    },
  }
}

/** The chart: run #419's bars as they grow, or run #418's, cut short, and what it skipped; and the clock over it. */
export function chartPart({ art, scan }: Context): Part {
  const bars = all<SVGRectElement>(art, '[data-bar]').map((el) => ({
    el,
    job: el.dataset.bar as JobId,
    width: Number(el.getAttribute('width') ?? 0),
  }))
  const reviewBreak = one<SVGGElement>(art, '[data-break]')
  const failedRun = one<SVGGElement>(art, '[data-failed-run]')
  const failedBar = one<SVGRectElement>(failedRun, '[data-failed-bar]')
  const failedWidth = failedBar.getAttribute('width') ?? '0'
  const ghosts = all<SVGRectElement>(failedRun, '.ci-ghost')
  const failedCross = one<SVGPathElement>(failedRun, '[data-failed-cross]')
  const clock = svg('line', { class: 'dg-scan__core ci-clock' })
  scan.append(clock)

  return {
    paint({ run, jobs, failure, clock: strength }) {
      const passing = run?.no === RUNS.passed
      bars.forEach(({ el, job, width }) => el.setAttribute('width', passing ? f1(width * jobs[job].done) : '0'))
      reviewBreak.style.opacity = passing && jobs.review.done >= 0.5 ? '1' : '0'

      const failing = run?.no === RUNS.failed
      const failed = failing && jobs.lint.state === 'failed'
      show(failedRun, failing)
      if (failing) {
        const lint = failed ? FAILS_AT : jobs.lint.done
        failedBar.setAttribute('width', f1((Number(failedWidth) * lint) / FAILS_AT))
        failedBar.style.opacity = (failed ? failure : 1).toFixed(3)
        ghosts.forEach((ghost) => (ghost.style.opacity = failure.toFixed(3)))
        failedCross.style.opacity = failure.toFixed(3)
      }

      show(clock, strength > 0, strength)
      if (run) setAll(clock, { x1: clockX(run.t), y1: CHART.top - 12, x2: clockX(run.t), y2: CHART.axis })
    },
    rest() {
      bars.forEach(({ el, width }) => el.setAttribute('width', String(width)))
      reviewBreak.style.opacity = ''
      unshow(failedRun, clock)
      failedBar.setAttribute('width', failedWidth)
      ;[failedBar, failedCross, ...ghosts].forEach((el) => (el.style.opacity = ''))
    },
  }
}

/** Over the drawing: the change on its way, the end-to-end run's pointer, lint's catch, and review's stamp. */
export function motionPart({ art, scan }: Context): Part {
  // Two changes at most: one into each unit runner at the fork.
  const tokens = [0, 1].map(() => svg('circle', { class: 'dg-scan__pulse', r: '5' }))
  const pointer = svg('path', { class: 'ci-pointer', d: POINTER })
  const click = svg('circle', { class: 'ci-click' })
  // Lint's catch, flashed over the gate that caught it and the import it caught.
  const lint = PLACES['Engineering Standards']
  const [sx, sy] = STRIKE
  const flashes = [
    svg('rect', { class: 'dg-scan__flash', x: f1(lint.x - 4), y: f1(lint.y - 4), width: f1(lint.w + 8), height: f1(lint.h + 8) }),
    svg('rect', { class: 'dg-scan__flash', x: f1(sx - 110), y: f1(sy - 10), width: '220', height: f1(ROW.y - sy + 14) }),
  ]
  scan.append(...flashes, ...tokens, click, pointer)
  const stamp = one<SVGGElement>(art, '[data-stamp]')

  /** The pointer at each step of the end-to-end run in turn, then its click there. */
  const clickThrough = (done: number) => {
    const steps = STRIPS.e2e
    const phase = done * steps.length
    const k = Math.min(steps.length - 1, Math.floor(phase))
    const f = phase - k
    const [from, to] = [steps[Math.max(0, k - 1)], steps[k]]
    const go = easeInOut(clamp01(f / REACH))
    pointer.setAttribute('transform', `translate(${f1(from[0] + (to[0] - from[0]) * go + 1)} ${f1(from[1] + (to[1] - from[1]) * go + 1)})`)
    const ring = clamp01((f - REACH) / (1 - REACH))
    setAll(click, { cx: to[0], cy: to[1], r: 3 + ring * 10 })
    click.style.opacity = (ring > 0 ? 1 - ring : 0).toFixed(3)
  }

  return {
    paint({ run, jobs, caught, stamp: landed }) {
      const at: Pt[] = run ? tokensAt(run.t).map(({ leg, along }) => pointOnLeg(leg, along)) : []
      // Into production: the change rides its deploy to the end of the chart.
      if (run?.no === RUNS.passed && jobs.deploy.state !== 'pending') at.push([clockX(run.t), laneY('deploy')])
      tokens.forEach((token, k) => {
        show(token, k < at.length)
        if (at[k]) setAll(token, { cx: at[k][0], cy: at[k][1] })
      })

      const clicking = jobs.e2e.state === 'running'
      show(pointer, clicking)
      show(click, clicking)
      if (clicking) clickThrough(jobs.e2e.done)

      const flash = caught > 0 && caught < 1 ? 1 - caught : 0
      flashes.forEach((rect) => (rect.style.opacity = flash.toFixed(3)))

      // The stamp comes down onto the box and sets.
      stamp.style.opacity = clamp01(landed * 4).toFixed(3)
      stamp.style.transform = `scale(${(1 + 0.5 * (1 - easeInOut(landed))).toFixed(3)})`
    },
    rest() {
      unshow(pointer, click, ...tokens)
      flashes.forEach((rect) => (rect.style.opacity = ''))
      stamp.style.opacity = ''
      stamp.style.transform = ''
    },
  }
}
