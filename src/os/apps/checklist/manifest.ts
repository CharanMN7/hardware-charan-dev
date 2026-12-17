import type { AppManifest } from '@os/core/types'

export default {
  id: 'checklist',
  name: 'Checklist',
  icon: 'checklist',
  load: () => import('./App'),
  size: { w: 372, h: 540 },
  resizable: false,
  bare: true,
  singleton: true,
  pinned: 15,
  desktop: true,
  description: 'Things I want to build, and the ones I already did',
  keywords: ['projects', 'ideas', 'todo', 'list', 'build', 'notepad', 'paper'],
} satisfies AppManifest
