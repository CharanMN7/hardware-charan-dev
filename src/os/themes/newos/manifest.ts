import type { ThemeManifest } from '@os/core/types'
import boot from './boot'

export default {
  id: 'newos',
  name: 'new os',
  preview: { background: 'radial-gradient(60% 55% at 12% 18%, #c4d8ff, transparent 70%), radial-gradient(50% 50% at 88% 22%, #f2d3ee, transparent 70%), radial-gradient(70% 60% at 72% 92%, #bfeff2, transparent 70%), #f1f1f5', accent: '#18181b', chrome: '#ffffff' },
  themeColor: boot.themeColor,
  load: () => import('./index'),
} satisfies ThemeManifest
