// The migration plate in motion. It opens on the old rack busy, its lights
// flickering, with the four moves planned in pencil. One at a time a pen inks
// each site's line through the clamp to VIP: when it lands, the site's light
// goes out on the old rack and comes on on the new. The first move takes
// longest and the rest come quicker, until they overlap. As they land, the
// theme's templates go across and land as blocks. With all four over, the
// old rack and the theme are struck out as retired, VIP's lights settle to
// an easy flicker, and now and then two blocks trade places. All the while
// the three maintained sites take their updates (migration-side-work.ts).
import { gsap } from '@/lib/motion/scroll'
import { measurePoly, pointsOf } from './plate-marks'
import { all, LATER, light, one, type Choreographer } from './plate-motion'
import { CONVERTING, maintainedSites, themeToBlocks } from './migration-side-work'

/** Seconds the old rack is on show, busy, before the first site sets off. */
const BUSY = 0.6
/** The first crossing, in seconds; each later one takes SPEEDUP of the last, and none less than FASTEST. */
const FIRST = 1.2
const SPEEDUP = 0.84
const FASTEST = 0.6
/** When the next site sets off, as a share of the last one's crossing: after it lands at first, alongside it by the end. */
const HANDOFF_FIRST = 1.15
const HANDOFF_LAST = 0.7
/** The bright tail behind the pen, in drawing units. */
const TAIL = 34
/** Seconds after a landing that a block's templates set off. */
const CONVERT_AFTER = 0.2
/** Seconds after the last landing, site or block, that the old rack and the theme are struck out. */
const RETIRE_AFTER = 0.45
/** How far a flickering light dims. */
const DIM = 0.2

type Range = [number, number]

interface Move {
  at: number
  duration: number
  lands: number
}

/** When each site sets off and lands. */
function schedule(count: number): Move[] {
  const moves: Move[] = []
  let at = BUSY
  for (let i = 0; i < count; i += 1) {
    const duration = Math.max(FASTEST, FIRST * SPEEDUP ** i)
    moves.push({ at, duration, lands: at + duration })
    const share = Math.min(1, i / Math.max(1, count - 2))
    at += duration * (HANDOFF_FIRST + (HANDOFF_LAST - HANDOFF_FIRST) * share)
  }
  return moves
}

/** A repeatable pseudo-random number in [0, 1) for `seed`. */
const noise = (seed: number) => {
  const x = Math.sin(seed * 12.9898) * 43758.5453
  return x - Math.floor(x)
}
const pick = ([low, high]: Range, seed: number) => low + (high - low) * noise(seed)

/**
 * A light flickering for `span` seconds: on for `on` seconds at a time, off
 * for `off`, ending on. Keep on + off at a third of a second or more, so it
 * never flashes more than three times a second.
 */
function flicker(target: Element, seed: number, span: number, on: Range, off: Range) {
  const tl = gsap.timeline()
  let at = 0
  for (let k = 0; ; k += 2) {
    at += pick(on, seed + k)
    if (at >= span) break
    tl.set(target, { opacity: DIM }, at)
    at = Math.min(span, at + pick(off, seed + k + 1))
    tl.set(target, { opacity: 1 }, at)
  }
  return tl.set({}, {}, span)
}

export const migration: Choreographer = (art) => {
  const oldLights = all(art, '[data-rack="old"] [data-light]')
  const newLights = all(art, '[data-rack="new"] [data-light]')
  const inks = all<SVGPathElement>(art, '[data-ink]')
  const comets = all<SVGPathElement>(art, '[data-comet]')
  const pens = all<SVGCircleElement>(art, '[data-pen]')
  const pings = all<SVGCircleElement>(art, '[data-ping]')
  const sites = all<SVGGElement>(art, '[data-site]').map((site, i) => {
    const trace = one<SVGPathElement>(site, '[data-trace]')
    const head = one(site, '[data-head]')
    return {
      trace,
      line: measurePoly(pointsOf(trace.getAttribute('d') ?? '')),
      head,
      tip: head.getAttribute('data-tip') ?? '0 0',
      name: one(site, '[data-site-name]'),
      port: one(site, '[data-port]'),
      ink: inks[i],
      comet: comets[i],
      pen: pens[i],
      ping: pings[i],
      oldLight: oldLights[i],
      newLight: newLights[i],
    }
  })
  const clamp = one(art, '[data-clamp]')
  const clampFrom = Number(clamp.getAttribute('x'))
  const clampTo = clampFrom + Number(clamp.getAttribute('width'))
  const counter = one<SVGTextElement>(art, '[data-counter]')
  const total = sites.length

  const oldRack = all(art, '[data-rack="old"] [data-rack-part]')
  const oldTitle = one(art, '[data-rack="old"] [data-rack-title]')
  const oldSub = one<SVGTextElement>(art, '[data-rack="old"] [data-rack-sub]')
  const newTitle = one(art, '[data-rack="new"] [data-rack-title]')
  const strike = one<SVGPathElement>(art, '[data-strike]')
  const [strikeX, strikeY] = pointsOf(strike.getAttribute('d') ?? '')[0] ?? [0, 0]

  const theme = themeToBlocks(art)
  const maintained = maintainedSites(art)

  // How many pens are in the clamp, which stays lit while any is.
  let inClamp = 0
  const inside = sites.map(() => false)
  const passing = (i: number, x: number) => {
    const now = x >= clampFrom && x <= clampTo
    if (now === inside[i]) return
    inside[i] = now
    inClamp += now ? 1 : -1
    light(clamp, inClamp > 0)
  }

  /** Site `i` goes across: a pen inks its line, and on landing its light moves racks. */
  const moveAcross = (tl: gsap.core.Timeline, i: number, { at, duration, lands }: Move) => {
    const { line, trace, head, tip, name, port, ink, comet, pen, ping, oldLight, newLight } = sites[i]
    // The old rack is busy until the site leaves it.
    tl.add(flicker(oldLight, i * 31 + 7, lands - 0.05, [0.25, 0.55], [0.08, 0.15]), 0)

    const drawn = { at: 0 }
    tl.call(() => light([name, port], true), [], at)
      .set([ink, comet, pen], { opacity: 1 }, at)
      .to(
        drawn,
        {
          at: line.length,
          duration,
          ease: 'power1.inOut',
          onUpdate: () => {
            const [x, y] = line.at(drawn.at)
            ink.setAttribute('d', line.slice(0, drawn.at))
            comet.setAttribute('d', line.slice(drawn.at - TAIL, drawn.at))
            pen.setAttribute('cx', x.toFixed(1))
            pen.setAttribute('cy', y.toFixed(1))
            passing(i, x)
          },
        },
        at
      )
      .call(
        () => {
          trace.classList.remove('is-waiting')
          light(port, false)
          port.classList.add('is-retired')
          oldLight.classList.add('is-off')
          newLight.classList.remove('is-off')
          counter.textContent = `migrate · ${i + 1}/${total}`
        },
        [],
        lands
      )
      .set([ink, comet, pen], { opacity: 0 }, lands)
      .set(oldLight, { opacity: 1 }, lands)
      .fromTo(head, { opacity: 1, scale: 0, svgOrigin: tip }, { scale: 1, duration: 0.35, ease: 'back.out(3)', ...LATER }, lands)
      .fromTo(ping, { opacity: 1, attr: { r: 2.2 } }, { opacity: 0, attr: { r: 12 }, duration: 0.7, ease: 'power2.out', ...LATER }, lands)
      .call(() => light(name, false), [], lands + 0.6)
    // VIP's light flickers now and then, for as long as the plate plays.
    tl.add(flicker(newLight, i * 17 + 3, 7, [0.7, 3.2], [0.05, 0.14]).repeat(-1), lands + 0.4)
  }

  /** All four over: the old rack and the theme are struck out, and VIP takes the count. */
  const retire = (tl: gsap.core.Timeline, at: number) => {
    tl.call(
      () => {
        ;[...oldRack, oldTitle].forEach((el) => el.classList.add('is-retired'))
        theme.retire()
        oldSub.textContent = 'retired'
        counter.textContent = `live · ${total} sites`
        light(newTitle, true)
      },
      [],
      at
    )
      .set(strike, { opacity: 1 }, at)
      .fromTo(strike, { scaleX: 0, svgOrigin: `${strikeX} ${strikeY}` }, { scaleX: 1, duration: 0.4, ease: 'power2.inOut', ...LATER }, at)
      .call(() => light(newTitle, false), [], at + 1.4)
  }

  return {
    pose() {
      inClamp = 0
      inside.fill(false)
      sites.forEach(({ trace, head, name, port, ink, comet, pen, ping, oldLight, newLight }) => {
        trace.classList.add('is-waiting')
        port.classList.remove('is-retired')
        light([name, port], false)
        gsap.set(head, { opacity: 0, scale: 1 })
        gsap.set([ink, comet, pen, ping], { opacity: 0 })
        ink.setAttribute('d', '')
        comet.setAttribute('d', '')
        gsap.set(ping, { attr: { r: 2.2 } })
        gsap.set([oldLight, newLight], { opacity: 1 })
        oldLight.classList.remove('is-off')
        newLight.classList.add('is-off')
      })
      light([clamp, newTitle], false)
      counter.textContent = `migrate · 0/${total}`
      ;[...oldRack, oldTitle].forEach((el) => el.classList.remove('is-retired'))
      oldSub.textContent = 'multisite'
      gsap.set(strike, { opacity: 0, scaleX: 1 })
      theme.pose()
      maintained.pose()
    },

    timeline() {
      const tl = gsap.timeline({ paused: true })
      const moves = schedule(total)
      moves.forEach((move, i) => moveAcross(tl, i, move))

      // Each of the first landings sends some of the theme across as a block.
      const converts = Array.from({ length: theme.count }, (_, k) => moves[Math.min(k, total - 1)].lands + CONVERT_AFTER)
      converts.forEach((at, k) => theme.convert(tl, k, at))

      const retiring = Math.max(moves[total - 1].lands, (converts.at(-1) ?? 0) + CONVERTING) + RETIRE_AFTER
      retire(tl, retiring)
      tl.add(theme.shuffle(), retiring + 0.4)
      tl.add(maintained.timeline(), 0)
      return tl
    },
  }
}
