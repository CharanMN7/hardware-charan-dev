import type { AppManifest } from '@os/core/types'

export default {
  id: 'resources',
  name: 'Resources',
  icon: 'resources',
  load: () => import('./App'),
  size: { w: 820, h: 560 },
  minSize: { w: 380, h: 300 },
  singleton: true,
  pinned: 11,
  desktop: true,
  description: 'Places I learn from, and why I like each one',
  keywords: ['links', 'learn', 'hackster', 'competitions', 'contests', 'communities', 'electronics'],
} satisfies AppManifest
