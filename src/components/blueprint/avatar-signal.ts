// The laptop powers on once the render has passed it. The picture tunes in
// like an old cathode-ray screen: static over it and lines torn sideways,
// while the screen's light flickers up on the face and lights the mark on the
// lid. While it stays on and in view the signal drops out now and then, for a
// moment. Scrolling back above the laptop switches it off.
import { gsap } from '@/lib/motion/scroll'

export interface SignalParts {
  stage: HTMLElement
  /** The finished sheet. The avatar is measured against it, because it drifts. */
  finished: HTMLElement
  avatarCell: HTMLElement
  avatarArt: HTMLElement
}

export interface Signal {
  /** Follows the render: `progress` is how far down the sheet its scan line is, 0 to 1. */
  follow(progress: number): void
  /** Re-reads where the laptop sits on the sheet. */
  measure(): void
}

/** The widest sideways tear, as a share of the avatar's width. */
const TEAR = 0.05
/** How opaque the static is at its strongest. */
const SNOW = 0.8
/** Seconds the picture takes to lock on once the laptop powers on. */
const LOCK = 0.9
/** Seconds between drop-outs while the laptop is on: at least, at most. */
const DROPOUT_GAP = [6, 14] as const
/** A drop-out's strength against the power-on's, and its length in seconds. */
const DROPOUT = { strength: 0.45, duration: 0.25 }
/** Milliseconds before the tear jumps to other lines: at least, at most. */
const RETUNE_MS = [40, 110] as const

const SVG_NS = 'http://www.w3.org/2000/svg'
const FILTER_ID = 'bp-signal'

interface Tuner {
  /** Noise that only changes down the picture: which lines tear, and which way. */
  lines: SVGFETurbulenceElement
  tear: SVGFEDisplacementMapElement
  snow: SVGFETurbulenceElement
  /** Gives the static the sheet's grain colour. */
  tint: SVGFEColorMatrixElement
  snowAlpha: SVGFEFuncAElement
}

export function createSignal(p: SignalParts): Signal {
  const art = p.avatarArt
  const svg = art.querySelector<SVGSVGElement>('svg')
  const tuner = buildFilter(p.stage)
  const state = { amp: 0 }
  let live = false
  let lidFoot = 1
  let tearPx = 0
  let swing = 0
  let retuneAt = 0
  let burst: gsap.core.Timeline | null = null
  let next: gsap.core.Tween | null = null

  const paint = () => {
    const now = performance.now()
    if (now >= retuneAt) {
      retuneAt = now + gsap.utils.random(...RETUNE_MS)
      tuner.lines.setAttribute('seed', String(gsap.utils.random(1, 999, 1)))
      swing = gsap.utils.random(-1, 1)
    }
    tuner.snow.setAttribute('seed', String(gsap.utils.random(1, 999, 1)))
    // Lines at either end of the map move half the scale, so twice the tear.
    tuner.tear.setAttribute('scale', (2 * tearPx * state.amp * swing).toFixed(1))
    tuner.snowAlpha.setAttribute('slope', (SNOW * state.amp).toFixed(3))
  }

  /** Interference at `strength` that fades out over `duration` seconds as the picture locks on. */
  const interfere = (strength: number, duration: number) =>
    gsap.fromTo(
      state,
      { amp: strength },
      {
        amp: 0,
        duration,
        ease: 'power2.in',
        onStart: () => {
          tearPx = TEAR * art.offsetWidth
          tuner.tint.setAttribute('values', tintMatrix(getComputedStyle(p.stage).getPropertyValue('--bp-grain')))
          art.style.filter = `url(#${FILTER_ID})`
        },
        onUpdate: paint,
        onComplete: () => {
          art.style.filter = ''
        },
      }
    )

  const glow = (tl: gsap.core.Timeline, steps: [number, number][], at: number) => {
    steps.forEach(([value, duration], k) =>
      tl.to(svg, { '--av-glow': value, duration, ease: k === steps.length - 1 ? 'power2.out' : 'none' }, k ? '>' : at)
    )
  }

  const inView = () => {
    if (document.hidden) return false
    const box = art.getBoundingClientRect()
    // Not while it flies to the header either.
    return box.bottom > 0 && box.top < window.innerHeight && gsap.getProperty(art, 'scale') === 1
  }

  const scheduleDropout = () => {
    next = gsap.delayedCall(gsap.utils.random(...DROPOUT_GAP), () => {
      if (inView()) {
        burst = gsap.timeline().add(interfere(DROPOUT.strength, DROPOUT.duration), 0)
        glow(burst, [[0.45, 0.04], [0.8, 0.05], [1, 0.12]], 0)
      }
      scheduleDropout()
    })
  }

  const stop = () => {
    burst?.kill()
    next?.kill()
    if (svg) gsap.killTweensOf(svg)
    art.style.filter = ''
  }

  const powerOn = () => {
    stop()
    burst = gsap.timeline({ onComplete: scheduleDropout }).add(interfere(1, LOCK), 0)
    // A cathode-ray screen warming up: it catches, drops, catches again, then holds.
    glow(burst, [[0.9, 0.05], [0.12, 0.07], [0.7, 0.05], [0.3, 0.1], [1, 0.4]], 0.1)
  }

  const powerOff = () => {
    stop()
    gsap.to(svg, { '--av-glow': 0, duration: 0.15, ease: 'power2.in' })
  }

  const measure = () => {
    // The scan line powers it on once it has rendered the whole laptop.
    const lid = svg?.querySelector<SVGGraphicsElement>('.av-lid')
    if (!svg || !lid) return
    const box = lid.getBBox()
    const share = (box.y + box.height) / svg.viewBox.baseVal.height
    // Measured from the art's untransformed box, since it may be in flight.
    const sheet = p.finished.getBoundingClientRect()
    const cell = p.avatarCell.getBoundingClientRect()
    lidFoot = (cell.top - sheet.top + art.offsetTop + share * art.offsetHeight) / p.stage.offsetHeight
  }

  measure()

  return {
    measure,
    follow(progress) {
      if (!svg || progress >= lidFoot === live) return
      live = !live
      if (live) powerOn()
      else powerOff()
    },
  }
}

/** The filter that tears and snows the picture. Script drives its numbers. */
function buildFilter(host: HTMLElement): Tuner {
  const holder = document.createElementNS(SVG_NS, 'svg')
  holder.setAttribute('class', 'bp-signal')
  holder.setAttribute('aria-hidden', 'true')
  // Most lines hold still; the few whose noise lands in the off-centre bins
  // tear left or right.
  holder.innerHTML = `
    <filter id="${FILTER_ID}" x="-15%" y="-4%" width="130%" height="112%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0 0.022" numOctaves="2" result="lines" />
      <feComponentTransfer in="lines" result="shift">
        <feFuncR type="discrete" tableValues="0.5 0.5 0.5 0.35 0 0.5 0.5 1 0.65 0.5 0.5 0.5" />
        <feFuncG type="discrete" tableValues="0.5" />
        <feFuncA type="discrete" tableValues="1" />
      </feComponentTransfer>
      <feDisplacementMap in="SourceGraphic" in2="shift" scale="0" xChannelSelector="R" yChannelSelector="G" result="torn" />
      <feTurbulence type="fractalNoise" baseFrequency="0.8" result="noise" />
      <feColorMatrix in="noise" type="matrix" values="${tintMatrix('255 255 255')}" result="specks" />
      <feComposite in="specks" in2="torn" operator="in" result="static" />
      <feComponentTransfer in="static" result="snow"><feFuncA type="linear" slope="0" /></feComponentTransfer>
      <feMerge><feMergeNode in="torn" /><feMergeNode in="snow" /></feMerge>
    </filter>`
  host.append(holder)

  const [lines, snow] = holder.querySelectorAll('feTurbulence')
  return {
    lines,
    snow,
    tear: holder.querySelector('feDisplacementMap') as SVGFEDisplacementMapElement,
    tint: holder.querySelector('feColorMatrix') as SVGFEColorMatrixElement,
    snowAlpha: holder.querySelector('[in="static"] feFuncA') as SVGFEFuncAElement,
  }
}

/** Colours noise as specks of `rgb` (space-separated channels, as the sheet's custom properties hold it). */
function tintMatrix(rgb: string): string {
  const [r, g, b] = rgb.trim().split(/\s+/).map((channel) => (Number(channel) / 255).toFixed(3))
  return `0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  5 0 0 0 -2.8`
}
