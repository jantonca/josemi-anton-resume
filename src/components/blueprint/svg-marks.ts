// Drawing primitives for the sheets' annotations: lines, boxes and labels
// appended to an SVG laid over the sheet, in sheet coordinates, and the type
// names the labels quote.

const SVG_NS = 'http://www.w3.org/2000/svg'

export function svgEl<K extends keyof SVGElementTagNameMap>(
  parent: SVGElement,
  tag: K,
  attrs: Record<string, string | number>
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag)
  Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, String(value)))
  parent.append(el)
  return el
}

export function line2(svg: SVGElement, x1: number, y1: number, x2: number, y2: number, className: string) {
  return svgEl(svg, 'line', { x1, y1, x2, y2, class: className })
}

export function rect(svg: SVGElement, x: number, y: number, width: number, height: number) {
  return svgEl(svg, 'rect', { x, y, width, height, class: 'bp-mark bp-mark--faint' })
}

/** Marks an outline to be drawn along its length (dash offset 1 → 0). */
export function drawn<T extends SVGGeometryElement>(el: T): T {
  el.setAttribute('pathLength', '1')
  el.classList.add('bp-mark--drawn')
  return el
}

const LABEL_CLASS = {
  plain: 'bp-label',
  strong: 'bp-label bp-label--strong',
  small: 'bp-label bp-label--small',
} as const

export function label(
  svg: SVGElement,
  x: number,
  y: number,
  text: string,
  kind: keyof typeof LABEL_CLASS = 'plain',
  anchor: 'start' | 'middle' | 'end' = 'start'
) {
  const el = svgEl(svg, 'text', { x, y, class: LABEL_CLASS[kind], 'text-anchor': anchor })
  el.textContent = text
  return el
}

/** The first family in a computed font stack, as a spec label names it. */
export function family(style: CSSStyleDeclaration): string {
  return style.fontFamily.split(',')[0].replace(/["']/g, '').trim()
}
