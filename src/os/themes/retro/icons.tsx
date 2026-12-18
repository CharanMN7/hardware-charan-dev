import { ICON_NAMES, type BaseIconName, type IconComponent } from '@os/core/types'
import { Bitmap, bitmapIcon, registerBitmaps } from './icon-kit'
import src from './icons.txt?raw'

export { Bitmap } from './icon-kit'

/**
 * retro icons: original colour pixel art in the Mac OS 9 manner (icons.txt, drawn by
 * tools/draw-icons.py: 32 px drawings plus hand-drawn 16 px ones), turned into SVG by the kit
 * (icon-kit.tsx: one path per palette colour and a silhouette on top for the selected and open
 * states; sizes snapped to whole multiples of the grid). A site draws its own apps' icons with the
 * same kit.
 */

registerBitmaps(src)

/** The file manager is called "Disk" in this theme (the disk icon at the top right opens it). */
const ALIAS: Partial<Record<BaseIconName, BaseIconName>> = { files: 'drive' }

export const icons = Object.fromEntries(ICON_NAMES.map(n => [n, bitmapIcon(ALIAS[n] ?? n)])) as Record<BaseIconName, IconComponent>

/** The system-menu glyph: a lavender four-point star (our own mark, never a fruit). */
export const SysGlyph = () => <Bitmap name="sys" grid={16} px={16} />

/**
 * Paint servers the theme's CSS points at: the dotted fill of an open icon (its window is open: the
 * icon is shown "hollow", a 50% grey dot pattern over it).
 */
export const PatternDefs = () => (
  <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
    <defs>
      <pattern id="retro-open" width="2" height="2" patternUnits="userSpaceOnUse">
        <path fill="#555" d="M0 0h1v1H0zM1 1h1v1H1z" />
        <path fill="#ddd" d="M1 0h1v1H1zM0 1h1v1H0z" />
      </pattern>
    </defs>
  </svg>
)
