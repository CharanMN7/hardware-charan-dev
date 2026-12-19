import type { AppManifest } from '@os/core/types'

export default {
  id: 'projects',
  name: 'Projects',
  icon: 'projects',
  load: () => import('./App'),
  size: { w: 1040, h: 720 },
  minSize: { w: 380, h: 420 },
  singleton: true,
  pinned: 12.5,
  desktop: true,
  description: 'Things I built: how I built each one, step by step, with photos and 3D models',
  keywords: ['projects', 'builds', 'how to', 'guide', 'tutorial', 'steps', 'circuit', 'video', 'photos', '3d', 'model'],
} satisfies AppManifest
