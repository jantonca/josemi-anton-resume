import logoSource from '@/icons/josemi_logo_theme_palette_dark.svg?raw'

// The logo file stays the single source of the avatar artwork. Inline copies
// drop the XML prolog and element ids so several copies can share one page.
const inlineLogo = logoSource
  .replace(/<\?xml[^>]*\?>\s*/, '')
  .replace(/\sid="[^"]*"/g, '')

interface AvatarSvgOptions {
  className: string
  /** Normalise every outline to length 1 so it can be drawn with a dash offset. */
  drawable?: boolean
}

export function avatarSvg({ className, drawable = false }: AvatarSvgOptions) {
  const markup = drawable
    ? inlineLogo.replace(/<(path|circle)\b/g, '<$1 pathLength="1"')
    : inlineLogo

  return markup.replace(
    '<svg ',
    `<svg class="${className}" aria-hidden="true" focusable="false" `
  )
}
