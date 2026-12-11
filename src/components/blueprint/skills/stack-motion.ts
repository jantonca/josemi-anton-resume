// The Skills sheet's motion. On desktop the sheet pins over a light table
// and the films hang one behind another down the stage, every one in
// pencil, the stack seen from one side. The scroll swings the camera square
// to the stack and dives to the first film, which renders in the way of its
// layer (film-runs.ts) and holds; the camera dives on through it to the
// next, and after the last stands back to see the stack from the other
// side, inked. Films further off fade into the dark, and a film the camera
// passes through fades out as it goes by. Elsewhere the films stack and
// render as they come up the page.
import { gsap, ScrollTrigger } from '@/lib/motion/scroll'
import { PINNED_QUERY } from '../motion-queries'
import { playOnPass, whenMotion } from '../sheet-motion'
import { cornersAt, facing, filmTransform, frame, mixCameras, toCamera, type Camera, type Size } from './film-camera'
import { RUN_LENGTH, createFilmRun, type FilmRun, type RunKind } from './film-runs'
import { createFilmSequence } from './film-sequence'
import { meshMotion, type MeshMotion } from './mesh-motion'

/** Scroll for each part of the run, in viewport heights. */
const TIMING = { intro: 0.35, approach: 0.75, render: 0.9, hold: 0.45, orbit: 0.9, outro: 0.4 }
/** Pixels of perspective, and the gap between films, as shares of the stage's width. */
const PERSPECTIVE = 0.95
const GAP = 0.62
/** How the stack is seen at the start and at the end, in degrees. */
const OPENING = { yaw: 50, pitch: -12 }
const CLOSING = { yaw: -46, pitch: -9 }
/** How far behind the reader's plane a passing film has faded out, as a share of the perspective. */
const PASSED = 0.3
/** How much a film one gap further off fades, while the camera is in the stack. */
const FOG = 0.6
/** Seconds a stacked film takes to render, for a run of the usual length. */
const STACKED_RENDER = 2.2

interface Layer {
  film: HTMLElement
  run: FilmRun
  /** How long its render takes, against the usual. */
  length: number
  motion: MeshMotion | null
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

whenMotion(() => {
  const stack = document.querySelector<HTMLElement>('[data-stack]')
  const sheetEl = stack?.closest<HTMLElement>('.sheet')
  const stage = stack?.querySelector<HTMLElement>('[data-stack-stage]')
  const notes = stack?.querySelector<HTMLElement>('.stack__notes')
  if (!stack || !sheetEl || !stage || !notes) return

  const index = [...stack.querySelectorAll<HTMLElement>('[data-stack-index]')]
  const layers: Layer[] = [...stack.querySelectorAll<HTMLElement>('[data-film]')].map((film) => {
    const mesh = film.querySelector<SVGGElement>('[data-mesh]')
    const kind = (film.dataset.run ?? 'page') as RunKind
    return {
      film,
      run: createFilmRun(kind, film),
      length: RUN_LENGTH[kind],
      motion: mesh ? meshMotion(mesh) : null,
    }
  })
  if (!layers.length) return

  const mm = gsap.matchMedia()

  mm.add(PINNED_QUERY, () => {
    const sequence = createFilmSequence(layers.length, {
      ...TIMING,
      render: layers.map(({ length }) => TIMING.render * length),
    })
    const last = layers.length - 1
    let size: Size = { width: 0, height: 0 }
    let perspective = 1000
    let gap = 600
    let opening: Camera = facing(0)
    let closing: Camera = facing(0)
    let visible = false
    let progressNow = 0

    const depthOf = (focus: number) => -focus * gap

    const measure = () => {
      const { film } = layers[0]
      size = { width: film.offsetWidth, height: film.offsetHeight }
      const [w, h] = [stage.clientWidth, stage.clientHeight]
      perspective = w * PERSPECTIVE
      gap = w * GAP
      // The stack fills the stage beside its notes.
      const margin = Math.max(24, w * 0.025)
      const box = {
        left: -w / 2 + notes.offsetLeft + notes.offsetWidth + margin,
        right: w / 2 - margin,
        top: -h / 2 + margin,
        bottom: h / 2 - margin,
      }
      const corners = layers.flatMap((_, k) => cornersAt(depthOf(k), size))
      opening = frame(corners, box, OPENING, perspective)
      closing = frame(corners, box, CLOSING, perspective)
      layers.forEach(({ run }) => run.measure())
    }

    const cameraAt = (focus: number, orbit: number): Camera => {
      if (orbit > 0) return mixCameras(facing(depthOf(last)), closing, orbit)
      if (focus < 0) return mixCameras(opening, facing(depthOf(0)), focus + 1)
      return facing(depthOf(focus))
    }

    let current = -2
    const render = (progress: number) => {
      progressNow = progress
      const beat = sequence.at(progress)
      const camera = cameraAt(beat.focus, beat.orbit)
      // How far into the stack the camera is: none at the opening and closing views.
      const inside = clamp01(beat.focus + 1) * (1 - beat.orbit)

      layers.forEach(({ film, run, motion }, k) => {
        const depth = depthOf(k)
        const [, , z] = toCamera(camera, [0, 0, depth])
        const passing = z > 0 ? clamp01(1 - z / (perspective * PASSED)) : 1
        const fog = z < 0 ? FOG ** (-z / gap) : 1
        const opacity = passing * (1 - inside + inside * fog)
        film.style.visibility = opacity > 0.002 ? '' : 'hidden'
        film.style.opacity = opacity.toFixed(3)
        if (opacity > 0.002) film.style.transform = filmTransform(camera, depth, size, perspective)
        // Nearer films over further ones, whichever way the stack is seen.
        film.style.zIndex = String(layers.length - k)
        film.style.setProperty('--film-solid', inside.toFixed(3))
        film.classList.toggle('is-up', k === beat.current && inside >= 1 && z <= 0.5)
        run.set(beat.renders[k])

        if (!motion) return
        if (beat.renders[k] <= 0) motion.reset()
        else if (visible && beat.renders[k] >= 1 && opacity > 0.05) motion.play()
        else motion.pause()
      })
      notes.style.opacity = (1 - inside).toFixed(3)
      notes.style.visibility = inside < 1 ? '' : 'hidden'

      if (beat.current !== current) {
        current = beat.current
        index.forEach((item, k) => item.classList.toggle('is-current', k === current))
      }
      index.forEach((item, k) => item.classList.toggle('is-inked', beat.renders[k] >= 1))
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

    // The sphere spins only while the stage is on screen.
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      render(progressNow)
    })
    seen.observe(stage)

    return () => {
      seen.disconnect()
      notes.style.opacity = ''
      notes.style.visibility = ''
      layers.forEach(({ film, run, motion }) => {
        film.style.transform = ''
        film.style.opacity = ''
        film.style.visibility = ''
        film.style.zIndex = ''
        film.style.removeProperty('--film-solid')
        film.classList.remove('is-up')
        run.clear()
        motion?.reset()
      })
      index.forEach((item) => item.classList.remove('is-current', 'is-inked'))
    }
  })

  mm.add(`not all and ${PINNED_QUERY}`, () => {
    const stops = layers.map(({ film, run, length, motion }) => {
      run.measure()
      run.set(0)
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
        duration: STACKED_RENDER * length,
        ease: 'power1.inOut',
        paused: true,
        onStart: run.measure,
        onUpdate: () => run.set(progress.share),
        onComplete: () => {
          rendered = true
          direct()
        },
        onReverseComplete: () => {
          rendered = false
          direct()
        },
      })
      const pass = playOnPass(film, render)
      const view = ScrollTrigger.create({
        trigger: film,
        start: 'top bottom',
        end: 'bottom top',
        onToggle: (self) => {
          inView = self.isActive
          direct()
        },
      })
      const resize = new ResizeObserver(() => run.measure())
      resize.observe(film)
      return () => {
        pass.kill()
        view.kill()
        render.kill()
        resize.disconnect()
        run.clear()
        motion?.reset()
      }
    })
    return () => stops.forEach((stop) => stop())
  })
})
