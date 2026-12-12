import type { AppManifest } from '@os/core/types'

/** Kitchen sink of every primitive: for theme work and visual regression checks (?app=gallery). */
export default {
  id: 'gallery',
  name: 'Controls',
  icon: 'app',
  load: () => import('./App'),
  size: { w: 760, h: 600 },
  minSize: { w: 360, h: 300 },
  singleton: true,
  launcher: false,
  description: 'Every control in the current theme',
  keywords: ['controls', 'kitchen sink', 'components', 'gallery'],
} satisfies AppManifest
