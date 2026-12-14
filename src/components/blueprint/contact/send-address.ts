// The email address, held in parts and never written whole in the page,
// so harvesters reading the markup find only its wireframe. A visitor's
// click joins it, renders it from wireframe to ink and opens their mail
// app; a Copy button follows, for visitors whose mail lives in a browser.
import { contactContent } from '@/content/contact'
import { wipe } from '../sheet-motion'
import { split } from '../split'

const COPIED_FOR = 2000

export interface AddressControls {
  /** Shows the address, if not yet shown, and opens a new message to it. */
  launch(): void
}

export function setUpAddress(row: HTMLElement): AddressControls {
  const holder = row.querySelector<HTMLElement>('[data-send-address]')
  const copy = row.querySelector<HTMLButtonElement>('[data-send-copy]')
  const { user, domain } = contactContent.email
  const address = `${user}@${domain}`
  let shown = false
  let resetCopy: number | undefined

  const show = () => {
    if (shown || !holder) return
    shown = true
    const link = document.createElement('a')
    link.className = 'send__address-link'
    link.href = `mailto:${address}`
    link.textContent = address
    const text = document.createElement('span')
    text.append(link)
    holder.replaceChildren(text)
    // Rendered as the sheets render their copy, where the page moves at all.
    if (document.documentElement.classList.contains('bp-motion')) wipe(split(text)).play()
    if (copy) copy.hidden = false
  }

  copy?.addEventListener('click', async () => {
    window.clearTimeout(resetCopy)
    try {
      await navigator.clipboard.writeText(address)
      copy.textContent = 'Copied'
    } catch {
      // No clipboard: leave the address selected to copy by hand.
      const link = holder?.querySelector('a')
      if (link) window.getSelection()?.selectAllChildren(link)
      copy.textContent = 'Selected'
    }
    resetCopy = window.setTimeout(() => (copy.textContent = 'Copy'), COPIED_FOR)
  })

  return {
    launch() {
      show()
      window.location.href = `mailto:${address}`
    },
  }
}
