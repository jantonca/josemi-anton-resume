// A view of the 3D & Visual sphere as drawn (RasterMesh.astro): a pixel
// path for each face and, in the viewport, the edges it shows drafted over
// them.
// Redrawing it for a pose rasterises the sphere again (raster.ts), writing
// only what changed, so the render and the sphere's motion (mesh-motion.ts)
// can turn it every frame.
import { LEVELS, edgeFaces, geodesic, type Placement, type Pose } from './mesh'
import { cellAt, cellsPath, frameOf, gridOf, type Frame, type Grid } from './raster'

export interface MeshFrame {
  group: SVGGElement
  grid: Grid
  place: Placement
  /** The pose it is drawn in. */
  pose: Pose
  /** The pixels' group, for the render to reveal. */
  pixels: SVGGElement
  draw(pose: Pose): void
  /** The face whose pixel is at `at` in the drawing's units, as last drawn. */
  pick(at: [number, number]): { face: number; cell: number; frame: Frame } | null
}

const mesh = geodesic(LEVELS)
const edges = edgeFaces(mesh)

export function meshFrame(group: SVGGElement): MeshFrame {
  const [cx, cy, r] = (group.dataset.place ?? '0 0 1').split(' ').map(Number)
  const [yaw, pitch] = (group.dataset.pose ?? '0 0').split(' ').map(Number)
  const place: Placement = { cx, cy, r }
  const grid = gridOf(group.dataset.grid)
  const gap = Number(group.dataset.gap ?? 0)
  const pixels = group.querySelector<SVGGElement>('.dg-frame__pixels')
  const paths = [...(pixels?.querySelectorAll<SVGPathElement>('.dg-pixel') ?? [])]
  const seen = group.querySelector<SVGPathElement>('.dg-frame__seen')
  if (!pixels || paths.length !== mesh.faces.length) throw new Error('The drawn frame does not match its mesh')

  // What each path was last given, so a redraw writes only what changed.
  const written = paths.map((path) => ({ d: path.getAttribute('d') ?? '', light: path.style.getPropertyValue('--light').trim() }))
  let frame = frameOf(mesh, { yaw, pitch }, place, grid, edges)

  const view: MeshFrame = {
    group,
    grid,
    place,
    pose: { yaw, pitch },
    pixels,
    draw(pose) {
      view.pose = pose
      frame = frameOf(mesh, pose, place, grid, edges)
      frame.faces.forEach(({ cells, light }, k) => {
        const d = cellsPath(cells, grid, gap)
        if (d !== written[k].d) {
          paths[k].setAttribute('d', d)
          written[k].d = d
        }
        const lit = String(light)
        if (cells.length && lit !== written[k].light) {
          paths[k].style.setProperty('--light', lit)
          written[k].light = lit
        }
      })
      seen?.setAttribute('d', frame.seen)
    },
    pick(at) {
      const cell = cellAt(grid, at)
      if (cell < 0) return null
      const face = frame.faces.findIndex(({ cells }) => cells.includes(cell))
      return face < 0 ? null : { face, cell, frame }
    },
  }
  return view
}
