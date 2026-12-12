import type { AppManifest } from '@os/core/types'

export default {
  id: 'notes',
  name: 'Notes',
  icon: 'notes',
  load: () => import('./App'),
  size: { w: 720, h: 480 },
  minSize: { w: 380, h: 260 },
  pinned: 30,
  desktop: false,
  description: 'Write and edit plain-text notes in Documents',
  keywords: ['text', 'editor', 'write', 'txt', 'markdown', 'md', 'json', 'memo'],
} satisfies AppManifest
