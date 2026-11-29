// The Experience sheet's motion. On desktop the sheet pins and the scroll
// feeds the plates under a scan bar, like sheets through a copier: each new
// plate is cut in over the last, top to bottom, the bar trailing light streaks
// that stretch with the scroll's speed, while a target travels the route to
// the job's station. Elsewhere the plates stack and each block renders, left
// to right, as it comes up the page.
import { gsap, ScrollTrigger, startSmoothScroll } from '@/lib/motion/scroll'
import { PINNED_QUERY } from './motion-queries'
import { playOnPass, whenMotion, wipe } from './sheet-motion'
import { split } from './split'
import { createSequence } from './work-sequence'

/** Scroll for each plate's hold and each sweep, in viewport heights. */
const HOLD = 0.55
const SWEEP = 0.85
/** Scroll speed, in px/s, at which the streaks are at full stretch. */
const STREAK_SPEED = 2800
/** How the route's target travels between stations. */
const travel = gsap.parseEase('power2.inOut')

whenMotion(() => {
  const work = document.querySelector<HTMLElement>('[data-work]')
  const sheet = work?.closest<HTMLElement>('.sheet')
  const stage = work?.querySelector<HTMLElement>('[data-work-stage]')
  const scan = work?.querySelector<HTMLElement>('[data-work-scan]')
  const tag = scan?.querySelector<HTMLElement>('[data-work-scan-tag]')
  const cursor = work?.querySelector<HTMLElement>('[data-route-cursor]')
  if (!work || !sheet || !stage || !scan || !tag || !cursor) return

  const jobs = [...work.querySelectorAll<HTMLElement>('[data-work-job]')]
  const stations = [...work.querySelectorAll<HTMLElement>('[data-station]')]
  const blocks = jobs.map((job) => [...job.querySelectorAll<HTMLElement>('[data-plate], [data-wire]')].map(split))
  const wipes = blocks.map((splits) => splits.map((block) => ({ block, render: wipe(block) })))
  // Each layout starts every block undrawn, whatever the last one left it at.
  const undraw = () =>
    wipes.flat().forEach(({ block, render }) => {
      render.progress(0)
      block.set(0)
    })
  const mm = gsap.matchMedia()

  mm.add(PINNED_QUERY, () => {
    const sequence = createSequence(jobs.length, HOLD, SWEEP)
    const places = stations.map((station) => ({
      x: Number(station.dataset.x),
      row: Number(station.dataset.row),
    }))
    const streak = { speed: 0 }
    const setStreak = gsap.quickTo(streak, 'speed', {
      duration: 0.35,
      ease: 'power2.out',
      onUpdate: () => scan.style.setProperty('--streak', streak.speed.toFixed(3)),
    })
    // Updates stop with the scroll, so the streaks relax on their own.
    const settle = gsap.delayedCall(0.12, () => setStreak(0)).pause()

    // The first plate is in view before the sheet pins, so it renders on the
    // way in; the rest are cut in whole.
    undraw()
    wipes[0].forEach(({ block, render }) => playOnPass(block.block, render))
    blocks.slice(1).forEach((splits) => splits.forEach((block) => block.set(1)))

    let stageHeight = stage.clientHeight
    let current = -1
    const render = (progress: number) => {
      const { index, t } = sequence.at(progress)
      jobs.forEach((job, j) => {
        let clip = 'inset(0 0 100% 0)'
        if (j === index) clip = t < 1 ? `inset(0 0 ${((1 - t) * 100).toFixed(3)}% 0)` : ''
        else if (j === index - 1 && t < 1) clip = `inset(${(t * 100).toFixed(3)}% 0 0 0)`
        job.style.clipPath = clip
      })

      const sweeping = t < 1
      scan.style.setProperty('--scan-y', `${(t * stageHeight).toFixed(1)}px`)
      scan.style.setProperty('--scan-on', sweeping ? Math.min(1, t * 14, (1 - t) * 14).toFixed(3) : '0')
      if (sweeping) tag.textContent = `scan ${String(index + 1).padStart(2, '0')} · ${Math.round(t * 100)}%`

      const from = places[Math.max(0, index - 1)]
      const to = places[index]
      const eased = travel(t)
      cursor.style.setProperty('--cx', (from.x + (to.x - from.x) * eased).toFixed(5))
      cursor.style.setProperty('--cy', (from.row + (to.row - from.row) * eased).toFixed(3))

      const showing = t < 0.5 ? index - 1 : index
      if (showing !== current) {
        stations.forEach((station, j) => station.classList.toggle('is-current', j === showing))
        current = showing
      }
    }

    const pin = ScrollTrigger.create({
      trigger: sheet,
      start: 'top top',
      end: () => `+=${sequence.length * window.innerHeight}`,
      pin: true,
      onUpdate: (self) => {
        render(self.progress)
        setStreak(Math.min(1, Math.abs(self.getVelocity()) / STREAK_SPEED))
        settle.restart(true)
      },
      onRefresh: (self) => {
        stageHeight = stage.clientHeight
        jobs.forEach(fitNotes)
        render(self.progress)
      },
    })
    render(0)

    // A station takes you to its plate's hold rather than to the stacked job.
    const lenis = startSmoothScroll()
    const unlinks = stations.map((station, index) => {
      const link = station.querySelector('a')
      const go = (event: Event) => {
        event.preventDefault()
        event.stopPropagation()
        const y = pin.start + sequence.holdOf(index) * (pin.end - pin.start)
        if (lenis) lenis.scrollTo(y)
        else window.scrollTo({ top: y, behavior: 'smooth' })
      }
      link?.addEventListener('click', go)
      return () => link?.removeEventListener('click', go)
    })

    return () => {
      unlinks.forEach((unlink) => unlink())
      jobs.forEach((job) => {
        job.style.clipPath = ''
        job.style.removeProperty('--fit')
      })
      stations.forEach((station) => station.classList.remove('is-current'))
    }
  })

  mm.add(`not all and ${PINNED_QUERY}`, () => {
    undraw()
    wipes.flat().forEach(({ block, render }) => playOnPass(block.block, render))
  })
})

/** Shrinks a job's notes until its copy fits the stage; CSS stops them at reading size. */
function fitNotes(job: HTMLElement) {
  const copy = job.querySelector<HTMLElement>('.work-job__copy')
  const notes = copy?.querySelector<HTMLElement>('.work-notes')
  if (!copy || !notes) return
  job.style.removeProperty('--fit')
  let fit = 1
  // Lines rewrap as the type shrinks, so close in over a few passes.
  for (let pass = 0; pass < 3 && copy.scrollHeight > job.clientHeight; pass += 1) {
    const room = job.clientHeight - (copy.scrollHeight - notes.offsetHeight)
    fit *= Math.max(0, Math.min(1, room / notes.offsetHeight))
    job.style.setProperty('--fit', fit.toFixed(3))
  }
}

