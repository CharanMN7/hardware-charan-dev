import type { ThemeManifest } from '@os/core/types'
import boot from './boot'

/** Mac OS 9 (Platinum): the blue-violet desktop picture, a platinum window, the Lavender variation. */
export default {
  id: 'retro',
  name: 'retro',
  preview: { background: 'linear-gradient(160deg, #3a32a4, #17134f)', accent: '#000000', chrome: '#dddddd' },
  themeColor: boot.themeColor,
  load: () => import('./index'),
} satisfies ThemeManifest
