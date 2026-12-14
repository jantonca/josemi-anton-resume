// The Selected Work sheet's motion. On desktop the sheet pins over a desk
// seen from above at an angle, every drawing on it a blueprint. The scroll
// lifts each drawing in turn off the desk to face the reader, renders it in
// the way of its work (set-reveals.ts) and holds it while its drawing acts
// out the work; it is laid back down, inked, as the next one rises, and the
// set ends where it began, now finished. Elsewhere the drawings stack and
// render as they come up the page.
import { gsap, ScrollTrigger, startSmoothScroll } from '@/lib/motion/scroll'
import { PINNED_QUERY } from './motion-queries'
import { plateMotion } from './plates/plate-choreography'
import type { PlateMotion } from './plates/plate-motion'
import { cornersOf, deskTransform, drawingTransform, frame, mixViews, type Place, type View } from './set-camera'
import { draftOf } from './set-draft'
import { createReveal, type Reveal, type RevealKind } from './set-reveals'
import { createSetSequence, easeInOut } from './set-sequence'
import { whenMotion } from './section-motion'
import { playOnPass } from './sheet-motion'

/** Scroll for each part of the run, in viewport heights. */
const TIMING = { intro: 0.35, lift: 0.8, render: 0.85, hold: 0.55, lower: 0.7, outro: 0.4 }
/** Where each drawing lies on the desk, in drawing widths and heights from its centre, and its turn there. */
const PLACES: Place[] = [
  { x: -0.53, y: -0.55, rotate: -2.2 },
  { x: 0.55, y: -0.5, rotate: 1.6 },
  { x: -0.5, y: 0.57, rotate: 1.1 },
  { x: 0.56, y: 0.6, rotate: -1.8 },
]
/** How the desk is seen: tipped back, and turned a little more by the end. */
const TILT = 46
const TURN = { start: -16, end: -9 }
/** Pixels of perspective, and how far a drawing rises towards the reader as it lifts. */
const DEPTH = 2600
const RISE = 140
/** Seconds a stacked drawing takes to render. */
const STACKED_RENDER = 1.8

interface Drawing {
  sheet: HTMLElement
  ink: HTMLElement
  reveal: Reveal
  motion: PlateMotion | null
}

whenMotion(() => {
  const set = document.querySelector<HTMLElement>('[data-set]')
  const sheetEl = set?.closest<HTMLElement>('.sheet')
  const stage = set?.querySelector<HTMLElement>('[data-set-stage]')
  const scrim = set?.querySelector<HTMLElement>('[data-set-scrim]')
  const notes = set?.querySelector<HTMLElement>('.set__notes')
  if (!set || !sheetEl || !stage || !scrim || !notes) return

  const desks = [...set.querySelectorAll<HTMLElement>('[data-set-desk]')]
  const index = [...set.querySelectorAll<HTMLElement>('[data-set-index]')]
  const drawings: Drawing[] = [...set.querySelectorAll<HTMLElement>('[data-set-sheet]')].map((sheet) => {
    const ink = sheet.querySelector<HTMLElement>('[data-set-ink]')
    if (!ink) throw new Error(`Sheet ${sheet.id} has no face`)
    const plate = ink.querySelector<HTMLElement>('[data-plate]')
    // The drawing takes its starting pose before the blueprint copies it.
    const motion = plate ? plateMotion(plate) : null
    const draft = draftOf(ink)
    sheet.prepend(draft)
    const reveal = createReveal((sheet.dataset.reveal ?? 'print') as RevealKind, { sheet, ink, draft, plate })
    return { sheet, ink, reveal, motion }
  })
  if (drawings.length > PLACES.length) throw new Error('More drawings than places on the desk; add to PLACES')

  const mm = gsap.matchMedia()

  mm.add(PINNED_QUERY, () => {
    const sequence = createSetSequence(drawings.length, TIMING)
    let size = { width: 0, height: 0 }
    let places: Place[] = []
    let views = { start: null as View | null, end: null as View | null }
    let visible = false
    let last = 0

    const measure = () => {
      const { sheet } = drawings[0]
      size = { width: sheet.offsetWidth, height: sheet.offsetHeight }
      stage.style.setProperty('--set-w', `${size.width}px`)
      stage.style.setProperty('--set-h', `${size.height}px`)
      places = PLACES.slice(0, drawings.length).map(({ x, y, rotate }) => ({
        x: x * size.width,
        y: y * size.height,
        rotate,
      }))
      // The set fills the stage beside its notes.
      const [w, h] = [stage.clientWidth, stage.clientHeight]
      const gap = Math.max(24, w * 0.025)
      const box = {
        left: -w / 2 + notes.offsetLeft + notes.offsetWidth + gap,
        right: w / 2 - gap,
        top: -h / 2 + gap,
        bottom: h / 2 - gap,
      }
      const corners = places.flatMap((place) => cornersOf(place, size))
      views = {
        start: frame(corners, box, { tilt: TILT, turn: TURN.start }, DEPTH),
        end: frame(corners, box, { tilt: TILT, turn: TURN.end }, DEPTH),
      }
      drawings.forEach(({ reveal }) => reveal.measure())
    }

    let current = -2
    const render = (progress: number) => {
      last = progress
      const { start, end } = views
      if (!start || !end) return
      const beat = sequence.at(progress)
      const view = mixViews(start, end, easeInOut(progress))
      const desk = deskTransform(view, DEPTH)
      desks.forEach((layer) => (layer.style.transform = desk))

      let up = 0
      beat.drawings.forEach(({ lift, render: rendered }, j) => {
        const { sheet, reveal, motion } = drawings[j]
        sheet.style.transform = drawingTransform(view, places[j], size, lift, DEPTH, RISE)
        sheet.style.setProperty('--lift', lift.toFixed(3))
        // The drawing on show above the one going back down, both above the desk.
        sheet.style.zIndex = lift > 0 ? (j === beat.current ? '12' : '11') : String(1 + j)
        sheet.classList.toggle('is-up', lift >= 1)
        reveal.set(rendered)
        up = Math.max(up, lift)

        if (!motion) return
        if (lift <= 0) motion.reset()
        else if (visible && lift >= 1 && rendered >= 1) motion.play()
        else motion.pause()
      })
      scrim.style.opacity = (up * 0.7).toFixed(3)
      notes.style.opacity = (1 - up).toFixed(3)

      if (beat.current !== current) {
        current = beat.current
        index.forEach((item, j) => item.classList.toggle('is-current', j === current))
      }
      index.forEach((item, j) => item.classList.toggle('is-inked', beat.drawings[j].render >= 1))
    }

    // Measured first: creating the pin may already update it, when the page
    // is scrolled past its start.
    measure()
    const pin = ScrollTrigger.create({
      trigger: sheetEl,
      start: 'top top',
      end: () => `+=${sequence.length * window.innerHeight}`,
      pin: true,
      onUpdate: (self) => render(self.progress),
      onRefresh: (self) => {
        measure()
        render(self.progress)
      },
    })
    render(pin.progress)

    // Drawings play only while the stage is on screen.
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      render(last)
    })
    seen.observe(stage)

    // Tabbing into a drawing brings it up to its hold.
    const lenis = startSmoothScroll()
    const unhooks = drawings.map(({ sheet }, j) => {
      const go = () => {
        const y = pin.start + sequence.holdOf(j) * (pin.end - pin.start)
        if (Math.abs(window.scrollY - y) < 4) return
        if (lenis) lenis.scrollTo(y, { immediate: true })
        else window.scrollTo({ top: y })
      }
      sheet.addEventListener('focusin', go)
      return () => sheet.removeEventListener('focusin', go)
    })

    return () => {
      seen.disconnect()
      unhooks.forEach((unhook) => unhook())
      desks.forEach((layer) => (layer.style.transform = ''))
      scrim.style.opacity = ''
      notes.style.opacity = ''
      drawings.forEach(({ sheet, reveal, motion }) => {
        sheet.style.transform = ''
        sheet.style.zIndex = ''
        sheet.style.removeProperty('--lift')
        sheet.classList.remove('is-up')
        reveal.clear()
        motion?.reset()
      })
      index.forEach((item) => item.classList.remove('is-current', 'is-inked'))
    }
  })

  mm.add(`not all and ${PINNED_QUERY}`, () => {
    const stops = drawings.map(({ sheet, reveal, motion }) => {
      reveal.measure()
      reveal.set(0)
      let rendered = false
      let inView = false
      const direct = () => {
        if (!motion) return
        if (!rendered) motion.reset()
        else if (inView) motion.play()
        else motion.pause()
      }
      const progress = { share: 0 }
      const render = gsap.to(progress, {
        share: 1,
        duration: STACKED_RENDER,
        ease: 'power1.inOut',
        paused: true,
        onStart: reveal.measure,
        onUpdate: () => reveal.set(progress.share),
        onComplete: () => {
          rendered = true
          direct()
        },
        onReverseComplete: () => {
          rendered = false
          direct()
        },
      })
      const pass = playOnPass(sheet, render)
      const view = ScrollTrigger.create({
        trigger: sheet,
        start: 'top bottom',
        end: 'bottom top',
        onToggle: (self) => {
          inView = self.isActive
          direct()
        },
      })
      const resize = new ResizeObserver(() => reveal.measure())
      resize.observe(sheet)
      return () => {
        pass.kill()
        view.kill()
        render.kill()
        resize.disconnect()
        reveal.clear()
        motion?.reset()
      }
    })
    return () => stops.forEach((stop) => stop())
  })
})
