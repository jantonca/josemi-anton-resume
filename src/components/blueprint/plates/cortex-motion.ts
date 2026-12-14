// The Cortex TMS plate in motion. It opens as drawn: PATTERNS.md has fallen
// 45 days and 12 commits behind the code, its ink worn back to pencil, and
// the agent's last validate run says it may be outdated. The agent's pen
// runs out to it and re-inks it stroke by stroke; the doc's new commit lands
// past the code's, and the log scrolls on until that commit is where the
// old one was. A new session starts: the agent reads its HOT docs, then
// PATTERNS on demand. Then the code moves on without it. Each commit wears
// the ink a little more; a check part way says the doc is still current;
// once it is more than 30 days behind with at least 3 commits since, the
// next check finds it outdated, and the plate is back where it began.
//
// The round repeats. When it wraps, GSAP puts every tweened property back
// to the value it had when the round began, so the round must end exactly
// where it began; whatever its callbacks set they set back to that pose.
import { gsap } from '@/lib/motion/scroll'
import {
  COMMIT_DAYS,
  LOG,
  MIDWAY_COMMIT,
  READS,
  SCROLL,
  STALE_DOC,
  WARM,
  commitXs,
  daysAt,
  docMarks,
  staleDoc,
  verdict,
  wearAt,
  wornStroke,
} from './cortex-scene'
import { createTerminal } from './cortex-terminal'
import { dimension, measureStrokes, type MeasuredStrokes } from './plate-marks'
import { all, LATER, light, one, type Choreographer } from './plate-motion'

/** Seconds the plate rests as drawn before the agent's pen sets off. */
const REST = 0.35
/** Seconds for the pen to run a read line, and to re-ink the doc. */
const READ = 0.42
const REINK = 1.3
/** Seconds from the doc's new commit to the log scrolling on, and the scroll itself. */
const SETTLE = 0.45
const SCROLL_TIME = 0.8
/** Seconds between code commits, and a commit's pop. */
const COMMIT_EVERY = 0.24
const POP = 0.3
/** Seconds a validate run lights the measurement it reports on. */
const MEASURED = 0.9
/** Seconds the plate rests as drawn again before the round repeats. */
const HOLD = 1.7
/** The bright tail behind the pen, in drawing units. */
const TAIL = 30
/**
 * How much faster than the doc as a whole each of its lines wears: outline,
 * fold, then its text, which goes to pencil first. All are pencil by the end.
 */
const WEAR_RATES = [1, 1.25, 1.6, 1.35, 1.5, 1.2]

interface Doc {
  outline: Element
  lines: Element[]
}

export const cortex: Choreographer = (art) => {
  const terminal = createTerminal(art)
  const pen = one<SVGCircleElement>(art, '[data-pen]')
  const comet = one(art, '[data-comet]')
  const reink = { outline: one(art, '[data-reink="outline"]'), lines: one(art, '[data-reink="lines"]') }
  const hot: Doc[] = all(art, '[data-hot]').map((doc) => ({ outline: one(doc, '[data-outline]'), lines: all(doc, '[data-line]') }))
  const staleGroup = one(art, `[data-warm="${STALE_DOC}"]`)
  const stale: Doc = { outline: one(staleGroup, '[data-outline]'), lines: all(staleGroup, '[data-line]') }
  const worn = all<SVGPathElement>(staleGroup, 'path')
  const tag = one(art, '[data-stale-tag]')
  const log = one(art, '[data-log]')
  const commits = all(art, '[data-commit]')
  const docCommit = one(art, '[data-doc-commit]')
  const age = one(art, '[data-age]')
  const ageLabel = one<SVGTextElement>(art, '[data-age-label]')
  const limit = one(art, '[data-limit]')
  const limitLabel = one(art, '[data-limit-label]')
  const count = one<SVGTextElement>(art, '[data-count]')

  // The pen's runs: out along a read line, and round the doc, outline first.
  const reads = { hot: measureStrokes([READS.hot]), warm: measureStrokes([READS.warm]) }
  const marks = docMarks(staleDoc().x, WARM.docY)
  const docRun = measureStrokes([marks.outline, marks.fold, ...marks.lines])
  const thinStrokes = [1, ...marks.lines.map((_, k) => k + 2)]
  const xs = commitXs()
  const ageY = LOG.y + 20

  /** How worn the doc's ink looks, 0 (inked) to 1 (pencil). */
  const wear = (share: number) => {
    worn.forEach((path, k) => {
      const own = Math.min(1, share * (WEAR_RATES[k] ?? 1))
      const { dasharray, opacity } = wornStroke(own)
      path.style.strokeDasharray = own > 0 ? dasharray : ''
      path.style.strokeOpacity = own > 0 ? String(opacity) : ''
    })
  }
  /** The doc's age, measured from its last commit to the code's newest at `x`, and its ink worn to match. */
  const measure = (x: number) => {
    const line = dimension([LOG.doc, ageY], [x, ageY])
    age.setAttribute('d', line.d)
    ageLabel.setAttribute('x', String(line.mid.x))
    ageLabel.textContent = `Δ ${Math.round(daysAt(x))} d`
    wear(wearAt(daysAt(x)))
  }
  /** Where the code stands after `landed` commits: the limits it is past, and the count. */
  const judge = (landed: number) => {
    const { days, commits: enough } = verdict(landed ? COMMIT_DAYS[landed - 1] : 0, landed)
    light([limit, limitLabel], days)
    light(count, enough)
    count.textContent = `${landed} commit${landed === 1 ? '' : 's'}`
  }

  /** The pen runs `path` from `at`, calling `inking` with how far it has got; returns when it is done. */
  const trace = (tl: gsap.core.Timeline, path: MeasuredStrokes, at: number, duration: number, inking?: (distance: number) => void) => {
    const drawn = { at: 0 }
    tl.set([pen, comet], { opacity: 1 }, at)
      .to(
        drawn,
        {
          at: path.length,
          duration,
          ease: 'power1.inOut',
          onUpdate: () => {
            const [x, y] = path.at(drawn.at)
            pen.setAttribute('cx', x.toFixed(1))
            pen.setAttribute('cy', y.toFixed(1))
            comet.setAttribute('d', path.tail(drawn.at, TAIL))
            inking?.(drawn.at)
          },
        },
        at
      )
      .set([pen, comet], { opacity: 0 }, at + duration)
    return at + duration
  }

  /** A doc being read: it lights, then its lines one by one, and it goes dark again. */
  const read = (tl: gsap.core.Timeline, { outline, lines }: Doc, at: number, hold = 0.8) => {
    tl.call(() => light(outline, true), [], at)
    lines.forEach((line, k) => tl.call(() => light(line, true), [], at + 0.06 * (k + 1)))
    tl.call(() => light([outline, ...lines], false), [], at + hold)
  }

  /** Validate runs, and lights the measurement it reports on while its verdict prints. */
  const check = (tl: gsap.core.Timeline, at: number, landed: number) => {
    const printed = terminal.validate(tl, at, verdict(COMMIT_DAYS[landed - 1], landed).stale)
    tl.call(() => light([age, ageLabel], true), [], printed).call(() => light([age, ageLabel], false), [], printed + MEASURED)
    return printed
  }

  /** The agent re-inks the stale doc, and its new commit lands past the code's newest. */
  const update = (tl: gsap.core.Timeline, at: number) => {
    const reached = trace(tl, reads.warm, at, READ)
    tl.to(tag, { opacity: 0, duration: 0.3 }, reached)
    const inked = trace(tl, docRun, reached, REINK, (distance) => {
      reink.outline.setAttribute('d', docRun.inked(distance, [0]))
      reink.lines.setAttribute('d', docRun.inked(distance, thinStrokes))
    })
    tl.call(
      () => {
        wear(0)
        reink.outline.setAttribute('d', '')
        reink.lines.setAttribute('d', '')
        light(stale.outline, true)
      },
      [],
      inked
    )
      .fromTo(docCommit, { opacity: 1, scale: 0.2 }, { scale: 1, duration: POP, ease: 'back.out(2)', ...LATER }, inked)
      .to([age, ageLabel, limit, limitLabel, count], { opacity: 0, duration: 0.3 }, inked)
    return inked
  }

  /** The log scrolls on until the doc's new commit is where the old one was, and the count starts again. */
  const scrollOn = (tl: gsap.core.Timeline, at: number) => {
    const scrolled = at + SCROLL_TIME
    tl.call(() => light(stale.outline, false), [], at)
      .to(log, { x: -SCROLL, duration: SCROLL_TIME, ease: 'power2.inOut' }, at)
      .set(log, { x: 0 }, scrolled)
      .set([...commits, docCommit], { opacity: 0 }, scrolled)
      .call(
        () => {
          measure(LOG.doc)
          judge(0)
        },
        [],
        scrolled
      )
      .to([limit, limitLabel], { opacity: 1, duration: 0.3 }, scrolled)
    return scrolled
  }

  /** A new session: the HOT docs, always; PATTERNS, on demand. */
  const session = (tl: gsap.core.Timeline, at: number) => {
    const readHot = trace(tl, reads.hot, at, READ)
    hot.forEach((doc, k) => read(tl, doc, readHot + 0.1 * k))
    const readWarm = trace(tl, reads.warm, readHot + 0.25, READ)
    read(tl, stale, readWarm, 0.6)
    return readWarm
  }

  /** The code moves on without the doc. A check part way finds it current; the last finds it outdated. */
  const drift = (tl: gsap.core.Timeline, from: number) => {
    const reach = { x: LOG.doc }
    const land = (k: number, at: number) => {
      tl.fromTo(commits[k], { opacity: 0, scale: 0.2 }, { opacity: 1, scale: 1, duration: POP, ease: 'back.out(2)', ...LATER }, at)
        .to(reach, { x: xs[k], duration: POP, ease: 'power2.out', onUpdate: () => measure(reach.x) }, at)
        .call(() => judge(k + 1), [], at)
      if (k === 0) tl.to([age, ageLabel, count], { opacity: 1, duration: 0.2 }, at)
    }
    let at = from
    for (let k = 0; k < MIDWAY_COMMIT; k += 1, at += COMMIT_EVERY) land(k, at)
    at = check(tl, at + 0.1, MIDWAY_COMMIT) + 0.25
    for (let k = MIDWAY_COMMIT; k < COMMIT_DAYS.length; k += 1, at += COMMIT_EVERY) land(k, at)
    const found = check(tl, at + 0.3, COMMIT_DAYS.length)
    tl.fromTo(tag, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(2.5)', ...LATER }, found)
    return found
  }

  return {
    pose() {
      terminal.pose()
      gsap.set([pen, comet], { opacity: 0 })
      pen.setAttribute('cx', String(READS.warm[0][0]))
      pen.setAttribute('cy', String(READS.warm[0][1]))
      comet.setAttribute('d', '')
      reink.outline.setAttribute('d', '')
      reink.lines.setAttribute('d', '')
      ;[...hot, stale].forEach(({ outline, lines }) => light([outline, ...lines], false))
      light([age, ageLabel], false)
      gsap.set(log, { x: 0 })
      gsap.set(commits, { opacity: 1, scale: 1, transformOrigin: '50% 50%' })
      gsap.set(docCommit, { opacity: 0, scale: 1, transformOrigin: '50% 50%' })
      gsap.set([tag, age, ageLabel, limit, limitLabel, count, terminal.caret], { opacity: 1 })
      gsap.set(tag, { scale: 1, transformOrigin: '50% 100%' })
      measure(LOG.newest)
      judge(COMMIT_DAYS.length)
    },

    timeline() {
      const tl = gsap.timeline({ paused: true })
      tl.to(terminal.caret, { opacity: 0, duration: 0.55, ease: 'steps(1)', repeat: -1, yoyo: true }, 0)

      const round = gsap.timeline({ repeat: -1 })
      const inked = update(round, REST)
      const scrolled = scrollOn(round, inked + SETTLE)
      const settled = session(round, scrolled + 0.15)
      const found = drift(round, settled + 0.5)
      round.set({}, {}, found + HOLD)
      return tl.add(round, 0)
    },
  }
}
