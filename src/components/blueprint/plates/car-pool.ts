// The configurator car's paths, kept as a pool: each frame's marks
// (car-render.ts) are written into it in order, so the paths never move in
// the document; a path's class, data and shade are set only when they
// change, spare paths are emptied, and the pool grows if a view needs more.
import type { Mark } from './car-render'

const SVG = 'http://www.w3.org/2000/svg'

export function createCarPool(group: SVGGElement) {
  const paths = [...group.querySelectorAll<SVGPathElement>(':scope > path')]
  const held = paths.map((path) => ({
    cls: path.getAttribute('class') ?? '',
    d: path.getAttribute('d') ?? '',
    shade: path.style.getPropertyValue('--shade'),
  }))

  return {
    write(marks: Mark[]) {
      marks.forEach(({ cls, d, shade }, k) => {
        if (!paths[k]) {
          paths.push(group.appendChild(document.createElementNS(SVG, 'path')))
          held.push({ cls: '', d: '', shade: '' })
        }
        const [path, was] = [paths[k], held[k]]
        if (was.cls !== cls) path.setAttribute('class', (was.cls = cls))
        if (was.d !== d) path.setAttribute('d', (was.d = d))
        // Whole percents: as the car turns, most faces' shades hold from one frame to the next.
        const value = shade === undefined ? '' : shade.toFixed(0)
        if (was.shade !== value) {
          was.shade = value
          if (value) path.style.setProperty('--shade', value)
          else path.style.removeProperty('--shade')
        }
      })
      for (let k = marks.length; k < paths.length; k += 1) {
        if (held[k].d) paths[k].setAttribute('d', (held[k].d = ''))
      }
    },
  }
}
