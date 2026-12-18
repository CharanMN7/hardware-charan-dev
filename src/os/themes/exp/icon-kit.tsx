import { memo } from 'react'
import type { IconComponent } from '@os/core/types'

export { ART } from './art'

/**
 * exp's icon kit. The theme's own icons are built with it, and a site draws
 * its own apps' icons with it (src/site/themes/exp/index.ts).
 *
 * `expIcon(art)`: art is SVG markup on a 48 grid in the 2001 desktop-icon
 * manner: light from the upper left, rich gradients from <ExpDefs/>
 * (url(#eg-paper), #eg-silver, #eg-screen, #eg-yel-front, #eg-wood,
 * #eg-red-disc … see DEFS in art.ts), outlines ~.9 wide in a darker shade
 * of the object's hue, and a two-step drop shadow down-right drawn with
 * `expShadow(shape)` (class "s": hidden at 20 px and below, where outlines
 * stay ~1 device px). Used at 16 / 20 / 24 / 32 / 48 / 60. `ART` holds the
 * theme's own drawings, to compose with (ART.folder, ART.web …).
 *
 *   import { ART, expIcon, expShadow } from '@os/themes/exp/icon-kit'
 *   export default { icons: { parts: expIcon(expShadow('<path d="…"/>') + '<path … fill="url(#eg-silver)" …/>') } }
 */

/** The two-step drop shadow of a shape (markup), down-right; hidden at small sizes. */
export const expShadow = (shape: string) => `<g class="s" fill="#000" opacity=".16"><g transform="translate(1.2 1.4)">${shape}</g><g transform="translate(2.4 2.6)">${shape}</g></g>`

/** Theme svg wrapper: viewBox `vb`, `data-sm` at 20 px and below. */
export function expSvg(body: string, vb: number, size: number, className?: string) {
  return (
    <svg
      className={className ? `exp-i ${className}` : 'exp-i'}
      width={size}
      height={size}
      viewBox={`0 0 ${vb} ${vb}`}
      aria-hidden
      focusable="false"
      data-sm={size <= 20 || undefined}
      dangerouslySetInnerHTML={{ __html: body }}
    />
  )
}

/** An icon from 48-grid art. */
export function expIcon(art: string): IconComponent {
  return memo(function ExpIcon({ size = 32, className }: { size?: number; className?: string }) {
    return expSvg(art, 48, size, className)
  })
}
