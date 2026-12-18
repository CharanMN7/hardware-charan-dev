import type { IconComponent } from '@os/core/types'

/**
 * Tron's icon kit. An icon is one lit line drawing on a 64 grid (path data,
 * several subpaths joined by spaces), stroked in currentColor (the grid colour;
 * theme.css adds the glow). From 28 px it sits in the chamfered frame of the
 * artifact's Dock and desktop, scaled into the frame's window; smaller (menus,
 * sidebars) it is the bare drawing at a heavier stroke.
 *
 * Rules: straight runs and 45° bevels, few curves; keep 6 px clear of the grid's
 * edge; no fills (the frame's 7 % wash is the only fill).
 *
 *   import { tronIcon } from '@os/themes/tron/icon-kit'
 *   export default { icons: { parts: tronIcon('M8 8h48v48H8z M8 24h48 …') } }
 */

/** The chamfered frame app icons sit in (corners cut top-left and bottom-right). */
const FRAME = 'M14 2h48v48l-12 12H2V14z'

export function tronIcon(d: string): IconComponent {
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
