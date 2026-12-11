// When each stage of the 3D & Visual film's render runs (raster-render.ts),
// as shares of the film's render from 0 to 1: one frame told from the code
// down to the pixels, and out to a headset.
//
// React Three Fiber first: <Canvas> makes the renderer, the scene and its
// default camera, then the reconciler makes a THREE object for each element
// as React completes it, children before their parents, so the geometry is
// made before the mesh it is attached to; the commit adds them to the scene.
// Three.js renders the scene through the camera: it walks the graph and
// issues one draw call. On the GPU the vertex shader turns the points from
// the model's own frame into the view's, triangles are assembled and those
// facing away culled, and the rest are rasterised into shaded pixels, a row
// at a time. The frame is presented; then XR draws the same scene again,
// once for each eye.
import type { Window } from './diagram'

export const STAGES = {
  canvas: [0.12, 0.17],
  light: [0.17, 0.21],
  geometry: [0.21, 0.25],
  mesh: [0.25, 0.29],
  commit: [0.29, 0.32],
  render: [0.32, 0.39],
  /** The points come in, in buffer order, in the model's frame… */
  vertices: [0.39, 0.44],
  /** …and the model-view transform turns them into the view's. */
  transform: [0.43, 0.48],
  assemble: [0.48, 0.555],
  cull: [0.555, 0.58],
  raster: [0.58, 0.8],
  present: [0.8, 0.85],
  /** The eyes' frusta, then each eye's view rasterised in turn. */
  eyes: [0.85, 0.89],
  left: [0.88, 0.93],
  right: [0.91, 0.96],
} as const satisfies Record<string, Window>

export type Stage = keyof typeof STAGES

/** When each skill's box renders: each as its layer of the stack takes part. */
export const NODE_AT: Record<string, Window> = {
  'React Three Fiber': [0.12, 0.2],
  'Three.js': [0.29, 0.37],
  WebGL: [0.39, 0.46],
  XR: [0.86, 0.93],
}

/** The scene as React Three Fiber's JSX: each line, and the stage that runs it. */
export const CODE: { text: string; stage: Stage }[] = [
  { text: '<Canvas>', stage: 'canvas' },
  { text: '  <directionalLight />', stage: 'light' },
  { text: '  <mesh>', stage: 'mesh' },
  { text: '    <icosahedronGeometry args={[1, 1]} />', stage: 'geometry' },
  { text: '  </mesh>', stage: 'mesh' },
  { text: '</Canvas>', stage: 'canvas' },
]

/** What the reconciler or the renderer is doing in each of the code's stages, for the run's tag. */
export const CALLS: Partial<Record<Stage, string>> = {
  canvas: 'createRoot · gl · scene · camera',
  light: 'createInstance · DirectionalLight',
  geometry: 'createInstance · IcosahedronGeometry(1, 1)',
  mesh: 'createInstance · Mesh · attach geometry',
  commit: 'commit · scene.add(light, mesh)',
  render: 'renderer.render(scene, camera)',
}

/** The stage running at `share`, or null between them and outside them. */
export function stageAt(share: number): Stage | null {
  const running = (Object.keys(STAGES) as Stage[]).filter((stage) => {
    const [from, to] = STAGES[stage]
    return share >= from && share < to
  })
  // Where two overlap, the later has started.
  return running.at(-1) ?? null
}
