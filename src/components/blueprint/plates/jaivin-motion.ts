// The Linda Jaivin plate in motion. The book lies open at a book's page,
// the next leaf lifted at its corner. The leaf turns: its corner leads, it
// stands, the next book's cover comes over on its back and it falls with its
// edge trailing, its shadow crossing the pages beneath. As it passes
// upright, the shelf lights the next book and the route is typed out anew.
// Then the next leaf lifts at its corner, and so on through all fifteen
// books, until the book lies open where it began.
//
// The round repeats. When it wraps, GSAP puts every tweened property back
// to the value it had when the round began, so the round must end exactly
// where it began; whatever its callbacks set they set back to that pose.
import { gsap } from '@/lib/motion/scroll'
import { BOOKS, OPEN_AT, bookAfter, routeOf, shelfCount } from './jaivin-books'
import { REST_LIFT, drawLeaf, inkPage, leafMarks, leafShadow, pageSurface, restingLeafMarks } from './jaivin-book'
import { PENS, pageMarks, type PageMarks, type PageSide } from './jaivin-spread'
import { createPathPool } from './path-pool'
import { LATER, all, light, one, type Choreographer } from './plate-motion'

/** Seconds the book lies open, the leaf takes to turn, settles, and lifts at its corner. */
const REST = 1.6
const TURN = 1.5
const SETTLE = 0.35
const LIFT = 0.45
const STEP = REST + TURN + SETTLE + LIFT
/** Seconds to type a route out. */
const TYPE = 0.5
/** How far a lit book rises from the shelf. */
const RAISE = -5

export const jaivin: Choreographer = (art) => {
  const pool = createPathPool(one<SVGGElement>(art, '[data-leaf]'))
  const shadow = one(art, '[data-shadow]')
  const route = one<SVGTextElement>(art, '[data-route]')
  const count = one<SVGTextElement>(art, '[data-route-count]')
  const spines = all<SVGGElement>(art, '[data-spine]')
  const pens = (side: PageSide) =>
    Object.fromEntries(PENS.map((pen) => [pen, one(art, `[data-page="${side}"] [data-pen="${pen}"]`)]))
  const page = { verso: pens('verso'), recto: pens('recto') }
  const surface = { verso: pageSurface('verso'), recto: pageSurface('recto') }

  // Each book's two pages, worked out once: as marks for the leaf, as ink for the pages.
  const marks = new Map<string, PageMarks>()
  const marksOf = (index: number, side: PageSide) => {
    const key = `${index}${side}`
    if (!marks.has(key)) marks.set(key, pageMarks(BOOKS[index], side))
    return marks.get(key) as PageMarks
  }
  const inks = new Map<string, Record<string, string>>()
  const lay = (index: number, side: PageSide) => {
    const key = `${index}${side}`
    if (!inks.has(key)) inks.set(key, inkPage(marksOf(index, side), side, surface[side]))
    const ink = inks.get(key) as Record<string, string>
    PENS.forEach((pen) => page[side][pen].setAttribute('d', ink[pen]))
  }

  /** The book lies open at `index`: its left page, and under the leaf the next book's right page. */
  let open = OPEN_AT
  const openAt = (index: number) => {
    open = index
    lay(index, 'verso')
    lay(bookAfter(index), 'recto')
  }
  /**
   * The leaf over the book open at `open`, `t` of the way through its turn.
   * At rest it is drawn whole, as the drawing ships it; once it moves, in patches.
   */
  const leaf = { t: REST_LIFT }
  const drawTurn = () => {
    const front = marksOf(open, 'recto')
    pool.write(
      leaf.t === REST_LIFT
        ? restingLeafMarks(REST_LIFT, front)
        : leafMarks(drawLeaf(leaf.t, front, marksOf(bookAfter(open), 'verso')))
    )
    shadow.setAttribute('d', leafShadow(leaf.t))
  }

  const showBook = (index: number) => {
    count.textContent = shelfCount(index)
    spines.forEach((spine, k) => {
      light(spine.querySelector('rect') as Element, k === index)
      gsap.set(spine, { y: k === index ? RAISE : 0 })
    })
  }

  return {
    pose() {
      openAt(OPEN_AT)
      leaf.t = REST_LIFT
      drawTurn()
      route.textContent = routeOf(BOOKS[OPEN_AT])
      showBook(OPEN_AT)
    },
    timeline() {
      const tl = gsap.timeline({ paused: true })
      const round = gsap.timeline({ repeat: -1 })

      BOOKS.forEach((_, n) => {
        const from = bookAfter(OPEN_AT, n)
        const to = bookAfter(from)
        const at = n * STEP + REST
        const typed = { chars: 0 }
        const text = routeOf(BOOKS[to])
        round
          .fromTo(
            leaf,
            { t: REST_LIFT },
            { t: 1, duration: TURN, ease: 'power1.inOut', onUpdate: drawTurn, ...LATER },
            at
          )
          // As the leaf passes upright, the next book is the one on show.
          .call(() => showBook(to), [], at + TURN * 0.5)
          .fromTo(
            typed,
            { chars: '/books/'.length },
            {
              chars: text.length,
              duration: TYPE,
              ease: 'none',
              onUpdate: () => (route.textContent = text.slice(0, Math.round(typed.chars))),
              ...LATER,
            },
            at + TURN * 0.5
          )
          // Landed: the book lies open at the next book, a fresh leaf flat on its right page.
          .call(
            () => {
              openAt(to)
              leaf.t = 0
              drawTurn()
            },
            [],
            at + TURN
          )
          .fromTo(
            leaf,
            { t: 0 },
            { t: REST_LIFT, duration: LIFT, ease: 'power2.out', onUpdate: drawTurn, ...LATER },
            at + TURN + SETTLE
          )
      })

      return tl.add(round, 0)
    },
  }
}
