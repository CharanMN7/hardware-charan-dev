import type { IconComponent, IconName } from '@os/core/types'

/**
 * Tron icons: lit line glyphs on a 64 grid, drawn in currentColor (the grid
 * colour, with a glow from theme.css). At app-icon sizes they sit in a
 * chamfered frame, like the artifact's Dock and desktop; small ones (menus,
 * sidebars) are the bare glyph.
 */
const D: Record<IconName, string> = {
  computer: 'M8 12h48v32H8z M24 54h16 M32 44v10 M14 18h36',
  folder: 'M7 16h19l5 6h26v28H7z M7 26h50',
  'folder-open': 'M5.5 16h19l5 6h22v6 M5.5 50V16 M5.5 50l8-22h45l-8 22z',
  document: 'M16 6h22l12 12v40H16z M38 6v12h12 M23 30h20 M23 38h20 M23 46h13',
  text: 'M15 6h34v52H15z M22 16h20 M22 25h20 M22 34h20 M22 43h12',
  image: 'M8 12h48v40H8z M8 42l14-14 12 12 8-8 14 14 M42 20h6v6h-6z',
  'trash-empty': 'M12 16h40 M25 16v-7h14v7 M17 16l4 40h22l4-40 M28 25v22 M36 25v22',
  'trash-full': 'M12 16h40 M25 16v-7h14v7 M17 16l4 40h22l4-40 M22 24l20 8 M22 36l20-8 M23 46l18-6',
  settings: 'M32 12l6 6h8v8l6 6-6 6v8h-8l-6 6-6-6h-8v-8l-6-6 6-6v-8h8z M32 24l8 8-8 8-8-8z',
  notes: 'M14 8h36v48H14z M14 18h36 M21 28h22 M21 36h22 M21 44h14',
  calculator: 'M16 6h32v52H16z M22 12h20v10H22z M22 30h4 M30 30h4 M38 30h4 M22 39h4 M30 39h4 M38 39h4 M22 48h4 M30 48h4 M38 48h4',
  terminal: 'M8 12h48v40H8z M8 20h48 M15 30l8 6-8 6 M27 44h14',
  paint: 'M44 12l12 12-20 20-12-12z M24 32l-8 8c-3 3-3 9-9 12 7 2 14 0 17-3l8-8',
  web: 'M32 8l24 24-24 24L8 32z M8 32h48 M32 8v48 M20 20l24 24 M44 20L20 44',
  clock: 'M22 8h20l14 14v20L42 56H22L8 42V22z M32 18v14l10 6',
  about: 'M22 8h20l14 14v20L42 56H22L8 42V22z M32 22v2 M32 30v14',
  files: 'M9 9h46v46H9z M9 24h46 M9 39h46 M26 16h12 M26 31h12 M26 46h12',
  viewer: 'M8 14h48v36H8z M18 40l10-10 8 8 6-6 8 8 M8 22h48',
  search: 'M27 10l12 5 5 12-5 12-12 5-12-5-5-12 5-12z M39 39l15 15',
  power: 'M32 10v20 M20 18C10 25 10 42 20 50c7 6 17 6 24 0 10-8 10-25 0-32',
  help: 'M22 8h20l14 14v20L42 56H22L8 42V22z M25 25c0-5 3-8 7-8s7 3 7 7c0 6-7 6-7 12 M32 45v2',
  user: 'M26 10h12l6 6v8l-6 6H26l-6-6v-8z M12 56l4-14h32l4 14',
  drive: 'M8 24l8-8h40v26l-8 8H8z M8 24h40l8-8 M48 24v26 M14 42h20 M40 41h2v2h-2z',
  gallery: 'M8 20h36v32H8z M20 20v-8h36v32H44 M8 45l10-10 9 9 6-6 11 11 M34 28h2v2h-2z',
  app: 'M15 7h42v43l-7 7H7V15z M18 18h10v10H18z M36 18h10v10H36z M18 36h10v10H18z M36 36h10v10H36z',
  blog: 'M46 8l10 10-28 28-14 4 4-14z M40 14l10 10 M10 56h44',
  resources: 'M18 8h28v48L32 46 18 56z M24 18h16 M24 26h16',
  parts: 'M8 8h48v48H8z M8 24h48 M8 40h48 M32 8v48 M16 16h8 M40 16h8 M16 32h8 M40 32h8 M16 48h8 M40 48h8',
  courses: 'M4 24l28-12 28 12-28 12z M16 30v12c8 6 24 6 32 0V30 M58 25v14',
  checklist: 'M14 12l4 4 4-4 4 4 4-4 4 4 4-4 4 4 4-4 4 4v42H14z M20 27l3 3 5-6 M34 28h10 M20 41l3 3 5-6 M34 42h10',
  link: 'M26 38l12-12 M23 31l-7 7a7 7 0 0 0 10 10l7-7 M41 33l7-7a7 7 0 0 0-10-10l-7 7',
}

/** The chamfered frame app icons sit in (corners cut top-left and bottom-right). */
const FRAME = 'M14 2h48v48l-12 12H2V14z'

function make(name: IconName): IconComponent {
  const d = D[name] ?? D.app
  return function TronIcon({ size = 32, className }) {
    const framed = size >= 28
    return (
      <svg
        className={`t-icon${className ? ` ${className}` : ''}`}
        data-framed={framed || undefined}
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeLinecap="round"
        aria-hidden
      >
        {framed ? (
          <>
            <path d={FRAME} className="t-icon-frame" strokeWidth={2} fill="currentColor" fillOpacity={0.07} />
            <path d={d} strokeWidth={3.4} transform="translate(15 15) scale(.53)" />
          </>
        ) : (
          <path d={d} strokeWidth={4} />
        )}
      </svg>
    )
  }
}

export const icons = Object.fromEntries((Object.keys(D) as IconName[]).map(n => [n, make(n)])) as Record<IconName, IconComponent>
