/**
 * Facts about the site for its own pages and structured data, read from
 * src/site/config.ts (the one place they are written).
 */
import { site } from '@os/core/site';

export const SITE = { name: site.name, url: site.url, description: site.description, locale: site.locale ?? 'en_US' } as const;

export const AUTHOR = {
  name: site.author?.name ?? site.name,
  url: site.author?.url ?? site.url,
  sameAs: site.author?.sameAs ?? [],
} as const;

/** An absolute URL on this site for a site-root path. */
export function absoluteUrl(path: string): string {
  return new URL(path, SITE.url).toString();
}

/** "Jan 15, 2026" from "2026-01-15", in UTC so the build machine's zone can't shift the day. */
export function formatDate(date: string): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(date));
}
