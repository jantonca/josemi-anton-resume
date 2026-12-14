// The live local time beside the location plan, and how far it is ahead of or
// behind the visitor. The hero has two copies of the clock (finished and
// drawing), which must show the same text so their widths stay matched.

/** The zone's UTC offset in minutes at `date`, read from Intl. */
function zoneOffset(timeZone: string, date: Date): number {
  const name = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
    .formatToParts(date)
    .find((part) => part.type === 'timeZoneName')?.value
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(name ?? '')
  if (!match) return 0
  const minutes = Number(match[2]) * 60 + Number(match[3])
  return match[1] === '-' ? -minutes : minutes
}

function difference(minutes: number): string {
  if (minutes === 0) return 'same time as you'
  const abs = Math.abs(minutes)
  const span = [Math.floor(abs / 60) && `${Math.floor(abs / 60)} h`, abs % 60 && `${abs % 60} min`]
    .filter(Boolean)
    .join(' ')
  return `${span} ${minutes > 0 ? 'ahead of' : 'behind'} you`
}

function describe(timeZone: string, now: Date): string {
  const time = new Intl.DateTimeFormat('en-AU', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(now)
  // getTimezoneOffset() is minutes behind UTC, so its sign is the opposite.
  const offset = difference(zoneOffset(timeZone, now) + now.getTimezoneOffset())
  // On a narrow caption the line may only break between the two halves.
  return [time, offset].map((part) => part.replace(/\s/g, ' ')).join(' · ')
}

export function startClocks() {
  const clocks = [...document.querySelectorAll<HTMLElement>('[data-bp-clock]')]
  if (!clocks.length) return

  const tick = () => {
    const now = new Date()
    clocks.forEach((clock) => {
      const text = clock.firstElementChild
      if (text) text.textContent = describe(clock.dataset.bpClock ?? 'UTC', now)
      clock.hidden = false
    })
    // Next update just after the minute turns.
    window.setTimeout(tick, 60_000 - (now.getTime() % 60_000) + 50)
  }
  tick()
}
