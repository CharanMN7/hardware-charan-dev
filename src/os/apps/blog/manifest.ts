import type { AppManifest } from '@os/core/types'

export default {
  id: 'blog',
  name: 'Blog',
  icon: 'blog',
  load: () => import('./App'),
  size: { w: 980, h: 640 },
  minSize: { w: 420, h: 320 },
  singleton: true,
  pinned: 10,
  desktop: true,
  description: 'Notes on learning electronics and hardware, from the ground up',
  keywords: ['posts', 'articles', 'journal', 'notes', 'read', 'electronics', 'hardware'],
} satisfies AppManifest
