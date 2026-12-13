/** The set's sheets after the cover, in page order: each section's id and its name in the index. */
export const SHEETS = [
  { id: 'about', name: 'About' },
  { id: 'experience', name: 'Experience' },
  { id: 'selected-work', name: 'Selected Work' },
  { id: 'skills', name: 'Skills' },
  { id: 'education', name: 'Education' },
  { id: 'contact', name: 'Contact' },
] as const

/** A sheet's number in the index, the cover being 00: "01" for the first after it. */
export const indexNumber = (k: number) => String(k + 1).padStart(2, '0')
