/**
 * Square tiles of grain, each thinner than the one before: the first has
 * `density` of its pixels lit and the rest fall evenly towards none. Every
 * pixel has its own threshold, so each tile keeps a subset of the previous
 * one's pixels and the grain thins out in place. Lit pixels take the colour
 * `rgb` with an alpha between `minAlpha` and 1.
 */
export function grainTiles(
  size: number,
  count: number,
  density: number,
  rgb: readonly number[],
  minAlpha: number
): HTMLCanvasElement[] {
  const [red, green, blue] = rgb
  const thresholds = Array.from({ length: size * size }, () => Math.random())
  const alphas = thresholds.map(() => Math.round(255 * (minAlpha + (1 - minAlpha) * Math.random())))

  return Array.from({ length: count }, (_, index) => {
    const tile = document.createElement('canvas')
    tile.width = size
    tile.height = size
    const ctx = tile.getContext('2d')
    const cut = density * (1 - index / count)
    if (ctx) {
      const image = ctx.createImageData(size, size)
      thresholds.forEach((threshold, i) => {
        if (threshold < cut) image.data.set([red, green, blue, alphas[i]], i * 4)
      })
      ctx.putImageData(image, 0, 0)
    }
    return tile
  })
}
