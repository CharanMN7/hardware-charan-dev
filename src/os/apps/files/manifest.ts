import type { AppManifest } from '@os/core/types'

export default {
  id: 'files',
  name: 'Files',
  names: { retro: 'Disk', exp: 'Files', os7: 'Computer', newos: 'Files' },
  icon: 'files',
  load: () => import('./App'),
  size: { w: 720, h: 460 },
  minSize: { w: 340, h: 260 },
  pinned: 10,
  desktop: true,
  description: 'Browse, organise and import your files',
  keywords: ['files', 'folders', 'documents', 'pictures', 'browse', 'import', 'disk'],
} satisfies AppManifest
