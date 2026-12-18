import { memo } from 'react'
import type { IconComponent } from '@os/core/types'

export { ART } from './art'

/**
 * OS 7's icon kit. The theme's own icons are built with it, and a site draws
 * its own apps' icons with it (src/site/themes/os7/index.ts).
 *
 * `os7Icon(art)`: art is SVG markup on a 48 grid in the 2009 glass-desktop
 * manner: a 3D object seen from a low bird's-eye view, light from the upper
 * left, gradients with three or more stops (url(#o7…) from <Os7Defs/>: see
 * DEFS and VOCAB_DEFS in art.ts; a site may put its own <linearGradient> in
 * its art, ids prefixed with the site and icon name), outlines ~.7–.9 wide in
 * a darker shade of the fill, a soft ground shadow `os7Shadow(cx, cy, rx)`
 * (class "s", dropped at 24 px and below). Used at 16 / 20 / 32 / 48 / 60.
 * `os7Hot({ name: colour })` sets the icon's dominant colour for the
 * taskbar's colour hot-track (default #8ecbff).
 *
 *   import { os7Hot, os7Icon, os7Shadow } from '@os/themes/os7/icon-kit'
 *   os7Hot({ parts: '#9fb2c6' })
 *   export default { icons: { parts: os7Icon(os7Shadow(24, 44, 18) + '<rect … fill="url(#o7setmt)" …/>') } }
 */

/** A soft elliptical shadow on the ground under the object (hidden at small sizes). */
export const os7Shadow = (cx: number, cy: number, rx: number, ry = 2.4) => `<ellipse class="s" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#o7sh)"/>`

/** Theme svg wrapper: viewBox `vb`, `data-sm` at 24 px and below. */
export function os7Svg(body: string, vb: number, size: number, className?: string) {
  return (
    <svg
      className={className ? `os7-i ${className}` : 'os7-i'}
      width={size}
      height={size}
      viewBox={`0 0 ${vb} ${vb}`}
      aria-hidden
      focusable="false"
      data-sm={size <= 24 || undefined}
      dangerouslySetInnerHTML={{ __html: body }}
    />
  )
}

/** An icon from 48-grid art. */
export function os7Icon(art: string): IconComponent {
  return memo(function Os7Icon({ size = 32, className }: { size?: number; className?: string }) {
    return os7Svg(art, 48, size, className)
  })
}

/** The dominant colour of each icon name, for the taskbar's colour hot-track (§3.25). */
export const HOT: Partial<Record<string, string>> = {}

/** Set icons' hot-track colours (theme and site icons alike). */
export function os7Hot(colours: Record<string, string>) {
  Object.assign(HOT, colours)
}
