import type { ThemeManifest } from '@os/core/types'
import boot from './boot'

/** 50% gray: the 1-bit desktop checkerboard (a 2x2 tile). */
const gray = `#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='2' height='2'%3E%3Cpath d='M0 0h1v1H0zM1 1h1v1H1z'/%3E%3C/svg%3E") 0 0 / 2px 2px`

export default {
  id: 'retro',
  name: 'retro',
  preview: { background: gray, accent: '#000000', chrome: '#ffffff' },
  themeColor: boot.themeColor,
  load: () => import('./index'),
} satisfies ThemeManifest
