// Build time only. Reads the heading font and returns the outline of every
// letter in the hero name, so the drawing can plot the real glyphs, plus the
// name's width in em so CSS can size it to fill the sheet exactly.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as fontkit from 'fontkit'
import { heroContent } from '@/content/hero'

const FONT_FILE = 'public/fonts/akzidenz-grotesk-regular.woff2'

/** Letter spacing of the name, in em. CSS reads it from the sheet's style. */
export const NAME_TRACKING = -0.035

/** Glyph outlines use 1000 units per em, y pointing down, origin on the baseline. */
export const GLYPH_UNITS = 1000

export interface NameGlyphs {
  units: number
  /** Outline contours per character, as SVG path data. */
  contours: Record<string, string[]>
  /** Widths in em, tracking included: the whole name and its longest word. */
  fit: { line: number; word: number }
}

function load(): fontkit.Font {
  const font = fontkit.create(readFileSync(resolve(process.cwd(), FONT_FILE)))
  if ('fonts' in font) throw new Error(`${FONT_FILE} is a font collection`)
  return font
}

function widthEm(font: fontkit.Font, text: string): number {
  const run = font.layout(text)
  const advance = run.positions.reduce((sum, position) => sum + position.xAdvance, 0)
  return advance / font.unitsPerEm + [...text].length * NAME_TRACKING
}

/** Rounds path coordinates to one decimal; the outlines are drawn at most ~400px tall. */
function compact(d: string): string {
  return d.replace(/-?\d+\.\d+/g, (n) => String(Math.round(Number(n) * 10) / 10))
}

function build(name: string): NameGlyphs {
  const font = load()
  const unit = GLYPH_UNITS / font.unitsPerEm
  const run = font.layout(name)
  const contours: Record<string, string[]> = {}

  run.glyphs.forEach((glyph) => {
    const char = String.fromCodePoint(...glyph.codePoints)
    if (!char.trim() || contours[char]) return
    contours[char] = compact(glyph.path.scale(unit, -unit).toSVG())
      .split(/(?=M)/)
      .filter((part) => part.length > 1)
  })

  return {
    units: GLYPH_UNITS,
    contours,
    fit: {
      line: widthEm(font, name),
      word: Math.max(...name.split(' ').map((word) => widthEm(font, word))),
    },
  }
}

export const nameGlyphs = build(heroContent.name)
