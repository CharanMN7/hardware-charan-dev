/**
 * The Blog app's data: /data/posts.json (metadata, newest first) and
 * /data/posts/<slug>.json (the body Inkform rendered at build time). Both are
 * static files; responses are cached for the life of the page.
 */

export interface PostMeta {
  slug: string
  title: string
  date: string
  author: string | null
  tags: string[]
  description: string
  coverImage: string | null
  readingTime: number
}

export interface PostBody {
  slug: string
  /** `.fw-prose` HTML from @inkform/astro's renderContent. */
  html: string
  /** Rules for the inline styles moved out of `html` (Shiki colours). */
  css: string
}

let index: Promise<PostMeta[]> | null = null
const bodies = new Map<string, Promise<PostBody>>()

async function json<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: ${res.status}`)
  return (await res.json()) as T
}

export function loadPosts(): Promise<PostMeta[]> {
  index ??= json<PostMeta[]>('/data/posts.json').catch(e => {
    index = null
    throw e
  })
  return index
}

export function loadPost(slug: string): Promise<PostBody> {
  let p = bodies.get(slug)
  if (!p) {
    p = json<PostBody>(`/data/posts/${encodeURIComponent(slug)}.json`).catch(e => {
      bodies.delete(slug)
      throw e
    })
    bodies.set(slug, p)
  }
  return p
}

export function formatDate(date: string): string {
  if (!date) return ''
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(date))
}
