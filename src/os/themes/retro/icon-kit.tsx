import type { IconComponent } from '@os/core/types'

/**
 * retro's icon kit. The theme's own icons are built with it (from icons.txt),
 * and a site draws its own apps' icons with it (src/site/themes/retro/index.ts).
 *
 * `retroIcon({ x32, x16 })`: original 1-bit pixel art, in icons.txt's
 * notation: one row of characters per pixel row ('#' ink, '+' paper inside
 * the silhouette, '.' transparent, and the patterns ':' gray50, ';' gray25,
 * '=' gray75, which expand to ink/paper by screen position). `x32` is the
 * 32 × 32 drawing; `x16` the hand-drawn 16 × 16 one for menus and lists
 * (without it the 32 is used, which smears: draw both). Each drawing becomes
 * two SVG paths the first time it renders: the silhouette, filled with
 * --icon-paper, and the ink, filled with --icon-ink (selected icons swap
 * them). Sizes snap to whole multiples of the grid (16 for menus and lists,
 * 32 elsewhere, 64 = 32 at 2x), so pixels never smear.
 *
 * Manner: a 1-px ink outline, paper inside, a 2-px drop shadow right and
 * down on objects that stand up (pages, boxes), patterns for grey surfaces.
 *
 *   import { retroIcon } from '@os/themes/retro/icon-kit'
 *   export default { icons: { parts: retroIcon({ x32: `……32 rows……`, x16: `……16 rows……` }) } }
 */

const sources: string[] = []
let table: Map<string, string[]> | null = null
const cache = new Map<string, readonly [string, string]>()

/** Add drawings in icons.txt format ('= <name> <size>' then the rows; ';' comments before the first drawing). */
export function registerBitmaps(src: string) {
  sources.push(src)
  table = null
}

function rowsOf(key: string): string[] | undefined {
  if (!table) {
    table = new Map()
    for (const src of sources) {
      let cur: string[] | null = null
      for (const raw of src.split('\n')) {
        const line = raw.trimEnd()
        if (line.startsWith('= ')) {
          const [, name, size] = line.split(' ')
          cur = []
          table.set(size === '16' && name !== 'sys' ? `${name}/16` : name, cur)
        } else if (cur && line) cur.push(line) // ';' starts comments only before the first drawing
      }
    }
  }
  return table.get(key)
}

/* Pattern pixels follow the screen phase of docs/research/retro.md 2.2: gray50 AA 55, gray25 88 22. */
const light = (x: number, y: number) => (y % 2 ? x % 4 === 2 : x % 4 === 0)
const inkAt = (ch: string, x: number, y: number) =>
  ch === '#' || (ch === ':' && (x + y) % 2 === 0) || (ch === ';' && light(x, y)) || (ch === '=' && !light(x, y))

/** Horizontal runs, merged downwards while the same run continues; "M x y h w v h H x" per rectangle. */
function path(rows: string[], on: (ch: string, x: number, y: number) => boolean): string {
  let d = ''
  let open = new Map<string, number>()
  for (let y = 0; y <= rows.length; y++) {
    const row = rows[y] ?? ''
    const next = new Map<string, number>()
    for (let x = 0; x < row.length; x++) {
      if (!on(row[x], x, y)) continue
      const s = x
      while (x < row.length && on(row[x], x, y)) x++
      const k = `${s} ${x}`
      next.set(k, open.get(k) ?? y)
      x--
    }
    for (const [k, y0] of open) {
      if (next.get(k) === y0) continue
      const [s, e] = k.split(' ')
      d += `M${s} ${y0}h${+e - +s}v${y - y0}H${s}`
    }
    open = next
  }
  return d
}

function art(key: string): readonly [string, string] {
  let a = cache.get(key)
  if (!a) {
    const rows = rowsOf(key) ?? rowsOf(key.replace('/16', '')) ?? rowsOf('app') ?? []
    a = [path(rows, ch => ch !== '.'), path(rows, inkAt)] as const
    cache.set(key, a)
  }
  return a
}

/** One registered bitmap as SVG. `grid` is the drawing (16 or 32), `px` the rendered size. */
export function Bitmap({ name, grid, px, className }: { name: string; grid: 16 | 32; px: number; className?: string }) {
  const [paper, ink] = art(grid === 16 && name !== 'sys' ? `${name}/16` : name)
  return (
    <svg className={className ? `ri ${className}` : 'ri'} width={px} height={px} viewBox={`0 0 ${grid} ${grid}`} aria-hidden="true" focusable="false">
      <path className="retro-p" d={paper} />
      <path className="retro-k" d={ink} />
    </svg>
  )
}

/** An icon from a registered drawing name (its 32 and 16 drawings). */
export function bitmapIcon(name: string): IconComponent {
  const C = ({ size = 32, className }: { size?: number; className?: string }) => {
    const grid = size < 24 ? 16 : 32
    // Integer multiples only: 16 -> 16, 20 -> 16, 24..63 -> 32, 64 -> 64 (phones zoom the chrome 2x instead).
    const px = size < 16 ? size : grid * Math.max(1, Math.floor(size / grid))
    return <Bitmap name={name} grid={grid} px={px} className={className} />
  }
  C.displayName = `RetroIcon(${name})`
  return C
}

let siteSeq = 0
/** An icon from 1-bit drawings a site supplies (rows joined by newlines; surrounding blank lines are ignored). */
export function retroIcon({ x32, x16 }: { x32: string; x16?: string }): IconComponent {
  const name = `site-${++siteSeq}`
  const rows = (s: string) => s.split('\n').map(r => r.trim()).filter(Boolean).join('\n')
  registerBitmaps(`= ${name} 32\n${rows(x32)}\n${x16 ? `\n= ${name} 16\n${rows(x16)}\n` : ''}`)
  return bitmapIcon(name)
}
