import { site } from '@os/core/site'
import type { AppManifest } from '@os/core/types'

export default {
  id: 'blog',
  name: 'Blog',
  icon: 'blog',
  load: () => import('./App'),
  size: { w: 980, h: 640 },
  minSize: { w: 420, h: 320 },
  singleton: true,
  pinned: 25,
  desktop: true,
  description: site.blog?.description ?? `Posts from ${site.name}`,
  keywords: ['posts', 'articles', 'journal', 'notes', 'read', 'news'],
} satisfies AppManifest
