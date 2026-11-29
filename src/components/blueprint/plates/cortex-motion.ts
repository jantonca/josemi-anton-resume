// The Cortex TMS plate in motion: the agent reads its HOT docs, code commits
// land until the docs are 45 days behind and PATTERNS goes stale, a validate
// pass across the tiers finds it, and a doc commit brings it up to date.
// Then the log winds back for the next round.
import { gsap } from '@/lib/motion/scroll'
import { dimension } from './plate-marks'
import { all, light, one, ride, type Choreographer } from './plate-motion'

/** Code commits on show before the round starts. */
const SHOWN = 2
/** How far behind the docs are once every commit has landed, in days. */
const STALE_DAYS = 45
/** The day count once the commits on show have landed. */
const START_DAYS = 10
/** Seconds between commits. */
const COMMIT_EVERY = 0.45
/** Seconds the validate pass takes across the tiers. */
const VALIDATE_TIME = 1.8

export const cortex: Choreographer = (art) => {
  const caret = one(art, '[data-caret]')
  const pulse = one<SVGCircleElement>(art, '[data-pulse]')
  const readHot = one<SVGPathElement>(art, '[data-read-hot]')
  const hot = all(art, '[data-hot] > path:first-child')
  const commits = all<SVGCircleElement>(art, '[data-commit]')
  const docCommit = one(art, '[data-doc-commit]')
  const age = one(art, '[data-age]')
  const ageLabel = one<SVGTextElement>(art, '[data-age-label]')
  const stale = one(art, '[data-warm="PATTERNS"] > path')
  const tag = one(art, '[data-stale-tag]')
  const validate = one(art, '[data-validate]')

  const [from, y] = (age.dataset.age ?? '').split(' ').map(Number)
  const xs = commits.map((commit) => Number(commit.getAttribute('cx')))
  const [first, last] = [xs[SHOWN - 1], xs[xs.length - 1]]
  const daysAt = (x: number) => Math.round(START_DAYS + ((x - first) / (last - first)) * (STALE_DAYS - START_DAYS))
  /** The docs' age, measured from their last commit to the code's at `x`. */
  const measure = (x: number) => {
    const line = dimension([from, y], [x, y])
    age.setAttribute('d', line.d)
    ageLabel.setAttribute('x', String(line.mid.x))
    ageLabel.textContent = `Δ ${daysAt(x)} d`
  }
  // Where the validate pass reaches the stale doc, as a share of its run.
  const tiers = { left: 190, width: 416 }
  const staleX = Number(stale.getAttribute('d')?.match(/^M([\d.]+)/)?.[1] ?? tiers.left)
  const finds = (staleX - tiers.left) / tiers.width

  return {
    pose() {
      gsap.set(commits, { opacity: (index) => (index < SHOWN ? 1 : 0), scale: 1, transformOrigin: '50% 50%' })
      gsap.set([docCommit, tag, validate, pulse], { opacity: 0 })
      gsap.set([age, ageLabel, caret], { opacity: 1 })
      gsap.set(validate, { x: 0 })
      measure(first)
      light([...hot, stale], false)
      stale.classList.remove('is-waiting')
    },
    timeline() {
      const tl = gsap.timeline({ paused: true })
      tl.to(caret, { opacity: 0, duration: 0.55, ease: 'steps(1)', repeat: -1, yoyo: true }, 0)

      const round = gsap.timeline({ repeat: -1, repeatDelay: 0.8 })
      // The agent reads its HOT docs.
      round
        .set(pulse, { opacity: 1 }, 0)
        .add(ride(pulse, readHot, { duration: 0.8 }), 0)
        .set(pulse, { opacity: 0 }, 0.8)
        .call(() => light(hot, true), [], 0.8)
        .call(() => light(hot, false), [], 2)

      // Code commits land and the docs fall behind.
      const reach = { x: first }
      commits.slice(SHOWN).forEach((commit, k) => {
        const at = 1.2 + k * COMMIT_EVERY
        round
          .fromTo(commit, { opacity: 0, scale: 0.2 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(2)' }, at)
          .to(reach, { x: xs[SHOWN + k], duration: 0.3, ease: 'power2.out', onUpdate: () => measure(reach.x) }, at)
      })

      // PATTERNS goes stale; a validate pass finds it.
      const goesStale = 1.2 + (commits.length - SHOWN) * COMMIT_EVERY
      const checking = goesStale + 0.7
      round
        .call(() => stale.classList.add('is-waiting'), [], goesStale)
        .to(tag, { opacity: 1, duration: 0.25 }, goesStale)
        .set(validate, { opacity: 1 }, checking)
        .fromTo(validate, { x: 0 }, { x: tiers.width, duration: VALIDATE_TIME, ease: 'none' }, checking)
        .call(() => light(stale, true), [], checking + finds * VALIDATE_TIME)
        .set(validate, { opacity: 0 }, checking + VALIDATE_TIME)

      // A doc commit brings it up to date.
      const updated = checking + VALIDATE_TIME + 0.3
      round
        .fromTo(docCommit, { opacity: 0, scale: 0.2 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(2)' }, updated)
        .to([age, ageLabel, tag], { opacity: 0, duration: 0.3 }, updated)
        .call(() => stale.classList.remove('is-waiting'), [], updated + 0.2)
        .call(() => light(stale, false), [], updated + 1.4)

      // The log winds back for the next round.
      const rewind = updated + 2
      round
        .to([...commits.slice(SHOWN), docCommit], { opacity: 0, duration: 0.5 }, rewind)
        .call(
          () => {
            reach.x = first
            measure(first)
          },
          [],
          rewind + 0.5
        )
        .to([age, ageLabel], { opacity: 1, duration: 0.4 }, rewind + 0.5)

      return tl.add(round, 0)
    },
  }
}
