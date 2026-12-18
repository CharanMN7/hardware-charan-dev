import { memo } from 'react'
import type { BaseIconName, IconComponent } from '@os/core/types'
import { ART, DEFS, GLYPH, VOCAB_DEFS } from './art'
import { os7Hot, os7Icon, os7Svg as svg } from './icon-kit'

export { HOT } from './icon-kit'

/**
 * OS 7 icons: original drawings in the 2009 glass-desktop manner (samples/os7/icons.svg,
 * docs/research/os7.md §5.3): 3D objects from a low bird's-eye view, light from the upper
 * left, a soft shadow on the ground, gradients with three or more stops, outlines in a
 * darker shade of the fill. One 48 grid drawing per name, used at 16 / 20 / 32 / 48 / 60;
 * the ground shadow (class "s") is dropped at 24 px and below.
 *
 * Gradients live once in <Os7Defs/> (rendered by the desktop Shell and the phone status
 * bar, so they exist exactly while the theme is active). Every icon goes
 * through the kit (icon-kit.tsx), which is also how a site draws its own apps.
 */

const NAMES = [
  'computer', 'folder', 'folder-open', 'document', 'text', 'image', 'trash-empty', 'trash-full', 'settings', 'notes', 'calculator',
  'terminal', 'paint', 'web', 'clock', 'about', 'files', 'viewer', 'search', 'power', 'help', 'user', 'drive', 'app', 'gallery',
  'blog', 'resources', 'courses', 'link', 'checklist', 'projects',
] as const satisfies readonly BaseIconName[]
/** Fails typecheck when a name of the shared vocabulary has no drawing here. */
const complete: [Exclude<BaseIconName, (typeof NAMES)[number]>] extends [never] ? true : never = true
void complete
export const icons = Object.fromEntries(NAMES.map(n => [n, os7Icon(ART[n])])) as Record<BaseIconName, IconComponent>

export type GlyphName = keyof typeof GLYPH
/** 16 grid tray glyphs: white with a dark edge, for glass. */
export function Glyph({ name, size = 16 }: { name: GlyphName; size?: number }) {
  return svg(GLYPH[name], 16, size)
}

/** The dominant colour of each icon, for the taskbar's colour hot-track (§3.25). */
os7Hot({
  computer: '#3f9be8', folder: '#f0b33a', 'folder-open': '#f0b33a', files: '#f0b33a', document: '#9fb6cf', text: '#9fb6cf',
  image: '#6fc84f', viewer: '#6fc84f', gallery: '#f0a04b', 'trash-empty': '#8cc2f0', 'trash-full': '#8cc2f0', settings: '#8fb7e3', notes: '#f2cf5b',
  calculator: '#7fa6d6', terminal: '#9fb2c6', paint: '#e8743b', web: '#3f9be8', clock: '#6fb8f0', about: '#4f9fef', help: '#4f9fef',
  search: '#8cc8ff', power: '#e8574a', user: '#6fb0ef', drive: '#9fb2c6', app: '#8fb7e3',
  blog: '#f28c38', resources: '#2f6fc0', courses: '#f0b429', link: '#9fb2c6', checklist: '#5fae3a', projects: '#e3ae66',
})

/** Gradients for every icon. Render once per shell (desktop Shell, phone StatusBar). */
export const Os7Defs = memo(function Os7Defs() {
  return (
    <svg className="os7-defs" width="0" height="0" aria-hidden focusable="false" style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}>
      <defs dangerouslySetInnerHTML={{ __html: DEFS + VOCAB_DEFS }} />
    </svg>
  )
})

/** The tray battery glyph with a live charge level (0..1). */
export function Battery({ level }: { level: number }) {
  return (
    <svg className="os7-i" width="16" height="16" viewBox="0 0 16 16" aria-hidden focusable="false">
      <rect x="1.5" y="4.5" width="11.5" height="7" rx="1.2" fill="#000" fillOpacity=".25" stroke="#fff" strokeWidth="1.1" />
      <rect x="13.3" y="6.5" width="1.6" height="3" rx=".5" fill="#fff" />
      <rect x="3" y="6" width={Math.max(0.6, 8.5 * level)} height="4" fill={level <= 0.15 ? '#ff6a4d' : '#7fe35b'} />
      <rect x=".9" y="3.9" width="12.7" height="8.2" rx="1.6" fill="none" stroke="#000" strokeOpacity=".5" strokeWidth=".6" />
    </svg>
  )
}

/** White arrow for the round glossy back button (phone app bar, All Programs "Back"). */
export const BackArrow = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden focusable="false">
    <path d="M13 8H4M7.5 3.5 3 8l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)
