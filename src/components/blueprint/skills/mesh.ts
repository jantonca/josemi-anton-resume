// The mesh the 3D & Visual film renders: a geodesic sphere, an icosahedron
// with each face split in four and pushed out onto the sphere. It is drawn
// at build time in its opening pose and spun in the browser once inked, so
// both work it out here. Screen x runs right, y down and z towards the
// reader; the mesh is convex, so hiding the faces that look away is all the
// hidden-surface work it needs.

export type V3 = [number, number, number]
export type Pt = [number, number]
export type Face = [number, number, number]

export interface Mesh {
  vertices: V3[]
  faces: Face[]
}

export interface Pose {
  /** Turn about the vertical axis, in degrees. */
  yaw: number
  /** Then a tilt towards the reader about the horizontal axis, in degrees. */
  pitch: number
}

export interface Placement {
  cx: number
  cy: number
  /** The sphere's radius on screen. */
  r: number
}

export interface Facet {
  points: Pt[]
  /** Lambert lighting, 0 in shadow to 1 square to the light. */
  light: number
  /** Whether the face looks towards the reader. */
  front: boolean
  /** Its middle on screen. */
  centre: Pt
}

const RAD = Math.PI / 180
/** How many times the drawn sphere's icosahedron is split. */
export const LEVELS = 1
/** Where the light comes from: above, left and in front. */
export const LIGHT: V3 = normalise([-0.45, -0.6, 0.66])

function normalise([x, y, z]: V3): V3 {
  const length = Math.hypot(x, y, z) || 1
  return [x / length, y / length, z / length]
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** An icosahedron on the unit sphere, its faces wound clockwise seen from outside in screen axes. */
function icosahedron(): Mesh {
  const t = (1 + Math.sqrt(5)) / 2
  const vertices = (
    [
      [-1, t, 0],
      [1, t, 0],
      [-1, -t, 0],
      [1, -t, 0],
      [0, -1, t],
      [0, 1, t],
      [0, -1, -t],
      [0, 1, -t],
      [t, 0, -1],
      [t, 0, 1],
      [-t, 0, -1],
      [-t, 0, 1],
    ] as V3[]
  ).map(normalise)
  const faces: Face[] = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ]
  return { vertices, faces }
}

/** A geodesic sphere: the icosahedron's faces split in four `levels` times. */
export function geodesic(levels: number): Mesh {
  let { vertices, faces } = icosahedron()
  for (let level = 0; level < levels; level += 1) {
    const middles = new Map<string, number>()
    const middle = (a: number, b: number) => {
      const key = a < b ? `${a}-${b}` : `${b}-${a}`
      const known = middles.get(key)
      if (known !== undefined) return known
      const [p, q] = [vertices[a], vertices[b]]
      vertices = [...vertices, normalise([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2])]
      middles.set(key, vertices.length - 1)
      return vertices.length - 1
    }
    faces = faces.flatMap(([a, b, c]): Face[] => {
      const [ab, bc, ca] = [middle(a, b), middle(b, c), middle(c, a)]
      return [
        [a, ab, ca],
        [b, bc, ab],
        [c, ca, bc],
        [ab, bc, ca],
      ]
    })
  }
  return { vertices, faces }
}

/** How much ink a face takes for its `light`: more the more light it catches, never none. */
export const toneOf = (light: number) => Math.round((0.05 + 0.42 * light ** 1.3) * 1000) / 1000

/** Every edge once, with the faces either side of it. */
export function edgeFaces({ faces }: Mesh): { edge: [number, number]; faces: number[] }[] {
  const byKey = new Map<string, { edge: [number, number]; faces: number[] }>()
  faces.forEach((face, index) =>
    face.forEach((a, k) => {
      const b = face[(k + 1) % 3]
      const key = a < b ? `${a}-${b}` : `${b}-${a}`
      const known = byKey.get(key)
      if (known) known.faces.push(index)
      else byKey.set(key, { edge: [a, b], faces: [index] })
    })
  )
  return [...byKey.values()]
}

/** Path data for the edges hidden behind the mesh: those between two faces that look away. */
export function hiddenEdges(mesh: Mesh, pose: Pose, placement: Placement, edges = edgeFaces(mesh)): string {
  const screen = onScreen(turned(mesh, pose), placement)
  const seen = facets(mesh, pose, placement)
  const r1 = (value: number) => Math.round(value * 10) / 10
  return edges
    .filter(({ faces }) => faces.every((index) => !seen[index].front))
    .map(({ edge: [a, b] }) => `M${r1(screen[a][0])} ${r1(screen[a][1])}L${r1(screen[b][0])} ${r1(screen[b][1])}`)
    .join('')
}

/** The mesh's vertices turned to `pose`, still in the mesh's own units. */
export function turned({ vertices }: Mesh, { yaw, pitch }: Pose): V3[] {
  const [cy, sy] = [Math.cos(yaw * RAD), Math.sin(yaw * RAD)]
  const [cp, sp] = [Math.cos(pitch * RAD), Math.sin(pitch * RAD)]
  return vertices.map(([x, y, z]) => {
    const x1 = x * cy + z * sy
    const z1 = -x * sy + z * cy
    return [x1, y * cp - z1 * sp, y * sp + z1 * cp]
  })
}

/** Vertices placed on screen, seen straight on without perspective. */
export function onScreen(vertices: V3[], { cx, cy, r }: Placement): Pt[] {
  return vertices.map(([x, y]) => [cx + x * r, cy + y * r])
}

/** Each face of the mesh at `pose`, on screen and lit. */
export function facets(mesh: Mesh, pose: Pose, placement: Placement): Facet[] {
  const at = turned(mesh, pose)
  const screen = onScreen(at, placement)
  return mesh.faces.map(([a, b, c]) => {
    const normal = normalise(cross(sub(at[b], at[a]), sub(at[c], at[a])))
    const points = [screen[a], screen[b], screen[c]]
    return {
      points,
      light: Math.max(0, dot(normal, LIGHT)),
      front: normal[2] > 0,
      centre: [(points[0][0] + points[1][0] + points[2][0]) / 3, (points[0][1] + points[1][1] + points[2][1]) / 3],
    }
  })
}
