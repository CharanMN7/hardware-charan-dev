import type { ThemeManifest } from '@os/core/types'

export default {
  id: 'tron',
  name: 'Tron',
  preview: {
    background: 'linear-gradient(180deg, #000 0 58%, #062a30 58.5%, #010608)',
    accent: '#5ff2ff',
    chrome: 'rgb(2 9 12 / .9)',
  },
  themeColor: { light: '#000000', dark: '#000000' },
  load: () => import('./index'),
} satisfies ThemeManifest
