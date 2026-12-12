import type { AppManifest } from '@os/core/types'

export default {
  id: 'terminal',
  name: 'Terminal',
  names: { retro: 'Terminal', exp: 'Console', os7: 'Console', newos: 'Terminal' },
  icon: 'terminal',
  load: () => import('./App'),
  size: { w: 680, h: 420 },
  minSize: { w: 300, h: 180 },
  pinned: 40,
  description: 'A command line for your files: ls, cd, cat, open, theme, about…',
  keywords: ['shell', 'command', 'cli', 'console', 'prompt', 'cmd', 'bash', 'zsh'],
} satisfies AppManifest
