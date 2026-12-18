import type { ThemeManifest } from '@os/core/types'
import boot from './boot'

export default {
  id: 'os7',
  name: 'OS 7',
  preview: {
    background: 'radial-gradient(120% 80% at 62% 38%, rgb(140 225 255 / .55), transparent 55%), linear-gradient(160deg, #0B4F9C 0%, #1477C9 38%, #1A9BE0 58%, #0D5FAE 100%)',
    accent: '#3399FF',
    chrome: 'linear-gradient(#5D86B0, #2C4E73)',
  },
  // The glass caption over the default wallpaper, as an installed window's title bar shows it.
  themeColor: boot.themeColor,
  load: () => import('./index'),
} satisfies ThemeManifest
