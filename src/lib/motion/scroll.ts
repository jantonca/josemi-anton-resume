import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'

gsap.registerPlugin(ScrollTrigger)

let lenis: Lenis | undefined

/**
 * Starts one smooth-scroll instance, driven by GSAP's ticker so Lenis and
 * ScrollTrigger read the same scroll position in the same frame. Anchor links
 * keep working and respect each section's scroll-margin-top.
 */
export function startSmoothScroll(): Lenis | undefined {
  if (lenis) return lenis

  lenis = new Lenis({ anchors: true, autoRaf: false })
  lenis.on('scroll', ScrollTrigger.update)
  gsap.ticker.add((time) => lenis?.raf(time * 1000))
  gsap.ticker.lagSmoothing(0)

  return lenis
}

export { gsap, ScrollTrigger }
