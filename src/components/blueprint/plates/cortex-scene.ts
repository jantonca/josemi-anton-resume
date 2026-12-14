// The Cortex TMS plate's scene: where the agent, its tiers and the git log
// sit, how far a doc has fallen behind the code at each commit, the rule that
// calls it stale, how worn its ink looks, and what the agent's terminal shows.
// Shared by the build (CortexPlate.astro) and the motion (cortex-motion.ts).
// Pure.
//
// The rule is Cortex TMS's own (git-staleness.ts, defaults from validator.ts):
// a doc is stale once the last commit to the code it watches is more than
// THRESHOLD_DAYS newer than the doc's last commit, with at least MIN_COMMITS
// meaningful commits to that code since. The worked example is the README's:
// PATTERNS.md, 45 days behind src/ with 12 meaningful commits.
import { r1, type Pt } from './plate-marks.ts'

export const THRESHOLD_DAYS = 30
export const MIN_COMMITS = 3

/** The agent's terminal. */
export const TERMINAL = { x: 18, y: 160, width: 162, height: 104, rows: 5, firstRow: 191, rowStep: 13, textX: 27 }

/** The tiers, stacked to the right of the agent. */
export const TIERS = { left: 214, width: 400 }

export const DOC = { width: 44, height: 56, fold: 11 }

export interface DocMarks {
  outline: Pt[]
  fold: Pt[]
  lines: Pt[][]
}

/** A document with its top right corner folded and four lines of text, as lines a pen can trace. */
export function docMarks(x: number, y: number): DocMarks {
  const { width, height, fold } = DOC
  return {
    outline: [
      [x, y],
      [x + width - fold, y],
      [x + width, y + fold],
      [x + width, y + height],
      [x, y + height],
      [x, y],
    ],
    fold: [
      [x + width - fold, y],
      [x + width - fold, y + fold],
      [x + width, y + fold],
    ],
    lines: [20, 28, 36, 44].map((dy, k): Pt[] => [
      [x + 8, y + dy],
      [x + width - (k % 2 ? 16 : 9), y + dy],
    ]),
  }
}

/** HOT is read at the start of every session; WARM when a task needs it. */
export const HOT = {
  y: 36,
  height: 114,
  docY: 70,
  docs: [
    { name: 'NEXT-TASKS', x: 238 },
    { name: 'CLAUDE', x: 378 },
    { name: 'PROMPTS', x: 518 },
  ],
}
export const WARM = {
  y: 166,
  height: 116,
  docY: 198,
  docs: ['ARCHITECTURE', 'PATTERNS', 'DOMAIN-LOGIC', 'DECISIONS'].map((name, k) => ({ name, x: 240 + k * 98 })),
}
export const COLD = { y: 298, height: 72 }

/** The doc that falls behind: PATTERNS.md, which watches src/. */
export const STALE_DOC = 'PATTERNS'
export const staleDoc = () => WARM.docs.find((doc) => doc.name === STALE_DOC) ?? WARM.docs[0]

/** How the agent reaches each tier: always, on demand, and never. */
export const READS: Record<'hot' | 'warm' | 'cold', Pt[]> = {
  hot: [
    [180, 186],
    [196, 186],
    [196, 98],
    [220, 98],
  ],
  warm: [
    [180, 226],
    [220, 226],
  ],
  cold: [
    [180, 250],
    [196, 250],
    [196, 336],
    [202, 336],
  ],
}

/**
 * The git log: PATTERNS.md's last commit, then the code commits to src/ that
 * land after it, each at its age in days, and the slot past the newest where
 * the doc's next commit lands.
 */
export const LOG = { y: 420, left: TIERS.left, right: TIERS.left + TIERS.width, doc: 236, newest: 570, head: 592 }
export const COMMIT_DAYS = [2, 5, 9, 12, 16, 19, 23, 27, 33, 37, 41, 45]
export const STALE_DAYS = COMMIT_DAYS[COMMIT_DAYS.length - 1]
/** The commit after which the agent checks mid-way, while the doc is still current. */
export const MIDWAY_COMMIT = 5

/** Where on the log a commit `days` after the doc's last one lies. */
export const logX = (days: number) => r1(LOG.doc + (days / STALE_DAYS) * (LOG.newest - LOG.doc))
/** How many days after the doc's last commit a point on the log lies. */
export const daysAt = (x: number) => ((x - LOG.doc) / (LOG.newest - LOG.doc)) * STALE_DAYS
export const commitXs = () => COMMIT_DAYS.map(logX)
/** How far the log scrolls once the doc's new commit lands, to bring it back to the start. */
export const SCROLL = LOG.head - LOG.doc

export interface Verdict {
  days: boolean
  commits: boolean
  stale: boolean
}

/** Cortex TMS's rule, for a doc `days` behind its code with `commits` meaningful commits since. */
export function verdict(days: number, commits: number): Verdict {
  const overDays = days > THRESHOLD_DAYS
  const enough = commits >= MIN_COMMITS
  return { days: overDays, commits: enough, stale: overDays && enough }
}

/**
 * How worn a doc's ink looks, 0 to 1, as it falls behind: fresh at first,
 * as the pencil layer draws it once it is as old as the worked example.
 */
export const wearAt = (days: number) => Math.min(1, Math.max(0, days / STALE_DAYS))

/** The pencil layer's dash and how much fainter its lines are than ink (plates.css). */
export const PENCIL_DASH = 3
export const PENCIL_FADE = 0.54

/** The dash and opacity of a line worn `wear` of the way from ink to pencil. */
export function wornStroke(wear: number): { dasharray: string; opacity: number } {
  const w = Math.min(1, Math.max(0, wear))
  const dash = PENCIL_DASH + 21 * (1 - w) ** 2
  const gap = PENCIL_DASH * Math.min(1, w * 1.5)
  return { dasharray: `${r1(dash)} ${r1(gap)}`, opacity: r1((1 - PENCIL_FADE * w) * 100) / 100 }
}

// ---------- The terminal ----------

export const PROMPT = '$ '
export const VALIDATE = 'cortex-tms validate'
// validate's own lines (validator.ts), shown in text rather than emoji.
export const CURRENT = `✓︎ ${STALE_DOC}.md is current`
export const OUTDATED = `⚠︎ ${STALE_DOC}.md may be outdated`

export type LineKind = 'command' | 'pass' | 'warn'

export const kindOf = (line: string): LineKind =>
  line.startsWith(PROMPT) ? 'command' : line === OUTDATED ? 'warn' : 'pass'

/** A validate run: the command, then its verdict on the doc. */
export const run = (stale: boolean) => [PROMPT + VALIDATE, stale ? OUTDATED : CURRENT]

/** What the terminal holds at rest: a check while the doc was current, then the one that found it stale. */
export const SCROLLBACK = [...run(false), ...run(true)]

/** The rows on screen: the newest of `history`, then the prompt with what has been typed so far. */
export function screen(history: string[], typed: string, rows = TERMINAL.rows): string[] {
  return [...history, PROMPT + typed].slice(-rows)
}
