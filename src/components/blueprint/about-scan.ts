// The About roll's scan head. On desktop the panels slide sideways under a
// line fixed across the pinned sheet, like paper fed past a scanner: what has
// passed the line is rendered, what has not is still the drawing, on a grid
// that moves with the paper. Everything follows the roll's position, so
// scrolling back feeds the paper back and un-renders it.
import type { Split } from './split'

export interface ScanParts {
  /** The pinned window the track slides in. */
  about: HTMLElement
  /** The scan line; CSS places it. */
  head: HTMLElement
  tag: HTMLElement
  /** Rendered on the way in, so the head waits until it has slid past. */
  lead: HTMLElement
}

export interface Scan {
  /** Re-reads positions; call after layout changes and before update. */
  measure(trackX: number): void
  /** Moves every edge for the track's current offset. */
  update(trackX: number): void
}

/** How far past the head the first panel moves while the head fades in. */
const FADE_PX = 96

export function createScan(parts: ScanParts, splits: Split[]): Scan {
  let lineX = 0
  let leadRight = 0
  // Each block's left edge and width, as laid out with the track at rest.
  let boxes: { left: number; width: number }[] | null = null

  const measure = (trackX: number) => {
    lineX = parts.head.getBoundingClientRect().left
    leadRight = parts.lead.getBoundingClientRect().right - trackX
    boxes = splits.map(({ block }) => {
      const box = block.getBoundingClientRect()
      return { left: box.left - trackX, width: Math.max(1, box.width) }
    })
    return boxes
  }

  return {
    measure,
    update(trackX) {
      // The roll can update while ScrollTrigger is still setting up.
      const placed = boxes ?? measure(trackX)
      let rendered = 0
      let total = 0
      splits.forEach((split, index) => {
        const { left, width } = placed[index]
        const share = Math.min(1, Math.max(0, (lineX - left - trackX) / width))
        split.set(share)
        rendered += share * width
        total += width
      })

      const shown = Math.min(1, Math.max(0, (lineX - leadRight - trackX) / FADE_PX))
      parts.about.style.setProperty('--scan-shown', shown.toFixed(3))
      parts.about.style.setProperty('--paper-x', `${trackX.toFixed(1)}px`)
      parts.tag.textContent = `render ${Math.round(total ? (rendered / total) * 100 : 100)}%`
    },
  }
}
