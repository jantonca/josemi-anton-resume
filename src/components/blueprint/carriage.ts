// The drafting carriage: crosshair lines across the sheet, a pen head, a
// coordinate readout and markers on both rulers. The plotter drives it while
// the sheet is drawn; the pointer drives it afterwards.
import type { Box } from './hero-overlay'

export interface CarriageParts {
  lines: HTMLElement[]
  pen: HTMLElement
  tag: HTMLElement
  markers: HTMLElement[]
}

export interface Carriage {
  /** The frame's box in sheet coordinates; readouts are relative to it. */
  setFrame(frame: Box): void
  /** Moves everything to a point in sheet coordinates. */
  move(x: number, y: number): void
  contains(x: number, y: number): boolean
}

export function createCarriage({ lines, pen, tag, markers }: CarriageParts): Carriage {
  const [lineX, lineY] = lines
  const [markerX, markerY] = markers
  let frame: Box = { x: 0, y: 0, w: 0, h: 0 }

  return {
    setFrame(next) {
      frame = next
    },
    move(x, y) {
      const fx = x - frame.x
      const fy = y - frame.y
      lineX.style.transform = `translate3d(${fx}px, 0, 0)`
      lineY.style.transform = `translate3d(0, ${fy}px, 0)`
      markerX.style.transform = `translate3d(${fx}px, 0, 0)`
      markerY.style.transform = `translate3d(0, ${fy}px, 0)`
      pen.style.transform = `translate3d(${fx}px, ${fy}px, 0)`
      tag.textContent = `${Math.round(fx)}, ${Math.round(fy)}`
      tag.style.transform = `translate3d(${Math.min(fx + 14, frame.w - 80)}px, ${fy + 14}px, 0)`
    },
    contains(x, y) {
      return x >= frame.x && y >= frame.y && x <= frame.x + frame.w && y <= frame.y + frame.h
    },
  }
}
