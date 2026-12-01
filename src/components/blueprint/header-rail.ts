// The header's rail: how far the reader has rendered each sheet of the set,
// worked out from where the sheets sit in the viewport. Pure, so it is unit
// tested; site-nav.ts measures the page and paints the result.

/** A sheet's place in the viewport: its box's top and height, pin distance included. */
export interface SheetBox {
  top: number
  height: number
}

export interface RailState {
  /** The sheet under the reading line, or -1 while the cover (the hero) is. */
  active: number
  /** How much of each sheet is rendered, 0 to 1. */
  fills: number[]
}

/** A cell's span along the rail, in the rail's pixels. */
export interface Span {
  left: number
  width: number
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
const pad = (n: number) => String(n).padStart(2, '0')

/**
 * A sheet starts rendering when its top reaches `line` (the header's foot) and
 * is rendered once its foot reaches the viewport's. Every sheet above the
 * active one is rendered and none below it is. At the end of the page the
 * whole set is rendered, even a last sheet too short to reach the line.
 */
export function railState(boxes: SheetBox[], line: number, viewport: number, atEnd: boolean): RailState {
  if (atEnd) return { active: boxes.length - 1, fills: boxes.map(() => 1) }

  let active = -1
  boxes.forEach((box, k) => {
    if (box.top <= line + 0.5) active = k
  })

  const fills = boxes.map((box, k) => {
    if (k !== active) return k < active ? 1 : 0
    const travel = box.height - (viewport - line)
    return travel > 0 ? clamp01((line - box.top) / travel) : 1
  })
  return { active, fills }
}

/** Where the carriage sits on the rail: at the head of the active sheet's ink, or at the start on the cover. */
export function carriageAt(state: RailState, spans: Span[]): number {
  if (!spans.length) return 0
  if (state.active < 0) return spans[0].left
  const span = spans[state.active]
  return span.left + state.fills[state.active] * span.width
}

/** What the dimension line from the carriage to the start of sheet `target` reads. */
export function distanceLabel(state: RailState, target: number): string {
  if (target === state.active) return `${Math.round(state.fills[target] * 100)}% rendered`
  const n = Math.abs(target - state.active)
  const sheets = n === 1 ? 'sheet' : 'sheets'
  return `${n} ${sheets} ${target > state.active ? 'ahead' : 'back'}`
}

/** A sheet's line in the register's status column. */
export function statusOf(state: RailState, k: number): string {
  const fill = state.fills[k]
  if (fill >= 1) return 'Rendered'
  if (k === state.active) return `${Math.round(fill * 100)}%`
  return '—'
}

/** The sheet number the title block shows, "03 / 06". The cover is sheet 00. */
export function sheetNumber(state: RailState): string {
  return `${pad(state.active + 1)} / ${pad(state.fills.length)}`
}
