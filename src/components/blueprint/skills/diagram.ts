// The parts of a Skills film's diagram: each skill is a node, a labelled
// box at a place in the drawing, and the drawing's other marks may be timed
// to render in turn. Places are in the diagram's own units, VIEW wide and
// tall; windows are shares of the film's render, from 0 to 1.

export const VIEW = { width: 1000, height: 560 }

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** When a mark renders, as the share of the film's render it starts and ends at. */
export type Window = [number, number]

export interface NodePlace extends Box {
  /** Where the label sits in its box. */
  align?: 'centre' | 'start'
  /** The box is drawn as a database: a cylinder. */
  shape?: 'box' | 'drum'
  /** For films rendered in turn: when the node renders. */
  at?: Window
}

export interface DiagramNode extends NodePlace {
  name: string
  no: string
}

/**
 * The group's skills placed by `places`, in the group's order. A skill
 * without a place, or a place without a skill, is a mistake in the drawing.
 */
export function placeNodes(group: string, tags: string[], places: Record<string, NodePlace>): DiagramNode[] {
  const missing = tags.filter((tag) => !places[tag])
  if (missing.length) {
    throw new Error(`The ${group} drawing has no place for ${missing.join(', ')}; add it to its PLACES`)
  }
  const unused = Object.keys(places).filter((name) => !tags.includes(name))
  if (unused.length) {
    throw new Error(`The ${group} drawing places ${unused.join(', ')}, which the group no longer lists`)
  }
  return tags.map((name, index) => ({ ...places[name], name, no: String(index + 1).padStart(2, '0') }))
}

/** A window as a data attribute. */
export const atOf = (at?: Window) => (at ? `${at[0]} ${at[1]}` : undefined)

/** The middle of a box. */
export const centreOf = ({ x, y, w, h }: Box): [number, number] => [x + w / 2, y + h / 2]
