import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as RKeyboardEvent } from 'react'
import { loadLibrary, PHOTOS_URL, source, type Photo } from '@os/apps/gallery/library'
import { saveWindowArgs, useAddress, useWindowMenus, useWindowTitle, useWindowVisible } from '@os/core/appkit'
import { notify } from '@os/core/notify'
import { appStyle } from '@os/core/styles'
import { Icon } from '@os/core/themes'
import type { AppProps, MenuSpec } from '@os/core/types'
import { openApp } from '@os/core/wm'
import { Button, Segmented, Sym, TabPanel, Tabs, Toolbar, ToolbarButton, ToolbarGroup } from '@os/ui'
import { PARTS } from '@/data/parts'
import type { ProjectMeta, ProjectPhoto } from '@/lib/projects'
import { hasModel } from '@site/models'
import ModelView, { CubeGlyph } from '@site/models/ModelView'
import css from './projects.css?inline'

appStyle('projects', css)

type Tab = 'how' | 'gallery'
type Library = Map<string, Photo>

const partName = new Map(PARTS.map((p) => [p.id, p.name]))
const month = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const when = (iso: string) => month.format(new Date(`${iso}T00:00:00Z`))

let index: Promise<ProjectMeta[]> | null = null
function loadProjects() {
  index ??= fetch('/data/projects.json')
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status))
      return r.json() as Promise<ProjectMeta[]>
    })
    .catch((e) => {
      index = null
      throw e
    })
  return index
}
const bodies = new Map<string, Promise<string>>()
function loadBody(slug: string) {
  let b = bodies.get(slug)
  if (!b) {
    b = fetch(`/data/projects/${slug}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status))
        return r.json() as Promise<{ html: string }>
      })
      .then((d) => d.html)
    b.catch(() => bodies.delete(slug))
    bodies.set(slug, b)
  }
  return b
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/**
 * A picture from the project's front matter: a photo library id (sharp copies by
 * width, with its blurred preview while it loads) or a plain URL.
 */
function Pic({ p, lib, width, className, eager }: { p: ProjectPhoto; lib: Library | null; width: number; className?: string; eager?: boolean }) {
  const ph = p.photo ? lib?.get(p.photo) : undefined
  const common = { className, alt: p.alt, draggable: false, decoding: 'async' as const, loading: eager ? undefined : ('lazy' as const) }
  if (p.src) return <img {...common} src={p.src} />
  if (ph)
    return (
      <img
        {...common}
        {...source(ph, width)}
        width={ph.w}
        height={ph.h}
        style={{ backgroundColor: ph.color, backgroundImage: `url(${ph.blur})`, backgroundSize: 'cover' }}
      />
    )
  return <img {...common} src={`${PHOTOS_URL}/${p.photo}/${width > 800 ? 1200 : 800}.webp`} />
}

/**
 * Projects: what Charan built. The list is cards; a project opens on its big
 * photo (switch to the take-apart 3D model when it has one), then How to (the
 * video first, then the steps) and Gallery. Data from /data/projects.json (the
 * build reads content/projects/*.md); photos from the photo library. The page
 * URL follows the project (/projects/<slug>).
 */
export default function Projects({ winId, args }: AppProps) {
  const visible = useWindowVisible(winId)
  const [list, setList] = useState<ProjectMeta[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [lib, setLib] = useState<Library | null>(null)
  const [slug, setSlug] = useState<string | null>(typeof args?.slug === 'string' ? args.slug : null)
  const [tab, setTab] = useState<Tab>(args?.tab === 'gallery' ? 'gallery' : 'how')
  const [mode, setMode] = useState<'2d' | '3d'>('2d')
  const [html, setHtml] = useState<string | null>(null)
  const [lightbox, setLightbox] = useState<number | null>(null)
  const scroller = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let live = true
    loadProjects().then(
      (l) => live && setList(l),
      () => live && setFailed(true),
    )
    // Photo sizes and previews; without the library the pictures still load, just plainer.
    loadLibrary().then(
      (photos) => live && setLib(new Map(photos.map((p) => [p.id, p]))),
      () => {},
    )
    return () => {
      live = false
    }
  }, [])

  // Deep links while the window is open (/projects/<slug> from another page, Spotlight).
  useEffect(() => {
    if (typeof args?.slug === 'string') setSlug(args.slug)
  }, [args?.slug])

  const project = (slug && list?.find((p) => p.slug === slug)) || null
  // A link to a project that isn't there (any more): back to the list.
  useEffect(() => {
    if (list && slug && !project) setSlug(null)
  }, [list, slug, project])

  useEffect(() => {
    saveWindowArgs(winId, { slug: slug ?? undefined, tab })
  }, [slug, tab, winId])
  useAddress(project ? `/projects/${project.slug}` : '/projects')
  useWindowTitle(winId, project ? `${project.title} — Projects` : 'Projects')

  // Opening a project: its How-to, the photo first, back at the top.
  useEffect(() => {
    setHtml(null)
    setMode('2d')
    setLightbox(null)
    scroller.current?.scrollTo({ top: 0 })
    if (!project) return
    let live = true
    loadBody(project.slug).then(
      (h) => live && setHtml(h),
      () => live && setHtml(''),
    )
    return () => {
      live = false
    }
  }, [project])

  const open = useCallback((s: string | null) => {
    setSlug(s)
    setTab('how')
  }, [])
  const step = useCallback(
    (d: number) => {
      if (!list?.length) return
      const i = list.findIndex((p) => p.slug === slug)
      open(list[(i + d + list.length) % list.length].slug)
    },
    [list, slug, open],
  )
  const copyLink = async () => {
    if (!project) return
    const ok = await copy(`${location.origin}/projects/${project.slug}`)
    notify({ title: ok ? 'Link copied' : 'Couldn’t copy', icon: 'link', duration: 2500 })
  }

  const model = project && hasModel(project.model) ? project.model : null
  const menus = useMemo<MenuSpec[]>(
    () => [
      {
        label: 'File',
        items: [{ label: 'Copy Link to Project', disabled: !project, onSelect: () => void copyLink() }],
      },
      {
        label: 'View',
        items: [
          { label: 'How to', shortcut: '⌘1', checked: tab === 'how', disabled: !project, onSelect: () => setTab('how') },
          { label: 'Gallery', shortcut: '⌘2', checked: tab === 'gallery', disabled: !project, onSelect: () => setTab('gallery') },
          { type: 'separator' },
          { label: 'Photo', checked: mode === '2d', disabled: !model || !project?.hero, onSelect: () => setMode('2d') },
          { label: '3D Model', checked: mode === '3d', disabled: !model || !project?.hero, onSelect: () => setMode('3d') },
        ],
      },
      {
        label: 'Go',
        items: [
          { label: 'All Projects', disabled: !project, onSelect: () => open(null) },
          { type: 'separator' },
          { label: 'Previous Project', shortcut: '⌘[', disabled: !list?.length, onSelect: () => step(-1) },
          { label: 'Next Project', shortcut: '⌘]', disabled: !list?.length, onSelect: () => step(1) },
        ],
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project, tab, mode, model, list, step, open],
  )
  useWindowMenus(winId, menus)

  const onKey = (e: RKeyboardEvent) => {
    const mod = e.metaKey || e.ctrlKey
    if (mod && project && (e.key === '1' || e.key === '2')) {
      e.preventDefault()
      setTab(e.key === '1' ? 'how' : 'gallery')
    } else if (mod && (e.key === '[' || e.key === ']')) {
      e.preventDefault()
      step(e.key === ']' ? 1 : -1)
    } else if (e.key === 'Escape' && project && lightbox === null) {
      open(null)
    }
  }

  return (
    <div className="prj-root" onKeyDown={onKey}>
      <Toolbar label="Projects">
        {project ? (
          <>
            <ToolbarButton sym="chevron-left" className="prj-back" onClick={() => open(null)}>
              All Projects
            </ToolbarButton>
            <span className="prj-spacer" />
            <ToolbarButton sym="link" aria-label="Copy link to this project" onClick={() => void copyLink()} />
            {list && list.length > 1 && (
              <ToolbarGroup label="Browse projects">
                <ToolbarButton sym="chevron-left" aria-label="Previous project" onClick={() => step(-1)} />
                <ToolbarButton sym="chevron-right" aria-label="Next project" onClick={() => step(1)} />
              </ToolbarGroup>
            )}
          </>
        ) : (
          <>
            <span className="prj-toolbar-title">Projects</span>
            <span className="prj-spacer" />
            {list && list.length > 0 && <span className="prj-count">{list.length === 1 ? '1 project' : `${list.length} projects`}</span>}
          </>
        )}
      </Toolbar>

      <div className="prj-scroll" ref={scroller}>
        {failed ? (
          <div className="prj-empty">
            <p className="os-hint">The projects couldn’t load. Check the connection and open Projects again.</p>
          </div>
        ) : !list ? (
          <div className="prj-empty">
            <p className="os-hint">Opening the projects…</p>
          </div>
        ) : project ? (
          <ProjectPage
            key={project.slug}
            project={project}
            lib={lib}
            model={model}
            mode={mode}
            setMode={setMode}
            tab={tab}
            setTab={setTab}
            html={html}
            active={visible}
            onPhoto={setLightbox}
          />
        ) : list.length === 0 ? (
          <div className="prj-empty prj-none">
            <span className="prj-none-icon" aria-hidden>
              <Icon name="projects" size={64} />
            </span>
            <h1 className="prj-none-title">No projects yet</h1>
            <p className="prj-none-text">The first builds are on the Checklist. Each one shows up here once it’s built, with how it was made.</p>
            <Button onClick={() => openApp('checklist')}>Open the Checklist</Button>
          </div>
        ) : (
          <ProjectList list={list} lib={lib} onOpen={open} />
        )}
      </div>

      {project && lightbox !== null && project.gallery[lightbox] && (
        <Lightbox
          photos={project.gallery}
          at={lightbox}
          lib={lib}
          onMove={(i) => setLightbox((i + project.gallery.length) % project.gallery.length)}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  )
}

function ProjectList({ list, lib, onOpen }: { list: ProjectMeta[]; lib: Library | null; onOpen(slug: string): void }) {
  return (
    <div className="prj-lib">
      <div className="prj-grid" role="list" aria-label="Projects">
        {list.map((p) => (
          <button key={p.slug} type="button" role="listitem" className="prj-card" onClick={() => onOpen(p.slug)}>
            <span className="prj-card-pic">
              {p.hero ? (
                <Pic p={p.hero} lib={lib} width={360} />
              ) : (
                <span className="prj-card-blank" aria-hidden>
                  <Icon name="projects" size={40} />
                </span>
              )}
              <span className="prj-badges">
                {hasModel(p.model) && (
                  <span className="prj-badge">
                    <CubeGlyph /> 3D
                  </span>
                )}
                {p.video && (
                  <span className="prj-badge">
                    <Sym name="play" /> Video
                  </span>
                )}
              </span>
            </span>
            <span className="prj-card-body">
              <span className="prj-card-title">{p.title}</span>
              <span className="prj-card-sum">{p.summary}</span>
              <span className="prj-card-meta">
                {p.status === 'building' && <span className="prj-status">Building</span>}
                <span>{when(p.date)}</span>
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

function ProjectPage({
  project: p,
  lib,
  model,
  mode,
  setMode,
  tab,
  setTab,
  html,
  active,
  onPhoto,
}: {
  project: ProjectMeta
  lib: Library | null
  model: string | null
  mode: '2d' | '3d'
  setMode(m: '2d' | '3d'): void
  tab: Tab
  setTab(t: Tab): void
  html: string | null
  active: boolean
  onPhoto(i: number): void
}) {
  // Without a photo, the model is the picture; with neither, the page starts at the title.
  const show3d = !!model && (mode === '3d' || !p.hero)
  return (
    <article className="prj-page" aria-label={p.title}>
      {(p.hero || model) && (
        <div className="prj-hero" data-mode={show3d ? '3d' : '2d'}>
          {show3d ? (
            <ModelView
              model={model!}
              label={p.title}
              wheel="modifier"
              active={active}
              fallback={p.hero ? <Pic p={p.hero} lib={lib} width={1400} eager /> : undefined}
            />
          ) : (
            p.hero && <Pic p={p.hero} lib={lib} width={1400} className="prj-hero-pic" eager />
          )}
          {model && p.hero && (
            <div className="prj-hero-toggle">
              <Segmented
                label="Picture"
                value={mode}
                onChange={setMode}
                options={[
                  { id: '2d', label: '2D' },
                  { id: '3d', label: '3D' },
                ]}
              />
            </div>
          )}
        </div>
      )}

      <header className="prj-head">
        <h1 className="prj-title">{p.title}</h1>
        <p className="prj-sum">{p.summary}</p>
        <p className="prj-meta">
          {p.status === 'building' && <span className="prj-status">Still building</span>}
          <span className="prj-date">{when(p.date)}</span>
          {p.parts.map((id) => (
            <button key={id} type="button" className="prj-chip" onClick={() => openApp('parts', { id })}>
              {partName.get(id) ?? id}
            </button>
          ))}
        </p>
      </header>

      <div className="prj-tabs">
        <Tabs
          label="Project"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'how', label: 'How to' },
            { id: 'gallery', label: p.gallery.length ? `Gallery (${p.gallery.length})` : 'Gallery' },
          ]}
        />
      </div>

      {tab === 'how' ? (
        <TabPanel className="os-tabpanel prj-panel" aria-label="How to">
          {p.video && <Video id={p.video} title={p.title} />}
          {html === null ? (
            <p className="os-hint">Opening the steps…</p>
          ) : html ? (
            <div className="prj-prose" dangerouslySetInnerHTML={{ __html: html }} />
          ) : (
            <p className="os-hint">The steps are on the way.</p>
          )}
        </TabPanel>
      ) : (
        <TabPanel className="os-tabpanel prj-panel" aria-label="Gallery">
          {p.gallery.length === 0 ? (
            <p className="os-hint">No photos yet.</p>
          ) : (
            <div className="prj-gallery">
              {p.gallery.map((g, i) => (
                <figure key={`${g.photo ?? g.src}-${i}`} className="prj-fig">
                  <button type="button" className="prj-fig-btn" aria-label={`Open photo: ${g.alt}`} onClick={() => onPhoto(i)}>
                    <Pic p={g} lib={lib} width={420} />
                  </button>
                  <figcaption>{g.alt}</figcaption>
                </figure>
              ))}
            </div>
          )}
        </TabPanel>
      )}
    </article>
  )
}

/** The video, as its thumbnail until it's played: nothing loads from YouTube before that click. */
function Video({ id, title }: { id: string; title: string }) {
  const [on, setOn] = useState(false)
  return (
    <div className="prj-video">
      {on ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
          title={`Video: ${title}`}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      ) : (
        <button type="button" className="prj-video-facade" aria-label={`Play the video: ${title}`} onClick={() => setOn(true)}>
          <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" draggable={false} />
          <span className="prj-play" aria-hidden>
            <Sym name="play" />
          </span>
        </button>
      )}
    </div>
  )
}

function Lightbox({
  photos,
  at,
  lib,
  onMove,
  onClose,
}: {
  photos: ProjectPhoto[]
  at: number
  lib: Library | null
  onMove(i: number): void
  onClose(): void
}) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    box.current?.focus()
  }, [])
  const p = photos[at]
  return (
    <div
      ref={box}
      className="prj-lightbox"
      role="dialog"
      aria-label={p.alt}
      tabIndex={-1}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose()
        else if (e.key === 'ArrowLeft') onMove(at - 1)
        else if (e.key === 'ArrowRight') onMove(at + 1)
        else return
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <figure className="prj-lightbox-fig">
        <Pic key={at} p={p} lib={lib} width={1800} eager />
        <figcaption>
          {p.alt}
          {photos.length > 1 && (
            <span className="prj-lightbox-n">
              {at + 1} of {photos.length}
            </span>
          )}
        </figcaption>
      </figure>
      {photos.length > 1 && (
        <>
          <button type="button" className="prj-lightbox-nav" data-dir="prev" aria-label="Previous photo" onClick={() => onMove(at - 1)}>
            <Sym name="chevron-left" />
          </button>
          <button type="button" className="prj-lightbox-nav" data-dir="next" aria-label="Next photo" onClick={() => onMove(at + 1)}>
            <Sym name="chevron-right" />
          </button>
        </>
      )}
      <button type="button" className="prj-lightbox-close" aria-label="Close" onClick={onClose}>
        <Sym name="xmark" />
      </button>
    </div>
  )
}
