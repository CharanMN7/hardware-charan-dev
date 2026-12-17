import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { saveWindowArgs, useWindowMenus, useWindowTitle } from '@os/core/appkit'
import { useEnv } from '@os/core/env'
import { notify } from '@os/core/notify'
import { Icon } from '@os/core/themes'
import type { AppProps, MenuSpec } from '@os/core/types'
import { Button, Input, Sidebar, SidebarItem } from '@os/ui'
import { formatDate, loadPost, loadPosts, type PostBody, type PostMeta } from './data'
import '@inkform/framework/prose.css'
import './blog.css'

const ALL = '__all'
const SIZES = [0.9, 1, 1.12, 1.25] as const

/**
 * Blog: the site's posts in a three-pane reader (sources · posts · article),
 * like a mail or notes app. The article is the HTML Inkform rendered at build
 * time, styled by Inkform's prose CSS mapped onto the theme's tokens. The page
 * URL follows the open post (/blog/<slug>), so links can be shared.
 */
export default function Blog({ winId, args }: AppProps) {
  const phone = useEnv('form') === 'phone'
  const [posts, setPosts] = useState<PostMeta[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [tag, setTag] = useState<string>(ALL)
  const [query, setQuery] = useState('')
  const [slug, setSlug] = useState<string | null>(typeof args?.slug === 'string' ? args.slug : null)
  const [body, setBody] = useState<PostBody | null>(null)
  const [size, setSize] = useState(1)
  const articleRef = useRef<HTMLDivElement>(null)

  // A deep link or "open" from elsewhere while the window is already open.
  useEffect(() => {
    if (typeof args?.slug === 'string') setSlug(args.slug)
  }, [args?.slug])

  useEffect(() => {
    let live = true
    loadPosts().then(
      p => live && setPosts(p),
      () => live && setFailed(true),
    )
    return () => {
      live = false
    }
  }, [])

  // On a wide window, open the newest post when nothing is selected.
  useEffect(() => {
    if (!slug && posts?.length && !phone) setSlug(posts[0].slug)
  }, [posts, slug, phone])

  // A saved window or an old link can name a post that has since been taken down: back to the list.
  const gone = !!slug && !!posts && !posts.some(p => p.slug === slug)
  useEffect(() => {
    if (!gone) return
    setSlug(null)
    saveWindowArgs(winId, { slug: undefined })
    if (location.pathname.startsWith('/blog/')) history.replaceState(null, '', `/blog${location.search}`)
  }, [gone, winId])

  useEffect(() => {
    if (!slug || gone) {
      setBody(null)
      return
    }
    let live = true
    setBody(null)
    loadPost(slug).then(
      b => {
        if (!live) return
        setBody(b)
        articleRef.current?.scrollTo({ top: 0 })
      },
      () => live && notify({ title: 'Couldn’t open that post', icon: 'blog' }),
    )
    saveWindowArgs(winId, { slug })
    if (location.pathname !== `/blog/${slug}`) history.replaceState(null, '', `/blog/${slug}${location.search}`)
    return () => {
      live = false
    }
  }, [slug, gone, winId])

  // Closing the window takes the address bar back to the desktop.
  useEffect(
    () => () => {
      if (location.pathname.startsWith('/blog')) history.replaceState(null, '', `/${location.search}`)
    },
    [],
  )

  const tags = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of posts ?? []) for (const t of p.tags) counts.set(t, (counts.get(t) ?? 0) + 1)
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [posts])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (posts ?? []).filter(
      p => (tag === ALL || p.tags.includes(tag)) && (!q || p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)),
    )
  }, [posts, tag, query])

  const current = posts?.find(p => p.slug === slug) ?? null
  useWindowTitle(winId, current?.title ?? 'Blog')

  const menus = useMemo<MenuSpec[]>(
    () => [
      {
        label: 'File',
        items: [
          {
            label: 'Copy Link',
            shortcut: '⇧⌘C',
            disabled: !slug,
            onSelect: () => {
              void navigator.clipboard?.writeText(`${location.origin}/blog/${slug}`)
              notify({ title: 'Link copied', icon: 'link', duration: 2500 })
            },
          },
          { type: 'separator' },
          { label: 'RSS Feed', onSelect: () => window.open('/rss.xml', '_blank', 'noopener') },
        ],
      },
      {
        label: 'View',
        items: [
          { label: 'All Posts', checked: tag === ALL, onSelect: () => setTag(ALL) },
          { type: 'separator' },
          { label: 'Bigger Text', shortcut: '⌘+', disabled: size >= SIZES.length - 1, onSelect: () => setSize(s => Math.min(SIZES.length - 1, s + 1)) },
          { label: 'Smaller Text', shortcut: '⌘−', disabled: size <= 0, onSelect: () => setSize(s => Math.max(0, s - 1)) },
          { label: 'Actual Size', shortcut: '⌘0', disabled: size === 1, onSelect: () => setSize(1) },
        ],
      },
    ],
    [slug, tag, size],
  )
  useWindowMenus(winId, menus)

  const reading = phone && !!slug

  return (
    <div className="blog-wrap">
    <div className="blog-root" data-reading={reading || undefined} style={{ '--blog-scale': SIZES[size] } as CSSProperties}>
      {!phone && (
        <Sidebar label="Sources">
          <div className="os-sidebar-section">Blog</div>
          <SidebarItem icon="blog" label="All Posts" current={tag === ALL} onClick={() => setTag(ALL)} />
          {tags.length > 0 && <div className="os-sidebar-section">Tags</div>}
          {tags.map(([t, n]) => (
            <SidebarItem key={t} label={<span className="blog-tag">{t}<span className="blog-count">{n}</span></span>} current={tag === t} onClick={() => setTag(t)} />
          ))}
        </Sidebar>
      )}

      <section className="blog-list" aria-label="Posts" data-os-list>
        <div className="blog-search">
          <Input type="search" data-kind="search" placeholder="Search posts" value={query} onChange={e => setQuery(e.target.value)} aria-label="Search posts" />
        </div>
        <ul className="os-list blog-items" role="listbox" aria-label="Posts">
          {shown.map(p => (
            <li
              key={p.slug}
              className="os-list-item blog-item"
              role="option"
              aria-selected={p.slug === slug}
              tabIndex={0}
              onClick={() => setSlug(p.slug)}
              onKeyDown={e => e.key === 'Enter' && setSlug(p.slug)}
            >
              <span className="blog-item-title">{p.title}</span>
              <span className="blog-item-date">{formatDate(p.date)}</span>
              <span className="blog-item-desc">{p.description}</span>
            </li>
          ))}
          {posts && shown.length === 0 && <li className="blog-empty os-hint">{posts.length ? 'No posts match.' : 'No posts yet.'}</li>}
          {!posts && !failed && <li className="blog-empty os-hint">Loading…</li>}
          {failed && <li className="blog-empty os-hint">Couldn’t load the posts.</li>}
        </ul>
      </section>

      <article className="blog-reader" ref={articleRef} aria-label={current?.title ?? 'Article'}>
        {reading && (
          <div className="blog-back">
            <Button variant="ghost" onClick={() => setSlug(null)}>‹ Posts</Button>
          </div>
        )}
        {current && (
          <header className="blog-head">
            <h1 className="blog-title">{current.title}</h1>
            <p className="blog-meta">
              {[formatDate(current.date), `${current.readingTime} min read`, current.author].filter(Boolean).join(' · ')}
            </p>
            {current.tags.length > 0 && (
              <p className="blog-tags">
                {current.tags.map(t => (
                  <button key={t} type="button" className="blog-chip" onClick={() => setTag(t)}>
                    {t}
                  </button>
                ))}
              </p>
            )}
            {current.coverImage && <img className="blog-cover" src={current.coverImage} alt="" width={1200} height={675} loading="lazy" decoding="async" />}
          </header>
        )}
        {body ? (
          <>
            {body.css && <style>{body.css}</style>}
            <div className="blog-body" dangerouslySetInnerHTML={{ __html: body.html }} />
          </>
        ) : (
          slug && <p className="os-hint blog-loading">Loading…</p>
        )}
        {!slug && !phone && posts?.length === 0 && (
          <div className="blog-none">
            <Icon name="blog" size={64} />
            <p>No posts yet. New ones are on the way.</p>
          </div>
        )}
      </article>
    </div>
    </div>
  )
}
