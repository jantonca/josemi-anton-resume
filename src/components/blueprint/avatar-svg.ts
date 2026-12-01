import logoSource from '@/icons/josemi_logo_theme_palette_dark.svg?raw'

// The logo file stays the single source of the avatar artwork. Its own
// colours are for showing it as a plain image; inline copies drop them, and
// the XML prolog, and take their paint from avatar.css so they follow the
// theme. Every outline is normalised to length 1 so it can be drawn with a
// dash offset.
const inlineLogo = logoSource
  .replace(/<\?xml[^>]*\?>\s*/, '')
  .replace(/<style>[\s\S]*?<\/style>/, '')
  .replace(/<(path|circle)\b/g, '<$1 pathLength="1"')

let copies = 0

/** An inline copy of the avatar. Its gradients get ids of their own, so several copies can share a page. */
export function avatarSvg(className: string) {
  copies += 1
  return inlineLogo
    .replace(/(id="|url\(#)av-/g, `$1av${copies}-`)
    .replace('<svg ', `<svg class="av ${className}" aria-hidden="true" focusable="false" `)
}
