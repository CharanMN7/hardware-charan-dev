/** Address-bar parsing for the Web app. Only http(s) ever leaves this module. */

/** "example.com", "en.wikipedia.org/wiki/X", "localhost:5190" — no spaces, a dotted host with a letter TLD, or localhost / an IPv4. */
const HOSTLIKE = /^(?:localhost|(?:[\w-]+\.)+[a-z][a-z0-9-]{1,62}|\d{1,3}(?:\.\d{1,3}){3})(?::\d{1,5})?(?:[/?#]\S*)?$/i

/** A safe http(s) URL for anything that looks like an address, else null. */
export function siteUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const s = raw.trim()
  if (!s) return null
  try {
    if (/^https?:\/\//i.test(s)) return new URL(s).href
    if (!/\s/.test(s) && HOSTLIKE.test(s)) return new URL(`${/^(localhost|\d)/i.test(s) ? 'http' : 'https'}://${s}`).href
  } catch {
    /* not a URL */
  }
  return null
}

/** What the address bar should open: the address itself, or a search for the text. */
export function addressToUrl(raw: string, searchUrl: string): string | null {
  const s = raw.trim()
  if (!s) return null
  const direct = siteUrl(s)
  if (direct) return direct
  const engine = siteUrl(searchUrl) ? searchUrl : 'https://duckduckgo.com/?q=%s'
  return engine.includes('%s') ? engine.replace('%s', encodeURIComponent(s)) : engine + encodeURIComponent(s)
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export const ENGINES: { name: string; url: string }[] = [
  { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=%s' },
  { name: 'Google', url: 'https://www.google.com/search?q=%s' },
  { name: 'Bing', url: 'https://www.bing.com/search?q=%s' },
  { name: 'Brave', url: 'https://search.brave.com/search?q=%s' },
  { name: 'Startpage', url: 'https://www.startpage.com/do/search?q=%s' },
]

export function engineName(searchUrl: string): string {
  return ENGINES.find(e => e.url === searchUrl)?.name ?? hostOf(searchUrl)
}

/** Open in a real browser tab, detached from os (no opener, no referrer). */
export function openInTab(url: string) {
  const safe = siteUrl(url)
  if (safe) window.open(safe, '_blank', 'noopener,noreferrer')
}

/** The os web helper (an optional browser extension) marks os's page when installed. */
export const hasWebHelper = () => typeof document !== 'undefined' && document.documentElement.dataset.osWebHelper === '1'

export const WEB_HELPER_ZIP = '/downloads/os-web-helper.zip'

/**
 * A version of the address that can be shown in a frame without the helper.
 * YouTube refuses to be framed, but its own embed player is made for it.
 */
export function embeddable(url: string): string {
  try {
    const u = new URL(url)
    const host = u.hostname.replace(/^(www|m)\./, '')
    let id: string | null = null
    if (host === 'youtube.com' && u.pathname === '/watch') id = u.searchParams.get('v')
    else if (host === 'youtube.com' && /^\/(shorts|live)\//.test(u.pathname)) id = u.pathname.split('/')[2] ?? null
    else if (host === 'youtu.be') id = u.pathname.slice(1)
    if (id && /^[\w-]{6,20}$/.test(id)) {
      const t = parseInt(u.searchParams.get('t') ?? '', 10)
      return `https://www.youtube-nocookie.com/embed/${id}${t > 0 ? `?start=${t}` : ''}`
    }
  } catch {
    /* not a URL */
  }
  return url
}
