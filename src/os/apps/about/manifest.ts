import type { AppManifest } from '@os/core/types'

export default {
  id: 'about',
  name: 'About This Site',
  icon: 'about',
  load: () => import('./App'),
  size: { w: 300, h: 452 },
  resizable: false,
  singleton: true,
  description: 'Who made this, what it runs on, and a tiny activity monitor',
  keywords: ['about', 'author', 'charan', 'system', 'memory', 'performance', 'fps'],
} satisfies AppManifest
