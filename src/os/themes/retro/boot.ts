import type { ThemeBoot } from '@os/core/types'

/**
 * What the page shows before this theme's code loads (the boot screen behind
 * the progress bar, per scheme) and the browser chrome colour. Read by the
 * manifest and, at build time, by src/os/astro/Desktop.astro's pre-paint
 * script; so no imports but types. Mac OS 9 had no dark mode: light only.
 * The background is the default desktop picture's own colour; the chrome is
 * the platinum menu bar.
 */
export default {
  background: { light: '#2d2890' },
  themeColor: { light: '#dddddd' },
} satisfies ThemeBoot
