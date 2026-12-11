// 3D & Visual's render: one frame (raster-stages.ts), told on the drawing
// (RasterMesh.astro) as it renders. The JSX lights line by line as React
// Three Fiber makes each THREE object, and the scene graph grows with them;
// Three.js walks the graph through the camera and issues its draw call. On
// the GPU the sphere's points come in, in the model's own frame, and turn
// into the view's; its triangles are assembled, those facing away culled,
// and a scanline runs down the viewport writing each row's shaded pixels.
// The frame is presented, its edges drafted over it; then each of the
// headset's lenses rasterises its eye's view. Every frame is worked out
// from the share alone.
import { LEVELS, geodesic, onScreen, turned, type Pose } from './mesh'
import { meshFrame, type MeshFrame } from './mesh-frame'
import { frameOf } from './raster'
import { CALLS, CODE, STAGES, stageAt } from './raster-stages'
import { easeInOut } from './film-sequence'
import { inkInTurn, setAll, svg, within, type Context, type Painter, type Pt } from './film-paint'

/** How far the scanline's light trails behind it, in the drawing's units. */
const TRAIL = 60
/** Where the tag reads over the JSX. */
const CODE_TAG: Pt = [44, 316]
/** The order Three.js walks the scene graph in. */
const WALK = ['scene', 'light', 'mesh', 'geometry']

/**
 * A view's pixels written a row at a time, from the first row the sphere
 * covers to the last, by a clip over its pixel group, under a scanline
 * running `across` it.
 */
function rowReveal(view: MeshFrame, art: SVGGElement, id: string) {
  const { left, top, cell, cols } = view.grid
  const rows = frameOf(geodesic(LEVELS), view.pose, view.place, view.grid).faces.flatMap(({ cells }) =>
    cells.map((index) => Math.floor(index / cols))
  )
  const [first, last] = [Math.min(...rows), Math.max(...rows) + 1]
  const clip = svg('clipPath', { id })
  const rect = svg('rect', { x: String(left), y: String(top), width: String(cols * cell), height: '0' })
  clip.append(rect)
  art.append(clip)
  return {
    total: rows.length,
    /** Writes the rows `done` of the way down; returns the scanline's height and the pixels written. */
    set(done: number): { y: number; written: number } {
      const y = top + (first + (last - first) * done) * cell
      const row = Math.floor((y - top) / cell)
      rect.setAttribute('height', String(Math.max(0, row) * cell))
      view.pixels.setAttribute('clip-path', `url(#${id})`)
      return { y, written: rows.filter((r) => r < row).length }
    },
    clear() {
      view.pixels.removeAttribute('clip-path')
    },
    across: [left, left + cols * cell] as Pt,
  }
}

export function raster(context: Context): Painter {
  const { id, art, scan, label, scanner } = context
  const marks = inkInTurn(context)
  const viewport = art.querySelector<SVGGElement>('.dg-frame--main')
  if (!viewport) throw new Error('The 3D & Visual drawing has no viewport frame')
  const main = meshFrame(viewport)
  const lenses = [...art.querySelectorAll<SVGGElement>('.dg-frame--lens')].map(meshFrame)
  const code = [...art.querySelectorAll<SVGTextElement>('[data-code]')]
  const tree = new Map([...art.querySelectorAll<SVGElement>('[data-tree]')].map((el) => [el.dataset.tree ?? '', el]))
  const frustum = art.querySelector<SVGElement>('[data-frustum]')
  const stats = new Map([...art.querySelectorAll<SVGTextElement>('[data-stat]')].map((el) => [el.dataset.stat ?? '', el]))
  const finals = new Map([...stats].map(([name, el]) => [name, el.textContent ?? '']))
  if (code.length !== CODE.length || lenses.length !== 2 || !frustum) throw new Error('The 3D & Visual drawing is missing a part')

  const mesh = geodesic(LEVELS)
  const pose: Pose = main.pose
  const model: Pose = { yaw: 0, pitch: 0 }
  const { left, top, cols, cell, rows } = main.grid

  // The canvas flashes as <Canvas> makes its context.
  const flash = svg('rect', { class: 'dg-scan__flash' })
  setAll(flash, { x: left, y: top, width: cols * cell, height: rows * cell })
  // The triangles as assembled, and the points they join.
  const shown = frameOf(mesh, pose, main.place, main.grid)
  const triangles = shown.faces.map(({ points }) =>
    svg('polygon', { class: 'dg-scan__tri', points: points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ') })
  )
  const fronts = shown.faces.map(({ cells }) => cells.length > 0)
  const assembled = triangles.map((_, k) => {
    const [from, to] = STAGES.assemble
    return from + ((to - from) * 0.9 * k) / triangles.length
  })
  const points = mesh.vertices.map(() => svg('circle', { class: 'dg-scan__vertex', r: '2.6' }))
  // The scanline's light, trailing over the rows it has written.
  const fade = svg('linearGradient', { id: `${id}-raster-light`, x1: '0', x2: '0', y1: '1', y2: '0' })
  fade.innerHTML = '<stop offset="0" class="dg-scan__light-near"></stop><stop offset="1" class="dg-scan__light-far"></stop>'
  const trail = svg('rect', { fill: `url(#${id}-raster-light)` })
  scan.append(fade, flash, trail, ...triangles, ...points)
  const line = scanner()
  const eyeLines = lenses.map(() => svg('line', { class: 'dg-scan__core' }))
  scan.append(...eyeLines)

  const reveal = rowReveal(main, art, `${id}-raster`)
  const eyes = lenses.map((lens, k) => rowReveal(lens, art, `${id}-eye-${k}`))

  /** How many triangles have been assembled by `share`: each counts once it starts to show. */
  const made = (share: number) => assembled.filter((at) => share > at).length
  const backs = fronts.filter((front) => !front).length

  const write = (name: string, value: string) => {
    const el = stats.get(name)
    if (el && el.textContent !== value) el.textContent = value
  }
  const light = (els: Iterable<Element | null | undefined>, lit: (el: Element, k: number) => boolean) =>
    [...els].forEach((el, k) => el?.classList.toggle('is-lit', lit(el, k)))

  /** The points: in buffer order in the model's frame, then turned into the view's. */
  const paintPoints = (share: number) => {
    const turn = easeInOut(within(share, STAGES.transform))
    const now: Pose = { yaw: model.yaw + (pose.yaw - model.yaw) * turn, pitch: model.pitch + (pose.pitch - model.pitch) * turn }
    const at = turned(mesh, now)
    const screen = onScreen(at, main.place)
    const [from, to] = STAGES.vertices
    const gone = 1 - within(share, [STAGES.raster[0], STAGES.raster[0] + 0.04])
    points.forEach((point, k) => {
      const arrive = from + ((to - from) * 0.8 * k) / mesh.vertices.length
      const seen = within(share, [arrive, arrive + 0.02]) * gone * (at[k][2] < 0 ? 0.35 : 1)
      point.style.opacity = seen.toFixed(3)
      if (seen > 0) setAll(point, { cx: screen[k][0], cy: screen[k][1] })
    })
  }

  /** The triangles, in draw order; then those facing away are culled. */
  const paintTriangles = (share: number) => {
    const culled = within(share, STAGES.cull)
    const settled = 1 - 0.75 * within(share, [STAGES.raster[0], STAGES.raster[0] + 0.04])
    const presented = 1 - within(share, STAGES.present)
    triangles.forEach((tri, k) => {
      const made = within(share, [assembled[k], assembled[k] + 0.012])
      const kept = fronts[k] ? settled * presented : 1 - culled
      tri.style.opacity = (made * kept).toFixed(3)
    })
  }

  /** The viewport's scanline, writing the frame's rows. */
  const paintRaster = (share: number) => {
    const running = share >= STAGES.raster[0] && share < STAGES.raster[1]
    if (share < STAGES.raster[0]) main.pixels.style.visibility = 'hidden'
    else main.pixels.style.visibility = ''
    if (!running) {
      reveal.clear()
      line.set([0, -20], [0, -20])
      trail.setAttribute('height', '0')
      return null
    }
    const { y, written } = reveal.set(within(share, STAGES.raster))
    const [x1, x2] = reveal.across
    line.set([x1, y], [x2, y])
    setAll(trail, { x: x1, y: y - TRAIL, width: x2 - x1, height: TRAIL })
    return { y, written }
  }

  /** Each lens's view, rasterised in turn. */
  const paintEyes = (share: number) => {
    ;(['left', 'right'] as const).forEach((side, k) => {
      const window = STAGES[side]
      const running = share >= window[0] && share < window[1]
      lenses[k].pixels.style.visibility = share < window[0] ? 'hidden' : ''
      if (!running) {
        eyes[k].clear()
        eyeLines[k].style.visibility = 'hidden'
        return
      }
      const { y } = eyes[k].set(within(share, window))
      const [x1, x2] = eyes[k].across
      eyeLines[k].style.visibility = ''
      setAll(eyeLines[k], { x1, y1: y, x2, y2: y })
    })
  }

  const tag = (share: number, rastered: { y: number; written: number } | null) => {
    const stage = stageAt(share)
    if (stage && CALLS[stage]) {
      const near: Pt = stage === 'render' || stage === 'commit' ? [48, 112] : CODE_TAG
      return label(CALLS[stage] ?? '', near)
    }
    if (rastered) {
      return label(`rasterise · ${rastered.written}/${reveal.total} fragments`, [758, rastered.y - 9])
    }
    if (share < STAGES.canvas[0]) return label('react · render(<Canvas />)', CODE_TAG)
    if (share < STAGES.transform[0]) return label('vertex shader · buffer in', [300, 34])
    if (share < STAGES.assemble[0]) return label('vertex shader · mvp × position', [300, 34])
    if (share < STAGES.cull[0]) {
      return label(`primitive assembly · ${made(share)}/${triangles.length} tris`, [300, 34])
    }
    if (share < STAGES.raster[0]) {
      const left = triangles.length - Math.round(within(share, STAGES.cull) * backs)
      return label(`cull back faces · ${left} of ${triangles.length} left`, [300, 34])
    }
    if (share < STAGES.eyes[0]) return label('present · frame 1', [790, 144])
    return label('xr · the scene again, once per eye', [790, 268])
  }

  return {
    paint(share) {
      marks.paint(share)
      const stage = stageAt(share)
      light(code, (_, k) => CODE[k].stage === stage)
      // Three.js walks the graph, a node at a time, through the camera.
      const walk = within(share, STAGES.render)
      const walking = walk > 0 && walk < 1
      const visiting = Math.min(WALK.length - 1, Math.floor(walk * WALK.length))
      light(
        WALK.map((name) => tree.get(name)),
        (_, k) => walking && k === visiting
      )
      frustum.classList.toggle('is-lit', walking)
      flash.style.opacity = Math.sin(Math.PI * within(share, STAGES.canvas)).toFixed(3)

      write('calls', share >= STAGES.render[1] ? '1' : '0')
      write('tris', String(made(share)))
      write('frame', share >= STAGES.present[0] ? '1' : '0')
      write('fps', share >= STAGES.present[0] ? finals.get('fps') ?? '' : '–')

      paintPoints(share)
      paintTriangles(share)
      const rastered = paintRaster(share)
      paintEyes(share)
      tag(share, rastered)
    },

    rest() {
      marks.rest()
      light(code, () => false)
      light(tree.values(), () => false)
      frustum.classList.remove('is-lit')
      finals.forEach((value, name) => write(name, value))
      ;[main, ...lenses].forEach((view) => (view.pixels.style.visibility = ''))
      reveal.clear()
      eyes.forEach((eye) => eye.clear())
      flash.style.opacity = '0'
      ;[...points, ...triangles].forEach((el) => (el.style.opacity = '0'))
    },
  }
}

