// Once the 3D & Visual film is inked, its sphere turns: every frame each
// view (the viewport and the headset's two lenses) rasterises it again at
// the new pose (mesh-frame.ts), and the stats count the frames and the
// rate they come at, as a renderer's do. The sphere answers the pointer as
// a viewer does: dragged, it orbits and coasts to a stop before turning on
// its own again; over a pixel, it shows which triangle wrote it and how
// square that triangle is to the light. A finger turns it by dragging
// across it, leaving up and down to the page's scroll, and taps a pixel to
// see its triangle. It plays while the film is on show, stops where it is
// when it isn't, and goes back to its opening pose once the film is out of
// sight or rendering again. Decorative: the drawing reads the same without
// it.
import { gsap } from '@/lib/motion/scroll'
import { VIEW } from './diagram'
import { meshFrame, type MeshFrame } from './mesh-frame'
import { svg, setAll, f1, type Pt } from './film-paint'

export interface MeshMotion {
  play(): void
  pause(): void
  reset(): void
}

/** Degrees a second it turns on its own: once round in 16 seconds. */
const SPEED = 360 / 16
/** Seconds it takes to get back up to speed after a drag. */
const RESUME = 1.6
/** How fast a flung sphere slows, per second. */
const DRAG = 3.2
/** How far it can be tipped towards or away from the reader, in degrees. */
const TIP = 70
/** How far a press moves, in pixels, before it is a drag rather than a pick. */
const SLOP = 5
/** The fastest a fling can set it turning, in degrees a second. */
const FLING = 720

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

export function meshMotion(film: HTMLElement): MeshMotion | null {
  // The ink's drawing only: the pencil under it is a still copy.
  const canvas = film.querySelector<SVGSVGElement>('.diagram__ink')
  const group = canvas?.querySelector<SVGGElement>('[data-mesh]')
  if (!canvas || !group) return null
  const main = meshFrame(group)
  const views: MeshFrame[] = [main, ...[...canvas.querySelectorAll<SVGGElement>('.dg-frame--lens')].map(meshFrame)]
  const bases = views.map(({ pose }) => ({ ...pose }))
  const stats = new Map([...canvas.querySelectorAll<SVGTextElement>('[data-stat]')].map((el) => [el.dataset.stat ?? '', el]))
  const finals = new Map([...stats].map(([name, el]) => [name, el.textContent ?? '']))
  const paths = [...main.pixels.querySelectorAll<SVGPathElement>('.dg-pixel')]

  // The pointer's marks: where it can grab, and what a pick shows.
  const { cx, cy, r } = main.place
  const hit = svg('circle', { class: 'dg-frame__hit', cx: String(cx), cy: String(cy), r: String(r) })
  const outline = svg('polygon', { class: 'dg-pick__tri' })
  const pixel = svg('rect', { class: 'dg-pick__pixel' })
  const readout = svg('text', { class: 'pl-label pl-label--small pl-label--accent dg-pick__readout' })
  const pick = svg('g', { class: 'dg-pick' })
  pick.append(outline, pixel, readout)
  group.append(pick, hit)
  hit.style.display = 'none'

  // How far it has been turned from the drawing, and how fast it is going.
  let yaw = 0
  let tip = 0
  let spin = { yaw: 0, tip: 0 }
  let auto = 1
  let state: 'playing' | 'paused' | 'reset' = 'reset'
  // A press: where it started and was last, and whether it has become a drag.
  let press: { id: number; start: Pt; last: Pt; at: number; dragging: boolean } | null = null
  let pointer: Pt | null = null
  let picked = -1
  // The renderer's count of frames drawn, and the rate over the last half second.
  let frames = 1
  let sample = { frames: 0, time: 0 }

  const write = (name: string, value: string) => {
    const el = stats.get(name)
    if (el && el.textContent !== value) el.textContent = value
  }

  const draw = () => {
    views.forEach((view, k) =>
      view.draw({ yaw: bases[k].yaw + yaw, pitch: clamp(bases[k].pitch + tip, -TIP, TIP) })
    )
  }

  /** The drawing's units under a pointer. */
  const toDrawing = (event: PointerEvent): Pt => {
    const box = canvas.getBoundingClientRect()
    return [((event.clientX - box.left) / box.width) * VIEW.width, ((event.clientY - box.top) / box.height) * VIEW.height]
  }

  const unpick = () => {
    if (picked >= 0) paths[picked]?.classList.remove('is-picked')
    picked = -1
    pick.style.visibility = 'hidden'
  }

  /** Shows the triangle that wrote the pixel under `at`, as a frame debugger's pixel history does. */
  const showPick = (at: Pt | null) => {
    const found = at && !press?.dragging ? main.pick(at) : null
    if (!found) return unpick()
    const { face, cell, frame } = found
    if (face !== picked) {
      if (picked >= 0) paths[picked]?.classList.remove('is-picked')
      paths[face]?.classList.add('is-picked')
      picked = face
    }
    const { left, top, cell: size, cols } = main.grid
    const [col, row] = [cell % cols, Math.floor(cell / cols)]
    const { points, light } = frame.faces[face]
    outline.setAttribute('points', points.map(([x, y]) => `${f1(x)},${f1(y)}`).join(' '))
    setAll(pixel, { x: left + col * size, y: top + row * size, width: size, height: size })
    // Beside the pixel, on the side with room.
    const [x, y] = [left + (col + 0.5) * size, top + row * size]
    const flip = x > cx
    readout.textContent = `px ${col},${row} · tri ${face} · n·l ${light.toFixed(2)}`
    setAll(readout, { x: flip ? x - 14 : x + 14, y: y - 6 })
    readout.classList.toggle('pl-label--end', flip)
    pick.style.visibility = ''
  }

  const tick = (_time: number, deltaTime: number) => {
    const dt = Math.min(deltaTime, 100) / 1000
    if (!press?.dragging) {
      auto = Math.min(1, auto + dt / RESUME)
      const slow = Math.exp(-DRAG * dt)
      spin = { yaw: spin.yaw * slow, tip: spin.tip * slow }
      yaw += (SPEED * auto * auto + spin.yaw) * dt
      tip = clamp(tip + spin.tip * dt, -TIP, TIP)
    }
    draw()
    frames += 1
    write('frame', String(frames))
    // The rate frames actually came at, stalls and all.
    sample = { frames: sample.frames + 1, time: sample.time + deltaTime / 1000 }
    if (sample.time >= 0.5) {
      write('fps', String(Math.round(sample.frames / sample.time)))
      sample = { frames: 0, time: 0 }
    }
    if (pointer) showPick(pointer)
  }

  hit.addEventListener('pointerdown', (event) => {
    if (state === 'reset' || press) return
    const at: Pt = [event.clientX, event.clientY]
    press = { id: event.pointerId, start: at, last: at, at: event.timeStamp, dragging: false }
    hit.setPointerCapture(event.pointerId)
  })
  hit.addEventListener('pointermove', (event) => {
    if (state === 'reset') return
    if (!press || event.pointerId !== press.id) {
      if (event.pointerType === 'mouse') showPick((pointer = toDrawing(event)))
      return
    }
    const at: Pt = [event.clientX, event.clientY]
    const touch = event.pointerType !== 'mouse'
    if (!press.dragging) {
      const [mx, my] = [at[0] - press.start[0], at[1] - press.start[1]]
      if (Math.hypot(mx, my) < SLOP) return
      // A finger moving up or down is scrolling the page, which takes it from here.
      if (touch && Math.abs(mx) <= Math.abs(my)) return
      press.dragging = true
      hit.classList.add('is-dragging')
      pointer = null
      unpick()
    }
    // Half a turn for a drag across the sphere.
    const across = (2 * r * canvas.getBoundingClientRect().width) / VIEW.width
    // A finger only turns it: tipping it would fight the page's scroll.
    const dx = ((at[0] - press.last[0]) / across) * 180
    const dy = touch ? 0 : ((at[1] - press.last[1]) / across) * 180
    // Its speed, smoothed over the last few moves so one quick event can't fling it.
    const dt = Math.max(8, event.timeStamp - press.at) / 1000
    const fling = (now: number, was: number) => clamp(was * 0.5 + (now / dt) * 0.5, -FLING, FLING)
    yaw += dx
    tip = clamp(tip + dy, -TIP, TIP)
    spin = { yaw: fling(dx, spin.yaw), tip: fling(dy, spin.tip) }
    auto = 0
    press.last = at
    press.at = event.timeStamp
    if (state !== 'playing') draw()
  })
  /** Lets go of a press; whether it was a tap, and where the pointer is now. */
  const letGo = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.id) return null
    const tapped = !press.dragging
    // A flick that stopped before it let go doesn't coast.
    if (event.timeStamp - press.at > 80) spin = { yaw: 0, tip: 0 }
    press = null
    hit.classList.remove('is-dragging')
    return { tapped, at: toDrawing(event) }
  }
  hit.addEventListener('pointerup', (event) => {
    const was = picked
    const done = letGo(event)
    if (!done) return
    if (event.pointerType === 'mouse') pointer = done.at
    else if (done.tapped) {
      // A tap shows the pixel's triangle; a tap on the same triangle puts it away.
      pointer = main.pick(done.at)?.face === was ? null : done.at
    }
    showPick(pointer)
  })
  // The browser took the touch to scroll the page: nothing was picked or flung.
  hit.addEventListener('pointercancel', (event) => {
    if (!letGo(event)) return
    spin = { yaw: 0, tip: 0 }
  })
  // Capture lost some other way (after pointerup, nothing is left to let go).
  hit.addEventListener('lostpointercapture', letGo)
  hit.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'mouse' || press) return
    pointer = null
    unpick()
  })

  unpick()
  return {
    play() {
      if (state === 'playing') return
      state = 'playing'
      hit.style.display = ''
      sample = { frames: 0, time: 0 }
      gsap.ticker.add(tick)
    },
    pause() {
      if (state !== 'playing') return
      state = 'paused'
      gsap.ticker.remove(tick)
    },
    reset() {
      if (state === 'reset') return
      state = 'reset'
      gsap.ticker.remove(tick)
      hit.style.display = 'none'
      hit.classList.remove('is-dragging')
      if (press && hit.hasPointerCapture(press.id)) hit.releasePointerCapture(press.id)
      press = null
      pointer = null
      unpick()
      ;[yaw, tip, auto, frames] = [0, 0, 1, 1]
      spin = { yaw: 0, tip: 0 }
      draw()
      finals.forEach((value, name) => write(name, value))
    },
  }
}
