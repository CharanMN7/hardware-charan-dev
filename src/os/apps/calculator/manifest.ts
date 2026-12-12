import type { AppManifest } from '@os/core/types'

export default {
  id: 'calculator',
  name: 'Calculator',
  icon: 'calculator',
  load: () => import('./App'),
  size: { w: 264, h: 360 },
  minSize: { w: 240, h: 320 },
  resizable: false,
  pinned: 60,
  description: 'Add, subtract, multiply and divide, with memory keys',
  keywords: ['calc', 'math', 'numbers', 'arithmetic', 'sum', 'percent'],
} satisfies AppManifest
