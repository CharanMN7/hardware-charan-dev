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
  description: 'Links I use to learn electronics, PCBs and firmware',
  keywords: ['links', 'learn', 'pcb', 'kicad', 'arduino', 'esp32', 'books', 'communities'],
} satisfies AppManifest
