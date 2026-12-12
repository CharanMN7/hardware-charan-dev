import type { Scheme, Wallpaper } from '@os/core/types'
import graphite from './wallpapers/graphite.webp?url'
import straitDay from './wallpapers/strait-day.webp?url'
import straitNight from './wallpapers/strait-night.webp?url'
import tideDay from './wallpapers/tide-day.webp?url'
import tideNight from './wallpapers/tide-night.webp?url'

/**
 * Glass wallpapers: original artwork, drawn as SVG (./wallpapers/*.svg) and
 * baked to WebP by scripts/bake-wallpapers.mjs, so no big blur is ever
 * rendered live. Entries follow the colour scheme through CSS variables
 * (theme.css), so one choice gives Day in light mode and Night in dark mode.
 * Lite mode shows a cheap gradient instead of the picture.
 *
 * `meta` per scheme: the menu-bar text colour that reads on the picture's top
 * strip (light = white text) and the picture's average colour, used by
 * "Tint window background with wallpaper colour" and the menu-bar background.
 */
export interface GlassWallpaper extends Wallpaper {
  meta: Record<Scheme, { menubar: 'light' | 'dark'; avg: string }>
}

const both = (menubar: 'light' | 'dark', avg: string) => ({ light: { menubar, avg }, dark: { menubar, avg } })

export const wallpapers: GlassWallpaper[] = [
  {
    id: 'strait',
    name: 'Strait',
    css: 'var(--g-wp-strait)',
    lite: 'var(--g-wp-strait-lite)',
    meta: { light: { menubar: 'dark', avg: '#e6c7ab' }, dark: { menubar: 'light', avg: '#3a2228' } },
  },
  {
    id: 'tide',
    name: 'Tide',
    css: 'var(--g-wp-tide)',
    lite: 'var(--g-wp-tide-lite)',
    meta: { light: { menubar: 'dark', avg: '#b3c8e6' }, dark: { menubar: 'light', avg: '#14294b' } },
  },
  { id: 'graphite', name: 'Graphite', css: 'var(--g-wp-graphite)', lite: 'var(--g-wp-graphite-lite)', meta: both('light', '#36373c') },
  {
    id: 'solid',
    name: 'Solid',
    css: 'var(--g-wp-solid)',
    lite: 'var(--g-wp-solid)',
    meta: { light: { menubar: 'dark', avg: '#dedde2' }, dark: { menubar: 'light', avg: '#1c1c1e' } },
  },
]

/** CSS for the picture variables, appended to theme.css (asset URLs only exist at build time). */
export const wallpaperCss = `:root[data-theme=glass]{--g-wp-strait:center/cover no-repeat url(${straitDay}) #e9d3c0;--g-wp-tide:center/cover no-repeat url(${tideDay}) #cfdcee;--g-wp-graphite:center/cover no-repeat url(${graphite}) #2c2d31}
:root[data-theme=glass][data-scheme=dark]{--g-wp-strait:center/cover no-repeat url(${straitNight}) #1a1219;--g-wp-tide:center/cover no-repeat url(${tideNight}) #0c1529}`
