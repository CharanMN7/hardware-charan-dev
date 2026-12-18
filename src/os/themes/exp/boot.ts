import type { ThemeBoot } from '@os/core/types'

/**
 * What the page shows before this theme's code loads (the boot screen behind
 * the progress bar, per scheme) and the browser chrome colour. Read by the
 * manifest and, at build time, by src/os/astro/Desktop.astro's pre-paint
 * script; so no imports but types.
 */
export default {
  background: { light: '#3a6ea5' },
  themeColor: { light: '#0054E3' },
} satisfies ThemeBoot
