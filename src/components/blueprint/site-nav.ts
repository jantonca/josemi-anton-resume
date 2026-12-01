// The header's navigation. The rail is painted from where the sheets sit in
// the viewport; on the strip a dimension line measures from the carriage to
// the sheet under the pointer; a sheet link takes you to the start of its
// sheet; and on phones the Index button opens the drawing register.
import { gsap, ScrollTrigger, startSmoothScroll } from '@/lib/motion/scroll'
import { carriageAt, distanceLabel, railState, sheetNumber, statusOf, type RailState } from './header-rail'
import { NAV_STRIP_QUERY } from './motion-queries'

/** How long the carriage's readout stays up after the scroll stops, in ms. */
const TAG_LINGER = 900

const root = document.documentElement
const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
const motion = () => root.classList.contains('bp-motion')
const smoothScroll = () => (motion() ? startSmoothScroll() : undefined)

interface Sheet {
  name: string
  section: HTMLElement
  cell: HTMLElement
  link: HTMLAnchorElement
  /** Everything painted with this sheet's fill: its cell and its stretch of the phones' rail. */
  rails: HTMLElement[]
  statuses: HTMLElement[]
}

interface Rail {
  /** Holds the dimension on sheet `k` while the page travels there, or lets it go. */
  headFor(k: number | null): void
}

export function startSiteNav() {
  const header = document.querySelector<HTMLElement>('[data-site-header]')
  const nav = header?.querySelector<HTMLElement>('[data-site-nav]')
  if (!header || !nav) return
  const sheets = collect(header, nav)
  if (!sheets.length) return

  const strip = window.matchMedia(NAV_STRIP_QUERY)
  const rail = createRail(header, nav, sheets, strip)
  const closeRegister = createRegister(nav, sheets, strip)
  wireLinks(header, sheets, rail, closeRegister)
}

function collect(header: HTMLElement, nav: HTMLElement): Sheet[] {
  return [...nav.querySelectorAll<HTMLElement>('.site-nav__cell[data-rail-for]')].flatMap((cell) => {
    const id = cell.dataset.railFor ?? ''
    const section = document.getElementById(id)
    const link = cell.querySelector<HTMLAnchorElement>('a')
    if (!section || !link) return []
    return [
      {
        name: cell.querySelector('.site-nav__name')?.textContent?.trim() ?? id,
        section,
        cell,
        link,
        rails: [...header.querySelectorAll<HTMLElement>(`[data-rail-for="${id}"]`)],
        statuses: [...header.querySelectorAll<HTMLElement>(`[data-status-for="${id}"]`)],
      },
    ]
  })
}

/** A pinned sheet scrolls inside its pin spacer, which holds its whole scroll length. */
function boxOf(section: HTMLElement): HTMLElement {
  const parent = section.parentElement
  return parent?.classList.contains('pin-spacer') ? parent : section
}

/**
 * Where a sheet starts. A pinned sheet starts where its pin does: once passed,
 * the sheet itself sits at the far end of its spacer.
 */
function startOf(section: HTMLElement): number {
  const pin = ScrollTrigger.getAll().find((trigger) => trigger.pin === section)
  if (pin) return pin.start
  const margin = parseFloat(getComputedStyle(section).scrollMarginTop) || 0
  return section.getBoundingClientRect().top + window.scrollY - margin
}

function createRail(header: HTMLElement, nav: HTMLElement, sheets: Sheet[], strip: MediaQueryList): Rail {
  const one = (selector: string) => header.querySelector<HTMLElement>(selector)
  const readout = { number: one('[data-readout-number]'), name: one('[data-readout-name]') }
  const dim = one('[data-nav-dim]')
  const dimValue = one('[data-nav-dim-value]')
  const tag = one('[data-nav-tag]')

  let state: RailState = { active: -1, fills: sheets.map(() => 0) }
  const fills: string[] = []
  const statuses: string[] = []
  let pointedAt: number | null = null
  let headingFor: number | null = null
  let frameId = 0
  let linger = 0

  const measure = () => {
    const boxes = sheets.map(({ section }) => {
      const rect = boxOf(section).getBoundingClientRect()
      return { top: rect.top, height: rect.height }
    })
    const atEnd = window.scrollY + window.innerHeight >= root.scrollHeight - 2
    return railState(boxes, header.offsetHeight, window.innerHeight, atEnd)
  }

  const paintActive = (next: RailState) => {
    sheets.forEach(({ rails, link }, k) => {
      const on = k === next.active
      rails.forEach((el) => el.classList.toggle('is-active', on))
      if (on) link.setAttribute('aria-current', 'location')
      else link.removeAttribute('aria-current')
    })
    if (readout.number) readout.number.textContent = sheetNumber(next)
    if (readout.name) readout.name.textContent = next.active < 0 ? 'Cover' : sheets[next.active].name
  }

  /** Each cell's span along the strip, from the nav's left edge. */
  const spansOf = () => {
    const origin = nav.getBoundingClientRect().left
    return sheets.map(({ cell }) => {
      const rect = cell.getBoundingClientRect()
      return { left: rect.left - origin, width: rect.width }
    })
  }

  /** The carriage's readout and the dimension, which only the strip shows. */
  const paintMeasure = (spans = spansOf()) => {
    if (!strip.matches || !dim || !dimValue || !tag) return
    const x = carriageAt(state, spans)
    tag.style.transform = `translateX(${x.toFixed(1)}px)`
    tag.textContent = `render ${Math.round((state.fills[state.active] ?? 0) * 100)}%`

    const target = headingFor ?? pointedAt
    if (target === null) {
      nav.classList.remove('is-measuring')
      return
    }
    const to = spans[target].left
    dim.style.left = `${Math.min(x, to).toFixed(1)}px`
    dim.style.width = `${Math.abs(to - x).toFixed(1)}px`
    dimValue.textContent = distanceLabel(state, target)
    nav.classList.toggle('is-measuring', Math.abs(to - x) >= 2)
  }

  const paint = () => {
    frameId = 0
    // Everything is measured before anything is written, so a frame lays out once.
    const next = measure()
    const spans = strip.matches ? spansOf() : []
    sheets.forEach(({ rails, statuses: lines }, k) => {
      const fill = next.fills[k].toFixed(4)
      if (fill !== fills[k]) rails.forEach((el) => el.style.setProperty('--fill', fill))
      fills[k] = fill
      const status = statusOf(next, k)
      if (status !== statuses[k]) lines.forEach((el) => (el.textContent = status))
      statuses[k] = status
    })
    if (next.active !== state.active) paintActive(next)
    state = next
    paintMeasure(spans)
  }
  const schedule = () => {
    frameId ||= window.requestAnimationFrame(paint)
  }

  window.addEventListener(
    'scroll',
    () => {
      schedule()
      if (state.active < 0) return
      nav.classList.add('is-scrolling')
      window.clearTimeout(linger)
      linger = window.setTimeout(() => nav.classList.remove('is-scrolling'), TAG_LINGER)
    },
    { passive: true },
  )
  window.addEventListener('resize', schedule)
  ScrollTrigger.addEventListener('refresh', schedule)
  strip.addEventListener('change', schedule)

  // Pointing at a sheet, or focusing it, measures the way there.
  sheets.forEach(({ link }, k) => {
    const point = (at: number | null) => () => {
      pointedAt = at
      paintMeasure()
    }
    link.addEventListener('pointerenter', point(k))
    link.addEventListener('focus', point(k))
    link.addEventListener('pointerleave', point(null))
    link.addEventListener('blur', point(null))
  })

  // Reading the page again lets go of a trip the reader cut short.
  const letGo = () => headingFor !== null && rail.headFor(null)
  ;(['wheel', 'touchstart', 'keydown'] as const).forEach((type) => window.addEventListener(type, letGo, { passive: true }))

  const rail: Rail = {
    headFor(k) {
      headingFor = k
      paintMeasure()
    },
  }
  paint()
  return rail
}

/** The phones' register. Returns a function that closes it. */
function createRegister(nav: HTMLElement, sheets: Sheet[], strip: MediaQueryList): () => void {
  const toggle = nav.querySelector<HTMLButtonElement>('[data-nav-toggle]')
  const panel = nav.querySelector<HTMLElement>('[data-nav-sheets]')
  const scan = nav.querySelector<HTMLElement>('[data-nav-scan]')
  const scanTag = scan?.querySelector<HTMLElement>('.bp-scan__tag')
  const main = document.querySelector('main')
  if (!toggle || !panel) return () => {}

  let open = false
  let pausedScroll: ReturnType<typeof smoothScroll>
  let printing: gsap.core.Tween | undefined

  const finishPrint = () => {
    printing?.kill()
    nav.classList.remove('is-printing')
    if (scan) scan.style.opacity = '0'
    sheets.forEach(({ cell }) => cell.style.removeProperty('--reveal'))
  }

  /** A scan bar runs down the register and prints each row as it passes. */
  const print = () => {
    if (!motion() || !scan) return
    const origin = panel.getBoundingClientRect().top
    const rows = sheets.map(({ cell }) => {
      const rect = cell.getBoundingClientRect()
      return { top: rect.top - origin, height: rect.height }
    })
    const last = rows[rows.length - 1]
    const from = rows[0].top - 24
    const to = last.top + last.height + 12
    const head = { y: from }

    nav.classList.add('is-printing')
    sheets.forEach(({ cell }) => cell.style.setProperty('--reveal', '0'))
    printing = gsap.to(head, {
      y: to,
      duration: 0.8,
      delay: 0.1,
      ease: 'power1.inOut',
      onStart: () => {
        scan.style.opacity = '1'
      },
      onUpdate: () => {
        scan.style.transform = `translate3d(0, ${head.y.toFixed(1)}px, 0)`
        if (scanTag) scanTag.textContent = `render ${Math.round(((head.y - from) / (to - from)) * 100)}%`
        sheets.forEach(({ cell }, k) => {
          cell.style.setProperty('--reveal', clamp01((head.y - rows[k].top) / rows[k].height).toFixed(3))
        })
      },
      onComplete: finishPrint,
    })
  }

  const set = (next: boolean) => {
    if (next === open) return
    open = next
    toggle.setAttribute('aria-expanded', String(open))
    nav.classList.toggle('is-open', open)
    root.classList.toggle('nav-open', open)
    if (main) main.inert = open
    if (open) {
      pausedScroll = smoothScroll()
      pausedScroll?.stop()
      panel.scrollTop = 0
      print()
    } else {
      finishPrint()
      pausedScroll?.start()
      pausedScroll = undefined
    }
  }

  toggle.addEventListener('click', () => set(!open))
  document.addEventListener('keydown', (event) => {
    if (!open || event.key !== 'Escape') return
    set(false)
    toggle.focus()
  })
  strip.addEventListener('change', () => strip.matches && set(false))
  return () => set(false)
}

/** Sheet links, and the logo back to the cover, go to the start of their sheet. */
function wireLinks(header: HTMLElement, sheets: Sheet[], rail: Rail, closeRegister: () => void) {
  const goTo = (link: Element, section: HTMLElement | null, k: number | null) => {
    link.addEventListener('click', (event) => {
      closeRegister()
      // Without smooth scroll the anchor jumps, and the sheet's scroll margin
      // keeps its title clear of the header.
      const lenis = smoothScroll()
      if (!lenis || !section) return
      // Lenis would aim at where a pinned sheet sits now, not where it starts.
      event.preventDefault()
      event.stopPropagation()
      rail.headFor(k)
      lenis.scrollTo(startOf(section), { onComplete: () => rail.headFor(null) })
    })
  }

  const logo = header.querySelector('[data-header-logo]')
  if (logo) goTo(logo, document.getElementById('top'), null)
  sheets.forEach(({ link, section }, k) => goTo(link, section, k))
}
