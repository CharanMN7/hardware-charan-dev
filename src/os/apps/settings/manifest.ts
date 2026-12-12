import type { AppManifest } from '@os/core/types'

export default {
  id: 'settings',
  name: 'Settings',
  names: { retro: 'Control Panels', exp: 'Settings', os7: 'Settings', newos: 'Settings' },
  icon: 'settings',
  load: () => import('./App'),
  size: { w: 720, h: 520 },
  minSize: { w: 420, h: 320 },
  singleton: true,
  pinned: 90,
  desktop: true,
  description: 'Themes, wallpaper, performance mode, make os your desktop',
  keywords: ['theme', 'wallpaper', 'performance', 'appearance', 'dark mode', 'preferences'],
} satisfies AppManifest
