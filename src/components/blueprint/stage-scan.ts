// The scan bar that crosses a pinned sheet's stage first (stage.css),
// rendering each block as it passes it. The sheet moves it with its scroll
// and prints its own drawing from the bar's position.
import type { Split } from './split'

export interface StageScan {
  /** The tag riding at the bar's head, for the sheet to label. */
  tag: HTMLElement | null
  /** Takes the stage's and the blocks' places again; call when the pin refreshes. */
  measure(): void
  /**
   * Moves the bar `share` (0 to 1) of the way across, rendering what it has
   * passed. Returns its x in stage pixels: just off the left edge at 0,
   * just past the right at 1.
   */
  set(share: number): number
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

export function createStageScan(stage: HTMLElement, blocks: Split[]): StageScan {
  const bar = stage.querySelector<HTMLElement>('[data-stage-scan]')
  const tag = stage.querySelector<HTMLElement>('[data-stage-scan-tag]')
  let width = 0
  let spans: { left: number; width: number }[] = []

  return {
    tag,
    measure() {
      const origin = stage.getBoundingClientRect().left
      width = stage.clientWidth
      spans = blocks.map(({ block }) => {
        const rect = block.getBoundingClientRect()
        return { left: rect.left - origin, width: rect.width }
      })
    },
    set(share) {
      const x = -12 + share * (width + 24)
      blocks.forEach((block, k) => block.set(clamp01((x - spans[k].left) / Math.max(1, spans[k].width))))
      if (bar) {
        bar.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`
        bar.style.opacity = share > 0 && share < 1 ? '1' : '0'
      }
      return x
    },
  }
}
