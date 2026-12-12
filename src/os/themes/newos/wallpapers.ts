import type { Wallpaper } from '@os/core/types'

/**
 * Wallpapers follow the colour scheme through theme.css variables, so a
 * choice never leaves a light picture behind dark-mode labels. "Haze" (light)
 * / "Dusk" (dark) is the signature mesh with grain; "Aurora" is the same
 * palette drawn by the optional WebGPU shader (Wallpaper motion).
 */
const lite = 'var(--nos-wp-lite)'
export const wallpapers: Wallpaper[] = [
  { id: 'haze', name: 'Haze · Dusk', css: 'var(--nos-wp-haze)', lite },
  { id: 'aurora', name: 'Aurora (motion)', css: 'var(--nos-wp-haze)', lite, live: 'aurora' },
  { id: 'zinc', name: 'Zinc', css: 'var(--nos-wp-zinc)', lite },
  { id: 'solid', name: 'Solid', css: lite, lite },
]
