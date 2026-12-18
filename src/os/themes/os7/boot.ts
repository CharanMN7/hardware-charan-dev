import type { ThemeBoot } from '@os/core/types'

/**
 * What the page shows before this theme's code loads (the boot screen behind
 * the progress bar, per scheme) and the browser chrome colour. Read by the
 * manifest and, at build time, by src/os/astro/Desktop.astro's pre-paint
 * script; so no imports but types.
 */
export default {
  background: { light: '#1c4f8a' },
  themeColor: { light: '#1c4f8a' },
} satisfies ThemeBoot
