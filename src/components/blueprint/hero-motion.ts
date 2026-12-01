import { gsap, ScrollTrigger, startSmoothScroll } from '@/lib/motion/scroll'
import { fitAvatarLine } from './avatar-line'
import { createSignal, type Signal } from './avatar-signal'
import { createBlaze } from './blaze'
import { createCarriage, type Carriage, type CarriageParts } from './carriage'
import { buildHandOff, type HandOffParts } from './hero-handoff'
import { buildIntro, DRAWN, type IntroParts } from './hero-intro'
import { drawOverlay, labelRulers, type Box, type OverlayMarks } from './hero-overlay'
import { createReveal, type Reveal, type RevealParts } from './hero-reveal'
import { PINNED_QUERY } from './motion-queries'

interface HeroParts extends IntroParts, RevealParts, HandOffParts {
  overlay: SVGSVGElement
  frame: HTMLElement
  carriage: CarriageParts
  drawingAvatar: SVGSVGElement
}

/** Scroll, in viewport heights, that the pinned sheet takes to render. */
const RENDER_SCROLL = 0.8

const root = document.documentElement
const hero = document.querySelector<HTMLElement>('[data-bp]')

if (hero) {
  if (root.classList.contains('bp-motion')) {
    document.fonts.ready.then(() => {
      // The boot script gives up after a few seconds; respect that decision.
      if (root.classList.contains('bp-motion')) start(hero)
      else keepOneLogo(hero)
    })
  } else {
    keepOneLogo(hero)
  }
}

function start(stage: HTMLElement) {
  const p = collect(stage)
  startSmoothScroll()

  const carriage = createCarriage(p.carriage)
  const reveal = createReveal(p)
  const signal = createSignal(p)
  // The laptop powers on as the render passes it.
  const apply = () => {
    reveal.apply()
    signal.follow(reveal.state.progress)
  }
  const { marks, frame } = layout(p, carriage, reveal, signal)
  const intro = buildIntro(p, marks, carriage, frame)
  hurryOnInput(intro)
  const blaze = createBlaze(stage)

  const mm = gsap.matchMedia()

  mm.add(PINNED_QUERY, () => {
    root.classList.add('bp-pinned')
    // The sheet holds still only while the scroll renders it. The avatar then
    // flies to the header as the page moves on, so the space it leaves scrolls
    // away with the sheet instead of sitting empty.
    const render = gsap.timeline({
      scrollTrigger: {
        trigger: stage,
        start: 'top top',
        end: () => `+=${Math.round(window.innerHeight * RENDER_SCROLL)}`,
        pin: true,
        scrub: true,
        invalidateOnRefresh: true,
      },
    })
    render.fromTo(reveal.state, { progress: 0 }, { progress: 1, duration: 1, ease: 'none', onUpdate: apply })
    buildHandOff(p, blaze, () => render.scrollTrigger?.end ?? 0)
    apply()

    return () => root.classList.remove('bp-pinned', 'bp-passed')
  })

  mm.add(`not all and ${PINNED_QUERY}`, () => {
    // On narrow screens the render plays as soon as the sheet
    // is drawn, however much a tap or scroll sped the intro up.
    let active = true
    const render = gsap.to(reveal.state, {
      progress: 1,
      duration: 1.8,
      ease: 'power2.inOut',
      paused: true,
      onUpdate: apply,
    })
    const play = () => active && render.play()
    const drawn = intro.labels[DRAWN] ?? intro.duration()
    if (intro.time() >= drawn) play()
    else intro.call(play, undefined, drawn)

    buildHandOff(p, blaze, () => 0)
    apply()

    return () => {
      active = false
      root.classList.remove('bp-passed')
    }
  })

  root.classList.add('bp-ready')
  trackPointer(p, carriage, reveal)

  // Measurements depend on the viewport, so redraw them when the sheet resizes.
  // Pinning changes the width by a rounding pixel; that must not end the intro.
  let width = stage.clientWidth
  let height = stage.clientHeight
  let timer = 0
  new ResizeObserver(() => {
    if (Math.abs(stage.clientWidth - width) < 3 && Math.abs(stage.clientHeight - height) < 3) return
    width = stage.clientWidth
    height = stage.clientHeight
    window.clearTimeout(timer)
    timer = window.setTimeout(() => {
      intro.progress(1)
      layout(p, carriage, reveal, signal)
      apply()
    }, 150)
  }).observe(stage)
}

function collect(stage: HTMLElement): HeroParts {
  const one = <T extends Element>(selector: string, scope: ParentNode = stage): T => {
    const el = scope.querySelector<T>(selector)
    if (!el) throw new Error(`Blueprint hero: missing ${selector}`)
    return el
  }
  const all = <T extends Element>(selector: string, scope: ParentNode = stage) => [
    ...scope.querySelectorAll<T>(selector),
  ]

  const finished = one<HTMLElement>('[data-bp-layer="finished"]')
  const drawing = one<HTMLElement>('[data-bp-layer="drawing"]')
  const drawingAvatar = one<SVGSVGElement>('.bp-avatar__svg', drawing)
  const avatarArt = one<HTMLElement>('.bp-avatar__art', finished)

  return {
    stage,
    finished,
    drawing,
    overlay: one('[data-bp-overlay]'),
    frame: one('[data-bp-frame]'),
    edges: all('.bp-frame__edge'),
    corners: all('.bp-corner'),
    rulers: all('.bp-ruler'),
    grid: one('[data-bp-grid]'),
    columns: all('[data-bp-columns] span'),
    texts: all('.bp-text', drawing),
    avatarPaths: all<SVGGeometryElement>('path', drawingAvatar),
    cue: one('.bp-cue'),
    cueInner: one('.bp-cue__inner'),
    scan: one('.bp-scan'),
    scanTag: one('.bp-scan__tag'),
    lens: one('[data-bp-lens]'),
    carriage: {
      lines: all('.bp-cursor__line'),
      pen: one('.bp-cursor__pen'),
      tag: one('.bp-cursor__tag'),
      markers: all('.bp-ruler__marker'),
    },
    avatarCell: one('[data-bp-part="avatar"]', finished),
    avatarArt,
    avatarSvg: one<SVGSVGElement>('svg', avatarArt),
    greeting: one('[data-bp-part="greeting"]', finished),
    drawingAvatar,
    headerLogo: document.querySelector<HTMLElement>('[data-header-mark]'),
  }
}

function layout(p: HeroParts, carriage: Carriage, reveal: Reveal, signal: Signal): { marks: OverlayMarks; frame: Box } {
  const major = parseFloat(getComputedStyle(p.stage).getPropertyValue('--bp-grid-major'))
  labelRulers(p.rulers, major * 2)

  fitAvatarLine(p.drawingAvatar, p.drawingAvatar, p.drawingAvatar.getBoundingClientRect().width)
  // The finished avatar's line only shows in flight, which refits it as it goes.
  fitAvatarLine(p.avatarArt, p.avatarSvg, p.avatarArt.getBoundingClientRect().width)

  // The drawing and its frame drift together after the hero scrolls away.
  const sheet = p.drawing.getBoundingClientRect()
  const f = p.frame.getBoundingClientRect()
  const frame = { x: f.left - sheet.left, y: f.top - sheet.top, w: f.width, h: f.height }
  carriage.setFrame(frame)
  reveal.measure()
  signal.measure()

  return { marks: drawOverlay(p.drawing, p.overlay, frame), frame }
}

/** Any scroll, key or tap during the intro plays the rest of it quickly. */
function hurryOnInput(intro: gsap.core.Timeline) {
  const events = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const
  const stop = () => events.forEach((type) => window.removeEventListener(type, hurry))
  const hurry = () => {
    intro.timeScale(4)
    stop()
  }
  events.forEach((type) => window.addEventListener(type, hurry, { passive: true }))
  intro.eventCallback('onComplete', stop)
}

/** Without motion the avatar stays put; the header shows the logo once it has scrolled away. */
function keepOneLogo(stage: HTMLElement) {
  const avatar = stage.querySelector('[data-bp-layer="finished"] [data-bp-part="avatar"]')
  const header = document.querySelector<HTMLElement>('[data-site-header]')
  if (!avatar) return
  new IntersectionObserver(([entry]) => root.classList.toggle('bp-logo-in-hero', entry.isIntersecting), {
    rootMargin: `-${header?.offsetHeight ?? 0}px 0px 0px 0px`,
  }).observe(avatar)
}

/** The pointer drives the carriage and, once rendered, the lens. */
function trackPointer(p: HeroParts, carriage: Carriage, reveal: Reveal) {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return

  let clientX = 0
  let clientY = 0
  let over = false
  let frameId = 0

  const paint = () => {
    frameId = 0
    // The finished sheet, not the stage: the layers drift once the hero is passed.
    const sheet = p.finished.getBoundingClientRect()
    const x = clientX - sheet.left
    const y = clientY - sheet.top
    const inside = over && carriage.contains(x, y)
    p.stage.classList.toggle('is-pointing', inside)
    reveal.point(x, y, inside)
    if (inside && !p.stage.classList.contains('is-plotting')) carriage.move(x, y)
  }
  const schedule = () => {
    frameId ||= window.requestAnimationFrame(paint)
  }

  p.stage.addEventListener('pointermove', (event) => {
    clientX = event.clientX
    clientY = event.clientY
    over = true
    schedule()
  })
  p.stage.addEventListener('pointerleave', () => {
    over = false
    schedule()
  })
  // The sheet moves under a still pointer once it scrolls away.
  window.addEventListener('scroll', () => over && schedule(), { passive: true })
}
