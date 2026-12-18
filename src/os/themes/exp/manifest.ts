import type { ThemeManifest } from '@os/core/types'
import boot from './boot'

export default {
  id: 'exp',
  name: 'exp',
  preview: { background: 'linear-gradient(180deg, #0B4DB5 0%, #2F7BDB 38%, #9CC8F1 60%, #6DBB3F 64%, #2C7A1E 100%)', accent: '#316AC5', chrome: '#0054E3' },
  // ActiveCaption: the installed window's own title bar continues the Luna caption.
  themeColor: boot.themeColor,
  load: () => import('./index'),
} satisfies ThemeManifest
