// The Contact sheet's motion. On desktop the sheet pins: a scan bar crosses
// the stage first, rendering the notes and the flight plan and printing a
// blank sheet behind it, seen straight down. The scroll then tips the
// sheet and folds it into a paper plane, one fold at a time, each crease
// shown before it is made, and swings round behind the plane as the
// protractor is drawn round it. Elsewhere the same run plays once as the
// drawing comes up the page, and the notes render as they pass. Without
// motion it is drawn finished. Either way, pointing at a route in the
// flight plan, or at its mark, turns the plane to face it, and following
// the route launches it (send-flight.ts); the email route also shows the
// address and opens a message (send-address.ts).
import { gsap, ScrollTrigger } from '@/lib/motion/scroll'
import { PINNED_QUERY } from '../motion-queries'
import { whenMotion } from '../section-motion'
import { playOnPass, RENDER_LINE, wipe } from '../sheet-motion'
import { split } from '../split'
import { createStageScan } from '../stage-scan'
import { createPainter } from './plane-paint'
import { finishedFrame, HOVER, type Frame } from './scene'
import { setUpAddress } from './send-address'
import { createPilot } from './send-flight'
import { createSendSequence, type Moment } from './send-sequence'

/** Each instruction, in both languages: the four folds, then the aim. */
const STEPS: [string, string][] = [
  ['Fold 1 of 4 · corners to the centre', 'esquinas al centro'],
  ['Fold 2 of 4 · edges to the centre', 'bordes al centro'],
  ['Fold 3 of 4 · in half', 'por la mitad'],
  ['Fold 4 of 4 · wings down', 'alas abajo'],
  ['Aim · choose a heading', 'elige rumbo'],
]
const UNFOLDED: [string, string] = ['Sheet 06 · unfolded', 'sin doblar']
/** Seconds per viewport height of the pinned run, when it plays by itself. */
const STACKED_PACE = 0.8
const RING_MS = 750

const stage = document.querySelector<HTMLElement>('[data-send]')
const art = stage?.querySelector<SVGSVGElement>('[data-send-art]')

if (stage && art) {
  const routes = [...stage.querySelectorAll<HTMLElement>('[data-send-route]')]
  const headings = routes.map((route) => Number(route.dataset.heading))
  const names = routes.map((route) => route.dataset.name ?? '')
  const painter = createPainter(art, headings, names)
  const stepLabel = stage.querySelector<HTMLElement>('[data-send-step]')
  const targets = [...art.querySelectorAll<SVGGElement>('[data-send-target]')]
  const sequence = createSendSequence()
  // The run's moment, or null once it is finished; and how far the opening scan has printed.
  let moment: Moment | null = null
  let printed = Infinity
  let named = ''

  const frameOf = (now: Moment | null): Frame => {
    if (!now) return finishedFrame(headings[0])
    return {
      view: now.view,
      plane: { folds: now.folds, at: [0, 0, HOVER * now.lift], heading: headings[0], pitch: 0 },
      zoom: now.zoom,
      dial: now.dial,
      guide: now.guide,
      aim: now.dial >= 1 ? { heading: headings[0], flown: 0 } : null,
    }
  }

  const nameStep = (step: number) => {
    if (!stepLabel) return
    const [english, spanish] = STEPS[step] ?? UNFOLDED
    if (english === named) return
    named = english
    stepLabel.innerHTML = `<span>${english}</span> · <span lang="es">${spanish}</span>`
  }

  const pilot = createPilot(
    headings[0],
    () => draw(),
    (heading) => {
      const target = targets[headings.indexOf(heading)]
      target?.classList.add('is-hit')
      window.setTimeout(() => target?.classList.remove('is-hit'), RING_MS)
    }
  )

  function draw() {
    pilot.ready = !moment || moment.dial >= 1
    painter.paint(pilot.over(frameOf(moment)), printed)
    nameStep(moment ? moment.step : STEPS.length - 1)
  }

  // Redrawn at its own size, so lines and labels stay crisp, whatever runs it.
  new ResizeObserver(() => {
    painter.measure()
    draw()
  }).observe(art)

  // ---------- The visitor's hand ----------

  const mailRow = routes.find((route) => route.querySelector('[data-send-launch]'))
  const mail = mailRow ? setUpAddress(mailRow) : null
  const plan = stage.querySelector<HTMLElement>('[data-send-plan]')
  const followRoute = (route: HTMLElement) => {
    const launcher = route.querySelector<HTMLElement>('[data-send-launch], a[href]')
    launcher?.click()
  }

  routes.forEach((route, k) => {
    route.addEventListener('pointerenter', () => pilot.aim(headings[k]))
    route.addEventListener('focusin', () => pilot.aim(headings[k]))
    route.querySelector('[data-send-launch]')?.addEventListener('click', () => {
      mail?.launch()
      pilot.launch(headings[k])
    })
    route.querySelector('a[href]')?.addEventListener('click', () => pilot.launch(headings[k]))
  })
  plan?.addEventListener('pointerleave', () => pilot.aim(headings[0]))
  plan?.addEventListener('focusout', (event) => {
    if (!plan.contains(event.relatedTarget as Node | null)) pilot.aim(headings[0])
  })
  // The marks round the protractor answer the pointer as their routes do.
  targets.forEach((target, k) => {
    target.addEventListener('pointerenter', () => pilot.aim(headings[k]))
    target.addEventListener('pointerleave', () => pilot.aim(headings[0]))
    target.addEventListener('click', () => followRoute(routes[k]))
  })

  // ---------- The run ----------

  whenMotion(() => {
    const sheetEl = stage.closest<HTMLElement>('.sheet')
    if (!sheetEl) return
    const scanned = [...stage.querySelectorAll<HTMLElement>('[data-send-scanned]')].map((block) => split(block))
    const mm = gsap.matchMedia()

    mm.add(PINNED_QUERY, () => {
      const bar = createStageScan(stage, scanned)
      let artLeft = 0
      const measure = () => {
        bar.measure()
        artLeft = art.getBoundingClientRect().left - stage.getBoundingClientRect().left
        painter.measure()
      }
      const render = (progress: number) => {
        moment = progress >= 1 ? null : sequence.at(progress)
        const scan = moment?.scan ?? 1
        const x = bar.set(scan)
        printed = scan >= 1 ? Infinity : x - artLeft
        if (bar.tag && scan > 0 && scan < 1) bar.tag.textContent = x < artLeft ? 'scan' : 'print · 06'
        draw()
      }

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
      return () => {
        bar.set(1)
        moment = null
        printed = Infinity
        draw()
      }
    })

    mm.add(`not all and ${PINNED_QUERY}`, () => {
      const run = { progress: 0 }
      const play = () => {
        moment = run.progress >= 1 ? null : sequence.at(run.progress)
        // No stage bar here: the drawing prints under its own scan as the run opens.
        printed = moment && moment.scan < 1 ? moment.scan * painter.size().width : Infinity
        draw()
      }
      play()
      const tl = gsap.timeline({ paused: true, onUpdate: play }).to(run, {
        progress: 1,
        duration: sequence.length * STACKED_PACE,
        ease: 'none',
      })
      // The last sheet's foot may never come up to the render line before the page ends: clamped, it
      // renders by the time the page is scrolled to its end.
      const atEnd = { start: `clamp(top ${RENDER_LINE})` }
      const passes = [playOnPass(art, tl, atEnd)]
      const wipes = scanned.map((block) => {
        const render = wipe(block)
        passes.push(playOnPass(block.block, render, atEnd))
        return render
      })
      return () => {
        passes.forEach((pass) => pass.kill())
        tl.kill()
        wipes.forEach((render) => render.kill())
        scanned.forEach((block) => block.set(1))
        moment = null
        printed = Infinity
        draw()
      }
    })
  })
}
