// A book's page on Linda Jaivin's site, set across an open book: the site's
// book layout put onto paper. The left page carries the header's name, the
// title, the cover in its frame, the praise heading and the grid's first
// column; the right page the navigation with Books current, the tag, the
// publication line, the description and text, the buttons, and the grid's
// second column. Drawn in page units from the page's top left, as the page
// is read. Pure, so the build draws what the browser draws.
import { NAV, NAV_CURRENT, type Book } from './jaivin-books.ts'
import type { Pt } from './plate-marks.ts'

/** A page's size, in the book's units: two by three. */
export const PAGE = { width: 120, height: 180 }

/** Marks on a page, by pen: each a list of strokes. */
export interface PageMarks {
  line: Pt[][]
  thin: Pt[][]
  faint: Pt[][]
  accent: Pt[][]
}

export type PageSide = 'verso' | 'recto'

export const PENS = ['line', 'thin', 'faint', 'accent'] as const

/** Margins from the gutter, the outer edge, the head and the foot. */
const MARGIN = { gutter: 13, outer: 11, head: 12, foot: 14 }
const RULE_Y = 20
/** Where the praise grid starts, on both pages, and how far down it may run. */
const GRID = { top: 136, bottom: PAGE.height - MARGIN.foot, gap: 2.4 }
/** Page units a title character takes up. */
const CHARACTER = 2

const rect = (x: number, y: number, width: number, height: number): Pt[] => [
  [x, y],
  [x + width, y],
  [x + width, y + height],
  [x, y + height],
  [x, y],
]

/** A pill: a rectangle with round ends, as the site's buttons and tags are. */
function pill(x: number, y: number, width: number, height: number): Pt[] {
  const r = height / 2
  const end = (cx: number, from: number): Pt[] =>
    Array.from({ length: 7 }, (_, k) => {
      const a = from + (k * Math.PI) / 6
      return [cx + r * Math.cos(a), y + r + r * Math.sin(a)]
    })
  const points = [...end(x + width - r, -Math.PI / 2), ...end(x + r, Math.PI / 2)]
  return [...points, points[0]]
}

const across = (x1: number, x2: number, y: number): Pt[] => [
  [x1, y],
  [x2, y],
]

/** The text block's left and right, for a page lying on `side`. */
function block(side: PageSide) {
  return side === 'verso'
    ? { left: MARGIN.outer, right: PAGE.width - MARGIN.gutter }
    : { left: MARGIN.gutter, right: PAGE.width - MARGIN.outer }
}

/** One column of the praise grid: a quote block for each quote it holds, a red rule down its left. */
function praiseColumn(marks: PageMarks, side: PageSide, count: number, rows: number) {
  if (!count) return
  const { left, right } = block(side)
  const height = (GRID.bottom - GRID.top - (rows - 1) * GRID.gap) / rows
  for (let k = 0; k < count; k += 1) {
    const top = GRID.top + k * (height + GRID.gap)
    marks.thin.push(rect(left, top, right - left, height))
    marks.accent.push([
      [left + 1.2, top],
      [left + 1.2, top + height],
    ])
    // A quote's lines, as many as the block has room for.
    for (let y = top + 3.2; y < top + height - 1.5; y += 3.2) marks.faint.push(across(left + 4, right - 4, y))
  }
}

/** The left page: the name, the title, the cover, and the praise grid's first column. */
function verso(book: Book, marks: PageMarks) {
  const { left, right } = block('verso')
  marks.line.push(across(left, left + 30, MARGIN.head))
  marks.thin.push(across(left, PAGE.width, RULE_Y))

  // The title runs on to a second line when it is too long for one.
  const run = book.title * CHARACTER
  const room = right - left
  marks.line.push(across(left, left + Math.min(run, room), 31))
  if (run > room) marks.line.push(across(left, left + Math.min(run - room, room), 37))

  // The cover, two by three, in its frame; an image, so crossed.
  const frame = { width: 54, top: 46, height: 76 }
  const x = left + (room - frame.width) / 2
  marks.thin.push(rect(x, frame.top, frame.width, frame.height))
  const cover = { height: frame.height - 10, width: ((frame.height - 10) * 2) / 3 }
  const cx = x + (frame.width - cover.width) / 2
  const cy = frame.top + 5
  marks.line.push(rect(cx, cy, cover.width, cover.height))
  marks.faint.push(
    [
      [cx, cy],
      [cx + cover.width, cy + cover.height],
    ],
    [
      [cx + cover.width, cy],
      [cx, cy + cover.height],
    ]
  )

  marks.line.push(across(left, left + 44, 129))
  const rows = Math.ceil(book.praise / 2)
  praiseColumn(marks, 'verso', rows, rows)
}

/** The navigation's items across the right page's head: where each starts and ends. */
function navItems(): [Pt, Pt][] {
  const { left, right } = block('recto')
  const step = (right - left) / NAV.length
  return NAV.map((_, k) => {
    const end = right - (NAV.length - 1 - k) * step
    return [
      [end - step + 3, MARGIN.head],
      [end, MARGIN.head],
    ]
  })
}

/** The middle of the current page's navigation item, on the right page. */
export const CURRENT_NAV: Pt = (() => {
  const [[x1, y], [x2]] = navItems()[NAV_CURRENT]
  return [(x1 + x2) / 2, y]
})()

/** The right page: the navigation, the details, the buttons, and the praise grid's second column. */
function recto(book: Book, marks: PageMarks) {
  const { left, right } = block('recto')
  marks.thin.push(across(0, PAGE.width, RULE_Y))
  // The navigation, set right; Books is the current page.
  navItems().forEach((item, k) => (k === NAV_CURRENT ? marks.accent : marks.thin).push(item))

  marks.thin.push(pill(left, 26, 22, 5))
  marks.thin.push(across(left, left + 46, 38))
  for (const [k, y] of [44, 49.5, 55].entries()) marks.line.push(across(left, k === 2 ? left + 52 : right, y))
  for (let y = 63; y <= 93; y += 5) marks.faint.push(across(left, y === 93 ? left + 40 : right, y))

  // The buttons, set right, buy first.
  const button = { width: 28, height: 7, gap: 3 }
  for (let k = 0; k < book.buttons; k += 1) {
    const x = right - (book.buttons - k) * button.width - (book.buttons - 1 - k) * button.gap
    marks.thin.push(pill(x, 104, button.width, button.height))
  }

  const rows = Math.ceil(book.praise / 2)
  praiseColumn(marks, 'recto', Math.floor(book.praise / 2), rows)
}

/** What `book`'s page puts on its `side` of the spread. */
export function pageMarks(book: Book, side: PageSide): PageMarks {
  const marks: PageMarks = { line: [], thin: [], faint: [], accent: [] }
  if (side === 'verso') verso(book, marks)
  else recto(book, marks)
  return marks
}
