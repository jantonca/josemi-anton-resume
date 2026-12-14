// The sheets pin at the same viewport width as the header switches to its strip.
export const PINNED_QUERY = '(min-width: 1024px)'

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

/** Poster layout: the name on one line. Matches the 768px breakpoint in blueprint-sheet.css. */
export const POSTER_QUERY = '(min-width: 768px)'

/**
 * The header lays its sheets out as a strip of cells; below it they fold into
 * the register. Matches the 1024px breakpoint in site-header.css, site-rail.css
 * and site-register.css.
 */
export const NAV_STRIP_QUERY = PINNED_QUERY
