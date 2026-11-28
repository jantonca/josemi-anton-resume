// Places each letter's outline where the browser laid out the matching
// character, so the plotted name lines up exactly with the real text. The
// outlines come from the font at build time (name-glyphs.ts).

const SVG_NS = 'http://www.w3.org/2000/svg'

export interface Point {
  x: number
  y: number
}

export interface Contour {
  path: SVGPathElement
  /** Length in the outline's own units, used for the dash. */
  length: number
  /** Length on screen, used to give every contour the same pen speed. */
  pixels: number
  /** Point at progress t (0 to 1) along the outline, in sheet coordinates. */
  at(t: number): Point
}

export interface PlacedGlyph {
  contours: Contour[]
  /** Advance box in sheet coordinates. */
  x: number
  width: number
  baseline: number
}

interface GlyphData {
  units: number
  contours: Record<string, string[]>
}

export function placeGlyphs(name: HTMLElement, svg: SVGSVGElement, origin: DOMRect): PlacedGlyph[] {
  const data = JSON.parse(name.dataset.glyphs ?? 'null') as GlyphData | null
  if (!data) return []

  const scale = parseFloat(getComputedStyle(name).fontSize) / data.units
  const group = document.createElementNS(SVG_NS, 'g')
  // Stroke width is in outline units; this keeps it near one screen pixel.
  group.setAttribute('stroke-width', String(1.15 / scale))
  svg.append(group)

  const range = document.createRange()
  const placed: PlacedGlyph[] = []

  name.querySelectorAll('.bp-name__word').forEach((word) => {
    const text = word.querySelector('.bp-name__text')?.firstChild
    const probe = word.querySelector('.bp-probe')
    if (!(text instanceof Text) || !probe) return

    const baseline = probe.getBoundingClientRect().top - origin.top

    for (let index = 0; index < text.length; index += 1) {
      const outlines = data.contours[text.data[index]]
      if (!outlines) continue

      range.setStart(text, index)
      range.setEnd(text, index + 1)
      const box = range.getBoundingClientRect()
      const x = box.left - origin.left

      const glyph = document.createElementNS(SVG_NS, 'g')
      glyph.setAttribute('transform', `translate(${x} ${baseline}) scale(${scale})`)
      group.append(glyph)

      placed.push({
        x,
        width: box.width,
        baseline,
        contours: outlines.map((d) => {
          const path = document.createElementNS(SVG_NS, 'path')
          path.setAttribute('d', d)
          path.setAttribute('class', 'bp-glyph')
          glyph.append(path)

          const length = path.getTotalLength()
          path.style.strokeDasharray = String(length + 2)

          return {
            path,
            length,
            pixels: length * scale,
            at: (t: number) => {
              const point = path.getPointAtLength(length * t)
              return { x: x + point.x * scale, y: baseline + point.y * scale }
            },
          }
        }),
      })
    }
  })

  return placed
}
