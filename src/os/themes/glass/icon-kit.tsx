import { useId, type CSSProperties, type ReactNode } from 'react'
import type { IconComponent } from '@os/core/types'

/**
 * Glass's icon kit (spec 8). The theme's own icons are built with it, and a
 * site draws its own apps' icons with it (src/site/themes/glass/index.ts).
 *
 * - `glassIcon(tile)`: an app icon. The squircle (body 52/64, radius 12), a
 *   two-stop gradient (`b1` top, `b2` bottom), your foreground `art` on the 64
 *   grid (keep it inside 14..50), the specular rim and the darker edge. Paint
 *   the art with the colour hooks below so the Icon & widget styles (Dark,
 *   Clear, Tinted) recolour it: P/S/M fill a shape (primary / secondary /
 *   multicolour), Pk/Sk/Mk stroke one. `hue` is the glyph colour the Dark
 *   style uses. `small` is the 16-grid line glyph shown below 20 px.
 * - `glassObject({ art, small })`: an object icon (folders, documents, the
 *   trash): the real shape on the 64 grid, no tile.
 * - `Glyph`: a 16-grid line glyph (stroke 1.4, round caps and joins, `d`
 *   stroked and optional `f` filled, currentColor).
 * - `appIcon({ from, to, glyph })`: the quick form of glassIcon for a plain
 *   white line glyph on a tile.
 *
 *   import { glassIcon, P, Sk, M, W } from '@os/themes/glass/icon-kit'
 *   const parts = glassIcon({ b1: '#8d97a8', b2: '#4a5262', hue: '#a8b3c6', small: { d: '…' }, art: () => <rect … style={P(W)} /> })
 */

export type GlyphSpec = { d: string; f?: string }

export function Glyph({ g, size = 16, w = 1.4, className }: { g: GlyphSpec; size?: number; w?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
      {g.d && <path d={g.d} />}
      {g.f && <path d={g.f} fill="currentColor" stroke="none" />}
    </svg>
  )
}

/* ------------------------------------------------------------ colour hooks */

/** A colour read through an Icon & widget style variable (--gi-<name>), with the designed colour as fallback. */
export const v = (name: string, c: string) => `var(--gi-${name}, ${c})`
/** Primary / secondary / multicolour fills, as inline styles. */
export const P = (c: string): CSSProperties => ({ fill: v('p', c) })
export const S = (c: string): CSSProperties => ({ fill: v('s', c) })
export const M = (c: string): CSSProperties => ({ fill: v('m', c) })
/** The same as strokes (round caps and joins). */
export const Pk = (c: string, w: number): CSSProperties => ({ fill: 'none', stroke: v('p', c), strokeWidth: w, strokeLinecap: 'round', strokeLinejoin: 'round' })
export const Sk = (c: string, w: number): CSSProperties => ({ fill: 'none', stroke: v('s', c), strokeWidth: w, strokeLinecap: 'round', strokeLinejoin: 'round' })
export const Mk = (c: string, w: number): CSSProperties => ({ fill: 'none', stroke: v('m', c), strokeWidth: w, strokeLinecap: 'round', strokeLinejoin: 'round' })
export const stop = (o: number, c: string) => <stop offset={o} style={{ stopColor: c }} />

export const W = '#fff'
export const W55 = 'rgb(255 255 255 / .55)'

/* ------------------------------------------------------------ tiles */

export interface GlassTile {
  /** Background gradient, top and bottom. */
  b1: string
  b2: string
  /** The glyph colour in the Dark style. */
  hue: string
  /** Foreground on the 64 grid; `id` is unique per rendered icon (for <defs>). */
  art: (id: string) => ReactNode
}

/** Squircle body, background gradient, foreground, specular rim, darker edge (spec 8.1). */
export function tile(t: Pick<GlassTile, 'b1' | 'b2'>, id: string, art: ReactNode) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
          {stop(0, v('b1', t.b1))}
          {stop(1, v('b2', t.b2))}
        </linearGradient>
        <linearGradient id={`${id}r`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".85" />
          <stop offset=".3" stopColor="#fff" stopOpacity=".15" />
          <stop offset=".7" stopColor="#fff" stopOpacity=".08" />
          <stop offset="1" stopColor="#fff" stopOpacity=".5" />
        </linearGradient>
      </defs>
      <rect x="6" y="6" width="52" height="52" rx="12" fill={`url(#${id}b)`} />
      {art}
      <rect className="gi-rim" x="6.5" y="6.5" width="51" height="51" rx="11.5" fill="none" stroke={`url(#${id}r)`} />
      <rect className="gi-edge" x="6.25" y="6.25" width="51.5" height="51.5" rx="11.75" fill="none" stroke="#000" strokeOpacity=".1" strokeWidth=".5" />
    </>
  )
}

/** Glyph below 20 px (menus, lists, sidebars), full icon from 20 px (toasts, Spotlight, Dock, desktop). */
const BIG = 20
export const uid = (raw: string) => `g${raw.replace(/[^\w-]/g, '')}`

/** An app icon in the Glass style. */
export function glassIcon(t: GlassTile & { small: GlyphSpec }): IconComponent {
  return function GlassIcon({ size = 32, className }) {
    const id = uid(useId())
    if (size < BIG) return <Glyph g={t.small} size={size} className={className} />
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" className={`gi${className ? ` ${className}` : ''}`} style={{ '--gi-hue': t.hue } as CSSProperties} aria-hidden>
        {tile(t, id, t.art(id))}
      </svg>
    )
  }
}

/** An object icon (a folder, a page, the trash): its real shape on the 64 grid, no tile. */
export function glassObject({ art, small }: { art: (id: string) => ReactNode; small: GlyphSpec }): IconComponent {
  return function GlassObject({ size = 32, className }) {
    const id = uid(useId())
    if (size < BIG) return <Glyph g={small} size={size} className={className} />
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" className={`gi gi-obj${className ? ` ${className}` : ''}`} aria-hidden>
        {art(id)}
      </svg>
    )
  }
}

const WINDOW: GlyphSpec = { d: 'M3 2.6h10a1.4 1.4 0 0 1 1.4 1.4v8a1.4 1.4 0 0 1-1.4 1.4H3A1.4 1.4 0 0 1 1.6 12V4A1.4 1.4 0 0 1 3 2.6zM1.6 5.6h12.8M3.8 4.1h.01M5.6 4.1h.01' }

/**
 * The quick form: a gradient squircle (`from` top, `to` bottom) with `glyph`
 * on it. `glyph` is 16-grid line-path data (drawn white and bold, also the
 * small glyph) or SVG elements in a 64 × 64 box (use the colour hooks).
 */
export function appIcon({ from, to, glyph, hue = from, small }: { from: string; to: string; glyph: string | ReactNode; hue?: string; small?: GlyphSpec }): IconComponent {
  const art = typeof glyph === 'string' ? <path d={glyph} transform="translate(16 16) scale(2)" style={Pk(W, 1.5)} /> : glyph
  return glassIcon({ b1: from, b2: to, hue, small: small ?? (typeof glyph === 'string' ? { d: glyph } : WINDOW), art: () => art })
}
