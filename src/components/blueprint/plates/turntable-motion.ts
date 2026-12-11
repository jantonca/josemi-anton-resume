// The configurators plate in motion: the session spin-session.ts scripts,
// played on a clock. Each tick works out where everything is from the time
// alone and writes only what has changed: through most of a round that is
// the cursor and one or two other parts. The live view is the one drawing
// made as it plays, and only while it shows and its bearing moves.
import { gsap } from '@/lib/motion/scroll'
import { UTE } from './car-bodies'
import { buildCar } from './car-model'
import { BARE, drawThumbnail } from './car-render'
import { all, light, one, type Choreographer } from './plate-motion'
import { DISC, STILLS, SWATCH, cameraAt, dialPoint, stillCamera, stillId } from './spin-scene'
import { ROUND, ghostPlace, sessionAt, type Session } from './spin-session'

const f2 = (n: number) => (Math.round(n * 100) / 100).toString()
const pad = (n: number, width: number) => String(n).padStart(width, '0')
/** How far the click ring spreads beyond the swatch's own. */
const PING = 12
const LIVE = ['under', 'coat', 'glass', 'lines', 'tyres', 'rims'] as const

export const turntable: Choreographer = (art) => {
  const cars = { nx: buildCar(), hilux: buildCar(UTE) }
  const still = stillCamera([cars.nx, cars.hilux])
  const [cx, cy] = DISC.centre
  const parts = {
    platter: one(art, '[data-platter]'),
    stills: all(art, '[data-still]'),
    slots: all(art, '[data-slot]'),
    plans: { nx: one(art, '[data-plan="nx"]'), hilux: one(art, '[data-plan="hilux"]') },
    orbit: one(art, '[data-orbit]'),
    // Shown while the camera stays at the gate.
    gated: all(art, '[data-gate], [data-leader], [data-camera-label]'),
    camera: one(art, '[data-camera]'),
    flash: one(art, '[data-flash]'),
    brand: one(art, '[data-title="brand"]'),
    name: one(art, '[data-title="name"]'),
    method: one(art, '[data-title="method"]'),
    counter: one(art, '[data-counter]'),
    viewer: one(art, '[data-viewer-still]'),
    live: one(art, '[data-viewer-live]'),
    dial: one(art, '[data-dial]'),
    swatches: all(art, '[data-swatch]'),
    ghost: one(art, '[data-ghost]'),
    ping: one(art, '[data-ping]'),
    cursor: one(art, '[data-cursor]'),
    press: one(art, '[data-cursor-press]'),
  }
  const livePaths = LIVE.map((name) => one(parts.live, `[data-live="${name}"]`))

  // Each value as last written, so a tick writes only what has changed.
  const held = new WeakMap<Element, Map<string, string>>()
  const written = (el: Element, key: string, value: string, read: () => string) => {
    let values = held.get(el)
    if (!values) held.set(el, (values = new Map()))
    const was = values.has(key) ? values.get(key) : read()
    values.set(key, value)
    return was !== value
  }
  const attr = (el: Element, name: string, value: string) => {
    if (written(el, name, value, () => el.getAttribute(name) ?? '')) el.setAttribute(name, value)
  }
  const tone = (el: SVGElement, value: number) => {
    const text = f2(value)
    if (written(el, '--tone', text, () => el.style.getPropertyValue('--tone').trim())) el.style.setProperty('--tone', text)
  }
  const lit = (el: Element, on: boolean) => {
    if (written(el, 'lit', String(on), () => String(el.classList.contains('is-lit')))) light(el, on)
  }
  const text = (el: Element, value: string) => {
    if (written(el, '#text', value, () => el.textContent ?? '')) el.textContent = value
  }
  /** The bearing the live view was last drawn from; none yet. */
  let liveAzimuth = Infinity

  const render = (s: Session) => {
    attr(parts.platter, 'transform', `rotate(${f2(s.turn)} ${cx} ${cy})`)
    parts.stills.forEach((el, k) => {
      tone(el, s.stills[k].tone)
      attr(el, 'opacity', f2(s.stills[k].shown))
      lit(parts.slots[k], s.stills[k].lit)
    })
    ;(['nx', 'hilux'] as const).forEach((id) => {
      attr(parts.plans[id], 'opacity', f2(s.plans[id].shown))
      tone(parts.plans[id], s.plans[id].tone)
    })

    attr(parts.orbit, 'opacity', f2(1 - s.locked))
    parts.gated.forEach((el) => attr(el, 'opacity', f2(s.locked)))
    const camera = cameraAt(s.orbit)
    attr(parts.camera, 'transform', `translate(${camera.at[0]} ${camera.at[1]}) rotate(${f2(camera.heading)})`)
    attr(parts.flash, 'opacity', f2(s.flash))

    text(parts.brand, s.titles.brand)
    text(parts.name, s.titles.name)
    text(parts.method, s.titles.method)
    const bearing = Math.round(((s.azimuth % 360) + 360) % 360) % 360
    text(parts.counter, s.locked >= 0.5 ? `still ${pad(s.gate + 1, 2)} / ${STILLS}` : `${pad(bearing, 3)}°`)
    attr(parts.viewer, 'href', `#${stillId(s.gate)}`)
    attr(parts.viewer, 'opacity', f2(s.viewer))
    attr(parts.live, 'opacity', f2(s.live.shown))
    tone(parts.live, s.live.tone)
    if (s.live.shown > 0 && Math.abs(s.azimuth - liveAzimuth) > 0.05) {
      liveAzimuth = s.azimuth
      const marks = drawThumbnail(cars.hilux, still(s.azimuth), BARE)
      LIVE.forEach((name, k) => attr(livePaths[k], 'd', marks[name]))
    }
    const [dx, dy] = dialPoint(s.azimuth)
    attr(parts.dial, 'cx', f2(dx))
    attr(parts.dial, 'cy', f2(dy))
    parts.swatches.forEach((el, k) => attr(el, 'opacity', k === s.swatch ? '1' : '0'))

    if (s.ghost === null) attr(parts.ghost, 'opacity', '0')
    else {
      const { at, scale } = ghostPlace(s.ghost)
      attr(parts.ghost, 'opacity', '1')
      attr(parts.ghost, 'transform', `translate(${f2(at[0])} ${f2(at[1])}) scale(${f2(scale)})`)
    }
    if (s.ping === null) attr(parts.ping, 'opacity', '0')
    else {
      attr(parts.ping, 'cx', f2(s.ping.at[0]))
      attr(parts.ping, 'cy', f2(s.ping.at[1]))
      attr(parts.ping, 'r', f2(SWATCH.r + 4 + PING * s.ping.share))
      attr(parts.ping, 'opacity', f2(1 - s.ping.share))
    }
    attr(parts.cursor, 'opacity', f2(s.cursor.shown))
    attr(parts.cursor, 'transform', `translate(${f2(s.cursor.at[0])} ${f2(s.cursor.at[1])})`)
    attr(parts.press, 'opacity', s.cursor.pressed ? '1' : '0')
  }

  return {
    pose() {
      render(sessionAt(0))
    },
    timeline() {
      const clock = { t: 0 }
      const tl = gsap.timeline({ paused: true })
      tl.to(clock, { t: ROUND, duration: ROUND, ease: 'none', repeat: -1, onUpdate: () => render(sessionAt(clock.t)) }, 0)
      return tl
    },
  }
}
