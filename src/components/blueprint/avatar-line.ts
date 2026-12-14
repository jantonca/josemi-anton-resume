/** On-screen width, in pixels, of the avatar's outline at any size. */
const LINE_PX = 1.1

/**
 * Keeps the avatar's outline about LINE_PX wide while `host`, which holds
 * `svg`, is shown `width` pixels across. Sets --av-stroke (avatar.css) on `host`.
 */
export function fitAvatarLine(host: HTMLElement | SVGSVGElement, svg: SVGSVGElement, width: number) {
  if (width > 0) host.style.setProperty('--av-stroke', ((svg.viewBox.baseVal.width / width) * LINE_PX).toFixed(3))
}
