import type { AppManifest } from '@os/core/types'

export default {
  id: 'web',
  name: 'Web',
  names: { retro: 'Web', exp: 'Web', os7: 'Web', newos: 'Web' },
  icon: 'web',
  load: () => import('./App'),
  size: { w: 820, h: 560 },
  minSize: { w: 340, h: 300 },
  pinned: 20,
  desktop: true,
  description: 'Search the web and open your bookmarks',
  keywords: ['browser', 'internet', 'search', 'bookmarks', 'favorites', 'url', 'website'],
} satisfies AppManifest
