import type { AppManifest } from '@os/core/types'

export default {
  id: 'parts',
  name: 'Parts Cabinet',
  icon: 'parts',
  load: () => import('./App'),
  size: { w: 1100, h: 700 },
  minSize: { w: 420, h: 360 },
  singleton: true,
  pinned: 12,
  desktop: true,
  description: 'Every part on my bench, in a cabinet of drawers',
  keywords: ['parts', 'inventory', 'components', 'esp32', 'sensors', 'displays', 'bench', 'cabinet', 'drawers'],
} satisfies AppManifest
