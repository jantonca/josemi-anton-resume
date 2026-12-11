// When things happen in Architecture & Quality's render (ci-render.ts), as
// shares of the film's render from 0 to 1. The render tells one change's
// story, marked up the way a drafter marks a revised drawing: the system
// inks; a change is pushed, ringed in a revision cloud, and it imports
// against the layers' grain; run #418 fails it fast, at lint; the fix takes
// the wrong import out and puts the right one in, as revision 2; and run
// #419 checks it all the way to production, the unit runners side by side,
// a person's approval last. Both runs keep one clock, so the change moves
// between gates, its jobs fill the chart and each gate clears in step.
// Worked out here, free of the page, so every share can be reached directly.
import type { Window } from './diagram'

export type JobId = 'lint' | 'vitest' | 'jest' | 'e2e' | 'perf' | 'review' | 'deploy'
export type JobState = 'pending' | 'running' | 'passed' | 'failed' | 'skipped'

export interface Job {
  id: JobId
  /** The jobs that must pass before this one starts. */
  needs: JobId[]
  /** How long it runs, in seconds. */
  takes: number
}

/** The pipeline, cheap checks first and a person last. */
export const JOBS: Job[] = [
  { id: 'lint', needs: [], takes: 10 },
  { id: 'vitest', needs: ['lint'], takes: 32 },
  { id: 'jest', needs: ['lint'], takes: 20 },
  { id: 'e2e', needs: ['vitest', 'jest'], takes: 42 },
  { id: 'perf', needs: ['e2e'], takes: 18 },
  { id: 'review', needs: ['perf'], takes: 32 },
  { id: 'deploy', needs: ['review'], takes: 14 },
]

/** Seconds from the push to the first job, and for the change to go from one gate to the next. */
export const PUSH = 6
export const TRANSIT = 4
/** How far through lint run #418 gets before lint finds the wrong import. */
export const FAILS_AT = 0.7
export const RUNS = { failed: 418, passed: 419 }

/** When each job starts and ends, in seconds from the push. */
export type Schedule = Record<JobId, Window>

export function scheduleOf(jobs: Job[]): Schedule {
  const at = {} as Schedule
  jobs.forEach(({ id, needs, takes }) => {
    const missing = needs.filter((need) => !at[need])
    if (missing.length) throw new Error(`${id} needs ${missing.join(', ')}, which must come before it`)
    const start = needs.length ? Math.max(...needs.map((need) => at[need][1])) + TRANSIT : PUSH
    at[id] = [start, start + takes]
  })
  return at
}

export const SCHEDULE = scheduleOf(JOBS)
/** How long a run takes from push to production, and how long #418 lasts before it fails. */
export const LENGTH = Math.max(...JOBS.map(({ id }) => SCHEDULE[id][1]))
export const FAILS = SCHEDULE.lint[0] + FAILS_AT * (SCHEDULE.lint[1] - SCHEDULE.lint[0])

/** The beats, as shares of the render. */
const SYSTEM: Window = [0.04, 0.2]
const RIG: Window = [0.2, 0.26]
const CLOUD: Window = [0.15, 0.21]
const WRONG: Window = [0.19, 0.24]
const FIRST = 0.25
/** How long the failure is on show, and the fix takes. */
const HOLD = 0.12
const FIX = 0.08
const DONE = 0.95
/** Both runs keep the same clock: shares of the render per second of a run. */
const RATE = (DONE - FIRST - HOLD - FIX) / (FAILS + LENGTH)
const FAILED = FIRST + FAILS * RATE
const FIXING = FAILED + HOLD
const SECOND = FIXING + FIX

export interface CiStages {
  /** The system inks: the layers and the library. */
  system: Window
  /** The rig the runs go through inks as the change is pushed to it. */
  rig: Window
  /** The change: its revision cloud drawn, then its wrong import. */
  cloud: Window
  wrong: Window
  /** Run #418, from its push to its failure; the failure on show; the fix. */
  first: Window
  failed: Window
  fix: Window
  /** Run #419, from its push to production. */
  second: Window
}

export const STAGES: CiStages = {
  system: SYSTEM,
  rig: RIG,
  cloud: CLOUD,
  wrong: WRONG,
  first: [FIRST, FAILED],
  failed: [FAILED, FIXING],
  fix: [FIXING, SECOND],
  second: [SECOND, DONE],
}

/** How long lint's cross takes to strike the wrong import, once it fails, and the flash of its catch lasts. */
const STRIKE = 0.015
const CAUGHT = 0.035
/** Within the fix, as shares of it: the wrong import is erased, cross and all; the right one drawn. */
const ERASE: Window = [0, 0.4]
const RIGHT: Window = [0.35, 0.9]
/** The approval stamp lands this many seconds either side of review's end. */
const STAMP: Window = [-2.5, 0.5]

export interface CiScene {
  /** How far each mark of the change has been drawn, 0 to 1. */
  cloud: number
  wrong: number
  /** How far lint's cross has struck the wrong import, and its catch's flash has faded. */
  struck: number
  caught: number
  /** How much of the wrong import is left once the fix starts erasing it. */
  kept: number
  right: number
  /** The revision the delta reads, or 0 before there is one. */
  revision: 0 | 1 | 2
  /** The run on, and how far into it, in seconds; null before the first push. */
  run: { no: number; t: number } | null
  jobs: Record<JobId, { state: JobState; done: number }>
  /** How strongly the failed run's marks show: its crosses, its skipped jobs. */
  failure: number
  /** How strongly the chart's clock shows the run on: fully while one runs, fading with a failed one's marks. */
  clock: number
  stamp: number
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
const within = (share: number, [a, b]: Window) => clamp01((share - a) / (b - a || 1))
const inFix = (share: number, [a, b]: Window): number => within(share, [FIXING + a * FIX, FIXING + b * FIX])

/** Where every job is at `t` seconds into a run that fails at `fails`, if it does. */
function jobsAt(t: number, fails: number | null): CiScene['jobs'] {
  const jobs = {} as CiScene['jobs']
  JOBS.forEach(({ id }) => {
    const [start, end] = SCHEDULE[id]
    const done = clamp01((t - start) / (end - start))
    // A job runs from the moment it starts, with nothing done yet, as the change goes in.
    let state: JobState = t >= end ? 'passed' : t >= start ? 'running' : 'pending'
    if (fails !== null && t >= fails) {
      state = id === 'lint' ? 'failed' : 'skipped'
    }
    jobs[id] = { state, done: id === 'lint' || fails === null ? done : 0 }
  })
  return jobs
}

/** Everything the render shows at `share` of the way, worked out from the share alone. */
export function ciScene(share: number): CiScene {
  const p = clamp01(share)
  const wrong = within(p, WRONG)
  const scene: CiScene = {
    cloud: within(p, CLOUD),
    wrong,
    struck: within(p, [FAILED, FAILED + STRIKE]),
    caught: within(p, [FAILED, FAILED + CAUGHT]),
    kept: 1 - inFix(p, ERASE),
    right: inFix(p, RIGHT),
    revision: p >= FIXING + RIGHT[0] * FIX ? 2 : wrong > 0 ? 1 : 0,
    run: null,
    jobs: jobsAt(-1, null),
    failure: 0,
    clock: 0,
    stamp: 0,
  }

  if (p >= SECOND) {
    // At its end the run is over, whatever the arithmetic rounds to.
    const t = p >= DONE ? LENGTH : (p - SECOND) / RATE
    const review = SCHEDULE.review[1]
    scene.run = { no: RUNS.passed, t: Math.min(t, LENGTH) }
    scene.jobs = jobsAt(t, null)
    scene.clock = 1
    scene.stamp = clamp01((t - review - STAMP[0]) / (STAMP[1] - STAMP[0]))
  } else if (p >= FIRST) {
    const t = Math.min((p - FIRST) / RATE, FAILS)
    // The failure shows once lint finds it, and goes as the fix is made.
    const failure = p >= FAILED ? 1 - inFix(p, [0, 0.6]) : 0
    scene.run = { no: RUNS.failed, t }
    scene.jobs = failure > 0 || p < FAILED ? jobsAt(t, p >= FAILED ? FAILS : null) : jobsAt(-1, null)
    scene.failure = failure
    scene.clock = p < FAILED ? 1 : failure
  }
  return scene
}

/** The change's commit and its fix's, as the tag names them. */
export const COMMITS = { change: 'a3f9c1e', fix: 'b71e0d2' }

/** What the render's tag reads at `share`: what is happening first, the run's number after. */
export function captionOf(share: number): string {
  const p = clamp01(share)
  const { run, jobs, revision, failure } = ciScene(p)
  if (!run) return revision ? `git push · ${COMMITS.change}` : 'main · clean'
  if (run.no === RUNS.failed) {
    if (p < FAILED) return run.t < PUSH ? `git push · ${COMMITS.change}` : `ci #${run.no} · lint`
    if (revision < 2 && failure > 0.4) return 'lint failed · blocked import: ui → features'
    return `fix · features → ui · ${COMMITS.fix}`
  }
  const id = `ci #${run.no}`
  if (run.t < PUSH) return `git push · ${COMMITS.fix}`
  const running = JOBS.filter((job) => jobs[job.id].state === 'running').map((job) => job.id)
  if (running.length > 1) return `${id} · ${running.join(' + ')}, side by side`
  const [job] = running
  if (job === 'vitest' && jobs.jest.state === 'passed') return `${id} · jest passed · vitest running`
  if (job === 'perf') return `${id} · perf · ${jobs.perf.done > 0.8 ? 'under budget' : 'measuring'}`
  if (job === 'review') return `${id} · review · waiting on a person`
  if (job === 'deploy') return `${id} · approved · deploying`
  if (job) return `${id} · ${job}`
  // Between gates, the job that last passed: the one whose end let the change go on.
  const passed = JOBS.filter((each) => jobs[each.id].state === 'passed')
    .sort((a, b) => SCHEDULE[a.id][1] - SCHEDULE[b.id][1])
    .at(-1)?.id
  if (passed === 'deploy') return `${id} · passed · deployed`
  if (passed === 'review') return `${id} · approved`
  return passed ? `${id} · ${passed} passed` : `${id} · queued`
}

/**
 * How far a gate shows its job has gone: all the way once passed, as far as
 * it has run while running, and where it stopped if it failed, going back as
 * the failure clears.
 */
export function shownOf(scene: CiScene, job: JobId): number {
  const { state, done } = scene.jobs[job]
  if (state === 'passed') return 1
  if (state === 'running') return done
  return state === 'failed' ? FAILS_AT * scene.failure : 0
}
