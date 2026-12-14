// The blueprint of a Selected Work sheet: a copy of its finished face on grid
// paper, the drawing in pencil and the copy as wireframe bars. It lies
// exactly under the finished face, so a render only has to uncover one or
// the other. Made after the drawing is posed, so it shows the starting pose.

/** Builds the blueprint of `face`, ready to lie under it. */
export function draftOf(face: HTMLElement): HTMLElement {
  const draft = face.cloneNode(true) as HTMLElement
  draft.classList.add('set-face--draft', 'bp-paper')
  draft.removeAttribute('aria-labelledby')
  draft.setAttribute('aria-hidden', 'true')
  draft.inert = true
  draft.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'))
  draft.querySelectorAll('[data-set-ink]').forEach((el) => el.removeAttribute('data-set-ink'))
  draft.removeAttribute('data-set-ink')

  // The pencil layer holds its own copy of the drawing rather than a live
  // <use> of the inked one, so the inked drawing's motion costs it nothing.
  draft.querySelectorAll<HTMLElement>('.plate').forEach((plate) => {
    const art = plate.querySelector('.split-ink > g')
    const pencil = plate.querySelector('.plate__pencil')
    if (!art || !pencil) return
    pencil.replaceChildren(art)
    plate.querySelector('.split-ink')?.remove()
    plate.removeAttribute('role')
    plate.removeAttribute('aria-label')
    plate.removeAttribute('data-plate')
  })

  draft.querySelectorAll('a').forEach((link) => {
    const span = document.createElement('span')
    span.className = link.className
    span.append(...link.childNodes)
    link.replaceWith(span)
  })

  draft.querySelectorAll('[data-wire]').forEach((block) => {
    const bars = document.createElement('span')
    bars.className = 'split-bars'
    bars.append(...block.childNodes)
    block.append(bars)
  })
  return draft
}
