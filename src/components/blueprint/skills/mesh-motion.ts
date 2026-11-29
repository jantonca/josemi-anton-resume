// Once the 3D & Visual film is inked, its sphere spins: every frame turns
// the mesh, relights its faces and hides those that look away, as the
// drawing was worked out at build time (RasterMesh.astro). It plays while
// the film is on show, stops where it is when it isn't, and goes back to
// its opening pose once the film is out of sight.
import { gsap } from '@/lib/motion/scroll'
import { LEVELS, edgeFaces, facets, geodesic, hiddenEdges, toneOf, type Placement, type Pose } from './mesh'

export interface MeshMotion {
  play(): void
  pause(): void
  reset(): void
}

/** Seconds a full turn takes. */
const TURN = 16

const r1 = (value: number) => Math.round(value * 10) / 10

export function meshMotion(group: SVGGElement): MeshMotion {
  const [cx, cy, r] = (group.dataset.place ?? '0 0 1').split(' ').map(Number)
  const [yaw, pitch] = (group.dataset.pose ?? '0 0').split(' ').map(Number)
  const place: Placement = { cx, cy, r }
  const mesh = geodesic(LEVELS)
  const edges = edgeFaces(mesh)
  const polygons = [...group.querySelectorAll<SVGPolygonElement>('.dg-facet')]
  const hidden = group.querySelector<SVGPathElement>('.dg-mesh__hidden')
  if (polygons.length !== mesh.faces.length || !hidden) throw new Error('The drawn mesh does not match its geometry')

  const draw = (pose: Pose) => {
    facets(mesh, pose, place).forEach(({ points, light, front }, k) => {
      const polygon = polygons[k]
      polygon.setAttribute('visibility', front ? 'visible' : 'hidden')
      if (!front) return
      polygon.setAttribute('points', points.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' '))
      polygon.style.setProperty('--tone', String(toneOf(light)))
    })
    hidden.setAttribute('d', hiddenEdges(mesh, pose, place, edges))
  }

  const turn = { yaw }
  const spin = gsap.to(turn, {
    yaw: yaw + 360,
    duration: TURN,
    ease: 'none',
    repeat: -1,
    paused: true,
    onUpdate: () => draw({ yaw: turn.yaw, pitch }),
  })

  let state: 'playing' | 'paused' | 'reset' = 'reset'
  return {
    play() {
      if (state === 'playing') return
      state = 'playing'
      spin.play()
    },
    pause() {
      if (state !== 'playing') return
      state = 'paused'
      spin.pause()
    },
    reset() {
      if (state === 'reset') return
      state = 'reset'
      spin.pause(0)
      draw({ yaw, pitch })
    },
  }
}
