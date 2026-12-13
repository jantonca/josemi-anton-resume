// The NX stills round the turntable plate. Drawn in full they are a quarter of
// the page's HTML, so the page carries only the still at the gate, which the
// viewer shows even without script, and the browser draws the other seventeen
// from the same model once the hero is on screen. The build and the browser
// both draw them here, so the two cannot differ.
import { UTE } from './car-bodies.ts'
import { buildCar } from './car-model.ts'
import { BARE, drawThumbnail, type Thumbnail } from './car-render.ts'
import { stillCamera, stillPlace } from './spin-scene.ts'

/** A thumbnail's paths in the order the plate stacks them, bottom first. */
export const THUMBNAIL_PARTS = ['under', 'coat', 'glass', 'lines', 'tyres', 'rims'] as const satisfies readonly (keyof Thumbnail)[]

/** Draws the NX as still `k` of the ring shows it. */
export function stillDrawer(): (k: number) => Thumbnail {
  const nx = buildCar()
  // Framed for both cars, so the HiLux drawn live fits the same viewer.
  const still = stillCamera([nx, buildCar(UTE)])
  return (k) => drawThumbnail(nx, still(stillPlace(k).turn), BARE)
}

const SVG_NS = 'http://www.w3.org/2000/svg'

/** Draws every still the page left empty in `plate`. */
export function drawStills(plate: ParentNode) {
  const empty = [...plate.querySelectorAll<SVGGElement>('[data-still]')].filter((g) => !g.firstElementChild)
  if (!empty.length) return
  const draw = stillDrawer()
  for (const g of empty) {
    const marks = draw(Number(g.dataset.still))
    g.append(
      ...THUMBNAIL_PARTS.map((part) => {
        const path = document.createElementNS(SVG_NS, 'path')
        path.setAttribute('class', `pl-thumb__${part}`)
        path.setAttribute('d', marks[part])
        return path
      }),
    )
  }
}
