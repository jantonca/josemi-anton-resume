// Once Frontend's page has hydrated (page-render.ts), its graph answers the
// pointer: over a skill, the edges that join it to others and the skills at
// their other ends stay lit while the rest of the drawing steps back. The
// edges name the skills they join by number (data-joins, BuildGraph.astro).
// Pointer only, and decorative: the graph reads the same without it.

export interface GraphTrace {
  /** Whether the graph answers the pointer. Off, any trace is taken off. */
  live(on: boolean): void
}

export function graphTrace(diagram: HTMLElement, labels: HTMLElement[], art: SVGGElement): GraphTrace {
  const boxes = [...art.querySelectorAll<SVGGElement>(':scope > .dg-node')]
  const joins = [...art.querySelectorAll<SVGElement>('[data-joins]')].map((el) => ({
    el,
    nos: (el.dataset.joins ?? '').split(' '),
  }))
  let on = false

  const untrace = () => {
    diagram.classList.remove('is-tracing')
    diagram.querySelectorAll('.is-traced').forEach((el) => el.classList.remove('is-traced'))
  }

  const trace = (no: string) => {
    const lit = new Set([no])
    joins.forEach(({ el, nos }) => {
      const joined = nos.includes(no)
      el.classList.toggle('is-traced', joined)
      if (joined) nos.forEach((other) => lit.add(other))
    })
    labels.forEach((label, k) => {
      const traced = lit.has(label.dataset.no ?? '')
      label.classList.toggle('is-traced', traced)
      boxes[k]?.classList.toggle('is-traced', traced)
    })
    diagram.classList.add('is-tracing')
  }

  labels.forEach((label) => {
    label.addEventListener('pointerenter', () => on && trace(label.dataset.no ?? ''))
    label.addEventListener('pointerleave', untrace)
  })

  return {
    live(next) {
      if (next === on) return
      on = next
      diagram.classList.toggle('is-live', on)
      if (!on) untrace()
    },
  }
}
