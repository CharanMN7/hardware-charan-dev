import type { AppManifest } from '@os/core/types'

export default {
  id: 'paint',
  name: 'Paint',
  names: { retro: 'Paint', exp: 'Paint', os7: 'Paint', newos: 'Paint' },
  icon: 'paint',
  load: () => import('./App'),
  size: { w: 860, h: 620 },
  minSize: { w: 380, h: 340 },
  pinned: 50,
  description: 'Draw and edit pictures: brushes, shapes, fill, text',
  keywords: ['paint', 'draw', 'picture', 'image', 'sketch', 'brush', 'pencil', 'bitmap'],
} satisfies AppManifest
