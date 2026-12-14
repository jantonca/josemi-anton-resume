// The render is one clip on the drawing layer, which sits over the finished
// page. While rendering, the drawing is clipped from the scan line down, so the
// finished page shows above the line. Once rendered, the drawing is clipped to
// a lens under the pointer. Only paint() writes the clip.
import { gsap } from '@/lib/motion/scroll'

export interface RevealParts {
  stage: HTMLElement
  drawing: HTMLElement
  scan: HTMLElement
  scanTag: HTMLElement
  cue: HTMLElement
  lens: HTMLElement
}

export interface Reveal {
  /** 0 shows the drawing, 1 the finished page. Tween it with apply as onUpdate. */
  state: { progress: number }
  apply(): void
  /** Pointer position in sheet coordinates, and whether it is over the sheet. */
  point(x: number, y: number, inside: boolean): void
  /** Re-reads sizes after a resize. */
  measure(): void
}

/** How much of the render the scan line takes to fade in and out. */
const SCAN_FADE = 0.03

export function createReveal(p: RevealParts): Reveal {
  const state = { progress: 0 }
  const lens = { open: 0, x: 0, y: 0, inside: false }
  let rendered = false
  let radius = 0
  let height = 0

  const paint = () => {
    const { progress } = state
    p.drawing.style.clipPath =
      progress <= 0
        ? ''
        : progress < 1
          ? `inset(${(progress * 100).toFixed(3)}% 0 0 0)`
          : `circle(${(lens.open * radius).toFixed(1)}px at ${lens.x}px ${lens.y}px)`

    const fade = Math.min(1, progress / SCAN_FADE, (1 - progress) / SCAN_FADE)
    p.scan.style.opacity = String(Math.max(0, fade))
    p.scan.style.transform = `translate3d(0, ${progress * height}px, 0)`
    p.scanTag.textContent = `render ${Math.round(progress * 100)}%`
    p.cue.style.opacity = String(Math.max(0, 1 - progress / 0.08))

    p.lens.style.opacity = rendered && lens.open > 0.01 ? '1' : '0'
    p.lens.style.transform = `translate3d(${lens.x - radius}px, ${lens.y - radius}px, 0) scale(${lens.open})`
  }

  const openLens = (open: boolean) => {
    gsap.to(lens, {
      open: open ? 1 : 0,
      duration: open ? 0.7 : 0.3,
      ease: open ? 'expo.out' : 'power2.in',
      overwrite: true,
      onUpdate: paint,
    })
  }

  const measure = () => {
    radius = p.lens.offsetWidth / 2
    height = p.stage.offsetHeight
  }

  measure()

  return {
    state,
    measure,
    apply() {
      const done = state.progress >= 1
      if (done !== rendered) {
        rendered = done
        p.stage.classList.toggle('is-rendered', done)
        if (done && lens.inside) openLens(true)
        if (!done) {
          gsap.killTweensOf(lens)
          lens.open = 0
        }
      }
      paint()
    },
    point(x, y, inside) {
      lens.x = x
      lens.y = y
      if (inside !== lens.inside) {
        lens.inside = inside
        if (rendered) openLens(inside)
      }
      if (rendered) paint()
    },
  }
}
