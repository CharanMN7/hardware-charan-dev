import { site } from '@os/core/site'
import type { AppManifest } from '@os/core/types'

/** With a site panel (SiteConfig.aboutPanel) About is "About This Site"; os shows its system panel. */
const panel = !!site.aboutPanel

export default {
  id: 'about',
  name: site.about,
  ...(panel ? {} : { names: { retro: 'About This Computer', exp: 'System', os7: 'System', newos: site.about } }),
  icon: 'about',
  load: () => import('./App'),
  size: panel ? { w: 300, h: 452 } : { w: 420, h: 360 },
  resizable: false,
  singleton: true,
  description: panel ? 'Who made this, what it runs on, and a tiny activity monitor' : 'Version, memory and frame-rate monitor',
  keywords: panel ? ['about', 'author', 'system', 'memory', 'performance', 'fps'] : ['system', 'memory', 'performance', 'fps', 'activity'],
} satisfies AppManifest
