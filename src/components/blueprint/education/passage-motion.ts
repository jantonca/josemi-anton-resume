// The Education sheet's motion. On desktop the sheet pins with the drawing
// in plan. A scan bar crosses the stage first, rendering the intro and the
// title block as it passes them and printing the map behind it as it
// crosses the chart, reading off the longitude under it. The scroll then
// tips the drawing into an isometric view, where the years rise out of the
// map, and a gridded plane climbs through them as the scanner: each diploma
// stamps in as the plane reaches it and its note is scanned in beside it,
// and the path inks below the plane, up over Bilbao, across to Sydney and up
// to today, the carriage following the traveller. Last, the drawing levels
// into an elevation: a timeline. Elsewhere the drawing stays isometric, is
// printed and risen once as it comes up the page, and the notes render as
// they pass. Without motion it is drawn finished, and redrawn only when its
// size changes.
import { gsap, ScrollTrigger } from '@/lib/motion/scroll'
import { PINNED_QUERY } from '../motion-queries'
import { playOnPass, whenMotion, wipe } from '../sheet-motion'
import { split, type Split } from '../split'
import australia from '../australia-coast.json'
import { FLOOR_YEAR, WINDOW } from './chart'
import land from './chart-land.json'
import { createPainter, type Frame } from './passage-paint'
import { createRouteSequence, type RouteStep } from './route-sequence'
import type { SceneData, Station } from './scene'
import { ELEVATION, ISOMETRIC, PLAN, type View } from './views'

/** Years past a diploma that the plane stops at, so it is stamped and its note scanned in. */
const PAST = 0.7
/** Years a note takes to scan in once the plane reaches its diploma. */
const NOTE = 0.6
/** How far the drawing turns with each diploma, in degrees, so it never quite stands still. */
const TURN = 7
/** Seconds the map takes to print, and the plane to rise, when the sheet is not pinned. */
const STACKED_PRINT = 1.6
const STACKED_RISE = 4.5

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

/** Scroll, in viewport heights: scan the stage, tip the plan, rise to each diploma and hold, rise to today, level it. */
function stepsFor(stations: Station[], today: number): RouteStep[] {
  const turned = (k: number): View => ({ ...ISOMETRIC, azimuth: ISOMETRIC.azimuth + k * TURN })
  return [
    { span: 1.1, scan: 1 },
    { span: 0.2 },
    { span: 0.9, view: ISOMETRIC },
    ...stations.flatMap((station, k) => {
      const years = station.year - (stations[k - 1]?.year ?? FLOOR_YEAR)
      return [{ span: Math.min(1.1, 0.5 + years * 0.06), year: station.year + PAST, view: turned(k) }, { span: 0.25 }]
    }),
    { span: 0.7, year: today },
    { span: 0.9, view: ELEVATION },
    { span: 0.4 },
  ]
}

/** A note's texts, split each on its own so each keeps its colour, with a scan line crossing them. */
function noteOf(item: HTMLElement): Split {
  const texts = [...item.querySelectorAll<HTMLElement>('[data-passage-text]')].map((text) => split(text))
  const line = item.querySelector<HTMLElement>('.passage__item-scan')
  return {
    block: item,
    set(share) {
      texts.forEach((text) => text.set(share))
      if (!line) return
      line.style.left = `${(share * 100).toFixed(2)}%`
      line.style.opacity = share > 0 && share < 1 ? '1' : '0'
    },
  }
}

const passage = document.querySelector<HTMLElement>('[data-passage]')
const art = passage?.querySelector<SVGSVGElement>('[data-passage-art]')

if (passage && art) {
  const sheetEl = passage.closest<HTMLElement>('.sheet')
  const today = Number(passage.dataset.today)
  const stations = JSON.parse(passage.dataset.stations ?? '[]') as Station[]
  const data: SceneData = {
    dots: land.dots as SceneData['dots'],
    spain: land.spain as SceneData['spain'],
    australia: australia.rings as SceneData['australia'],
    stations,
    today,
  }
  const painter = createPainter(art, data, passage.querySelector('[data-passage-view]'))
  const finished: Frame = { view: ISOMETRIC, year: today, printed: Infinity, scanLine: false }
  let last = finished
  const paint = (frame: Frame) => {
    last = frame
    return painter.paint(frame)
  }

  // Redrawn at its own size, so lines and labels stay crisp, whatever runs it.
  new ResizeObserver(() => {
    painter.measure()
    painter.paint(last)
  }).observe(art)

  whenMotion(() => {
    if (!sheetEl) return
    const items = [...passage.querySelectorAll<HTMLElement>('[data-passage-item]')]
    const notes = items.map(noteOf)
    const scanned = [...passage.querySelectorAll<HTMLElement>('[data-passage-scanned]')].map((block) => split(block))
    const bar = passage.querySelector<HTMLElement>('[data-passage-scan]')
    const barTag = passage.querySelector<HTMLElement>('[data-passage-scan-tag]')
    const mm = gsap.matchMedia()

    mm.add(PINNED_QUERY, () => {
      const sequence = createRouteSequence({ scan: 0, view: PLAN, year: FLOOR_YEAR }, stepsFor(stations, today))
      // Where things sit across the stage, measured when the pin refreshes.
      let width = 0
      let artLeft = 0
      let spans: { left: number; width: number }[] = []
      const measure = () => {
        const origin = passage.getBoundingClientRect().left
        width = passage.clientWidth
        artLeft = art.getBoundingClientRect().left - origin
        spans = scanned.map(({ block }) => {
          const rect = block.getBoundingClientRect()
          return { left: rect.left - origin, width: rect.width }
        })
        painter.measure()
      }

      const render = (progress: number) => {
        const { scan, view, year } = sequence.at(progress)
        // The bar starts just off the stage's left edge and leaves past its right.
        const x = -12 + scan * (width + 24)
        const crossing = scan > 0 && scan < 1
        const drawing = paint({ view, year, printed: scan >= 1 ? Infinity : x - artLeft, scanLine: false })
        scanned.forEach((block, k) => block.set(clamp01((x - spans[k].left) / Math.max(1, spans[k].width))))
        if (bar) {
          bar.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`
          bar.style.opacity = crossing ? '1' : '0'
        }
        if (barTag && drawing && crossing) {
          // Over the chart, seen in plan, the bar is a meridian.
          const across = (x - artLeft - drawing.floor.left) / (drawing.floor.right - drawing.floor.left)
          const lon = WINDOW.west + across * (WINDOW.east - WINDOW.west)
          barTag.textContent = across >= 0 && across <= 1 ? `${Math.abs(lon).toFixed(1)}°${lon >= 0 ? 'E' : 'W'}` : 'scan'
        }
        const current = stations.findLastIndex((station) => year >= station.year)
        notes.forEach((note, k) => note.set(clamp01((year - stations[k].year) / NOTE)))
        items.forEach((item, k) => item.classList.toggle('is-current', k === current))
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
        items.forEach((item) => item.classList.remove('is-current'))
        notes.forEach((note) => note.set(1))
        scanned.forEach((block) => block.set(1))
        if (bar) bar.style.opacity = '0'
        paint(finished)
      }
    })

    mm.add(`not all and ${PINNED_QUERY}`, () => {
      const state = { print: 0, year: FLOOR_YEAR }
      const frame = (): Frame => ({
        view: ISOMETRIC,
        year: state.year,
        printed: state.print >= 1 ? Infinity : state.print * painter.size().width,
        scanLine: true,
      })
      paint(frame())
      const run = gsap
        .timeline({ paused: true, onUpdate: () => paint(frame()) })
        .to(state, { print: 1, duration: STACKED_PRINT, ease: 'none' })
        .to(state, { year: today, duration: STACKED_RISE, ease: 'power1.inOut' })
      const passes = [playOnPass(art, run)]
      // The notes and the title block each render as they pass, as on the other sheets.
      const wipes = [...notes, ...scanned].map((block) => {
        const tl = wipe(block)
        passes.push(playOnPass(block.block, tl))
        return tl
      })
      return () => {
        passes.forEach((pass) => pass.kill())
        run.kill()
        wipes.forEach((tl) => tl.kill())
        ;[...notes, ...scanned].forEach((block) => block.set(1))
        paint(finished)
      }
    })
  })
}
