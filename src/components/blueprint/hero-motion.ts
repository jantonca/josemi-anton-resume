import { gsap, ScrollTrigger, startSmoothScroll } from '@/lib/motion/scroll'
import { createCarriage, type Carriage, type CarriageParts } from './carriage'
import { buildIntro, DRAWN, type IntroParts } from './hero-intro'
import { drawOverlay, labelRulers, type Box, type OverlayMarks } from './hero-overlay'
import { createReveal, type Reveal, type RevealParts } from './hero-reveal'
import { PINNED_QUERY } from './motion-queries'

interface HeroParts extends IntroParts, RevealParts {
  finished: HTMLElement
  overlay: SVGSVGElement
  frame: HTMLElement
  carriage: CarriageParts
  avatarCell: HTMLElement
  avatarArt: HTMLElement
  /** The avatar as printed into the sheet. */
  avatarSeal: SVGSVGElement
  /** The inked avatar that becomes the header logo. */
  avatarInk: SVGSVGElement
  /** The first line of copy on the finished sheet. */
  greeting: HTMLElement
  drawingAvatar: SVGSVGElement
  headerLogo: SVGSVGElement | null
}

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
  const { marks, frame } = layout(p, carriage, reveal)
  const intro = buildIntro(p, marks, carriage, frame)
  hurryOnInput(intro)

  const mm = gsap.matchMedia()

  mm.add(PINNED_QUERY, () => {
    root.classList.add('bp-pinned')
    const master = gsap.timeline({
      scrollTrigger: {
        trigger: stage,
        start: 'top top',
        end: () => `+=${Math.round(window.innerHeight * 1.6)}`,
        pin: true,
        scrub: true,
        invalidateOnRefresh: true,
        onLeave: () => root.classList.add('bp-passed'),
        onEnterBack: () => root.classList.remove('bp-passed'),
      },
    })
    master.fromTo(reveal.state, { progress: 0 }, { progress: 1, duration: 1, ease: 'none', onUpdate: reveal.apply }, 0)
    if (p.headerLogo) master.add(buildFlight(p, p.headerLogo), 1.06)
    // A short hold so the logo has landed before the sheet scrolls away.
    master.to({}, { duration: 0.14 })
    reveal.apply()

    return () => root.classList.remove('bp-pinned', 'bp-passed')
  })

  mm.add(`not all and ${PINNED_QUERY}`, () => {
    // No pin on touch and narrow screens: the render plays as soon as the sheet
    // is drawn, however much a tap or scroll sped the intro up.
    let active = true
    const render = gsap.to(reveal.state, {
      progress: 1,
      duration: 1.8,
      ease: 'power2.inOut',
      paused: true,
      onUpdate: reveal.apply,
    })
    const play = () => active && render.play()
    const drawn = intro.labels[DRAWN] ?? intro.duration()
    if (intro.time() >= drawn) play()
    else intro.call(play, undefined, drawn)

    dockOnScroll(p)
    reveal.apply()

    return () => {
      active = false
      root.classList.remove('bp-passed')
    }
  })

  root.classList.add('bp-ready')
  trackPointer(p, carriage, reveal)

  // Keyboard focus on the hero link shows the finished sheet immediately.
  p.finished.addEventListener('focusin', () => root.classList.add('bp-force-render'))
  p.finished.addEventListener('focusout', () => root.classList.remove('bp-force-render'))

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
      layout(p, carriage, reveal)
      reveal.apply()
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
    avatarArt: one('.bp-avatar__art', finished),
    avatarSeal: one('.bp-avatar__seal', finished),
    avatarInk: one('.bp-avatar__ink', finished),
    greeting: one('[data-bp-part="greeting"]', finished),
    drawingAvatar,
    headerLogo: document.querySelector<SVGSVGElement>('[data-header-logo] svg'),
  }
}

function layout(p: HeroParts, carriage: Carriage, reveal: Reveal): { marks: OverlayMarks; frame: Box } {
  const major = parseFloat(getComputedStyle(p.stage).getPropertyValue('--bp-grid-major'))
  labelRulers(p.rulers, major * 2)

  // Keep the avatar's outline about one pixel wide at any size.
  const viewBox = p.drawingAvatar.viewBox.baseVal.width
  const rendered = p.drawingAvatar.getBoundingClientRect().width
  if (rendered > 0) p.drawingAvatar.style.setProperty('--bp-stroke', String((viewBox / rendered) * 1.1))

  const sheet = p.stage.getBoundingClientRect()
  const f = p.frame.getBoundingClientRect()
  const frame = { x: f.left - sheet.left, y: f.top - sheet.top, w: f.width, h: f.height }
  carriage.setFrame(frame)
  reveal.measure()

  return { marks: drawOverlay(p.stage, p.drawing, p.overlay, frame), frame }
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

/**
 * The move that puts the finished avatar on the header logo. It is measured from
 * the art's untransformed box (its cell plus its offset in the cell); `rise` is
 * how much further the cell scrolls up before the avatar lands.
 */
function logoTarget(p: HeroParts, logo: SVGSVGElement, rise: number) {
  const cell = p.avatarCell.getBoundingClientRect()
  const mark = logo.getBoundingClientRect()
  return {
    x: mark.left - (cell.left + p.avatarArt.offsetLeft),
    y: mark.top - (cell.top - rise + p.avatarArt.offsetTop),
    scale: mark.width / p.avatarArt.offsetWidth,
  }
}

/** Pinned screens: lifts the finished avatar into the header, where it becomes the logo. */
function buildFlight(p: HeroParts, logo: SVGSVGElement) {
  // The sheet pins at the top of the viewport, so the cell rises by the sheet's offset.
  const target = () => logoTarget(p, logo, p.stage.getBoundingClientRect().top)

  gsap.set(p.avatarArt, { transformOrigin: '0% 0%' })

  return gsap
    .timeline()
    .to(p.avatarArt, { y: () => target().y, scale: () => target().scale, duration: 1, ease: 'power2.out' }, 0)
    .to(p.avatarArt, { x: () => target().x, duration: 1, ease: 'power2.inOut' }, 0)
    .add(inkAndLand(p, logo), 0)
}

/**
 * Unpinned screens: the avatar flies into the header as the sheet scrolls away.
 * It lands just before the first line of copy reaches the header, which takes
 * its background at that moment, so no copy ever slides under a bare header.
 */
function dockOnScroll(p: HeroParts) {
  const header = document.querySelector<HTMLElement>('[data-site-header]')
  // The scroll position where the first line of copy meets the header.
  const landing = () =>
    Math.max(1, p.greeting.getBoundingClientRect().top + window.scrollY - (header?.offsetHeight ?? 0))

  const flight = gsap.timeline({
    scrollTrigger: {
      start: 0,
      end: landing,
      scrub: true,
      invalidateOnRefresh: true,
      onLeave: () => root.classList.add('bp-passed'),
      onEnterBack: () => root.classList.remove('bp-passed'),
    },
  })

  const logo = p.headerLogo
  if (!logo) return

  const target = () => logoTarget(p, logo, landing() - window.scrollY)

  gsap.set(p.avatarArt, { transformOrigin: '0% 0%' })
  flight
    .to(p.avatarArt, {
      x: () => target().x,
      y: () => target().y,
      scale: () => target().scale,
      duration: 1,
      ease: 'power1.inOut',
    })
    .add(inkAndLand(p, logo), 0)
}

/**
 * Both flights, over one unit of time: the ink comes up as the seal leaves the
 * paper, and on landing the header logo takes over from the art.
 */
function inkAndLand(p: HeroParts, logo: SVGSVGElement) {
  return gsap
    .timeline()
    .to(p.avatarInk, { autoAlpha: 1, duration: 0.3, ease: 'none' }, 0)
    .set(p.avatarSeal, { autoAlpha: 0 }, 0.3)
    .set(logo, { autoAlpha: 1 }, 1)
    .set(p.avatarArt, { autoAlpha: 0 }, 1)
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
    const sheet = p.stage.getBoundingClientRect()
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
