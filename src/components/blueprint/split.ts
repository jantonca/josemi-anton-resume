// A block shown in both of its states at once, split at an edge: the
// finished ink to the left of the edge and the drawing to its right. Moving
// the edge from 0 to 1 renders the block left to right, and back un-renders
// it. Split across instead, ink is above the edge and the drawing below, for a
// block rendered top to bottom. Text blocks get their drawing made for them
// (grey bars on the copy's own line boxes); other blocks bring their own
// .split-ink and .split-wire layers.
// A block with data-note also gets drafting notes in its drawing.
import { annotate } from './sheet-notes'

/** Down the block (x, the edge moves left to right) or across it (y, top to bottom). */
export type Axis = 'x' | 'y'

export interface Split {
  block: HTMLElement
  /** Where the edge is, as a share of the block's width from its left, or of its height from its top. */
  set(share: number, axis?: Axis): void
}

/** Only the edge cuts: glyphs, strokes and notes beyond the block's other sides stay whole. */
const SPILL_Y = '-50vh'
const SPILL_X = '-50vw'

export function split(block: HTMLElement): Split {
  const own = (selector: string) => block.querySelector<HTMLElement>(`:scope > ${selector}`)
  if (!own('.split-ink')) wrapText(block)
  const ink = own('.split-ink')
  const wire = own('.split-wire')
  if (!ink || !wire) throw new Error('A split block needs .split-ink and .split-wire layers')

  annotate(block, wire)
  block.classList.add('is-split')
  let current = ''
  const set = (share: number, axis: Axis = 'x') => {
    const edge = Math.min(1, Math.max(0, share))
    const key = `${axis}${edge}`
    if (key === current) return
    current = key
    const at = (edge * 100).toFixed(3)
    const rest = (100 - edge * 100).toFixed(3)
    const cut = edge > 0 && edge < 1
    // The ink is clipped away rather than hidden: visibility:hidden would also
    // take its text out of the accessibility tree until the block renders.
    const unrendered = axis === 'x' ? 'inset(0 100% 0 0)' : 'inset(0 0 100% 0)'
    wire.style.visibility = edge < 1 ? '' : 'hidden'
    if (edge === 0) {
      ink.style.clipPath = unrendered
      wire.style.clipPath = ''
    } else if (axis === 'x') {
      ink.style.clipPath = cut ? `inset(${SPILL_Y} ${rest}% ${SPILL_Y} ${SPILL_X})` : ''
      wire.style.clipPath = cut ? `inset(${SPILL_Y} ${SPILL_X} ${SPILL_Y} ${at}%)` : ''
    } else {
      ink.style.clipPath = cut ? `inset(${SPILL_Y} ${SPILL_X} ${rest}% ${SPILL_X})` : ''
      wire.style.clipPath = cut ? `inset(${at}% ${SPILL_X} ${SPILL_Y} ${SPILL_X})` : ''
    }
  }
  set(0)
  return { block, set }
}

/** Moves the block's copy into an ink layer and lays a barred copy over it. */
function wrapText(block: HTMLElement) {
  const ink = document.createElement('span')
  ink.className = 'split-ink'
  ink.append(...block.childNodes)

  const bars = document.createElement('span')
  bars.className = 'split-bars'
  bars.append(...[...ink.childNodes].map(inertCopy))
  const wire = document.createElement('span')
  wire.className = 'split-wire'
  wire.setAttribute('aria-hidden', 'true')
  wire.append(bars)

  block.append(ink, wire)
}

/** A copy that lays out the same but can't be focused or clash on ids. */
function inertCopy(node: Node): Node {
  const copy = node.cloneNode(true)
  if (!(copy instanceof Element)) return copy
  const holder = document.createElement('span')
  holder.append(copy)
  holder.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'))
  holder.querySelectorAll('a').forEach((link) => {
    const span = document.createElement('span')
    span.className = link.className
    span.append(...link.childNodes)
    link.replaceWith(span)
  })
  return holder.firstChild ?? copy
}
