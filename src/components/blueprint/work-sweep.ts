// The pinned Experience sheet at any point in its scroll. Each plate after
// the first comes in as a fresh sheet fed down over the last print: a
// blueprint on grid paper, pencil drawing and wireframe copy, with the scan
// bar following the sheet's edge down and rendering it to ink. The first plate
// is a blueprint already when the sheet pins, so it is only scanned. A plate
// acts out its work while it is inked and in full view.
import type { PlateMotion } from './plates/plate-motion'
import type { Split } from './split'
import { edgesOf, type Sequence } from './work-sequence'

/** How far the sheet's edge leads the scan bar, in stage heights. */
const LEAD = 0.45

export interface SweepJob {
  job: HTMLElement
  splits: Split[]
  /** The job's drawing, one of its splits. */
  plate: HTMLElement
  motion: PlateMotion | null
}

export interface SweepParts {
  stage: HTMLElement
  paper: HTMLElement
  scan: HTMLElement
  scanTag: HTMLElement
  feedTag: HTMLElement
}

interface Box {
  top: number
  bottom: number
}

const percent = (share: number) => `${(share * 100).toFixed(3)}%`
/** A fade in over the first and out over the last few hundredths of a travel. */
const fade = (share: number) => Math.max(0, Math.min(1, share * 14, (1 - share) * 14)).toFixed(3)

export function createSweep(parts: SweepParts, jobs: SweepJob[], sequence: Sequence) {
  const { stage, paper, scan, scanTag, feedTag } = parts
  let height = 0
  let boxes: Box[][] = []
  let plates: Box[] = []
  let visible = false
  let last = 0

  /** Where each block sits on the stage; call after anything moves them. */
  const measure = () => {
    const origin = stage.getBoundingClientRect().top
    const boxOf = (el: HTMLElement): Box => {
      const { top, bottom } = el.getBoundingClientRect()
      return { top: top - origin, bottom: bottom - origin }
    }
    height = stage.clientHeight
    boxes = jobs.map(({ splits }) => splits.map(({ block }) => boxOf(block)))
    plates = jobs.map(({ plate }) => boxOf(plate))
  }

  /** Cuts a job's blocks at the scan line: ink above it, the drawing below. */
  const cut = (j: number, line: number) =>
    jobs[j].splits.forEach((split, k) => {
      const { top, bottom } = boxes[j][k]
      split.set((line - top) / Math.max(1, bottom - top), 'y')
    })

  const render = (progress: number) => {
    last = progress
    const beat = sequence.at(progress)
    const { index } = beat
    const { feed, scan: scanned } = edgesOf(beat, LEAD)
    const feedAt = feed * height
    const scanAt = scanned * height

    jobs.forEach(({ job }, j) => {
      let clip = 'inset(0 0 100% 0)'
      if (j === index) {
        clip = feed < 1 ? `inset(0 0 ${percent(1 - feed)} 0)` : ''
        cut(j, scanAt)
      } else if (j === index - 1 && feed < 1) {
        clip = `inset(${percent(feed)} 0 0 0)`
        cut(j, height)
      }
      job.style.clipPath = clip
    })
    paper.style.clipPath =
      scanned < feed ? `inset(${percent(scanned)} 0 ${percent(1 - feed)} 0)` : 'inset(0 0 100% 0)'

    scan.style.setProperty('--scan-y', `${scanAt.toFixed(1)}px`)
    scan.style.setProperty('--scan-on', fade(scanned))
    scan.style.setProperty('--feed-y', `${feedAt.toFixed(1)}px`)
    scan.style.setProperty('--feed-on', index > 0 ? fade(feed) : '0')
    const no = String(index + 1).padStart(2, '0')
    if (scanned > 0 && scanned < 1) scanTag.textContent = `scan ${no} · ${Math.round(scanned * 100)}%`
    if (index > 0 && feed < 1) feedTag.textContent = `feed · fig. ${no}`

    direct(index, feedAt, scanAt, feed)
  }

  /** Plays the plates in full view, freezes those part covered, and resets those out of sight. */
  const direct = (index: number, feedAt: number, scanAt: number, feed: number) =>
    jobs.forEach(({ motion }, j) => {
      if (!motion) return
      const { top, bottom } = plates[j] ?? { top: 0, bottom: 0 }
      if (j === index) {
        if (scanAt <= top) motion.reset()
        else if (visible && scanAt >= bottom) motion.play()
        else motion.pause()
      } else if (j === index - 1 && feed < 1) {
        if (visible && feedAt <= top) motion.play()
        else motion.pause()
      } else motion.reset()
    })

  /** Whether the stage is on screen at all; plates stop while it isn't. */
  const show = (on: boolean) => {
    visible = on
    render(last)
  }

  const clear = () => {
    jobs.forEach(({ job, motion }) => {
      job.style.clipPath = ''
      motion?.reset()
    })
    paper.style.clipPath = ''
  }

  return { measure, render, show, clear }
}
