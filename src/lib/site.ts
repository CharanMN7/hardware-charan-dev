/** Facts about the site, used by the layout, SEO tags, structured data and feeds. */

export const SITE = {
  name: 'Hardware with Charan',
  url: 'https://hardware.charan.dev',
  description:
    'Hardware with Charan is a website for electronics notes, projects, videos, courses, guides, and tutorials. Created by Charan Manikanta Nalla, and powered by devsForFun studio.',
  locale: 'en_US',
  /** The site's own accounts, linked in the footer. */
  social: [
    { label: 'Instagram', icon: 'instagram', href: 'https://instagram.com/hardware.charan.dev' },
    { label: 'YouTube', icon: 'youtube', href: 'https://www.youtube.com/@hardware-charan-dev' },
    { label: 'Linkedin', icon: 'linkedin', href: 'https://linkedin.com/in/charan-manikanta' },
    { label: 'Github', icon: 'github', href: 'https://github.com/hardware-charan-dev' },
    { label: 'X/Twitter', icon: 'x', href: 'https://x.com/CharanMNX/' },
  ],
} as const;

export const AUTHOR = {
  name: 'Charan Manikanta Nalla',
  url: 'https://charan.dev',
  /** Charan's own profiles, for structured data. */
  sameAs: ['https://charan.dev', 'https://www.linkedin.com/in/charan-manikanta', 'https://x.com/CharanMNX', 'https://github.com/CharanMN7'],
} as const;

export const STUDIO = { name: 'devsForFun studio', url: 'https://devsforfun.com' } as const;

/** An absolute URL on this site for a site-root path. */
export function absoluteUrl(path: string): string {
  return new URL(path, SITE.url).toString();
}

/** "Jan 15, 2026" from "2026-01-15", in UTC so the build machine's zone can't shift the day. */
export function formatDate(date: string): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(date));
}
