import { ICON_NAMES, type BaseIconName, type IconComponent } from '@os/core/types'
import { Bitmap, bitmapIcon, registerBitmaps } from './icon-kit'
import src from './icons.txt?raw'

export { Bitmap } from './icon-kit'

/**
 * retro icons: original 1-bit pixel art (icons.txt, 32 px drawings plus hand-drawn 16 px ones),
 * turned into SVG by the kit (icon-kit.tsx: silhouette filled with --icon-paper, ink with
 * --icon-ink, sizes snapped to whole multiples of the grid). A site draws its own apps' icons
 * with the same kit.
 */

registerBitmaps(src)

/** The file manager is called "Disk" in this theme (the disk icon at the top right opens it). */
const ALIAS: Partial<Record<BaseIconName, BaseIconName>> = { files: 'drive' }

export const icons = Object.fromEntries(ICON_NAMES.map(n => [n, bitmapIcon(ALIAS[n] ?? n)])) as Record<BaseIconName, IconComponent>

/** The system-menu glyph: an 8-point pixel sparkle (our own mark, never a fruit). */
export const SysGlyph = () => <Bitmap name="sys" grid={16} px={16} />

/** gray50 as an SVG paint server, for icon silhouettes ("open" icons) and dimmed toolbar ink. */
export const PatternDefs = () => (
  <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
    <defs>
      <pattern id="retro-gray50" width="2" height="2" patternUnits="userSpaceOnUse">
        <path fill="#fff" d="M0 0h2v2H0z" />
        <path fill="#000" d="M0 0h1v1H0zM1 1h1v1H1z" />
      </pattern>
    </defs>
  </svg>
)
