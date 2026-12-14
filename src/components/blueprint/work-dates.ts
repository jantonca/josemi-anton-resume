// Months for the Experience sheet: the jobs' YYYY-MM dates read, printed,
// measured and placed along the route's time axis.

/** Months since year 0, so two dates subtract to the months between them. */
export type Month = number

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function parseMonth(value: string): Month {
  const match = /^(\d{4})-(\d{2})$/.exec(value)
  const month = match ? Number(match[2]) : 0
  if (!match || month < 1 || month > 12) throw new Error(`Expected a YYYY-MM month, got "${value}"`)
  return Number(match[1]) * 12 + month - 1
}

export function monthOf(date: Date): Month {
  return date.getFullYear() * 12 + date.getMonth()
}

export function yearOf(month: Month): number {
  return Math.floor(month / 12)
}

/** "Nov 2012" */
export function formatMonth(month: Month): string {
  return `${MONTH_NAMES[month % 12]} ${yearOf(month)}`
}

/** "2012-11", for a <time datetime>. */
export function isoMonth(month: Month): string {
  return `${yearOf(month)}-${String((month % 12) + 1).padStart(2, '0')}`
}

/**
 * How long a job ran, counting its first and last months, as a CV puts it:
 * "1 yr 9 mos", "3 yrs", "8 mos".
 */
export function tenure(start: Month, end: Month): string {
  const months = Math.max(1, end - start + 1)
  const years = Math.floor(months / 12)
  const rest = months % 12
  const part = (count: number, unit: string) => `${count} ${unit}${count === 1 ? '' : 's'}`
  return [years ? part(years, 'yr') : '', rest ? part(rest, 'mo') : ''].filter(Boolean).join(' ')
}

/** Where `month` falls between `from` and `to`, as a share of that span. */
export function along(month: Month, from: Month, to: Month): number {
  return to === from ? 0 : (month - from) / (to - from)
}
