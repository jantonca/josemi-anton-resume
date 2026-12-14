// Drafting notes on a split block's drawing, like the hero's specs: the CSS
// behind the block (its data-note), its type spec read from the computed
// style, and a dimension line with its measured width; with data-note-square,
// its height too. They sit in the drawing layer, so they go as the block
// renders, and they re-measure when the block resizes.
import { family } from './svg-marks'

interface Note {
  spec: HTMLElement | null
  width: HTMLElement
  height: HTMLElement | null
}

const notes = new Map<Element, Note>()
let observer: ResizeObserver | null = null

export function annotate(block: HTMLElement, wire: HTMLElement) {
  const rule = block.dataset.note
  if (!rule) return

  const box = span('sheet-note')
  box.append(span('sheet-note__rule', rule))
  const spec = wire.querySelector('.split-bars') ? span('sheet-note__spec') : null
  if (spec) box.append(spec)
  const width = span('sheet-note__value')
  box.append(dimension('sheet-note__dim', width))
  wire.append(box)

  let height: HTMLElement | null = null
  if (block.hasAttribute('data-note-square')) {
    height = span('sheet-note__value')
    wire.append(dimension('sheet-note__dim sheet-note__dim--side', height))
  }

  notes.set(block, { spec, width, height })
  observer ??= new ResizeObserver((entries) => entries.forEach(({ target }) => measure(target as HTMLElement)))
  observer.observe(block)
  measure(block)
}

function measure(block: HTMLElement) {
  const note = notes.get(block)
  if (!note) return
  note.width.textContent = String(Math.round(block.offsetWidth))
  if (note.height) note.height.textContent = String(Math.round(block.offsetHeight))
  if (note.spec) {
    const style = getComputedStyle(block)
    const size = Math.round(parseFloat(style.fontSize))
    const leading = Math.round(parseFloat(style.lineHeight)) || size
    note.spec.textContent = `${family(style)} ${style.fontWeight} · ${size}/${leading}`
  }
}

/** A dimension line between extension ticks, its value breaking the line. */
function dimension(className: string, value: HTMLElement) {
  const line = span(className)
  line.append(value)
  return line
}

function span(className: string, text = '') {
  const el = document.createElement('span')
  el.className = className
  el.textContent = text
  return el
}
