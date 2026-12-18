import { useId, type ReactNode } from 'react'
import type { IconComponent } from '@os/core/types'

/**
 * new os's icon kit. The theme's own icons are built with it, and a site draws
 * its own apps' icons with it (src/site/themes/newos/index.ts).
 *
 * - `Glyph`: a line glyph in the lucide manner: 24 grid, stroke 2, round caps
 *   and joins, currentColor. Every icon is just its glyph at 20 px and below
 *   (menus, lists), the way shadcn uses lucide at size-4.
 * - `newosIcon({ glyph, light, dark, ink })`: an app tile (60/64, radius 13.5)
 *   with the glyph scaled 4/3 in its middle. A paper tile (white in light,
 *   zinc in dark, from --nos-p1/--nos-p2/--nos-pr) tints the glyph `light`
 *   in the light scheme and `dark` in the dark one; an ink tile (`ink: true`,
 *   zinc-800 in both schemes) draws it in `light`. Use Tailwind 600/400-ish
 *   pairs for paper tiles, a 400 for ink tiles.
 * - `newosObject({ art, small })`: a flat object icon (folder, page, bin) on
 *   the 64 grid: soft 1.5 px drop shadow (`shadow(d)`), hairline edges (HAIR),
 *   zinc fills; `small` is its glyph.
 *
 *   import { newosIcon } from '@os/themes/newos/icon-kit'
 *   export default { icons: { parts: newosIcon({ glyph: 'M4 3.5h16…', light: '#52525b', dark: '#a1a1aa' }) } }
 */

export function Glyph({ d, size = 16, w = 2, className }: { d: string; size?: number; w?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  )
}

/** Hairline edge colour for object icons. */
export const HAIR = 'rgb(9 9 11 / .12)'
export const stop = (o: number, c: string) => <stop offset={o} style={{ stopColor: c }} />
/** A vertical gradient in <defs>, for fills: url(#id). */
export const grad = (id: string, a: string, b: string, c?: string) => (
  <defs>
    <linearGradient id={id} x2="0" y2="1">
      {stop(0, a)}
      {c && stop(0.55, c)}
      {stop(1, b)}
    </linearGradient>
  </defs>
)
/** The object icons' drop shadow: the outline `d`, 1.5 px down, at 10 %. */
export const shadow = (d: string) => <path d={d} fill="#000" opacity=".1" transform="translate(0 1.5)" />

export interface NewosTile {
  /** 24-grid glyph path data. */
  glyph: string
  /** Glyph colour (light scheme on paper tiles; always on ink tiles). */
  light: string
  /** Glyph colour in the dark scheme (paper tiles); defaults to `light`. */
  dark?: string
  /** A zinc-800 tile in both schemes. */
  ink?: boolean
}

function tileArt({ glyph, light, dark, ink }: NewosTile, id: string) {
  return (
    <>
      {grad(id, ink ? '#3f3f46' : 'var(--nos-p1)', ink ? '#18181b' : 'var(--nos-p2)')}
      <rect x="2" y="3.2" width="60" height="60" rx="13.5" fill="#000" opacity=".12" />
      <rect x="2" y="2" width="60" height="60" rx="13.5" fill={`url(#${id})`} />
      <rect x="2.5" y="2.5" width="59" height="59" rx="13" fill="none" style={{ stroke: ink ? 'rgb(255 255 255 / .1)' : 'var(--nos-pr)' }} />
      <path
        d={glyph}
        transform="translate(16 15) scale(1.3333)"
        fill="none"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ stroke: ink ? light : 'var(--g)', ['--a' as string]: light, ['--b' as string]: dark ?? light }}
        className="nos-glyph"
      />
    </>
  )
}

const nid = (raw: string) => `n${raw.replace(/[^\w-]/g, '')}`

/** An app tile. `bare` keeps the plain glyph at every size (search, power, user). */
export function newosIcon(t: NewosTile & { bare?: boolean }): IconComponent {
  return function NosIcon({ size = 32, className }) {
    const id = nid(useId())
    if (size <= 20 || t.bare) return <Glyph d={t.glyph} size={size} className={className} />
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
        {tileArt(t, id)}
      </svg>
    )
  }
}

/** A flat object icon on the 64 grid; `small` is its 24-grid glyph. `className` is added to the svg (e.g. nos-obj). */
export function newosObject({ art, small, objClass }: { art: (id: string) => ReactNode; small: string; objClass?: string }): IconComponent {
  return function NosObject({ size = 32, className }) {
    const id = nid(useId())
    if (size <= 20) return <Glyph d={small} size={size} className={className} />
    const cls = [objClass, className].filter(Boolean).join(' ') || undefined
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" className={cls} aria-hidden>
        {art(id)}
      </svg>
    )
  }
}

/** The Apps (launcher) tile's paper, for theme-owned tiles that aren't a glyph. */
export function paperTile(id: string, body: ReactNode) {
  return (
    <>
      {grad(id, 'var(--nos-p1)', 'var(--nos-p2)')}
      <rect x="2" y="3.2" width="60" height="60" rx="13.5" fill="#000" opacity=".12" />
      <rect x="2" y="2" width="60" height="60" rx="13.5" fill={`url(#${id})`} />
      <rect x="2.5" y="2.5" width="59" height="59" rx="13" fill="none" style={{ stroke: 'var(--nos-pr)' }} />
      {body}
    </>
  )
}
