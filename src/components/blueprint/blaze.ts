// The trace the avatar leaves as it flies to the header: faint afterimages of
// it, made of grain, left along its path. Each one dissolves where it was
// left, losing its grain from the edge inwards as it fades, and is gone within
// LIFE milliseconds.

/** How long an afterimage lasts, in milliseconds. */
const LIFE = 650
/** Travel between afterimages, as a share of the avatar's radius. */
const SPACING = 1.1
/** The most afterimages left in one frame, so a jump in scroll can't flood the screen. */
const BURST = 4
/** A pause in the flight longer than this, in milliseconds, starts a new trace. */
const GAP = 160
/** Side of the grain tile, in pixels. */
const TILE = 96
/** Steps the grain goes through as it dissolves. */
const STAGES = 12
/** Share of pixels lit in fresh grain. */
const DENSITY = 0.32
/** Rings of an afterimage: radius as a share of the avatar's, and how many
 *  stages further dissolved they are than its centre. */
const RINGS = [
  [1, 4],
  [0.78, 2],
  [0.5, 0],
] as const

interface Ghost {
  x: number
  y: number
  r: number
  born: number
  /** Where its grain sits in the tile, so neighbours don't share a pattern. */
  ox: number
  oy: number
}

/** Where the avatar was last seen on screen. */
interface Sighting {
  x: number
  y: number
  r: number
  t: number
}

interface Grain {
  /** The colour the tiles were made with, so a theme change remakes them. */
  key: string
  /** One pattern per stage, each a subset of the one before. */
  stages: CanvasPattern[]
}

export interface Blaze {
  /** Records where the avatar is now, given its box on screen. */
  mark(box: DOMRect): void
}

export function createBlaze(stage: HTMLElement): Blaze {
  const canvas = document.createElement('canvas')
  canvas.className = 'bp-blaze'
  canvas.hidden = true
  canvas.setAttribute('aria-hidden', 'true')
  document.body.append(canvas)
  const ctx = canvas.getContext('2d')

  let ghosts: Ghost[] = []
  let last: Sighting | null = null
  let carry = 0
  let grain: Grain | null = null
  let frameId = 0

  const draw = () => {
    frameId = 0
    const now = performance.now()
    ghosts = ghosts.filter((g) => now - g.born < LIFE)
    // Hidden while idle, so the page never composites an empty canvas.
    if (!ctx || !ghosts.length) {
      canvas.hidden = true
      return
    }

    const style = getComputedStyle(stage)
    const colour = style.getPropertyValue('--bp-grain').trim()
    if (grain?.key !== colour) grain = { key: colour, stages: grainStages(ctx, colour) }
    const strength = parseFloat(style.getPropertyValue('--bp-grain-strength')) || 1

    fit(canvas, ctx)
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)
    for (const ghost of ghosts) paintGhost(ctx, ghost, (now - ghost.born) / LIFE, grain.stages, strength)
    ctx.globalAlpha = 1

    // The avatar flies over its own trace.
    if (last) {
      ctx.globalCompositeOperation = 'destination-out'
      ctx.beginPath()
      ctx.arc(last.x, last.y, last.r, 0, Math.PI * 2)
      ctx.fillStyle = '#000'
      ctx.fill()
      ctx.globalCompositeOperation = 'source-over'
    }
    frameId = window.requestAnimationFrame(draw)
  }

  return {
    mark(box) {
      const now = performance.now()
      const r = box.width / 2
      const seen = { x: box.left + r, y: box.top + r, r, t: now }
      const from = last && now - last.t < GAP ? last : null
      last = seen
      if (!from) {
        carry = 0
        return
      }

      const spacing = r * SPACING
      carry += Math.hypot(seen.x - from.x, seen.y - from.y)
      const count = Math.min(BURST, Math.floor(carry / spacing))
      carry = count === BURST ? 0 : carry - count * spacing
      for (let i = 1; i <= count; i++) {
        const f = i / count
        ghosts.push({
          x: from.x + (seen.x - from.x) * f,
          y: from.y + (seen.y - from.y) * f,
          r: from.r + (seen.r - from.r) * f,
          born: now,
          ox: Math.random() * TILE,
          oy: Math.random() * TILE,
        })
      }

      if (count) {
        canvas.hidden = false
        frameId ||= window.requestAnimationFrame(draw)
      }
    },
  }
}

/**
 * The grain at each stage of dissolving. Every pixel has its own threshold, so
 * each stage keeps a subset of the last one's pixels and the grain thins out
 * in place. The colour is space-separated RGB channels, as the sheet's custom
 * properties hold it.
 */
function grainStages(ctx: CanvasRenderingContext2D, colour: string): CanvasPattern[] {
  const [red, green, blue] = colour.split(/\s+/).map(Number)
  const thresholds = Array.from({ length: TILE * TILE }, () => Math.random())
  const alphas = thresholds.map(() => Math.round(255 * (0.35 + 0.65 * Math.random())))

  return Array.from({ length: STAGES }, (_, stage) => {
    const tile = document.createElement('canvas')
    tile.width = TILE
    tile.height = TILE
    const tileCtx = tile.getContext('2d')
    const cut = DENSITY * (1 - stage / STAGES)
    if (tileCtx) {
      const image = tileCtx.createImageData(TILE, TILE)
      thresholds.forEach((threshold, i) => {
        if (threshold < cut) image.data.set([red, green, blue, alphas[i]], i * 4)
      })
      tileCtx.putImageData(image, 0, 0)
    }
    return ctx.createPattern(tile, 'repeat') as CanvasPattern
  })
}

/** Matches the canvas to the viewport at the screen's pixel density. */
function fit(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  const width = Math.round(window.innerWidth * ratio)
  const height = Math.round(window.innerHeight * ratio)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
}

/**
 * One afterimage, `progress` of the way through its life: rings of grain,
 * denser towards the centre, that thin out from the edge and fade.
 */
function paintGhost(
  ctx: CanvasRenderingContext2D,
  ghost: Ghost,
  progress: number,
  stages: CanvasPattern[],
  strength: number
) {
  ctx.globalAlpha = strength * (1 - progress) ** 0.6
  for (const [share, ahead] of RINGS) {
    const stage = Math.floor(progress * STAGES) + ahead
    if (stage >= STAGES) continue
    const pattern = stages[stage]
    pattern.setTransform(new DOMMatrix([1, 0, 0, 1, ghost.ox, ghost.oy]))
    ctx.fillStyle = pattern
    ctx.beginPath()
    ctx.arc(ghost.x, ghost.y, ghost.r * share, 0, Math.PI * 2)
    ctx.fill()
  }
}
