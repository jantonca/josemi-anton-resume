// The Experience sheet's motion. On desktop the sheet pins and the scroll
// feeds the plates in like sheets through a copier: each comes in over the
// last as a blueprint on grid paper, and a scan bar follows the sheet's edge
// down, rendering it to ink (work-sweep.ts), its streaks stretching with the
// scroll's speed, while a target travels the route to the job's station.
// Elsewhere the plates stack and each block renders, left to right, as it
// comes up the page. Either way, an inked plate in view acts out its work.
import { gsap, ScrollTrigger, startSmoothScroll } from '@/lib/motion/scroll'
import { PINNED_QUERY } from './motion-queries'
import { plateMotion } from './plates/plate-choreography'
import { whenMotion } from './section-motion'
import { playOnPass, wipe } from './sheet-motion'
import { split } from './split'
import { createSequence } from './work-sequence'
import { createSweep, type SweepJob } from './work-sweep'

/** Scroll for each plate's hold and each sweep, in viewport heights. */
const HOLD = 0.55
const SWEEP = 1
/** Scroll speed, in px/s, at which the streaks are at full stretch. */
const STREAK_SPEED = 2800
/** How the route's target travels between stations. */
const travel = gsap.parseEase('power2.inOut')

whenMotion(() => {
  const work = document.querySelector<HTMLElement>('[data-work]')
  const sheet = work?.closest<HTMLElement>('.sheet')
  const stage = work?.querySelector<HTMLElement>('[data-work-stage]')
  const paper = work?.querySelector<HTMLElement>('[data-work-paper]')
  const scan = work?.querySelector<HTMLElement>('[data-work-scan]')
  const scanTag = scan?.querySelector<HTMLElement>('[data-work-scan-tag]')
  const feedTag = scan?.querySelector<HTMLElement>('[data-work-feed-tag]')
  const cursor = work?.querySelector<HTMLElement>('[data-route-cursor]')
  if (!work || !sheet || !stage || !paper || !scan || !scanTag || !feedTag || !cursor) return

  const stations = [...work.querySelectorAll<HTMLElement>('[data-station]')]
  const jobs: SweepJob[] = [...work.querySelectorAll<HTMLElement>('[data-work-job]')].map((job) => {
    const splits = [...job.querySelectorAll<HTMLElement>('[data-plate], [data-wire]')].map(split)
    const plate = job.querySelector<HTMLElement>('[data-plate]')
    if (!plate) throw new Error(`Job ${job.id} has no plate`)
    return { job, splits, plate, motion: plateMotion(plate) }
  })
  const wipes = jobs.map(({ splits }) => splits.map((block) => ({ block, render: wipe(block) })))
  // Each layout starts every block undrawn and every plate still, whatever
  // the last one left them at.
  const undraw = () => {
    wipes.flat().forEach(({ block, render }) => {
      render.progress(0)
      block.set(0)
    })
    jobs.forEach(({ motion }) => motion?.reset())
  }
  const mm = gsap.matchMedia()

  mm.add(PINNED_QUERY, () => {
    undraw()
    const sequence = createSequence(jobs.length, HOLD, SWEEP)
    const sweep = createSweep({ stage, paper, scan, scanTag, feedTag }, jobs, sequence)
    const places = stations.map((station) => ({
      x: Number(station.dataset.x),
      row: Number(station.dataset.row),
    }))
    // The target stays on the drawn lines: it leaves the side line where the
    // branch does and climbs the branch to the main line.
    const branchFrom = Number(cursor.dataset.branchFrom)
    const branchTo = Number(cursor.dataset.branchTo)
    const rowAt = (x: number, from: number, to: number) => {
      if (from === to || !(branchTo > branchFrom)) return from
      const climbed = Math.min(1, Math.max(0, (x - branchFrom) / (branchTo - branchFrom)))
      return Math.max(from, to) * (1 - climbed)
    }
    const streak = { speed: 0 }
    const setStreak = gsap.quickTo(streak, 'speed', {
      duration: 0.35,
      ease: 'power2.out',
      onUpdate: () => scan.style.setProperty('--streak', streak.speed.toFixed(3)),
    })
    // Updates stop with the scroll, so the streaks relax on their own.
    const settle = gsap.delayedCall(0.12, () => setStreak(0)).pause()

    let current = -1
    const route = (progress: number) => {
      const { index, t } = sequence.at(progress)
      const from = places[Math.max(0, index - 1)]
      const to = places[index]
      const eased = travel(t)
      const x = from.x + (to.x - from.x) * eased
      cursor.style.setProperty('--cx', x.toFixed(5))
      cursor.style.setProperty('--cy', rowAt(x, from.row, to.row).toFixed(3))

      const showing = t < 0.5 ? index - 1 : index
      if (showing !== current) {
        stations.forEach((station, j) => station.classList.toggle('is-current', j === showing))
        current = showing
      }
    }
    const render = (progress: number) => {
      sweep.render(progress)
      route(progress)
    }

    // Measured first: creating the pin may already update it, when the page
    // is scrolled past its start.
    jobs.forEach(({ job }) => fitNotes(job))
    sweep.measure()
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
        jobs.forEach(({ job }) => fitNotes(job))
        sweep.measure()
        render(self.progress)
      },
    })
    render(pin.progress)

    // Plates play only while the stage is on screen.
    const seen = new IntersectionObserver(([entry]) => sweep.show(entry.isIntersecting))
    seen.observe(stage)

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
      seen.disconnect()
      unlinks.forEach((unlink) => unlink())
      sweep.clear()
      jobs.forEach(({ job }) => job.style.removeProperty('--fit'))
      stations.forEach((station) => station.classList.remove('is-current'))
    }
  })

  mm.add(`not all and ${PINNED_QUERY}`, () => {
    undraw()
    wipes.flat().forEach(({ block, render }) => playOnPass(block.block, render))
    const stops = jobs.map(({ plate, motion }, j) => {
      if (!motion) return () => {}
      const plateWipe = wipes[j].find(({ block }) => block.block === plate)?.render
      let rendered = false
      let inView = false
      const direct = () => {
        if (!rendered) motion.reset()
        else if (inView) motion.play()
        else motion.pause()
      }
      plateWipe?.eventCallback('onComplete', () => {
        rendered = true
        direct()
      })
      plateWipe?.eventCallback('onReverseComplete', () => {
        rendered = false
        direct()
      })
      ScrollTrigger.create({
        trigger: plate,
        start: 'top bottom',
        end: 'bottom top',
        onToggle: (self) => {
          inView = self.isActive
          direct()
        },
      })
      return () => {
        plateWipe?.eventCallback('onComplete', null)
        plateWipe?.eventCallback('onReverseComplete', null)
        motion.reset()
      }
    })
    return () => stops.forEach((stop) => stop())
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
