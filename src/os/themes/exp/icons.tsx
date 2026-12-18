import { memo } from 'react'
import type { BaseIconName, IconComponent } from '@os/core/types'
import { ART, DEFS, GLYPH } from './art'
import { expIcon, expSvg as svg } from './icon-kit'

/**
 * exp icons: original drawings in the 2001 desktop-icon manner (light from the
 * upper left, rich gradients, outline in a darker shade of the object's hue,
 * a two-step drop shadow down-right; no filters). One 48 grid art per name,
 * used at 16 / 20 / 24 / 32 / 48 / 60. At 20 px and below the shadow is
 * dropped and outlines stay ~1 device px (theme.css: vector-effect).
 *
 * Gradients live once in <ExpDefs/> (rendered by the desktop Shell and the
 * phone StatusBar, so they exist exactly while the theme is active).
 * Every icon goes through the kit (icon-kit.tsx), which is also how a site
 * draws its own apps.
 */

const NAMES = [
  'computer', 'folder', 'folder-open', 'document', 'text', 'image', 'trash-empty', 'trash-full', 'settings', 'notes', 'calculator',
  'terminal', 'paint', 'web', 'clock', 'about', 'files', 'viewer', 'search', 'power', 'help', 'user', 'drive', 'app', 'gallery',
  'blog', 'resources', 'courses', 'link', 'checklist', 'projects',
] as const satisfies readonly BaseIconName[]
/** Fails typecheck when a name of the shared vocabulary has no drawing here. */
const complete: [Exclude<BaseIconName, (typeof NAMES)[number]>] extends [never] ? true : never = true
void complete
export const icons = Object.fromEntries(NAMES.map(n => [n, expIcon(ART[n])])) as Record<BaseIconName, IconComponent>

type GlyphName = keyof typeof GLYPH
/** Shell glyphs (16 grid; logoff 48; mark 18). */
export function Glyph({ name, size = 16, className }: { name: GlyphName; size?: number; className?: string }) {
  const vb = name === 'logoff' ? 48 : name === 'mark' ? 18 : 16
  return svg(GLYPH[name], vb, size, className)
}

/** Gradients for every icon and the 50 % #316AC5 selection tint filter. Render once per shell. */
export const ExpDefs = memo(function ExpDefs() {
  return (
    <svg className="exp-defs" width="0" height="0" aria-hidden focusable="false" style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}>
      <defs dangerouslySetInnerHTML={{ __html: DEFS }} />
    </svg>
  )
})
