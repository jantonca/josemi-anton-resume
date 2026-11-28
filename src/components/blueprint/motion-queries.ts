// Shared by the inline boot script (set before first paint) and the motion
// module, so both decide the same way whether the hero pins to the scroll.
export const PINNED_QUERY =
  '(min-width: 1024px) and (hover: hover) and (pointer: fine)'

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

/** Poster layout: the name on one line. Matches the 768px breakpoint in blueprint-sheet.css. */
export const POSTER_QUERY = '(min-width: 768px)'
