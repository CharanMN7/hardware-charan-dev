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

/** "2 built · 3 on the way" */
function countText(list: ProjectMeta[]) {
  const planned = list.filter((p) => p.skeleton).length
  const built = list.length - planned
  return [built && `${built} built`, planned && `${planned} on the way`].filter(Boolean).join(' · ')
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
    if (!project || project.skeleton) return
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
            {list && list.length > 0 && <span className="prj-count">{countText(list)}</span>}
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
  const built = list.filter((p) => !p.skeleton)
  const planned = list.filter((p) => p.skeleton)
  return (
    <div className="prj-lib">
      {built.length > 0 && (
        <section className="prj-sec" aria-label="Built">
          {planned.length > 0 && <h2 className="prj-sec-title">Built</h2>}
          <div className="prj-grid" role="list">
            {built.map((p) => (
              <ProjectCard key={p.slug} p={p} lib={lib} onOpen={onOpen} />
            ))}
          </div>
        </section>
      )}
      {planned.length > 0 && (
        <section className="prj-sec" aria-label="On the way">
          <h2 className="prj-sec-title">
            On the way <span className="prj-sec-sub">From the Checklist: each page fills in once it’s built</span>
          </h2>
          <div className="prj-grid" role="list">
            {planned.map((p) => (
              <SkeletonCard key={p.slug} p={p} onOpen={onOpen} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

function ProjectCard({ p, lib, onOpen }: { p: ProjectMeta; lib: Library | null; onOpen(slug: string): void }) {
  return (
    <button type="button" role="listitem" className="prj-card" onClick={() => onOpen(p.slug)}>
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
  )
}

/** A line glyph in the @os/ui style (currentColor, round caps), for the skeletons. */
const Line = ({ d, size }: { d: string; size?: number }) => (
  <svg className="os-sym" viewBox="0 0 20 20" style={size ? { width: size, height: size } : undefined} aria-hidden fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
)
/** A photo: a frame, a sun, two hills. */
const PHOTO = 'M3.5 4.5h13a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM2.8 13.2l4.4-4 3.3 3 2.2-1.8 4.6 4M13.2 7.6h.01'
const statusText = (p: ProjectMeta) => (p.status === 'done' ? 'Write-up coming' : 'Planned')

/** A Checklist idea in the list: its real name on the outline of the card it will get. */
function SkeletonCard({ p, onOpen }: { p: ProjectMeta; onOpen(slug: string): void }) {
  return (
    <button type="button" role="listitem" className="prj-card" data-skeleton onClick={() => onOpen(p.slug)}>
      <span className="prj-card-pic prj-sk-surface" aria-hidden>
        <span className="prj-sk-glyph">
          <Line d={PHOTO} size={30} />
        </span>
      </span>
      <span className="prj-card-body">
        <span className="prj-card-title">{p.title}</span>
        <span className="prj-card-lines" aria-hidden>
          <i className="prj-sk" style={{ width: '94%' }} />
          <i className="prj-sk" style={{ width: '66%' }} />
        </span>
        <span className="prj-card-meta">
          <span className="prj-status" data-planned>
            {statusText(p)}
          </span>
        </span>
      </span>
    </button>
  )
}

const SK = ({ w, className = '' }: { w: string; className?: string }) => <i className={`prj-sk ${className}`} style={{ width: w }} />

/**
 * A Checklist idea's page before it's written: the same layout as a project
 * (the big picture with its 2D/3D switch, the title, How to and Gallery), with
 * placeholders where the photos, the steps and the pictures will go.
 */
function SkeletonPage({ p, tab, setTab }: { p: ProjectMeta; tab: Tab; setTab(t: Tab): void }) {
  return (
    <article className="prj-page" data-skeleton aria-label={p.title}>
      <div className="prj-hero prj-sk-surface" data-mode="2d">
        <div className="prj-sk-hero" aria-hidden>
          <Line d={PHOTO} size={44} />
          <span>Photos and a 3D model, once it’s built</span>
        </div>
        <div className="prj-hero-toggle" inert aria-hidden>
          <Segmented
            label="Picture"
            value="2d"
            onChange={() => {}}
            options={[
              { id: '2d', label: '2D' },
              { id: '3d', label: '3D' },
            ]}
          />
        </div>
      </div>

      <header className="prj-head">
        <h1 className="prj-title">{p.title}</h1>
        <div className="prj-sk-sum" aria-hidden>
          <SK w="88%" />
          <SK w="54%" />
        </div>
        <p className="prj-meta">
          <span className="prj-status" data-planned>
            {statusText(p)}
          </span>
          <SK w="64px" className="prj-sk-chip" />
          <SK w="112px" className="prj-sk-chip" />
          <SK w="86px" className="prj-sk-chip" />
        </p>
        <div className="prj-planned-note">
          <span className="prj-planned-icon" aria-hidden>
            <Icon name="checklist" size={28} />
          </span>
          <p>
            {p.status === 'done' ? 'Built, and the write-up is on the way.' : 'Not built yet: it’s on the Checklist.'} This page fills in
            as it gets built: photos, the 3D model, the steps and a gallery.
          </p>
          <Button onClick={() => openApp('checklist')}>Open the Checklist</Button>
        </div>
      </header>

      <div className="prj-tabs">
        <Tabs
          label="Project"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'how', label: 'How to' },
            { id: 'gallery', label: 'Gallery' },
          ]}
        />
      </div>

      {tab === 'how' ? (
        <TabPanel className="os-tabpanel prj-panel" aria-label="How to">
          <p className="os-vh">The steps are on the way.</p>
          <div className="prj-video prj-sk-surface" aria-hidden>
            <span className="prj-play prj-sk-play">
              <Sym name="play" />
            </span>
          </div>
          <div className="prj-sk-doc" aria-hidden>
            <SK w="36%" className="prj-sk-h" />
            {['46%', '38%', '52%', '30%'].map((w) => (
              <span key={w} className="prj-sk-li">
                <SK w={w} />
              </span>
            ))}
            <SK w="44%" className="prj-sk-h" />
            <SK w="100%" />
            <SK w="96%" />
            <SK w="71%" />
            <div className="prj-sk-figure prj-sk-surface">
              <Line d="M3 6.5h4v7H3zM13 6.5h4v7h-4zM7 8.5h6M7 11.5h2.5v2.8M13 11.5h-1.6" size={34} />
            </div>
            <SK w="40%" className="prj-sk-h" />
            {['1', '2', '3'].map((n) => (
              <span key={n} className="prj-sk-step">
                <b>{n}</b>
                <SK w={n === '2' ? '62%' : n === '3' ? '48%' : '78%'} />
              </span>
            ))}
            <SK w="100%" />
            <SK w="83%" />
          </div>
        </TabPanel>
      ) : (
        <TabPanel className="os-tabpanel prj-panel" aria-label="Gallery">
          <p className="os-vh">No photos yet.</p>
          <div className="prj-gallery" aria-hidden>
            {['4 / 3', '3 / 4', '1 / 1', '4 / 5', '3 / 2', '16 / 10'].map((ratio, i) => (
              <figure key={ratio} className="prj-fig">
                <span className="prj-sk-tile prj-sk-surface" style={{ aspectRatio: ratio }}>
                  <Line d={PHOTO} size={24} />
                </span>
                <SK w={['82%', '64%', '90%', '58%', '76%', '70%'][i]} className="prj-sk-cap" />
              </figure>
            ))}
          </div>
        </TabPanel>
      )}
    </article>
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
  if (p.skeleton) return <SkeletonPage p={p} tab={tab} setTab={setTab} />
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
