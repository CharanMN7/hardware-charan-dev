import type { AppManifest } from '@os/core/types'

export default {
  id: 'viewer',
  name: 'Viewer',
  names: { retro: 'Picture Viewer', exp: 'Viewer', os7: 'Viewer', newos: 'Viewer' },
  icon: 'viewer',
  load: () => import('./App'),
  size: { w: 760, h: 540 },
  minSize: { w: 320, h: 240 },
  launcher: false,
  description: 'View pictures: zoom, pan and flip through a folder',
  keywords: ['image', 'picture', 'photo', 'preview', 'zoom'],
} satisfies AppManifest
