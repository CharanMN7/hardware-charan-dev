import type { IconComponent } from '@os/core/types'

/**
 * retro's icon kit. The theme's own icons are built with it (from icons.txt),
 * and a site draws its own apps' icons with it (src/site/themes/retro/index.ts).
 *
 * `retroIcon({ x32, x16 })`: original colour pixel art in the Mac OS 9 manner,
 * one row of characters per pixel row, one character per pixel from PALETTE
 * below (the Mac 8-bit system palette): '.' transparent, '~' a soft shadow,
 * 'k' black, 'w' white, digits the grey ramp ('1' #EEE … '0' #555, '=' #444,
 * 'K' #222), letters colours ('l' lavender #9999FF, 'L' #CCCCFF, 'm' #6666CC,
 * 'M' #333399 for folders; 'c'/'b'/'B' blues, 'g'/'G' greens, 'j'/'J' gold,
 * 'R'/'r' reds …). `x32` is the 32 × 32 drawing; `x16` the hand-drawn 16 × 16
 * one for menus, lists and the Control Strip (without it the 32 is used, which
 * smears: draw both).
 *
 * Manner (.claude/skills/os-desktop/reference/icons.md): a 1 px black outline, light from the
 * top left (a lighter inner edge top/left, a darker one bottom/right), a soft
 * '~' shadow one pixel right and down on objects that stand up, few colours.
 *
 * Each drawing becomes one SVG path per colour the first time it renders, plus
 * a silhouette path on top (class retro-o) that the theme fills to darken a
 * selected icon or pattern an open one. Sizes snap to whole multiples of the
 * grid (16 for menus and lists, 32 elsewhere, 64 = 32 at 2x), so pixels never
 * smear.
 *
 *   import { retroIcon } from '@os/themes/retro/icon-kit'
 *   export default { icons: { parts: retroIcon({ x32: `……32 rows……`, x16: `……16 rows……` }) } }
 */

/** One character per colour (the Mac 8-bit system palette). '#' and '+' are kept for old 1-bit drawings. */
export const PALETTE: Readonly<Record<string, string>> = {
  '~': 'rgb(0 0 0 / .3)',
  k: '#000', K: '#222', '=': '#444', '0': '#555', '9': '#666', '8': '#777', '7': '#888',
  '6': '#999', '5': '#aaa', '4': '#bbb', '3': '#ccc', '2': '#ddd', '1': '#eee', w: '#fff',
  L: '#ccf', l: '#99f', m: '#66c', M: '#339', N: '#006',
  q: '#cff', b: '#9cf', c: '#39f', B: '#06c', D: '#039',
  t: '#6cc', T: '#399', u: '#066',
  h: '#cfc', g: '#6c6', G: '#393', H: '#060',
  y: '#ffc', Y: '#ff6', j: '#fc3', J: '#c90', o: '#fc9', O: '#f93', e: '#c60',
  x: '#c96', X: '#963', z: '#630',
  p: '#fcc', r: '#f66', R: '#c00', s: '#900',
  v: '#c9f', V: '#96c', i: '#639',
  '#': '#000', '+': '#fff',
}

const sources: string[] = []
let table: Map<string, string[]> | null = null
type Art = { layers: [fill: string, d: string][]; mask: string }
const cache = new Map<string, Art>()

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
          table.set(size === '16' ? `${name}/16` : name, cur)
        } else if (cur && line) cur.push(line) // ';' starts comments only before the first drawing
      }
    }
  }
  return table.get(key)
}

/** Horizontal runs, merged downwards while the same run continues; "M x y h w v h H x" per rectangle. */
function path(rows: string[], on: (ch: string) => boolean): string {
  let d = ''
  let open = new Map<string, number>()
  for (let y = 0; y <= rows.length; y++) {
    const row = rows[y] ?? ''
    const next = new Map<string, number>()
    for (let x = 0; x < row.length; x++) {
      if (!on(row[x])) continue
      const s = x
      while (x < row.length && on(row[x])) x++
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

function art(key: string): Art {
  let a = cache.get(key)
  if (!a) {
    const rows = rowsOf(key) ?? rowsOf(key.replace('/16', '')) ?? rowsOf('app') ?? []
    const used = [...new Set(rows.join(''))].filter(ch => ch !== '.' && PALETTE[ch])
    // the shadow first, so colours always paint over it
    used.sort((p, q) => (p === '~' ? -1 : q === '~' ? 1 : 0))
    a = { layers: used.map(ch => [PALETTE[ch], path(rows, x => x === ch)] as [string, string]), mask: path(rows, x => x !== '.' && x !== '~') }
    cache.set(key, a)
  }
  return a
}

/** One registered drawing as SVG. `grid` is the drawing (16 or 32), `px` the rendered size. */
export function Bitmap({ name, grid, px, className }: { name: string; grid: 16 | 32; px: number; className?: string }) {
  const { layers, mask } = art(grid === 16 ? `${name}/16` : name)
  return (
    <svg className={className ? `ri ${className}` : 'ri'} width={px} height={px} viewBox={`0 0 ${grid} ${grid}`} aria-hidden="true" focusable="false">
      {layers.map(([fill, d]) => (
        <path key={fill} fill={fill} d={d} />
      ))}
      <path className="retro-o" d={mask} />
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
/** An icon from colour drawings a site supplies (rows joined by newlines; surrounding blank lines are ignored). */
export function retroIcon({ x32, x16 }: { x32: string; x16?: string }): IconComponent {
  const name = `site-${++siteSeq}`
  const rows = (s: string) => s.split('\n').map(r => r.trim()).filter(Boolean).join('\n')
  registerBitmaps(`= ${name} 32\n${rows(x32)}\n${x16 ? `\n= ${name} 16\n${rows(x16)}\n` : ''}`)
  return bitmapIcon(name)
}
