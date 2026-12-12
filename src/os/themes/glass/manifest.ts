import type { ThemeManifest } from '@os/core/types'

export default {
  id: 'glass',
  name: 'Glass',
  preview: {
    background: 'linear-gradient(160deg, #f6ebdd, #ead2bd 55%, #d9c2b4)',
    accent: '#0088ff',
    chrome: 'rgb(250 250 252 / .7)',
  },
  themeColor: { light: '#f2f2f2', dark: '#1e1e1e' },
  load: () => import('./index'),
} satisfies ThemeManifest
