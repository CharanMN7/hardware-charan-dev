import type { AppManifest } from '@os/core/types'

export default {
  id: 'clock',
  name: 'Clock',
  names: { retro: 'Alarm Clock' },
  icon: 'clock',
  load: () => import('./App'),
  size: { w: 420, h: 420 },
  minSize: { w: 320, h: 360 },
  singleton: true,
  pinned: 70,
  description: 'Analog clock, calendar, timer and stopwatch',
  keywords: ['time', 'date', 'calendar', 'timer', 'countdown', 'stopwatch', 'alarm', 'month'],
} satisfies AppManifest
