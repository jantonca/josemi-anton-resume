// Sheets after the hero are drawn as they arrive. A sheet's frame is ruled
// while it comes up the viewport, and each [data-render] block is wiped from
// wireframe bars into text, left to right, as it passes RENDER_LINE, and back
// if it passes back below it.
import { gsap, ScrollTrigger } from '@/lib/motion/scroll'
import { PINNED_QUERY, REDUCED_MOTION_QUERY } from './motion-queries'
import { split, type Split } from './split'

/** Where blocks render, as a ScrollTrigger viewport position. */
export const RENDER_LINE = '80%'

const root = document.documentElement
function enableSheetMotion() {
  root.classList.add('bp-motion')
  // Apply the sheet layout before individual sections measure their pins.
  gsap.matchMedia().add(PINNED_QUERY, () => {
    root.classList.add('bp-pinned')
    return () => root.classList.remove('bp-pinned')
  })
}

const motionReady = window.matchMedia(REDUCED_MOTION_QUERY).matches
  ? null
  : document.fonts.ready.then(enableSheetMotion)

/** Runs `start` once fonts are in, unless the page is shown without motion. */
export function whenMotion(start: () => void) {
  motionReady?.then(start)
}

export function drawSheet(sheet: HTMLElement) {
  const frame = sheet.querySelector<HTMLElement>('[data-sheet-frame]')
  if (!frame) return

  const one = (selector: string) => frame.querySelector(selector)
  const [top, right, bottom, left] = ['top', 'right', 'bottom', 'left'].map((side) => one(`.bp-frame__edge--${side}`))
  const corner = (at: string) => one(`.bp-corner--${at}`)
  const pop = { scale: 1, rotate: 0, duration: 0.15, ease: 'back.out(2)' }

  gsap.set([top, bottom], { scaleX: 0, transformOrigin: '0% 50%' })
  gsap.set([left, right], { scaleY: 0, transformOrigin: '50% 0%' })
  gsap.set(frame.querySelectorAll('.bp-corner'), { scale: 0, rotate: -90 })

  // Measured from the frame's top only, so the frame is complete before a
  // sheet that pins reaches the top of the viewport.
  gsap
    .timeline({ scrollTrigger: { trigger: frame, start: 'top 95%', end: 'top 15%', scrub: true, refreshPriority: -1 } })
    .to(corner('tl'), pop, 0)
    .to(top, { scaleX: 1, duration: 0.3, ease: 'power2.inOut' }, 0)
    .to(corner('tr'), pop, 0.25)
    .to([left, right], { scaleY: 1, duration: 0.6, ease: 'power1.inOut' }, 0.2)
    .to(corner('bl'), pop, 0.75)
    .to(bottom, { scaleX: 1, duration: 0.25, ease: 'power2.inOut' }, 0.75)
    .to(corner('br'), pop, 0.95)

  const title = sheet.querySelector('.sheet__title')
  const rule = sheet.querySelector('[data-sheet-rule]')
  sheet.querySelectorAll<HTMLElement>('[data-render]').forEach((block) => {
    const render = renderOnPass(block)
    // The rule beside the title is drawn with it.
    if (block === title && rule) {
      gsap.set(rule, { scaleX: 0 })
      render.to(rule, { scaleX: 1, duration: 0.9, ease: 'expo.out' }, 0.1)
    }
  })
}

/** A paused timeline that renders `block` left to right, drawing to ink. */
export function wipe(block: Split): gsap.core.Timeline {
  const edge = { share: 0 }
  return gsap.timeline({ paused: true }).to(edge, {
    share: 1,
    duration: 0.8,
    ease: 'power2.inOut',
    onUpdate: () => block.set(edge.share),
  })
}

/** Plays `animation` when `trigger` passes the render line, and reverses it if it passes back. */
export function playOnPass(trigger: Element, animation: gsap.core.Animation, vars: ScrollTrigger.Vars = {}) {
  return ScrollTrigger.create({
    trigger,
    start: `top ${RENDER_LINE}`,
    // Measured after the pins above it, so their spacing is counted.
    refreshPriority: -1,
    onEnter: () => animation.play(),
    onLeaveBack: () => animation.reverse(),
    // Loaded part-way down the page: blocks already passed show rendered.
    onRefresh: (self) => {
      if (self.scroll() > self.start) animation.progress(1)
    },
    ...vars,
  })
}

/** A block that renders left to right as it passes the render line. */
export function renderOnPass(block: HTMLElement): gsap.core.Timeline {
  const render = wipe(split(block))
  playOnPass(block, render)
  return render
}
