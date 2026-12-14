// The About portrait as a cyanotype being exposed. A canvas of unexposed paper
// lies over the print, and each pixel of paper fades as the light it has had
// nears its own threshold. Thresholds come mostly from soft blotches with a
// little grain, so the image develops in soft organic patches, like a print
// coming up in the tray. Light comes from
// the scroll, evenly over the whole print, and from the pointer, which
// develops the print under it like a lamp held over the paper. Once the print
// is fully developed, the pointer becomes a lens onto the colour photograph.
// Scrolling back takes the light away again, the lamp's included, so the print
// rewinds to blank paper by the start of its range.
//
// The figure has `is-developing` while the print is coming up, `is-developed`
// once it is done, and `is-pointing` while the pointer is over it. It carries the pointer as
// --lamp-x and --lamp-y and the lamp's radius as --lamp-r, for the CSS.

/** Canvas pixels per CSS pixel. Lower means less work; the canvas is scaled smoothly. */
const RESOLUTION = 0.5
/** Light the lamp gives per second at its centre. */
const LAMP_RATE = 1.5
/** Lamp radius, as a share of the print's width. */
const LAMP_RADIUS = 0.18
/** The longest frame the lamp counts, so a stalled tab doesn't flash the print. */
const MAX_STEP = 0.05
/** Cells across the coarse noise that shapes the patches. */
const BLOTCH_CELLS = 5
/** Share of each threshold taken from the patches; the rest is grain. */
const BLOTCH_SHARE = 0.85
/** How much light, short of its threshold, a pixel starts to fade over. */
const SOFTNESS = 0.12
/** The highest threshold, below 1 so the scroll alone always finishes the print. */
const MAX_THRESHOLD = 0.95
/** Opacity of unexposed paper. A trace of the image shows through it. */
const PAPER_ALPHA = 0.93

export interface Exposure {
  /** Light from the scroll, from 0 to 1, given evenly to the whole print. */
  setScroll(light: number): void
}

/**
 * Covers `print` with paper and develops it. `figure` holds the print and
 * takes the state classes. `onChange` gets the share exposed after each paint.
 */
export function createExposure(
  figure: HTMLElement,
  print: HTMLElement,
  onChange: (exposed: number) => void
): Exposure {
  const canvas = document.createElement('canvas')
  canvas.className = 'about-print__paper'
  canvas.setAttribute('aria-hidden', 'true')
  print.append(canvas)
  const ctx = canvas.getContext('2d')
  figure.classList.add('is-developing')

  let width = 0
  let height = 0
  let thresholds: Float32Array = new Float32Array(0)
  let lampLight: Float32Array = new Float32Array(0)
  let image: ImageData | null = null
  let scrollLight = 0
  let developed = false

  const pointer = { x: 0, y: 0, inside: false }
  let lastTime = 0
  let lampFrame = 0
  let paintFrame = 0

  const paint = () => {
    paintFrame = 0
    if (!ctx || !image) return
    const [red, green, blue] = paperColour(figure)
    const alpha = Math.round(255 * PAPER_ALPHA)
    const data = image.data
    let exposed = 0
    for (let i = 0; i < thresholds.length; i++) {
      const short = thresholds[i] - scrollLight - lampLight[i]
      if (short <= 0) exposed++
      const at = i * 4
      data[at] = red
      data[at + 1] = green
      data[at + 2] = blue
      data[at + 3] = short <= 0 ? 0 : alpha * Math.min(1, short / SOFTNESS)
    }
    ctx.putImageData(image, 0, 0)

    const share = thresholds.length ? exposed / thresholds.length : 0
    setDeveloped(share >= 1)
    onChange(share)
  }
  // Fully developed, the lamp turns lens; scrolled back, it develops again.
  const setDeveloped = (done: boolean) => {
    if (done === developed) return
    developed = done
    figure.classList.toggle('is-developed', done)
    figure.classList.toggle('is-developing', !done)
    if (!done) startLamp()
  }
  const schedule = () => {
    paintFrame ||= window.requestAnimationFrame(paint)
  }

  const resize = () => {
    figure.style.setProperty('--lamp-r', `${(LAMP_RADIUS * print.clientWidth).toFixed(1)}px`)
    const w = Math.max(1, Math.round(print.clientWidth * RESOLUTION))
    const h = Math.max(1, Math.round(print.clientHeight * RESOLUTION))
    if (w === width && h === height) return
    width = w
    height = h
    canvas.width = w
    canvas.height = h
    thresholds = makeThresholds(w, h)
    lampLight = new Float32Array(w * h)
    image = ctx?.createImageData(w, h) ?? null
    schedule()
  }

  // While developing, the lamp adds light under the pointer every frame.
  const shine = (time: number) => {
    lampFrame = 0
    if (!pointer.inside || developed) return
    const step = Math.min(MAX_STEP, lastTime ? (time - lastTime) / 1000 : 0)
    lastTime = time
    const radius = LAMP_RADIUS * width
    addLight(lampLight, width, height, pointer.x * RESOLUTION, pointer.y * RESOLUTION, radius, LAMP_RATE * step)
    paint()
    lampFrame ||= window.requestAnimationFrame(shine)
  }
  const startLamp = () => {
    if (!pointer.inside || developed) return
    lastTime = 0
    lampFrame ||= window.requestAnimationFrame(shine)
  }

  print.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return
    const box = print.getBoundingClientRect()
    pointer.x = event.clientX - box.left
    pointer.y = event.clientY - box.top
    figure.style.setProperty('--lamp-x', `${pointer.x.toFixed(1)}px`)
    figure.style.setProperty('--lamp-y', `${pointer.y.toFixed(1)}px`)
    if (!pointer.inside) {
      pointer.inside = true
      figure.classList.add('is-pointing')
      startLamp()
    }
  })
  print.addEventListener('pointerleave', () => {
    pointer.inside = false
    figure.classList.remove('is-pointing')
  })

  new ResizeObserver(resize).observe(print)
  resize()

  return {
    setScroll(light) {
      if (light === scrollLight) return
      // The lamp's light shrinks in step with the scroll's on the way back,
      // so patches it developed fade with the rest and are gone at 0.
      if (light < scrollLight) {
        const keep = light / scrollLight
        for (let i = 0; i < lampLight.length; i++) lampLight[i] *= keep
      }
      scrollLight = light
      schedule()
    },
  }
}

/** Each pixel's threshold: soft blotches from coarse noise, plus fine grain. */
function makeThresholds(width: number, height: number): Float32Array {
  const cellsX = BLOTCH_CELLS
  const cellsY = Math.max(1, Math.round((BLOTCH_CELLS * height) / width))
  const grid = Float32Array.from({ length: (cellsX + 1) * (cellsY + 1) }, () => Math.random())
  const at = (row: number, col: number) => grid[row * (cellsX + 1) + col]
  const smooth = (t: number) => t * t * (3 - 2 * t)
  const out = new Float32Array(width * height)

  for (let y = 0; y < height; y++) {
    const gy = (y / height) * cellsY
    const row = Math.floor(gy)
    const ty = smooth(gy - row)
    for (let x = 0; x < width; x++) {
      const gx = (x / width) * cellsX
      const col = Math.floor(gx)
      const tx = smooth(gx - col)
      const top = at(row, col) + (at(row, col + 1) - at(row, col)) * tx
      const bottom = at(row + 1, col) + (at(row + 1, col + 1) - at(row + 1, col)) * tx
      const blotch = top + (bottom - top) * ty
      out[y * width + x] = MAX_THRESHOLD * (BLOTCH_SHARE * blotch + (1 - BLOTCH_SHARE) * Math.random())
    }
  }
  return out
}

/** Adds `amount` of light around (cx, cy), falling smoothly to none at `radius`. */
function addLight(
  light: Float32Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  amount: number
) {
  if (amount <= 0) return
  const r2 = radius * radius
  const x0 = Math.max(0, Math.floor(cx - radius))
  const x1 = Math.min(width - 1, Math.ceil(cx + radius))
  const y0 = Math.max(0, Math.floor(cy - radius))
  const y1 = Math.min(height - 1, Math.ceil(cy + radius))
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d2 = (x - cx) ** 2 + (y - cy) ** 2
      if (d2 >= r2) continue
      const i = y * width + x
      light[i] = Math.min(2, light[i] + amount * (1 - d2 / r2) ** 2)
    }
  }
}

/** The sheet's background, which is the colour of unexposed paper. */
function paperColour(figure: HTMLElement): number[] {
  const sheet = figure.closest('.sheet') ?? document.body
  const channels = getComputedStyle(sheet).backgroundColor.match(/[\d.]+/g) ?? []
  return channels.slice(0, 3).map(Number)
}
