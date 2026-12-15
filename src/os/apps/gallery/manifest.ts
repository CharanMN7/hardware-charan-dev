import type { AppManifest } from '@os/core/types'

export default {
  id: 'gallery',
  name: 'Gallery',
  icon: 'gallery',
  load: () => import('./App'),
  size: { w: 900, h: 620 },
  minSize: { w: 340, h: 320 },
  singleton: true,
  pinned: 14,
  desktop: true,
  description: 'Photos by Charan',
  keywords: ['photos', 'pictures', 'images', 'camera', 'album'],
} satisfies AppManifest
