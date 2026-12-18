import { useId, type CSSProperties, type ReactNode } from 'react'
import type { IconComponent, IconName } from '@os/core/types'

/**
 * Glass icons, all original drawings (spec 8):
 *
 * - Line glyphs on a 16 grid with an SF Symbols-like weight (1.4 px at 16 px,
 *   round caps and joins), in currentColor. Used below 20 px: menus, lists,
 *   sidebars, toolbars, Control Center.
 * - App icons: the squircle tile (body 52/64 = 81 %, radius 23 % of the body),
 *   a two-stop gradient background, flat foreground layers, a specular rim and
 *   the darker 27-style edge. Every colour is read through a CSS variable with
 *   the designed colour as fallback, so the Icon & widget styles (Dark, Clear,
 *   Tinted) recolour them in theme.css with no second set of artwork:
 *     --gi-b1/--gi-b2  background stops     --gi-p  primary foreground
 *     --gi-s           secondary details    --gi-m  multicolour parts
 *     --gi-q           a primary shape that carries multicolour parts (mono styles quieten it)
 *     --gi-f1..f3      folder colours       --gi-hue (inline) the Dark-style glyph colour
 * - Object icons (folders, documents, trash, disk) keep their real shapes, in
 *   the same layered style.
 *
 * `appIcon()` builds a new tile in the same style for apps this set doesn't
 * cover (another site can add its own icons with it).
 */

/* ------------------------------------------------------------ line glyphs (16 grid) */

const CIRCLE = 'M14.2 8A6.2 6.2 0 1 1 1.8 8a6.2 6.2 0 0 1 12.4 0z'
const PAGE = 'M4.2 1.8h5L12.4 5v8a1.2 1.2 0 0 1-1.2 1.2H4.2A1.2 1.2 0 0 1 3 13V3a1.2 1.2 0 0 1 1.2-1.2zM9 1.8v3.4h3.4'
const FOLDER = 'M1.8 4.6a1.4 1.4 0 0 1 1.4-1.4h3l1.4 1.6h5.2a1.4 1.4 0 0 1 1.4 1.4v5.6a1.4 1.4 0 0 1-1.4 1.4H3.2a1.4 1.4 0 0 1-1.4-1.4z'

/** Stroke paths (`d`) and optional filled paths (`f`). */
export const G = {
  search: { d: 'M11.6 7A4.6 4.6 0 1 1 2.4 7a4.6 4.6 0 0 1 9.2 0zM10.4 10.4 14 14' },
  cog: { d: 'M10.6 8a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0zM8 1.6v1.8M8 12.6v1.8M1.6 8h1.8M12.6 8h1.8M3.5 3.5l1.3 1.3M11.2 11.2l1.3 1.3M3.5 12.5l1.3-1.3M11.2 4.8l1.3-1.3M12.6 8a4.6 4.6 0 1 1-9.2 0 4.6 4.6 0 0 1 9.2 0z' },
  display: { d: 'M3.2 2.6h9.6a1.6 1.6 0 0 1 1.6 1.6v5.6a1.6 1.6 0 0 1-1.6 1.6H3.2a1.6 1.6 0 0 1-1.6-1.6V4.2a1.6 1.6 0 0 1 1.6-1.6zM5.8 14h4.4M8 11.4V14' },
  folder: { d: `${FOLDER}M1.8 6.4h12.4` },
  folderOpen: { d: 'M2.6 12.6 4 7.7a1.2 1.2 0 0 1 1.2-.9h9.1l-1.5 5a1.2 1.2 0 0 1-1.2.9H3a1.2 1.2 0 0 1-1.2-1.2V4.4A1.2 1.2 0 0 1 3 3.2h2.8l1.4 1.6h4.6A1.2 1.2 0 0 1 13 6v.8' },
  page: { d: PAGE },
  text: { d: `${PAGE}M5.6 8.2h4.8M5.6 10.8h3.4` },
  image: { d: 'M3.2 2.8h9.6a1.4 1.4 0 0 1 1.4 1.4v7.6a1.4 1.4 0 0 1-1.4 1.4H3.2a1.4 1.4 0 0 1-1.4-1.4V4.2a1.4 1.4 0 0 1 1.4-1.4zM2.2 11.4 5.6 8l2.8 2.8 1.8-1.8 3.6 3.4M10.7 6.1h.01' },
  photos: { d: 'M3 5h7.2a1.2 1.2 0 0 1 1.2 1.2v6a1.2 1.2 0 0 1-1.2 1.2H3a1.2 1.2 0 0 1-1.2-1.2v-6A1.2 1.2 0 0 1 3 5zM4.6 5V3.8a1.2 1.2 0 0 1 1.2-1.2H13a1.2 1.2 0 0 1 1.2 1.2v5.6a1.2 1.2 0 0 1-1.2 1.2h-1.6M2 11.9l2.6-2.6 2.2 2.2 1.4-1.4 2.9 2.9' },
  trash: { d: 'M2.4 4.2h11.2M6 4.2V2.8a.8.8 0 0 1 .8-.8h2.4a.8.8 0 0 1 .8.8v1.4M3.8 4.2l.7 8.9a1.2 1.2 0 0 0 1.2 1.1h4.6a1.2 1.2 0 0 0 1.2-1.1l.7-8.9M6.6 7v4.4M9.4 7v4.4' },
  notes: { d: 'M3.6 2h8.8a1.2 1.2 0 0 1 1.2 1.2v9.6a1.2 1.2 0 0 1-1.2 1.2H3.6a1.2 1.2 0 0 1-1.2-1.2V3.2A1.2 1.2 0 0 1 3.6 2zM2.4 5.2h11.2M5 8.2h6M5 10.8h3.8' },
  calc: { d: 'M4 1.8h8a1.2 1.2 0 0 1 1.2 1.2v10a1.2 1.2 0 0 1-1.2 1.2H4A1.2 1.2 0 0 1 2.8 13V3A1.2 1.2 0 0 1 4 1.8zM5.2 4.4h5.6v2.2H5.2zM5.4 9.3h.01M8 9.3h.01M10.6 9.3h.01M5.4 11.8h.01M8 11.8h.01M10.6 11.8h.01' },
  term: { d: 'M3 2.6h10a1.4 1.4 0 0 1 1.4 1.4v8a1.4 1.4 0 0 1-1.4 1.4H3A1.4 1.4 0 0 1 1.6 12V4A1.4 1.4 0 0 1 3 2.6zM4.6 6.2 6.8 8l-2.2 1.8M8.4 10.2h3' },
  palette: { d: 'M8 14.2A6.2 6.2 0 1 1 14.2 8c0 1.5-1.1 2.4-2.4 2.4h-1.4a1.2 1.2 0 0 0-.9 2c.5.6.1 1.8-1.5 1.8zM4.9 8.5h.01M5.9 5.3h.01M9.1 4.6h.01M11.3 6.8h.01' },
  globe: { d: `${CIRCLE}M1.8 8h12.4M8 1.8c-1.7 1.7-2.5 3.8-2.5 6.2s.8 4.5 2.5 6.2c1.7-1.7 2.5-3.8 2.5-6.2S9.7 3.5 8 1.8z` },
  clock: { d: `${CIRCLE}M8 4.4V8l2.4 1.5` },
  info: { d: `${CIRCLE}M8 7.3v3.9M8 4.9h.01` },
  files: { d: 'M7.4 12.8H3.2a1.4 1.4 0 0 1-1.4-1.4V4.6a1.4 1.4 0 0 1 1.4-1.4h3l1.4 1.6h5.2a1.4 1.4 0 0 1 1.4 1.4v1.2M11.3 12.6a2.1 2.1 0 1 0 0-4.2 2.1 2.1 0 0 0 0 4.2zM12.8 12.1l1.6 1.6' },
  eye: { d: 'M1.6 8s2.4-4.4 6.4-4.4 6.4 4.4 6.4 4.4-2.4 4.4-6.4 4.4S1.6 8 1.6 8zM10 8a2 2 0 1 1-4 0 2 2 0 0 1 4 0z' },
  power: { d: 'M8 1.8v5.4M4.6 4a5.4 5.4 0 1 0 6.8 0' },
  help: { d: `${CIRCLE}M6.2 6.3a1.9 1.9 0 0 1 3.7.6c0 1.3-1.9 1.6-1.9 2.8M8 11.5h.01` },
  user: { d: `${CIRCLE}M8 8.6a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6zM4.1 12.5a4.6 4.6 0 0 1 7.8 0` },
  drive: { d: 'M3.6 3.4h8.8l2 5v3.6a1.2 1.2 0 0 1-1.2 1.2H2.8A1.2 1.2 0 0 1 1.6 12V8.4zM1.6 8.6h12.8M4.4 10.8h.01M6.4 10.8h.01' },
  window: { d: 'M3 2.6h10a1.4 1.4 0 0 1 1.4 1.4v8a1.4 1.4 0 0 1-1.4 1.4H3A1.4 1.4 0 0 1 1.6 12V4A1.4 1.4 0 0 1 3 2.6zM1.6 5.6h12.8M3.8 4.1h.01M5.6 4.1h.01' },
  /* shell */
  cc: {
    d: 'M4.2 2.8h7.6a2.2 2.2 0 0 1 0 4.4H4.2a2.2 2.2 0 0 1 0-4.4zM4.2 8.8h7.6a2.2 2.2 0 0 1 0 4.4H4.2a2.2 2.2 0 0 1 0-4.4z',
    f: 'M13.1 5a1.3 1.3 0 1 1-2.6 0 1.3 1.3 0 0 1 2.6 0zM5.5 11a1.3 1.3 0 1 1-2.6 0 1.3 1.3 0 0 1 2.6 0z',
  },
  sun: { d: 'M8 1.4v1.5M8 13.1v1.5M1.4 8h1.5M13.1 8h1.5M3.3 3.3l1.1 1.1M11.6 11.6l1.1 1.1M3.3 12.7l1.1-1.1M11.6 4.4l1.1-1.1', f: 'M10.8 8a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0z' },
  moon: { d: '', f: 'M13.6 9.9A6 6 0 0 1 6.1 2.4a6 6 0 1 0 7.5 7.5z' },
  drop: { d: 'M8 1.8S3.6 6.6 3.6 9.6a4.4 4.4 0 0 0 8.8 0C12.4 6.6 8 1.8 8 1.8zM5.9 9.9a2.2 2.2 0 0 0 1.7 2' },
  bolt: { d: 'M9 1.6 3.8 9h3.8L7 14.4 12.2 7H8.4z' },
  expand: { d: 'M2.4 6V3.6a1.2 1.2 0 0 1 1.2-1.2H6M10 2.4h2.4a1.2 1.2 0 0 1 1.2 1.2V6M13.6 10v2.4a1.2 1.2 0 0 1-1.2 1.2H10M6 13.6H3.6a1.2 1.2 0 0 1-1.2-1.2V10' },
  bell: { d: 'M4 6.6a4 4 0 0 1 8 0c0 4 1.8 5 1.8 5H2.2S4 10.6 4 6.6zM6.7 13.6a1.5 1.5 0 0 0 2.6 0' },
  back: { d: 'M10 3 5 8l5 5' },
  more: { d: 'M3.4 8h.01M8 8h.01M12.6 8h.01' },
  grid: { d: 'M3.4 2.4h2.4a1 1 0 0 1 1 1v2.4a1 1 0 0 1-1 1H3.4a1 1 0 0 1-1-1V3.4a1 1 0 0 1 1-1zM10.2 2.4h2.4a1 1 0 0 1 1 1v2.4a1 1 0 0 1-1 1h-2.4a1 1 0 0 1-1-1V3.4a1 1 0 0 1 1-1zM3.4 9.2h2.4a1 1 0 0 1 1 1v2.4a1 1 0 0 1-1 1H3.4a1 1 0 0 1-1-1v-2.4a1 1 0 0 1 1-1zM10.2 9.2h2.4a1 1 0 0 1 1 1v2.4a1 1 0 0 1-1 1h-2.4a1 1 0 0 1-1-1v-2.4a1 1 0 0 1 1-1z' },
  x: { d: 'M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6' },
  timer: { d: 'M13.4 8.8a5.4 5.4 0 1 1-10.8 0 5.4 5.4 0 0 1 10.8 0zM8 6.2v2.8M6.4 1.6h3.2' },
  speaker: { d: 'M10.6 5.6a3.4 3.4 0 0 1 0 4.8M12.5 3.8a6 6 0 0 1 0 8.4', f: 'M2 6h2.4L8 3v10L4.4 10H2a.6.6 0 0 1-.6-.6V6.6A.6.6 0 0 1 2 6z' },
  history: { d: 'M2.4 8a5.6 5.6 0 1 0 1.7-4M2.4 2.6v3h3M8 5.4v2.8l2 1.2' },
  spark: { d: 'M8 1.6l1.3 4.1 4.1 1.3-4.1 1.3L8 12.4 6.7 8.3 2.6 7l4.1-1.3z' },
  note: { d: 'M10.4 2.2 13.8 5.6 6.6 12.8l-4 1 1-4zM9 3.6l3.4 3.4' },
  arrow: { d: 'M2.8 8h10.4M9 3.8 13.2 8 9 12.2' },
  /* hardware.charan.dev's own apps */
  bookmark: { d: 'M4.6 1.8h6.8a1.2 1.2 0 0 1 1.2 1.2v11.2L8 11.4l-4.6 2.8V3a1.2 1.2 0 0 1 1.2-1.2z' },
  drawers: { d: 'M3 1.8h10a1.2 1.2 0 0 1 1.2 1.2v10a1.2 1.2 0 0 1-1.2 1.2H3A1.2 1.2 0 0 1 1.8 13V3A1.2 1.2 0 0 1 3 1.8zM1.8 6.1h12.4M1.8 10.1h12.4M6.6 4h2.8M6.6 8.1h2.8M6.6 12.1h2.8' },
  cap: { d: 'M8 2.6 1.4 6 8 9.4 14.6 6zM4.2 7.5v3.3c0 .9 1.7 2.2 3.8 2.2s3.8-1.3 3.8-2.2V7.5M14.6 6v4' },
  checklist: { d: 'M3 3.2l1.25 1 1.25-1 1.25 1L8 3.2l1.25 1 1.25-1 1.25 1 1.25-1v9.9a1.1 1.1 0 0 1-1.1 1.1H4.1A1.1 1.1 0 0 1 3 13.1zM5 7.3l.8.8 1.4-1.7M9.2 7.4h1.8M5 11l.8.8 1.4-1.7M9.2 11.1h1.8' },
  link: { d: 'M6.8 9.2a2.8 2.8 0 0 0 4 0l2.2-2.2a2.8 2.8 0 0 0-4-4l-.9.9M9.2 6.8a2.8 2.8 0 0 0-4 0L3 9a2.8 2.8 0 0 0 4 4l.9-.9' },
}
export type GlyphSpec = { d: string; f?: string }

export function Glyph({ g, size = 16, w = 1.4, className }: { g: GlyphSpec; size?: number; w?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
      {g.d && <path d={g.d} />}
      {g.f && <path d={g.f} fill="currentColor" stroke="none" />}
    </svg>
  )
}

/** Our own mark (the os ring and dot), for the leading menu-bar item. */
export const Mark = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden>
    <circle cx="8" cy="8" r="5.3" fill="none" stroke="currentColor" strokeWidth="1.9" />
    <circle cx="8" cy="8" r="1.9" fill="currentColor" />
  </svg>
)

const SMALL: Record<IconName, GlyphSpec> = {
  computer: G.display, folder: G.folder, 'folder-open': G.folderOpen, document: G.page, text: G.text, image: G.image,
  'trash-empty': G.trash, 'trash-full': G.trash, settings: G.cog, notes: G.notes, calculator: G.calc, terminal: G.term,
  paint: G.palette, web: G.globe, clock: G.clock, about: G.info, files: G.files, viewer: G.eye, search: G.search,
  power: G.power, help: G.help, user: G.user, drive: G.drive, app: G.window, gallery: G.photos,
  blog: G.note, resources: G.bookmark, parts: G.drawers, courses: G.cap, checklist: G.checklist, link: G.link,
}

/* ------------------------------------------------------------ colour hooks */

const v = (name: string, c: string) => `var(--gi-${name}, ${c})`
/** Primary / secondary / multicolour fills and strokes, as inline styles. */
const P = (c: string): CSSProperties => ({ fill: v('p', c) })
const S = (c: string): CSSProperties => ({ fill: v('s', c) })
const M = (c: string): CSSProperties => ({ fill: v('m', c) })
const Pk = (c: string, w: number): CSSProperties => ({ fill: 'none', stroke: v('p', c), strokeWidth: w, strokeLinecap: 'round', strokeLinejoin: 'round' })
const Sk = (c: string, w: number): CSSProperties => ({ fill: 'none', stroke: v('s', c), strokeWidth: w, strokeLinecap: 'round', strokeLinejoin: 'round' })
const Mk = (c: string, w: number): CSSProperties => ({ fill: 'none', stroke: v('m', c), strokeWidth: w, strokeLinecap: 'round', strokeLinejoin: 'round' })
const stop = (o: number, c: string) => <stop offset={o} style={{ stopColor: c }} />

const W = '#fff'
const W55 = 'rgb(255 255 255 / .55)'

/* ------------------------------------------------------------ app tiles */

interface Tile { b1: string; b2: string; hue: string; art: (id: string) => ReactNode }

const TILES: Partial<Record<IconName, Tile>> = {
  /* hardware.charan.dev's own apps */
  blog: {
    b1: '#ffb84d', b2: '#ff6b2c', hue: '#ff9a3c',
    art: () => (
      <>
        <rect x="16.5" y="13.5" width="25" height="35" rx="3.5" style={P(W)} />
        <path d="M21.5 22h15M21.5 27.5h15M21.5 33h9.5" style={Sk('rgb(255 107 44 / .55)', 2.2)} />
        <path d="M34.5 46.5 47.6 33.4l4 4-13.1 13.1-5.6 1.6z" style={M('#3a2a1f')} />
        <path d="M45.6 35.4l4 4" style={Mk('#ffd9a8', 1.6)} />
      </>
    ),
  },
  resources: {
    b1: '#3edbc6', b2: '#0a93a8', hue: '#2ccfc0',
    art: () => (
      <>
        <path d="M18 18.5v29l3.4-2" style={Sk(W55, 2.2)} />
        <path d="M24.5 14.5h20a2.5 2.5 0 0 1 2.5 2.5v31l-12.5-7.6L22 48V17a2.5 2.5 0 0 1 2.5-2.5z" style={P(W)} />
        <path d="M30 26.5h9M30 31.5h6" style={Sk('rgb(10 147 168 / .55)', 2.2)} />
      </>
    ),
  },
  parts: {
    b1: '#8d97a8', b2: '#4a5262', hue: '#a8b3c6',
    art: () => (
      <>
        <rect x="14" y="12.5" width="36" height="39" rx="4" style={S('rgb(255 255 255 / .22)')} />
        {[16, 28.5, 41].map(y => (
          <g key={y}>
            <rect x="17" y={y} width="30" height="9" rx="2.2" style={P(W)} />
            <rect x="28" y={y + 3.4} width="8" height="2.2" rx="1.1" style={M('#4a5262')} />
          </g>
        ))}
        <circle cx="21" cy="20.5" r="1.6" style={M('#ff5a52')} />
        <circle cx="21" cy="33" r="1.6" style={M('#2bc85a')} />
        <circle cx="21" cy="45.5" r="1.6" style={M('#1d8cff')} />
      </>
    ),
  },
  courses: {
    b1: '#8a7dff', b2: '#4b3bd6', hue: '#8f84ff',
    art: () => (
      <>
        <path d="M32 17 12.5 27 32 37l19.5-10z" style={P(W)} />
        <path d="M21.5 31.5v8.2c0 2.6 4.7 5.8 10.5 5.8s10.5-3.2 10.5-5.8v-8.2" style={Pk(W, 2.8)} />
        <path d="M51.5 27v10.5" style={Sk(W55, 2.4)} />
        <circle cx="51.5" cy="39" r="2.2" style={M('#ffd23f')} />
      </>
    ),
  },
  checklist: {
    b1: '#ffd65c', b2: '#f5a623', hue: '#ffc940',
    art: () => (
      <>
        <path d="M17 15.5l3 2.6 3-2.6 3 2.6 3-2.6 3 2.6 3-2.6 3 2.6 3-2.6 3 2.6 3-2.6V48a2.5 2.5 0 0 1-2.5 2.5h-25A2.5 2.5 0 0 1 17 48z" style={P('#fffdf4')} />
        <path d="M30.5 26h11M30.5 34.5h11M30.5 43h7" style={Sk('rgb(34 48 95 / .55)', 2.2)} />
        <path d="M21.5 26l1.8 2 3.4-4.4M21.5 34.5l1.8 2 3.4-4.4" style={Mk('#2f6fed', 2.4)} />
        <path d="M22 41h4.2v4.2H22z" style={Sk('rgb(34 48 95 / .55)', 1.8)} />
      </>
    ),
  },
  link: {
    b1: '#63b8ff', b2: '#1d74f5', hue: '#62b4ff',
    art: () => (
      <g style={Pk(W, 3.4)}>
        <path d="M28.5 35.5a7 7 0 0 0 10 0l5.5-5.5a7 7 0 0 0-10-10l-2.2 2.2" />
        <path d="M35.5 28.5a7 7 0 0 0-10 0L20 34a7 7 0 0 0 10 10l2.2-2.2" />
      </g>
    ),
  },
  files: {
    b1: '#63b8ff', b2: '#1d74f5', hue: '#62b4ff',
    art: () => (
      <>
        <path d="M15 21a3 3 0 0 1 3-3h8l3 3h16.5a3 3 0 0 1 3 3v3H15z" style={S(W55)} />
        <path d="M15 27.6a2.6 2.6 0 0 1 2.6-2.6h28.8a2.6 2.6 0 0 1 2.6 2.6V43a3 3 0 0 1-3 3H18a3 3 0 0 1-3-3z" style={P(W)} />
        <path d="M23 36.5h18" style={Sk('rgb(29 116 245 / .35)', 2.4)} />
      </>
    ),
  },
  web: {
    b1: '#5ad2fa', b2: '#0a6cd9', hue: '#6cc4ff',
    art: () => (
      <g style={Pk(W, 2.6)}>
        <circle cx="32" cy="32" r="14.5" />
        <ellipse cx="32" cy="32" rx="6.4" ry="14.5" />
        <path d="M17.5 32h29M19.6 24.5h24.8M19.6 39.5h24.8" style={Sk(W55, 2)} />
      </g>
    ),
  },
  notes: {
    b1: '#fffdf4', b2: '#f1ead6', hue: '#ffd23f',
    art: () => (
      <>
        <path d="M6 18a12 12 0 0 1 12-12h28a12 12 0 0 1 12 12v3H6z" style={M('#ffcf33')} />
        <path d="M14 30.5h36M14 37.5h36M14 44.5h22" style={Sk('rgb(0 0 0 / .14)', 1.8)} />
        <path d="M6 21h52" style={Sk('rgb(0 0 0 / .08)', 1)} />
      </>
    ),
  },
  terminal: {
    b1: '#4a4a4f', b2: '#1c1c1e', hue: '#f2f2f7',
    art: () => (
      <>
        <path d="M17 24l7.5 6.5L17 37" style={Pk(W, 3.4)} />
        <path d="M29 38.5h14" style={Sk('rgb(255 255 255 / .75)', 3.4)} />
      </>
    ),
  },
  calculator: {
    b1: '#5c5c62', b2: '#2a2a2e', hue: '#ff9f0a',
    art: () => (
      <>
        <rect x="15" y="13.5" width="34" height="8" rx="3" style={S('rgb(255 255 255 / .16)')} />
        <g style={M('#9a9aa0')}>
          <circle cx="21" cy="30" r="4.2" /><circle cx="32" cy="30" r="4.2" /><circle cx="21" cy="41" r="4.2" /><circle cx="32" cy="41" r="4.2" />
        </g>
        <g style={M('#ff9f0a')}>
          <circle cx="43" cy="30" r="4.2" /><circle cx="43" cy="41" r="4.2" />
        </g>
        <path d="M40.5 17.5h6" style={Pk(W, 2)} />
      </>
    ),
  },
  clock: {
    b1: '#ffffff', b2: '#e4e4ea', hue: '#f2f2f7',
    art: () => (
      <>
        <path d="M32 13.5v3.5M32 47v3.5M13.5 32H17M47 32h3.5M22.8 16.1l1.2 2.1M40 45.8l1.2 2.1M16.1 22.8l2.1 1.2M45.8 40l2.1 1.2M41.2 16.1 40 18.2M24 45.8l-1.2 2.1M47.9 22.8l-2.1 1.2M18.2 40l-2.1 1.2" style={Pk('#1c1c1e', 1.6)} />
        <path d="M32 32V20.5M32 32l8.5 5" style={Pk('#1c1c1e', 3)} />
        <path d="M32 32l-7 10" style={Mk('#ff9500', 1.4)} />
        <circle cx="32" cy="32" r="2.2" style={M('#ff9500')} />
      </>
    ),
  },
  settings: {
    b1: '#bcc1ca', b2: '#6b717c', hue: '#d6d8de',
    art: () => (
      <>
        <path
          transform="translate(32 32)"
          d="M-2.8-15.5h5.6l1 4.3a11 11 0 0 1 3.4 2l4.2-1.4 2.8 4.9-3.2 3a11 11 0 0 1 0 4l3.2 3-2.8 4.9-4.2-1.4a11 11 0 0 1-3.4 2l-1 4.3h-5.6l-1-4.3a11 11 0 0 1-3.4-2l-4.2 1.4-2.8-4.9 3.2-3a11 11 0 0 1 0-4l-3.2-3 2.8-4.9 4.2 1.4a11 11 0 0 1 3.4-2z"
          style={P('#f4f5f7')}
        />
        <circle cx="32" cy="32" r="5.4" style={{ fill: v('b2', '#7d838e') }} />
        <circle cx="32" cy="32" r="9.5" style={Sk('rgb(0 0 0 / .12)', 1.2)} />
      </>
    ),
  },
  paint: {
    b1: '#ffffff', b2: '#ecebf2', hue: '#e6d9c3',
    art: () => (
      <>
        <path d="M32 14c11 0 19 7 19 15.5 0 6-5 8-9 8h-3.5a3.5 3.5 0 0 0-2.5 6c1.6 1.8.3 4.5-2.5 4.5C21.5 48 13 40.5 13 31s8.5-17 19-17z" style={{ fill: `var(--gi-q, ${v('p', '#f3e7d3')})`, stroke: 'rgb(0 0 0 / .12)', strokeWidth: 1 }} />
        <circle cx="23" cy="26.5" r="3.7" style={M('#ff3b30')} />
        <circle cx="32" cy="21.5" r="3.7" style={M('#ffcc00')} />
        <circle cx="41" cy="25.5" r="3.7" style={M('#34c759')} />
        <circle cx="21.5" cy="36" r="3.7" style={M('#0a84ff')} />
      </>
    ),
  },
  viewer: {
    b1: '#a48fff', b2: '#6448e6', hue: '#b9aaff',
    art: () => (
      <>
        <rect x="13.5" y="17" width="37" height="30" rx="4.5" style={P(W)} />
        <rect x="17" y="20.5" width="30" height="23" rx="2" style={S('#dfe9ff')} />
        <circle cx="40.5" cy="26.5" r="3" style={M('#ffcc00')} />
        <path d="M17 39.5l8-8.5 6.5 6.5 4.5-4.5 11 10V41a2.5 2.5 0 0 1-2.5 2.5H19.5A2.5 2.5 0 0 1 17 41z" style={M('#5e5ce6')} />
      </>
    ),
  },
  gallery: {
    b1: '#ffb84d', b2: '#f0436a', hue: '#ff9d6b',
    art: () => (
      <>
        <rect x="23" y="13.5" width="28" height="23" rx="4" transform="rotate(8 37 25)" style={S('rgb(255 255 255 / .5)')} />
        <rect x="12.5" y="21.5" width="35" height="29" rx="4.5" style={P(W)} />
        <rect x="16" y="25" width="28" height="22" rx="2" style={S('#cfe6ff')} />
        <circle cx="37.5" cy="31" r="3" style={M('#ffcc00')} />
        <path d="M16 43l7.5-8 6 6 4-4L44 46.4a2 2 0 0 1-1.6.6H18a2 2 0 0 1-2-2z" style={M('#34c759')} />
      </>
    ),
  },
  about: {
    b1: '#4b4e57', b2: '#1d1e22', hue: '#f2f2f7',
    art: () => (
      <>
        <circle cx="32" cy="32" r="11.5" style={Pk(W, 4.6)} />
        <circle cx="32" cy="32" r="3.8" style={P(W)} />
      </>
    ),
  },
  help: {
    b1: '#7f8cff', b2: '#4b4fe0', hue: '#a2aaff',
    art: () => (
      <>
        <circle cx="32" cy="32" r="15" style={P(W)} />
        <path d="M27 27.2a5.2 5.2 0 0 1 10.1 1.6c0 3.5-5.1 4.2-5.1 7.6" style={{ fill: 'none', stroke: v('b2', '#4b4fe0'), strokeWidth: 3.4, strokeLinecap: 'round' }} />
        <circle cx="32" cy="41.5" r="2.1" style={{ fill: v('b2', '#4b4fe0') }} />
      </>
    ),
  },
  search: {
    b1: '#929cb0', b2: '#4f596b', hue: '#c9d0de',
    art: () => (
      <>
        <circle cx="29" cy="29" r="10" style={Pk(W, 4.2)} />
        <path d="M36.5 36.5 45 45" style={Pk(W, 5.4)} />
      </>
    ),
  },
  power: {
    b1: '#ff6f61', b2: '#d6312a', hue: '#ff8a80',
    art: () => <path d="M32 16.5v14M23.3 22.3a13.5 13.5 0 1 0 17.4 0" style={Pk(W, 4.2)} />,
  },
  user: {
    b1: '#cbcfd7', b2: '#868c97', hue: '#dfe2e8',
    art: () => (
      <>
        <circle cx="32" cy="25.5" r="7.5" style={P(W)} />
        <path d="M17.5 47.5c1.4-7.6 7.3-12 14.5-12s13.1 4.4 14.5 12z" style={P(W)} />
      </>
    ),
  },
  computer: {
    b1: '#5f6d86', b2: '#2b3242', hue: '#b4c6e8',
    art: id => (
      <>
        <defs>
          <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="1">
            {stop(0, '#7cc4ff')}
            {stop(1, '#b49cff')}
          </linearGradient>
        </defs>
        <rect x="13.5" y="16" width="37" height="25" rx="3.5" style={P(W)} />
        <rect x="16.5" y="19" width="31" height="19" rx="1.6" style={{ fill: v('m', `url(#${id}s)`) }} />
        <path d="M27.5 41h9l1.4 5.5h-11.8z" style={S('rgb(255 255 255 / .7)')} />
        <rect x="22" y="46" width="20" height="3" rx="1.5" style={P(W)} />
      </>
    ),
  },
  app: {
    b1: '#f6f7fa', b2: '#d6d9e0', hue: '#c9cdd6',
    art: () => (
      <>
        <rect x="14" y="17" width="36" height="30" rx="4.5" style={{ ...P(W), stroke: 'rgb(0 0 0 / .16)', strokeWidth: 1 }} />
        <path d="M14 26h36" style={Sk('rgb(0 0 0 / .12)', 1)} />
        <circle cx="19.5" cy="21.5" r="1.7" style={M('#ff5f57')} />
        <circle cx="24.5" cy="21.5" r="1.7" style={M('#febc2e')} />
        <circle cx="29.5" cy="21.5" r="1.7" style={M('#28c840')} />
        <path d="M20 32.5h24M20 38h16" style={Sk('rgb(0 0 0 / .14)', 2)} />
      </>
    ),
  },
}

/** Squircle body, background gradient, foreground, specular rim, darker edge (spec 8.1). */
function tile(t: Pick<Tile, 'b1' | 'b2'>, id: string, art: ReactNode) {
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

/* ------------------------------------------------------------ objects */

const HAIR = 'rgb(0 0 0 / .14)'
const PAGE64 = 'M17 6h20l13 13v35a4 4 0 0 1-4 4H17a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z'
const BIN = 'M18.5 20h27l-2.5 29.3a4 4 0 0 1-4 3.7H25a4 4 0 0 1-4-3.7z'

function object(name: IconName, id: string) {
  switch (name) {
    case 'folder':
    case 'folder-open':
      return (
        <>
          <defs>
            <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1">
              {stop(0, v('f1', '#93d2ff'))}
              {stop(1, v('f2', '#5aaef5'))}
            </linearGradient>
          </defs>
          <path d="M7 15.5a4 4 0 0 1 4-4h12.6a4 4 0 0 1 3 1.4l2.6 3.1H53a4 4 0 0 1 4 4V49a5 5 0 0 1-5 5H12a5 5 0 0 1-5-5z" style={{ fill: v('f3', '#3f8fe4') }} />
          {name === 'folder' ? (
            <>
              <rect x="7" y="21.5" width="50" height="32.5" rx="4.5" fill={`url(#${id}f)`} stroke={HAIR} strokeWidth=".6" />
              <path d="M11.5 22.2h41" stroke="#fff" strokeOpacity=".6" strokeWidth=".9" strokeLinecap="round" />
            </>
          ) : (
            <>
              <rect x="10" y="17" width="44" height="22" rx="2.5" fill="#fff" stroke={HAIR} strokeWidth=".6" />
              <path d="M13.5 26h45a2.4 2.4 0 0 1 2.3 3.1l-6 21.5A4.5 4.5 0 0 1 50.4 54H11.5A3 3 0 0 1 8.6 50.2l2.6-22.2A2.4 2.4 0 0 1 13.5 26z" fill={`url(#${id}f)`} stroke={HAIR} strokeWidth=".6" />
            </>
          )}
        </>
      )
    case 'document':
    case 'text':
    case 'image':
      return (
        <>
          <path d={PAGE64} fill="#fff" stroke={HAIR} strokeWidth=".8" />
          <path d="M37 6v10a3 3 0 0 0 3 3h10" fill="#eceef2" stroke={HAIR} strokeWidth=".8" strokeLinejoin="round" />
          {name === 'text' && <path d="M20 29h24M20 35h24M20 41h24M20 47h15" stroke="#c4c7ce" strokeWidth="2.2" strokeLinecap="round" />}
          {name === 'image' && (
            <>
              <defs>
                <linearGradient id={`${id}k`} x1="0" y1="0" x2="0" y2="1">
                  {stop(0, '#8fd0ff')}
                  {stop(1, '#e2f3ff')}
                </linearGradient>
              </defs>
              <rect x="19" y="27" width="26" height="22" rx="3" fill={`url(#${id}k)`} />
              <circle cx="38.5" cy="33" r="2.8" fill="#ffcc00" />
              <path d="M19 44.5l8-8 6 6 4-4 8 8V46a3 3 0 0 1-3 3H22a3 3 0 0 1-3-3z" fill="#34c759" />
            </>
          )}
        </>
      )
    case 'trash-empty':
    case 'trash-full':
      return (
        <>
          <defs>
            <linearGradient id={`${id}t`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#fff" stopOpacity=".6" />
              <stop offset=".5" stopColor="#fff" stopOpacity=".92" />
              <stop offset="1" stopColor="#fff" stopOpacity=".55" />
            </linearGradient>
          </defs>
          {name === 'trash-full' && (
            <g stroke={HAIR} strokeWidth=".7">
              <rect x="20" y="7" width="13" height="17" rx="1.5" fill="#fff" transform="rotate(-10 26.5 15.5)" />
              <rect x="31" y="6" width="13" height="17" rx="1.5" fill="#f4f6fa" transform="rotate(8 37.5 14.5)" />
              <path d="M23 12h7M23 15.5h7" stroke="#c4c7ce" strokeWidth="1.4" transform="rotate(-10 26.5 15.5)" />
            </g>
          )}
          <path d={BIN} fill={`url(#${id}t)`} stroke="#000" strokeOpacity=".24" strokeWidth=".8" />
          <path d="M25 26.5l1 20.5M32 26.5V47M39 26.5l-1 20.5" stroke="#000" strokeOpacity=".26" strokeWidth="1.5" strokeLinecap="round" />
          <rect x="16" y="15" width="32" height="5.2" rx="2.6" fill="#f4f4f6" stroke="#000" strokeOpacity=".24" strokeWidth=".8" />
        </>
      )
    default: // drive
      return (
        <>
          <defs>
            <linearGradient id={`${id}d`} x1="0" y1="0" x2="0" y2="1">
              {stop(0, '#f6f7f9')}
              {stop(1, '#c8cbd2')}
            </linearGradient>
          </defs>
          <rect x="7" y="19" width="50" height="27" rx="6" fill={`url(#${id}d)`} stroke={HAIR} strokeWidth=".7" />
          <path d="M7.4 33h49.2" stroke="#000" strokeOpacity=".1" />
          <path d="M11 19.8h42" stroke="#fff" strokeWidth=".9" strokeLinecap="round" />
          <circle cx="44" cy="39.5" r="1.6" fill="#9ea2aa" />
          <circle cx="50" cy="39.5" r="1.6" fill="#34c759" />
        </>
      )
  }
}

/* ------------------------------------------------------------ components */

/** Glyph below 20 px (menus, lists, sidebars), full icon from 20 px (toasts, Spotlight, Dock, desktop). */
const BIG = 20
const uid = (raw: string) => `g${raw.replace(/[^\w-]/g, '')}`

function make(name: IconName): IconComponent {
  const t = TILES[name]
  return function GlassIcon({ size = 32, className }) {
    const id = uid(useId())
    if (size < BIG) return <Glyph g={SMALL[name]} size={size} className={className} />
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        className={`gi${t ? '' : ' gi-obj'}${className ? ` ${className}` : ''}`}
        style={t ? ({ '--gi-hue': t.hue } as CSSProperties) : undefined}
        aria-hidden
      >
        {t ? tile(t, id, t.art(id)) : object(name, id)}
      </svg>
    )
  }
}

export const icons = Object.fromEntries((Object.keys(SMALL) as IconName[]).map(n => [n, make(n)])) as Record<IconName, IconComponent>

/**
 * Build an app icon in the Glass style: gradient squircle (`from` top, `to`
 * bottom), a foreground glyph and the rim/edge layers, recoloured by the Icon &
 * widget styles like the built-in ones. `glyph` is either 16-grid line-path
 * data (drawn white and bold, also used as the small glyph) or SVG elements in
 * a 64 × 64 box (use fill="var(--gi-p, #fff)" style values to join the styles).
 */
export function appIcon({ from, to, glyph, hue = from, small }: { from: string; to: string; glyph: string | ReactNode; hue?: string; small?: GlyphSpec }): IconComponent {
  const art = typeof glyph === 'string' ? <path d={glyph} transform="translate(16 16) scale(2)" style={Pk(W, 1.5)} /> : glyph
  const sm = small ?? (typeof glyph === 'string' ? { d: glyph } : G.window)
  return function GlassAppIcon({ size = 32, className }) {
    const id = uid(useId())
    if (size < BIG) return <Glyph g={sm} size={size} className={className} />
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" className={`gi${className ? ` ${className}` : ''}`} style={{ '--gi-hue': hue } as CSSProperties} aria-hidden>
        {tile({ b1: from, b2: to }, id, art)}
      </svg>
    )
  }
}

/** The Dock's Apps tile (spec 5.10): a light tile with a grid of coloured dots. */
const DOTS = ['#ff5a52', '#ffb020', '#2bc85a', '#1d8cff', '#a54cf0', '#13c2d9', '#ff4f9a', '#8bcf2e', '#5b5ff0']
export function AppsTile({ size = 48 }: { size?: number }) {
  const id = uid(useId())
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="gi" style={{ '--gi-hue': '#d8dbe2' } as CSSProperties} aria-hidden>
      {tile(
        { b1: '#fafafc', b2: '#d9d9e0' },
        id,
        DOTS.map((c, i) => <circle key={c} cx={21 + (i % 3) * 11} cy={21 + Math.floor(i / 3) * 11} r="4.6" style={M(c)} />),
      )}
    </svg>
  )
}
