import { ephemeral } from '@os/core/settings'
import { createStore } from '@os/core/store'

/**
 * retro's own preferences (Mac OS 9's Appearance control panel: the variation and the highlight
 * colour; the Control Strip's state). Theme-local: stored under their own key and written to <html>
 * as CSS custom properties when the theme module loads, before its stylesheet applies, so the first
 * themed frame already has them. URL-override (QA) sessions never persist them.
 */

/** Variations (docs/research/retro.md 3): one ramp each, darkest first: a0 menu-title line, a1 menu highlight, a2 shade/focus, a3 face, a4 light/highlight. */
export const VARIATIONS = {
  lavender: { name: 'Lavender', ramp: ['#000088', '#333399', '#6666cc', '#9999ff', '#ccccff'] },
  blue: { name: 'Blue', ramp: ['#000055', '#003399', '#3366cc', '#6699ff', '#cce0ff'] },
  graphite: { name: 'Graphite', ramp: ['#111122', '#444455', '#666677', '#9999aa', '#d6d6e0'] },
  gold: { name: 'Gold', ramp: ['#553300', '#885500', '#bb8811', '#eebb44', '#ffeebb'] },
  teal: { name: 'Teal', ramp: ['#002b2b', '#006666', '#339999', '#66cccc', '#ccf2f2'] },
  green: { name: 'Green', ramp: ['#002200', '#006600', '#339933', '#66cc66', '#ccf0cc'] },
  red: { name: 'Red', ramp: ['#440000', '#990000', '#cc3333', '#ff6666', '#ffd6d6'] },
} as const
export type Variation = keyof typeof VARIATIONS
/** The text highlight colour: the variation's light step, or one of these. */
export const HIGHLIGHTS = { variation: '', grey: '#cccccc', yellow: '#ffff99', ...Object.fromEntries(Object.entries(VARIATIONS).map(([k, v]) => [k, v.ramp[4]])) } as Record<string, string>
export type Highlight = 'variation' | 'grey' | 'yellow' | Variation

export interface Prefs {
  variation: Variation
  highlight: Highlight
  /** The Control Strip is out (false: folded to its tab). */
  strip: boolean
}
export const DEFAULT_PREFS: Prefs = { variation: 'lavender', highlight: 'variation', strip: true }

const KEY = 'os.retro.prefs'

function read(): Prefs {
  let v: Partial<Prefs> = {}
  try {
    v = JSON.parse(localStorage.getItem(KEY) || '{}') || {}
  } catch {
    /* private mode or junk */
  }
  return {
    variation: v.variation && v.variation in VARIATIONS ? v.variation : DEFAULT_PREFS.variation,
    highlight: v.highlight && v.highlight in HIGHLIGHTS ? v.highlight : DEFAULT_PREFS.highlight,
    strip: typeof v.strip === 'boolean' ? v.strip : DEFAULT_PREFS.strip,
  }
}

export const prefs = createStore<Prefs>(read())
export const setPrefs = (p: Partial<Prefs>) => prefs.set(s => ({ ...s, ...p }))

/* ------------------------------------------------- variation bitmaps (exact pixels, as SVG) */

type Pal = Record<string, string>
function svgUrl(rows: string[], pal: Pal): string {
  const w = rows[0].length
  const by: Record<string, string> = {}
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      const ch = row[x]
      if (ch === '.') {
        x++
        continue
      }
      const s = x
      while (x < row.length && row[x] === ch) x++
      by[ch] = (by[ch] ?? '') + `M${s} ${y}h${x - s}v1H${s}z`
    }
  })
  const paths = Object.entries(by).map(([ch, d]) => `<path fill='${pal[ch]}' d='${d}'/>`).join('')
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${rows.length}' shape-rendering='crispEdges'>${paths}</svg>`
  return `url("data:image/svg+xml,${svg.replace(/</g, '%3C').replace(/>/g, '%3E').replace(/#/g, '%23')}")`
}

/** The slider thumb (HIG fig. 2-17): a pentagon pointing down, three grip ridges. 0..4 = the ramp. */
const THUMB = [
  '.kkkkkkkkkkkkk.',
  'k4' + '3'.repeat(11) + '2k',
  'k3' + '2'.repeat(11) + '1k',
  'k3224242422221k',
  'k3223030302221k',
  'k3223030302221k',
  'k3223030302221k',
  'k3223030302221k',
  'k3223030302221k',
  'k3222020202221k',
  'k3222020202221k',
  '.k12222222221k.',
  '..k122222221k..',
  '...k1222221k...',
  '....k12221k....',
  '.....k121k.....',
  '......k1k......',
  '.......k.......',
]

/** The barber pole (HIG fig. 2-45): 20 x 12, stripes in the variation and in grey, one pixel further right per row. */
function poleRows(): string[] {
  const acc = ['0', '1', '2', '3', '3', '4', '3', '2', '2', '1', '0', '0']
  const grey = ['a', 'b', 'c', 'd', 'd', 'w', 'd', 'e', 'e', 'f', 'b', 'a']
  return acc.map((a, y) => Array.from({ length: 20 }, (_, x) => (((x - y + 25) % 20) < 10 ? a : grey[y])).join(''))
}

function apply(p: Prefs) {
  const root = document.documentElement
  const r = VARIATIONS[p.variation].ramp
  r.forEach((c, i) => root.style.setProperty(`--rx-a${i}`, c))
  root.style.setProperty('--rx-hl', p.highlight === 'variation' ? r[4] : HIGHLIGHTS[p.highlight])
  const pal: Pal = { k: '#000', '0': r[0], '1': r[1], '2': r[2], '3': r[3], '4': r[4] }
  root.style.setProperty('--rx-thumb', svgUrl(THUMB, pal))
  root.style.setProperty('--rx-thumb-down', svgUrl(THUMB, { ...pal, '2': r[1], '3': r[2], '4': r[3] }))
  root.style.setProperty('--rx-pole', svgUrl(poleRows(), { ...pal, a: '#555', b: '#777', c: '#aaa', d: '#ddd', e: '#bbb', f: '#999', w: '#fff' }))
}
apply(prefs.get())

prefs.subscribe(() => {
  const p = prefs.get()
  apply(p)
  if (!ephemeral)
    try {
      localStorage.setItem(KEY, JSON.stringify(p))
    } catch {
      /* quota or private mode: kept in memory */
    }
})
