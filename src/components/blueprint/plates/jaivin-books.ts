// Linda Jaivin's books as her site holds them: one content entry each, every
// one rendered at /books/<slug>/ by the same book layout. Taken from the
// site's content collection; the fields kept are the ones that change what
// a book's page looks like.

export interface Book {
  slug: string
  year: number
  /** Characters in the title, which sets how long its heading runs. */
  title: number
  /** The pill buttons under the details: buy (always), then audiobook, Goodreads and footnotes when linked. */
  buttons: number
  /** Quotes in the praise grid, laid two to a row. */
  praise: number
}

/** On the shelf in the order she published them. */
export const BOOKS: Book[] = [
  { slug: 'new-ghosts-old-dreams-chinese-rebel-voices', year: 1992, title: 43, buttons: 2, praise: 3 },
  { slug: 'eat-me', year: 1995, title: 6, buttons: 2, praise: 11 },
  { slug: 'rock-n-roll-babes-from-outer-space', year: 1996, title: 36, buttons: 2, praise: 6 },
  { slug: 'confessions-of-an-s-m-virgin', year: 1997, title: 28, buttons: 2, praise: 6 },
  { slug: 'miles-walker-youre-dead', year: 1999, title: 25, buttons: 2, praise: 4 },
  { slug: 'dead-sexy', year: 2000, title: 9, buttons: 2, praise: 3 },
  { slug: 'the-monkey-and-the-dragon', year: 2001, title: 25, buttons: 2, praise: 3 },
  { slug: 'the-infernal-optimist', year: 2006, title: 21, buttons: 2, praise: 2 },
  { slug: 'a-most-immoral-woman', year: 2009, title: 20, buttons: 2, praise: 3 },
  { slug: 'found-in-translation-in-praise-of-a-plural-world', year: 2013, title: 49, buttons: 2, praise: 3 },
  { slug: 'beijing', year: 2014, title: 7, buttons: 2, praise: 2 },
  { slug: 'the-empress-lover', year: 2014, title: 17, buttons: 2, praise: 3 },
  { slug: 'the-shortest-history-of-china', year: 2021, title: 29, buttons: 3, praise: 6 },
  { slug: 'bombard-the-headquarters', year: 2025, title: 54, buttons: 2, praise: 6 },
  { slug: 'the-shortest-history-of-madrid', year: 2026, title: 30, buttons: 1, praise: 2 },
]

/** The book the drawing lies open at: the fullest page, buy, audiobook and Goodreads, and six quotes. */
export const OPEN_AT = BOOKS.findIndex((book) => book.slug === 'the-shortest-history-of-china')

/** The book `steps` after `index`, round the shelf. */
export const bookAfter = (index: number, steps = 1) => (((index + steps) % BOOKS.length) + BOOKS.length) % BOOKS.length

export const routeOf = (book: Book) => `/books/${book.slug}/`

/** The template every book's page comes from, and which of them this is. */
export const shelfCount = (index: number) =>
  `[slug].astro · ${String(index + 1).padStart(2, '0')} / ${BOOKS.length}`

/** The main navigation, in order; a book's page marks Books as the current page. */
export const NAV = ['Bio', 'Books', 'Other Writing', 'Media', 'Events', 'Contact']
export const NAV_CURRENT = NAV.indexOf('Books')
