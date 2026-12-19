import type { SiteConfig } from '@os/core/site'

const LINKS = [
  { label: 'Instagram', href: 'https://instagram.com/hardware.charan.dev' },
  { label: 'YouTube', href: 'https://www.youtube.com/@hardware-charan-dev' },
  { label: 'GitHub', href: 'https://github.com/hardware-charan-dev' },
  { label: 'X', href: 'https://x.com/CharanMNX/' },
  { label: 'LinkedIn', href: 'https://linkedin.com/in/charan-manikanta' },
]

/**
 * hardware.charan.dev: the os engine (src/os, synced from github.com/devsForFun/os)
 * with Charan's hardware apps (src/site/apps: Parts Cabinet, Projects, Courses,
 * Checklist, Resources). Everything here is what makes this site differ from os.devsforfun.com
 * and swe.charan.dev. See .claude/skills/os-desktop/reference/sites.md.
 */
export default {
  id: 'hardware',
  name: 'Hardware with Charan',
  about: 'About This Site',
  url: 'https://hardware.charan.dev',
  description:
    'Hardware with Charan is a website for electronics notes, projects, videos, courses, guides, and tutorials. Created by Charan Manikanta Nalla, and powered by devsForFun studio.',
  locale: 'en_US',
  author: {
    name: 'Charan Manikanta Nalla',
    url: 'https://charan.dev',
    sameAs: ['https://charan.dev', 'https://www.linkedin.com/in/charan-manikanta', 'https://x.com/CharanMNX', 'https://github.com/CharanMN7'],
  },
  twitter: '@CharanMNX',
  blog: { title: 'Blog', description: 'Electronics and hardware notes from the ground up. By a builder.' },

  theme: 'glass',

  apps: {
    // Charan: no Paint here (19 Dec 2026), and no web browser (15 Dec 2026).
    exclude: ['paint', 'web'],
    overrides: {
      blog: { pinned: 10, description: 'Notes on learning electronics and hardware, from the ground up', keywords: ['posts', 'articles', 'journal', 'notes', 'read', 'electronics', 'hardware'] },
      gallery: { pinned: 14 },
      settings: { description: 'Appearance, accent colour, glass, wallpaper, Dock and performance' },
    },
  },

  welcome: {
    note: `Welcome to Hardware with Charan.

This desktop is a learning journal about electronics and hardware.
- Parts Cabinet has every part on my bench. Some open as 3D models you can take apart.
- Projects has my builds and how each one was made, and the ones on the way.
- Courses has the courses I wrote for myself.
- Checklist has the projects I want to build. The arrow after each opens its page.
- Resources has the places I learn from.
- Blog has the posts.
- Terminal knows a few tricks: try ohm, resistor and led.
- Make it yours in Settings: light or dark, accent colour, glass, wallpaper.

This is a real file, saved in your browser on this device. Nothing here is uploaded anywhere.`,
    toast: { title: 'Welcome to Hardware with Charan', body: 'A learning journal you can poke around in. Make it yours in Settings.' },
    /**
     * What a first-time visitor sees: the Parts Cabinet, the Gallery just in front
     * of its edge, and the Checklist lying on top of both. On phones and tablets
     * apps open full screen, the Checklist in front and the others behind it.
     */
    firstVisit(os) {
      const parts = os.openApp('parts')
      const gallery = os.openApp('gallery')
      const checklist = os.openApp('checklist')
      if (os.form !== 'desktop' || !gallery || !parts || !checklist) return
      const a = os.area()
      const pad = 16
      // Leave the desktop icons (two columns on the right) uncovered when there is room.
      const room = a.w - pad * 2 - (a.w >= 1180 ? 190 : 0)
      const clamp = (n: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, n)))
      // From 720 px wide the Cabinet keeps its sidebar.
      const pw = room >= 1150 ? clamp(room * 0.6, 720, 1000) : clamp(room * 0.56, 560, 720)
      const ph = clamp(a.h - pad * 2 - 36, 420, 680)
      const gw = clamp(room * 0.48, 420, 760)
      const gh = clamp(a.h * 0.6, 340, 540)
      const gx = a.x + pad + room - gw
      os.place(parts, { x: a.x + pad, y: a.y + pad, w: pw, h: ph })
      os.place(gallery, { x: gx, y: a.y + pad + 28, w: gw, h: gh })
      const sheet = os.size(checklist)
      if (sheet) os.place(checklist, { x: gx + Math.round(gw * 0.36), y: a.y + a.h - sheet.h + 18, w: sheet.w, h: sheet.h })
    },
  },

  terminal: {
    host: 'hardware',
    shell: 'hwsh',
    logo: String.raw`  ┌┬┬┬┬┐
 ─┤ hw ├─
 ─┤    ├─
  └┴┴┴┴┘`,
    about: [
      ['OS', 'Hardware with Charan, a learning journal'],
      ['Author', 'Charan Manikanta Nalla'],
    ],
    copyright: '(C) Hardware with Charan.',
    commands: () => import('./terminal'),
  },

  start: { top: ['blog', 'parts'], sub: { blog: 'Read the posts', parts: 'Every part on the bench' }, user: 'Hardware with Charan' },

  gallery: { description: 'Photos by Charan: the bench, the builds and everything around them.' },

  aboutPanel: {
    title: 'Hardware with Charan',
    subtitle: 'A public learning journal',
    specs: [
      ['Author', 'Charan Manikanta Nalla'],
      ['Studying', 'Circuits, PCBs, firmware'],
      ['Built with', 'Astro, React, Inkform'],
      ['Runs on', 'Cloudflare'],
    ],
    moreInfo: { href: 'https://charan.dev' },
    links: LINKS,
    legal: 'Made by devsForFun studio. Not affiliated with any computer maker.',
  },
} satisfies SiteConfig
