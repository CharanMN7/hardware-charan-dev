import { useId } from 'react'
import type { IconComponent, IconName } from '@os/core/types'

/**
 * new os icons. Original drawings in the lucide manner (24 grid, stroke 2,
 * round caps and joins) placed on our own tiles: "paper" (white, tinted glyph)
 * and "ink" (zinc-800, light glyph), plus a few flat object icons (folder,
 * page, bin, drive, monitor). At 20 px and below every icon is the bare glyph
 * in currentColor, exactly how shadcn uses lucide at size-4.
 * Tile colours that follow the scheme come from theme.css variables
 * (--nos-p1/--nos-p2/--nos-pr and --a/--b per icon), so icons never subscribe
 * to anything.
 */

/* ------------------------------------------------------------ glyphs (24 grid) */

const C = 'M12 21.5a9.5 9.5 0 1 0 0-19 9.5 9.5 0 0 0 0 19z' // circle r 9.5
const PAGE = 'M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8zM14 2.5V8h5.5'

export const G = {
  search: 'M10.5 17.5a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20.5 20.5l-5-5',
  power: 'M12 2.5v8M6.6 6a8 8 0 1 0 10.8 0',
  help: `${C}M9.3 9.3a2.8 2.8 0 0 1 5.5.9c0 1.9-2.8 2.5-2.8 4.2M12 17.4h.01`,
  user: `${C}M12 13a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM6.5 19.1a6.2 6.2 0 0 1 11 0`,
  info: `${C}M12 16.5v-5M12 7.8h.01`,
  clock: `${C}M12 6.8V12l3.4 2.2`,
  globe: `${C}M2.9 9.5h18.2M2.9 14.5h18.2M12 2.5c-2.6 2.7-3.9 5.9-3.9 9.5s1.3 6.8 3.9 9.5c2.6-2.7 3.9-5.9 3.9-9.5S14.6 5.2 12 2.5z`,
  cog: 'M12 14.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2zM12 18.3a6.3 6.3 0 1 0 0-12.6 6.3 6.3 0 0 0 0 12.6zM12 2.5v3.2M12 18.3v3.2M2.5 12h3.2M18.3 12h3.2M5.3 5.3l2.2 2.2M16.5 16.5l2.2 2.2M5.3 18.7l2.2-2.2M16.5 7.5l2.2-2.2',
  notes: 'M6.5 4h11A1.5 1.5 0 0 1 19 5.5v14a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-14A1.5 1.5 0 0 1 6.5 4zM8.5 2.5v3M12 2.5v3M15.5 2.5v3M8.5 10.5h7M8.5 14.5h7M8.5 18h4',
  calc: 'M7 2.5h10a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2zM8.5 6.5h7v3h-7zM8.5 13.5h.01M12 13.5h.01M15.5 13.5h.01M8.5 17.5h.01M12 17.5h.01M15.5 17.5h.01',
  term: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM7.5 9l3 3-3 3M13 15h3.5',
  palette: 'M12 21.5a9.5 9.5 0 1 1 9.5-9.5c0 2.4-1.7 3.8-3.7 3.8h-2.2a1.9 1.9 0 0 0-1.4 3.2c.8.9.2 2.5-2.2 2.5zM7.5 12.5h.01M9 8h.01M14 7h.01M17 10.5h.01',
  files: 'M10.5 19.5h-6a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2h4.2l2 2.5h8.8a2 2 0 0 1 2 2V11M16.5 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18.7 18.2l2.3 2.3',
  scan: 'M3 7.5v-2A2.5 2.5 0 0 1 5.5 3h2M16.5 3h2A2.5 2.5 0 0 1 21 5.5v2M21 16.5v2a2.5 2.5 0 0 1-2.5 2.5h-2M7.5 21h-2A2.5 2.5 0 0 1 3 18.5v-2M6.5 12s2-3.8 5.5-3.8 5.5 3.8 5.5 3.8-2 3.8-5.5 3.8S6.5 12 6.5 12zM12 12h.01',
  window: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 8.5h18M6.5 6.2h.01M9.5 6.2h.01',
  folder: 'M4.5 20h15a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-7.2l-2-2.5H4.5a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2z',
  folderOpen: 'M5 20l2.6-7.4a2 2 0 0 1 1.9-1.4H21l-2.8 7.6a2 2 0 0 1-1.9 1.2H4.5a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2h4.2l2 2.5H17a2 2 0 0 1 2 2v2.2',
  page: PAGE,
  text: `${PAGE}M8.5 12.5h7M8.5 16.5h7`,
  image: 'M5 3.5h14A1.5 1.5 0 0 1 20.5 5v14a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V5A1.5 1.5 0 0 1 5 3.5zM15.5 9h.01M20.5 15.5 16 11 6.5 20.5',
  trash: 'M3.5 6.5h17M9 6.5V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2.5M5.8 6.5l1.1 13.2a2 2 0 0 0 2 1.8h6.2a2 2 0 0 0 2-1.8l1.1-13.2M10 11v6M14 11v6',
  drive: 'M2.5 14h19M5.5 6.5h13l3 7.5v4a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-4zM6.5 17h.01M9.5 17h.01',
  monitor: 'M4.5 3.5h15a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2zM8 20.5h8M12 16.5v4',
  /* shell glyphs */
  sliders: 'M4 7h8.5M16.5 7H20M4 17h3.5M11.5 17H20M14.5 4.5v5M9.5 14.5v5',
  back: 'M15 18l-6-6 6-6',
  more: 'M5.5 12h.01M12 12h.01M18.5 12h.01',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  spark: 'M11 3.5l1.7 5 5 1.7-5 1.7-1.7 5-1.7-5-5-1.7 5-1.7zM18.5 15v5M16 17.5h5',
  expand: 'M8 3.5H5A1.5 1.5 0 0 0 3.5 5v3M16 3.5h3A1.5 1.5 0 0 1 20.5 5v3M20.5 16v3a1.5 1.5 0 0 1-1.5 1.5h-3M3.5 16v3A1.5 1.5 0 0 0 5 20.5h3',
  bell: 'M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9zM10.2 20a2 2 0 0 0 3.6 0',
  timer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4M9.5 2.5h5',
  history: 'M3.5 12a8.5 8.5 0 1 0 2.5-6M3.5 3.5V8H8M12 8v4.5l3 1.8',
  gauge: 'M12 14.5 15.5 10M4.3 18.5a9 9 0 1 1 15.4 0',
  x: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  plus: 'M12 5v14M5 12h14',
  grid: 'M4.5 4h5a.5.5 0 0 1 .5.5v5a.5.5 0 0 1-.5.5h-5a.5.5 0 0 1-.5-.5v-5a.5.5 0 0 1 .5-.5zM14.5 4h5a.5.5 0 0 1 .5.5v5a.5.5 0 0 1-.5.5h-5a.5.5 0 0 1-.5-.5v-5a.5.5 0 0 1 .5-.5zM4.5 14h5a.5.5 0 0 1 .5.5v5a.5.5 0 0 1-.5.5h-5a.5.5 0 0 1-.5-.5v-5a.5.5 0 0 1 .5-.5zM14.5 14h5a.5.5 0 0 1 .5.5v5a.5.5 0 0 1-.5.5h-5a.5.5 0 0 1-.5-.5v-5a.5.5 0 0 1 .5-.5z',
  arrow: 'M5 12h14M13 6l6 6-6 6',
}

export function Glyph({ d, size = 16, w = 2, className }: { d: string; size?: number; w?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  )
}

/* ------------------------------------------------------------------ tiles */

/** [glyph, light colour, dark colour]. Paper tiles carry a tint; ink tiles one colour. */
type Tile = [d: string, light: string, dark?: string, ink?: 1]
const TILES: Partial<Record<IconName, Tile>> = {
  settings: [G.cog, '#d4d4d8', undefined, 1],
  calculator: [G.calc, '#fb923c', undefined, 1],
  terminal: [G.term, '#4ade80', undefined, 1],
  notes: [G.notes, '#f59e0b', '#fbbf24'],
  paint: [G.palette, '#ec4899', '#f472b6'],
  web: [G.globe, '#2563eb', '#60a5fa'],
  clock: [G.clock, '#18181b', '#e4e4e7'],
  about: [G.info, '#71717b', '#a1a1aa'],
  files: [G.files, '#3b82f6', '#60a5fa'],
  viewer: [G.scan, '#8b5cf6', '#a78bfa'],
  help: [G.help, '#6366f1', '#818cf8'],
  app: [G.window, '#71717b', '#a1a1aa'],
}

const SMALL: Record<IconName, string> = {
  computer: G.monitor, folder: G.folder, 'folder-open': G.folderOpen, document: G.page, text: G.text, image: G.image,
  'trash-empty': G.trash, 'trash-full': G.trash, settings: G.cog, notes: G.notes, calculator: G.calc, terminal: G.term,
  paint: G.palette, web: G.globe, clock: G.clock, about: G.info, files: G.files, viewer: G.scan, search: G.search,
  power: G.power, help: G.help, user: G.user, drive: G.drive, app: G.window,
  // Stand-ins for hardware.charan.dev's own apps (this theme is temporary there).
  blog: G.notes, resources: G.globe, parts: G.files, courses: G.page, link: G.globe,
}

const HAIR = 'rgb(9 9 11 / .12)'
const stop = (o: number, c: string) => <stop offset={o} style={{ stopColor: c }} />
const grad = (id: string, a: string, b: string, c?: string) => (
  <defs>
    <linearGradient id={id} x2="0" y2="1">
      {stop(0, a)}
      {c && stop(0.55, c)}
      {stop(1, b)}
    </linearGradient>
  </defs>
)

function tile([d, light, dark, ink]: Tile, id: string) {
  return (
    <>
      {grad(id, ink ? '#3f3f46' : 'var(--nos-p1)', ink ? '#18181b' : 'var(--nos-p2)')}
      <rect x="2" y="3.2" width="60" height="60" rx="13.5" fill="#000" opacity=".12" />
      <rect x="2" y="2" width="60" height="60" rx="13.5" fill={`url(#${id})`} />
      <rect x="2.5" y="2.5" width="59" height="59" rx="13" fill="none" style={{ stroke: ink ? 'rgb(255 255 255 / .1)' : 'var(--nos-pr)' }} />
      <path
        d={d}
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

/* ---------------------------------------------------------- object icons (64) */

const shadow = (d: string) => <path d={d} fill="#000" opacity=".1" transform="translate(0 1.5)" />
const FOLDER_BACK = 'M6 13a4 4 0 0 1 4-4h12.3a4 4 0 0 1 3.2 1.6L28 14h26a4 4 0 0 1 4 4v33a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5z'
const PAGE64 = 'M16 5h21l15 15v35a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4z'
const BIN = 'M12 22h40l-3.2 33.6a4 4 0 0 1-4 3.4H19.2a4 4 0 0 1-4-3.4z'

function object(name: IconName, id: string) {
  switch (name) {
    case 'folder':
    case 'folder-open':
      return (
        <>
          {grad(id, '#fafafa', '#e4e4e7')}
          {shadow(FOLDER_BACK)}
          <path d={FOLDER_BACK} fill="#c4c4cb" />
          {name === 'folder' ? (
            <rect x="6" y="20" width="52" height="36" rx="5" fill={`url(#${id})`} stroke={HAIR} />
          ) : (
            <path d="M13.5 25h45a2.5 2.5 0 0 1 2.4 3.1l-6 25A5 5 0 0 1 50 57H8.5A2.5 2.5 0 0 1 6 54l3.6-26A3.5 3.5 0 0 1 13.5 25z" fill={`url(#${id})`} stroke={HAIR} />
          )}
        </>
      )
    case 'document':
    case 'text':
    case 'image':
      return (
        <>
          {shadow(PAGE64)}
          <path d={PAGE64} fill="#fff" stroke="#d4d4d8" />
          <path d="M37 5v11a4 4 0 0 0 4 4h11" fill="#f4f4f5" stroke="#d4d4d8" strokeLinejoin="round" />
          {name === 'text' && <path d="M20 31h24M20 38h24M20 45h15" stroke="#a1a1aa" strokeWidth="2.5" strokeLinecap="round" />}
          {name === 'image' && (
            <>
              <rect x="18" y="27" width="28" height="22" rx="3" fill="#e0f2fe" />
              <circle cx="38.5" cy="33" r="3" fill="#fbbf24" />
              <path d="M18 44.5l8.5-8.5 6.5 6.5 4.5-4.5 8.5 8.5V46a3 3 0 0 1-3 3H21a3 3 0 0 1-3-3z" fill="#38bdf8" />
            </>
          )}
        </>
      )
    case 'trash-empty':
    case 'trash-full':
      return (
        <>
          {grad(id, '#f4f4f5', '#d4d4d8')}
          <path d="M25 15v-4a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4" fill="none" stroke="#a1a1aa" strokeWidth="3" />
          {name === 'trash-full' && (
            <g fill="#fff" stroke="#d4d4d8">
              <rect x="17" y="4" width="15" height="19" rx="2" transform="rotate(-8 24.5 13.5)" />
              <rect x="32" y="3" width="15" height="19" rx="2" transform="rotate(6 39.5 12.5)" />
              <path d="M21 10.5h7M21 14h7" stroke="#d4d4d8" transform="rotate(-8 24.5 13.5)" />
            </g>
          )}
          {shadow(BIN)}
          <path d={BIN} fill={`url(#${id})`} stroke={HAIR} />
          <path d="M25 29v22M32 29v22M39 29v22" stroke="#a1a1aa" strokeWidth="3" strokeLinecap="round" />
          <rect x="9" y="15" width="46" height="6" rx="3" fill="#e4e4e7" stroke={HAIR} />
        </>
      )
    case 'drive':
      return (
        <>
          {shadow('M12 20h40a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H12a6 6 0 0 1-6-6V26a6 6 0 0 1 6-6z')}
          <rect x="6" y="20" width="52" height="26" rx="6" fill="#e4e4e7" />
          <path d="M6 33h52v7a6 6 0 0 1-6 6H12a6 6 0 0 1-6-6z" fill="#d4d4d8" />
          <rect x="6.5" y="20.5" width="51" height="25" rx="5.5" fill="none" stroke={HAIR} />
          <circle cx="41" cy="39.5" r="1.75" fill="#a1a1aa" />
          <circle cx="47" cy="39.5" r="1.75" fill="#22c55e" />
        </>
      )
    default: // computer
      return (
        <>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
              {stop(0, '#c4d8ff')}
              {stop(0.5, '#f2d3ee')}
              {stop(1, '#bfeff2')}
            </linearGradient>
          </defs>
          {shadow('M11 10h42a5 5 0 0 1 5 5v26a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5V15a5 5 0 0 1 5-5z')}
          <path d="M27 45h10l1.6 8H25.4z" fill="#a1a1aa" />
          <rect x="19" y="52" width="26" height="4" rx="2" fill="#d4d4d8" stroke={HAIR} />
          <rect x="6" y="10" width="52" height="36" rx="5" fill="#27272a" />
          <rect x="9" y="13" width="46" height="30" rx="2.5" fill={`url(#${id})`} />
        </>
      )
  }
}

const BARE = new Set<IconName>(['search', 'power', 'user'])

function make(name: IconName): IconComponent {
  const t = TILES[name]
  return function NosIcon({ size = 32, className }) {
    const id = `n${useId().replace(/[^\w-]/g, '')}`
    if (size <= 20 || BARE.has(name)) return <Glyph d={SMALL[name]} size={size} className={className} />
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" className={name.startsWith('trash') ? `nos-obj ${className ?? ''}` : className} aria-hidden>
        {t ? tile(t, id) : object(name, id)}
      </svg>
    )
  }
}

export const icons = Object.fromEntries((Object.keys(SMALL) as IconName[]).map(n => [n, make(n)])) as Record<IconName, IconComponent>

/** The Apps (launcher) tile: a paper tile with a grid of coloured dots. Theme-owned. */
const DOTS = ['#f43f5e', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#06b6d4', '#ec4899', '#84cc16', '#6366f1']
export function AppsTile({ size = 48 }: { size?: number }) {
  const id = `n${useId().replace(/[^\w-]/g, '')}`
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      {grad(id, 'var(--nos-p1)', 'var(--nos-p2)')}
      <rect x="2" y="3.2" width="60" height="60" rx="13.5" fill="#000" opacity=".12" />
      <rect x="2" y="2" width="60" height="60" rx="13.5" fill={`url(#${id})`} />
      <rect x="2.5" y="2.5" width="59" height="59" rx="13" fill="none" style={{ stroke: 'var(--nos-pr)' }} />
      {DOTS.map((c, i) => (
        <circle key={c} cx={21 + (i % 3) * 11} cy={20.5 + Math.floor(i / 3) * 11} r="4" fill={c} />
      ))}
    </svg>
  )
}
