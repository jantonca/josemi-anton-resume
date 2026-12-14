// The 3D & Visual film's rasteriser: the sphere's faces turned into pixels
// on a framebuffer, as a GPU does it. A pixel belongs to a face when the
// face covers its centre, tested with the face's three edge functions; a
// centre on an edge shared by two faces goes to one of them only, by the
// top-left rule. Faces that look away were culled before this and cover
// nothing. Each face is shaded flat: all its pixels take the light its
// normal catches, and the stylesheet inks them for the theme (diagram.css).
//
// The same frame is drawn at build time (RasterMesh.astro) and every frame
// in the browser while the sphere turns (mesh-frame.ts), so both work it
// out here.
import { edgeFaces, facets, onScreen, turned, type Mesh, type Placement, type Pose, type Pt } from './mesh.ts'

/** A framebuffer: `cols` by `rows` square pixels `cell` wide, from its top left corner. */
export interface Grid {
  left: number
  top: number
  cell: number
  cols: number
  rows: number
}

/** One face as the frame shows it. */
export interface FrameFace {
  /** Its pixels, by index (row * cols + col), in rows from the top; none when culled. */
  cells: number[]
  /** Lambert lighting, n·l: 0 in shadow to 1 square to the light, to three places. */
  light: number
  /** Its corners on screen. */
  points: Pt[]
}

export interface Frame {
  faces: FrameFace[]
  /** Path data for the edges the reader sees, drafted over the pixels. */
  seen: string
}

/** A grid read back from its data attribute. */
export const gridOf = (value: string | undefined): Grid => {
  const [left, top, cell, cols, rows] = (value ?? '0 0 1 0 0').split(' ').map(Number)
  return { left, top, cell, cols, rows }
}

export const gridAttr = ({ left, top, cell, cols, rows }: Grid) => `${left} ${top} ${cell} ${cols} ${rows}`

/**
 * How far `p` is inside the edge from `a` to `b`, for a face whose corners
 * run clockwise on screen (y down): positive inside, 0 on the edge.
 */
const edge = (a: Pt, b: Pt, p: Pt) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])

/**
 * `edge`, always worked out from the same end of the edge whichever way a
 * face runs along it, so the two faces either side of it get exactly
 * opposite values: rounding can't put a centre inside both.
 */
const side = (a: Pt, b: Pt, p: Pt) =>
  a[1] < b[1] || (a[1] === b[1] && a[0] < b[0]) ? edge(a, b, p) : -edge(b, a, p)

/**
 * The top-left rule: a centre exactly on an edge belongs to the face only
 * if the edge is a left one (running up the screen) or a top one (flat,
 * running right), so a centre on an edge between two faces is one face's.
 */
const owns = (a: Pt, b: Pt) => b[1] < a[1] || (b[1] === a[1] && b[0] > a[0])

/** The cells whose centres the face from `a`, `b` and `c` (clockwise on screen) covers. */
export function coverage([a, b, c]: Pt[], { left, top, cell, cols, rows }: Grid): number[] {
  const xs = [a[0], b[0], c[0]]
  const ys = [a[1], b[1], c[1]]
  // Only the cells under the face's bounding box can have their centre in it.
  const col0 = Math.max(0, Math.floor((Math.min(...xs) - left) / cell - 0.5))
  const col1 = Math.min(cols - 1, Math.ceil((Math.max(...xs) - left) / cell - 0.5))
  const row0 = Math.max(0, Math.floor((Math.min(...ys) - top) / cell - 0.5))
  const row1 = Math.min(rows - 1, Math.ceil((Math.max(...ys) - top) / cell - 0.5))
  const sides: [Pt, Pt][] = [
    [a, b],
    [b, c],
    [c, a],
  ]
  const cells: number[] = []
  for (let row = row0; row <= row1; row += 1) {
    for (let col = col0; col <= col1; col += 1) {
      const centre: Pt = [left + (col + 0.5) * cell, top + (row + 0.5) * cell]
      const inside = sides.every(([p, q]) => {
        const w = side(p, q, centre)
        return w > 0 || (w === 0 && owns(p, q))
      })
      if (inside) cells.push(row * cols + col)
    }
  }
  return cells
}

/** The mesh at `pose`, rasterised onto `grid`, with the edges the reader sees drafted over it. */
export function frameOf(mesh: Mesh, pose: Pose, place: Placement, grid: Grid, edges = edgeFaces(mesh)): Frame {
  const screen = onScreen(turned(mesh, pose), place)
  const seen = facets(mesh, pose, place)
  const r1 = (value: number) => Math.round(value * 10) / 10
  const line = ([a, b]: [number, number]) =>
    `M${r1(screen[a][0])} ${r1(screen[a][1])}L${r1(screen[b][0])} ${r1(screen[b][1])}`
  const front = edges.filter(({ faces }) => faces.some((k) => seen[k].front))
  return {
    faces: seen.map(({ points, light, front }) => ({
      cells: front ? coverage(points, grid) : [],
      light: Math.round(light * 1000) / 1000,
      points,
    })),
    seen: front.map(({ edge: pair }) => line(pair)).join(''),
  }
}

/** Path data for `cells` as squares, `gap` narrower than their cell so the grid shows between them. */
export function cellsPath(cells: number[], { left, top, cell, cols }: Grid, gap: number): string {
  const size = Math.round((cell - gap) * 100) / 100
  return cells
    .map((index) => {
      const x = left + (index % cols) * cell + gap / 2
      const y = top + Math.floor(index / cols) * cell + gap / 2
      return `M${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}h${size}v${size}h-${size}z`
    })
    .join('')
}

/** The cell under `[x, y]`, or -1 off the grid. */
export function cellAt({ left, top, cell, cols, rows }: Grid, [x, y]: Pt): number {
  const col = Math.floor((x - left) / cell)
  const row = Math.floor((y - top) / cell)
  return col >= 0 && col < cols && row >= 0 && row < rows ? row * cols + col : -1
}
