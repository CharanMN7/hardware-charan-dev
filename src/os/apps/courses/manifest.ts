import type { AppManifest } from '@os/core/types'

export default {
  id: 'courses',
  name: 'Courses',
  icon: 'courses',
  load: () => import('./App'),
  size: { w: 1120, h: 720 },
  minSize: { w: 420, h: 360 },
  singleton: true,
  pinned: 13,
  desktop: true,
  description: 'Courses I wrote for myself: embedded systems and displays',
  keywords: ['learn', 'course', 'lessons', 'embedded', 'oled', 'ssd1306', 'esp32', 'electronics', 'fundamentals'],
} satisfies AppManifest
