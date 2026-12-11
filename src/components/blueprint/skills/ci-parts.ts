// What Architecture & Quality's render (ci-render.ts) is built from: parts,
// each finding its marks in the drawing once, painting them from the scene
// every frame, and taking off all it set when the render rests, so the
// finished drawing shows. And the small helpers the parts share.
import type { CiScene } from './ci-run'
import { clamp01, f1, type Node } from './film-paint'

export interface Part {
  paint(scene: CiScene): void
  /** Takes off everything paint set, leaving the finished drawing. */
  rest(): void
}

export function one<T extends Element>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector)
  if (!el) throw new Error(`Architecture & Quality's drawing has no ${selector}`)
  return el
}

export const all = <T extends Element>(root: ParentNode, selector: string) => [...root.querySelectorAll<T>(selector)]

/** The skill a node is, as its label reads. */
export const nameOf = ({ split }: Node) => split.block.querySelector('.dg-label__name')?.textContent?.trim() ?? ''

/** Sets a class on `el` for the state it is in (none for ''), touching it only when the state changes. */
export function stateful(el: Element) {
  let shown = ''
  return (state: string) => {
    if (state === shown) return
    if (shown) el.classList.remove(`is-${shown}`)
    if (state) el.classList.add(`is-${state}`)
    shown = state
  }
}

/** A path its pen draws from its start; dashes are in pixels, as the pens don't scale. */
export function drawn(el: SVGGeometryElement) {
  const length = el.getTotalLength()
  return {
    set(share: number, scale: number) {
      const px = length * scale
      el.style.strokeDasharray = `${f1(px)} ${f1(px)}`
      el.style.strokeDashoffset = f1(px * (1 - clamp01(share)))
    },
    rest() {
      el.style.strokeDasharray = ''
      el.style.strokeDashoffset = ''
    },
  }
}

/** Shows `el` at `opacity`, or hides it; the drawing's run-only marks are hidden until shown. */
export function show(el: SVGElement, on: boolean, opacity = 1) {
  el.style.visibility = on && opacity > 0 ? 'visible' : 'hidden'
  el.style.opacity = opacity.toFixed(3)
}

/** Takes off what show set. */
export function unshow(...els: SVGElement[]) {
  els.forEach((el) => {
    el.style.visibility = ''
    el.style.opacity = ''
  })
}
