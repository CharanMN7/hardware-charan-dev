import type { ThemeManifest } from '@os/core/types'
import boot from './boot'

export default {
  id: 'tron',
  name: 'Tron',
  preview: {
    background: 'linear-gradient(180deg, #000 0 58%, #062a30 58.5%, #010608)',
    accent: '#5ff2ff',
    chrome: 'rgb(2 9 12 / .9)',
  },
  themeColor: boot.themeColor,
  load: () => import('./index'),
} satisfies ThemeManifest
