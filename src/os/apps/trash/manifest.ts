import type { AppManifest } from '@os/core/types'

export default {
  id: 'trash',
  name: 'Trash',
  names: { retro: 'Trash', exp: 'Bin', os7: 'Bin', newos: 'Trash' },
  icon: 'trash-empty',
  load: () => import('./App'),
  size: { w: 660, h: 420 },
  minSize: { w: 320, h: 240 },
  singleton: true,
  launcher: true,
  desktop: true,
  description: 'Put back or permanently delete things you moved to the trash',
  keywords: ['trash', 'recycle bin', 'deleted', 'restore', 'empty'],
} satisfies AppManifest
