import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { saveWindowArgs, useThemeTick, useWindowMenus, useWindowTitle } from '@os/core/appkit'
import { useEnv } from '@os/core/env'
import { notify } from '@os/core/notify'
import { openMenu } from '@os/core/popups'
import { themeFontSources } from '@os/core/themes'
import type { AppProps, MenuSpec } from '@os/core/types'
import { Sidebar, SidebarItem, Sym, Toolbar, ToolbarButton, ToolbarGroup } from '@os/ui'
import { STYLE_KEY } from './bridge'
import './courses.css'

interface Lesson {
  title: string
  eyebrow: string
  heading: string
}
interface CourseMeta {
  slug: string
  title: string
  subtitle: string
  brand: string
  tagline: string
  accent: string
  lessons: Lesson[]
}
type Style = 'os' | 'original'
type SkinWindow = Window & { __osSkin?(o: { skin?: Style; nav?: boolean }): void; FontFace: typeof FontFace }

let index: Promise<CourseMeta[]> | null = null
function loadCourses() {
  index ??= fetch('/data/courses.json')
    .then(r => {
      if (!r.ok) throw new Error(String(r.status))
      return r.json() as Promise<CourseMeta[]>
    })
    .catch(e => {
      index = null
      throw e
    })
  return index
}

/* Progress lives in this browser only: lessons marked done, and where each course was left. */
const PROGRESS = 'os.courses.progress'
const LAST = 'os.courses.last'
function readJson<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? '') as T) ?? fallback
  } catch {
    return fallback
  }
}
const writeJson = (key: string, v: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(v))
  } catch {
    /* private mode */
  }
}

const fileUrl = (slug: string) => `/course-files/${encodeURIComponent(slug)}${import.meta.env.DEV ? '.html' : ''}`
const num = (i: number) => String(i).padStart(2, '0')
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** A lesson's second line: what its eyebrow says after the dash ("2 hours", "the mental model"), or the eyebrow itself. */
function lessonMeta(l: Lesson) {
  const after = l.eyebrow.split(/\s+[—–-]\s+/)[1]
  return cap((after ?? l.eyebrow).trim())
}

/** A short word mark for a course's tile: "128×64", "ES101". */
function mark(brand: string) {
  if (brand.length <= 6) return brand
  const words = brand.split(/\s+/)
  return (
    words
      .filter(w => /^[a-z]/i.test(w))
      .map(w => w[0].toUpperCase())
      .join('') + words.filter(w => /^\d/.test(w)).join('')
  ).slice(0, 6)
}

function Tile({ c, size = 28 }: { c: CourseMeta; size?: number }) {
  const m = mark(c.brand)
  return (
    <span className="courses-tile" aria-hidden style={{ '--c': c.accent, '--s': `${size}px`, '--f': `${Math.min(0.42, 1.9 / Math.max(3, m.length))}` } as CSSProperties}>
      {m}
    </span>
  )
}

/** A small progress ring: the share of lessons marked done. */
function Ring({ value, size = 16 }: { value: number; size?: number }) {
  const r = 6.25
  const c = 2 * Math.PI * r
  return (
    <svg className="courses-ring" viewBox="0 0 16 16" width={size} height={size} aria-hidden>
      <circle cx="8" cy="8" r={r} fill="none" strokeWidth="2.2" className="courses-ring-bg" />
      <circle cx="8" cy="8" r={r} fill="none" strokeWidth="2.2" strokeLinecap="round" className="courses-ring-fg" strokeDasharray={`${c * value} ${c}`} transform="rotate(-90 8 8)" />
    </svg>
  )
}

/**
 * Courses: the courses Charan wrote for himself, each a self-contained HTML
 * document shown in a frame. The sidebar is a library that opens into a
 * course: its card and progress, then its lessons as a track you can jump
 * along; the toolbar steps through lessons and marks them done. The desktop
 * skin restyles the document in the theme's fonts and colours (View ▸
 * Original Style shows it as written). Progress is kept in this browser.
 */
export default function Courses({ winId, args }: AppProps) {
  const phone = useEnv('form') === 'phone'
  const tick = useThemeTick()
  const [courses, setCourses] = useState<CourseMeta[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [slug, setSlug] = useState<string | null>(typeof args?.slug === 'string' ? args.slug : null)
  const [lesson, setLesson] = useState(typeof args?.lesson === 'number' ? args.lesson : -1)
  const [style, setStyleState] = useState<Style>(() => (localStorage.getItem(STYLE_KEY) === 'original' ? 'original' : 'os'))
  const [done, setDone] = useState<Record<string, number[]>>(() => readJson(PROGRESS, {}))
  const [loaded, setLoaded] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)
  const ctl = useRef<{ go(i: number): void; mo: MutationObserver } | null>(null)
  const fontsAdded = useRef('')
  const want = useRef(lesson)
  const lessonsBtn = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let live = true
    loadCourses().then(
      c => live && setCourses(c),
      () => live && setFailed(true),
    )
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    if (typeof args?.slug === 'string') setSlug(args.slug)
  }, [args?.slug])

  const course = courses?.find(c => c.slug === slug) ?? null

  // A saved window or an old link can name a course that has since been taken down: show the library.
  useEffect(() => {
    if (slug && courses && !course) setSlug(null)
  }, [slug, courses, course])

  // Address bar and window state follow the open course.
  useEffect(() => {
    const path = slug ? `/courses/${slug}` : '/courses'
    if (location.pathname !== path) history.replaceState(null, '', path + location.search)
  }, [slug])
  useEffect(() => {
    saveWindowArgs(winId, { slug: slug ?? undefined, lesson: lesson >= 0 ? lesson : undefined })
    if (slug && lesson >= 0) writeJson(LAST, { ...readJson<Record<string, number>>(LAST, {}), [slug]: lesson })
  }, [slug, lesson, winId])
  useEffect(
    () => () => {
      if (location.pathname.startsWith('/courses')) history.replaceState(null, '', `/${location.search}`)
    },
    [],
  )

  const skin = useCallback(() => {
    const f = frame.current
    const win = f?.contentWindow as SkinWindow | null
    const doc = f?.contentDocument
    if (!win || !doc) return
    const fonts = themeFontSources()
    const key = JSON.stringify(fonts)
    if (key !== fontsAdded.current) {
      fontsAdded.current = key
      for (const s of fonts) {
        try {
          doc.fonts.add(new win.FontFace(s.family, s.src, s.descriptors))
        } catch {
          /* the system font stands in */
        }
      }
    }
    // The course's own lesson list stays hidden: the sidebar and the Lessons menu replace it.
    win.__osSkin?.({ skin: style, nav: false })
  }, [style])

  useEffect(() => {
    if (loaded) skin()
  }, [skin, tick, loaded])

  const open = (s: string | null, at = -1) => {
    ctl.current?.mo.disconnect()
    ctl.current = null
    fontsAdded.current = ''
    setLoaded(false)
    want.current = at
    setLesson(at)
    setSlug(s)
  }

  const onLoad = () => {
    const doc = frame.current?.contentDocument
    if (!doc || !slug) return
    setLoaded(true)
    skin()
    const sections = [...doc.querySelectorAll<HTMLElement>('main [data-title]')]
    const buttons = [...doc.querySelectorAll<HTMLButtonElement>('.nav-btn')]
    const current = () => sections.findIndex(s => s.classList.contains('on'))
    const go = (i: number) => {
      if (buttons[i]) buttons[i].click()
      else sections[i]?.scrollIntoView({ block: 'start' })
    }
    const mo = new MutationObserver(() => {
      const i = current()
      if (i >= 0) setLesson(i)
    })
    for (const s of sections) mo.observe(s, { attributes: true, attributeFilter: ['class'] })
    ctl.current?.mo.disconnect()
    ctl.current = { go, mo }
    const resume = want.current >= 0 ? want.current : (readJson<Record<string, number>>(LAST, {})[slug] ?? 0)
    if (resume !== current() && resume < sections.length) go(resume)
    else setLesson(Math.max(0, current()))
  }
  useEffect(() => () => ctl.current?.mo.disconnect(), [])

  const go = (i: number) => {
    if (!course) return
    const n = Math.max(0, Math.min(course.lessons.length - 1, i))
    if (ctl.current) ctl.current.go(n)
    else {
      want.current = n
      setLesson(n)
    }
  }

  const setStyle = (s: Style) => {
    try {
      localStorage.setItem(STYLE_KEY, s)
    } catch {
      /* private mode */
    }
    setStyleState(s)
  }

  const isDone = (s: string, i: number) => !!done[s]?.includes(i)
  const doneCount = (c: CourseMeta) => done[c.slug]?.filter(i => i < c.lessons.length).length ?? 0
  const toggleDone = () => {
    if (!slug || lesson < 0) return
    const cur = new Set(done[slug] ?? [])
    if (cur.has(lesson)) cur.delete(lesson)
    else cur.add(lesson)
    const next = { ...done, [slug]: [...cur].sort((a, b) => a - b) }
    setDone(next)
    writeJson(PROGRESS, next)
  }

  const copyLink = async () => {
    if (!slug) return
    try {
      await navigator.clipboard.writeText(`${location.origin}/courses/${slug}`)
      notify({ title: 'Link copied', icon: 'link', duration: 2500 })
    } catch {
      notify({ title: 'Couldn’t copy the link', icon: 'link', duration: 2500 })
    }
  }

  const showLessons = () => {
    const el = lessonsBtn.current
    if (!el || !course) return
    const r = el.getBoundingClientRect()
    openMenu({
      items: course.lessons.map((l, i) => ({ label: `${num(i)}  ${l.title}${isDone(course.slug, i) ? '  ✓' : ''}`, checked: i === lesson, onSelect: () => go(i) })),
      x: r.left,
      y: r.bottom + 4,
      anchor: { left: r.left, right: r.right, top: r.top, bottom: r.bottom + 4 },
      source: `lessons:${winId}`,
      sheet: phone,
      title: course.title,
    })
  }

  const lessonInfo = course && lesson >= 0 ? course.lessons[lesson] : null
  useWindowTitle(winId, course ? (lessonInfo ? `${course.title} — ${lessonInfo.title}` : course.title) : 'Courses')

  const menus = useMemo<MenuSpec[]>(
    () => [
      {
        label: 'File',
        items: [
          { label: 'Copy Link', shortcut: '⇧⌘C', disabled: !slug, onSelect: () => void copyLink() },
          { label: 'Open in New Tab', disabled: !slug, onSelect: () => slug && window.open(`/course-files/${slug}`, '_blank', 'noopener') },
        ],
      },
      {
        label: 'View',
        items: [
          { label: 'Desktop Style', checked: style === 'os', onSelect: () => setStyle('os') },
          { label: 'Original Style', checked: style === 'original', onSelect: () => setStyle('original') },
        ],
      },
      {
        label: 'Go',
        items: [
          { label: 'Previous Lesson', shortcut: '⌘[', disabled: !course || lesson <= 0, onSelect: () => go(lesson - 1) },
          { label: 'Next Lesson', shortcut: '⌘]', disabled: !course || lesson >= (course?.lessons.length ?? 0) - 1, onSelect: () => go(lesson + 1) },
          { type: 'separator' },
          { label: 'All Courses', onSelect: () => open(null) },
          ...(courses ?? []).map(c => ({ label: c.title, checked: c.slug === slug, onSelect: () => open(c.slug) })),
        ],
      },
      {
        label: 'Lesson',
        items: [{ label: course && isDone(course.slug, lesson) ? 'Mark as Not Done' : 'Mark as Done', disabled: !course || lesson < 0, onSelect: toggleDone }],
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [slug, style, course, courses, lesson, done],
  )
  useWindowMenus(winId, menus)

  const lessonDone = !!course && lesson >= 0 && isDone(course.slug, lesson)

  return (
    <div className="courses-wrap">
      <div className="courses-root">
        {!phone && (
          <Sidebar label="Courses">
            {course ? (
              <>
                <SidebarItem label={<span className="courses-back">{<Sym name="chevron-left" />}All Courses</span>} onClick={() => open(null)} />
                <CourseCard c={course} n={doneCount(course)} />
                <div className="os-sidebar-section">Lessons</div>
                <ol className="courses-track-list" aria-label={`${course.title} lessons`}>
                  {course.lessons.map((l, i) => {
                    const d = isDone(course.slug, i)
                    const cur = i === lesson
                    return (
                      <li key={i} data-state={d ? 'done' : cur ? 'current' : undefined}>
                        <button type="button" className="courses-step" aria-current={cur ? 'step' : undefined} onClick={() => go(i)}>
                          <span className="courses-node" aria-hidden>
                            {d && <Sym name="check" />}
                          </span>
                          <span className="courses-step-text">
                            <span className="courses-step-title">
                              <span className="courses-step-n">{num(i)}</span>
                              {l.title}
                            </span>
                            <span className="courses-step-meta">{lessonMeta(l)}</span>
                          </span>
                          {d && <span className="os-vh">done</span>}
                        </button>
                      </li>
                    )
                  })}
                </ol>
              </>
            ) : (
              <>
                <div className="os-sidebar-section">Library</div>
                <SidebarItem icon="courses" label="All Courses" current onClick={() => open(null)} />
                <div className="os-sidebar-section">Courses</div>
                {(courses ?? []).map(c => (
                  <SidebarItem
                    key={c.slug}
                    label={
                      <span className="courses-row">
                        <Tile c={c} size={30} />
                        <span className="courses-row-text">
                          <span className="courses-row-title">{c.title}</span>
                          <span className="courses-row-sub">
                            {doneCount(c)} of {c.lessons.length} done
                          </span>
                        </span>
                        <Ring value={c.lessons.length ? doneCount(c) / c.lessons.length : 0} />
                      </span>
                    }
                    onClick={() => open(c.slug)}
                  />
                ))}
              </>
            )}
          </Sidebar>
        )}

        <section className="courses-main" aria-label={course?.title ?? 'Courses'}>
          {course ? (
            <>
              <Toolbar label="Lesson">
                {phone && (
                  <ToolbarButton sym="chevron-left" className="courses-home" onClick={() => open(null)}>
                    Courses
                  </ToolbarButton>
                )}
                <ToolbarGroup label="Previous and next lesson">
                  <ToolbarButton sym="chevron-left" aria-label="Previous lesson" disabled={lesson <= 0} onClick={() => go(lesson - 1)} />
                  <ToolbarButton sym="chevron-right" aria-label="Next lesson" disabled={lesson >= course.lessons.length - 1} onClick={() => go(lesson + 1)} />
                </ToolbarGroup>
                <ToolbarButton ref={lessonsBtn} sym="list" className="courses-lessons-btn" aria-label="Lessons" aria-haspopup="menu" onClick={showLessons}>
                  {lesson >= 0 ? `${num(lesson)} / ${num(course.lessons.length - 1)}` : 'Lessons'}
                </ToolbarButton>
                <div className="courses-track" role="group" aria-label="Lessons">
                  {course.lessons.map((l, i) => (
                    <button
                      key={i}
                      type="button"
                      className="courses-pip"
                      data-state={i === lesson ? 'current' : isDone(course.slug, i) ? 'done' : undefined}
                      aria-label={`${num(i)} ${l.title}${isDone(course.slug, i) ? ', done' : ''}`}
                      aria-current={i === lesson ? 'step' : undefined}
                      onClick={() => go(i)}
                    />
                  ))}
                </div>
                <ToolbarButton sym={lessonDone ? 'check-circle' : 'circle'} className="courses-done" aria-pressed={lessonDone} disabled={lesson < 0} onClick={toggleDone}>
                  {lessonDone ? 'Done' : 'Mark as Done'}
                </ToolbarButton>
              </Toolbar>
              <div className="courses-doc">
                <iframe key={course.slug} ref={frame} className="courses-frame" src={fileUrl(course.slug)} title={course.title} onLoad={onLoad} data-loaded={loaded || undefined} />
                {!loaded && <p className="os-hint courses-empty">Opening {course.title}…</p>}
              </div>
            </>
          ) : (
            <Library courses={courses} failed={failed} doneCount={doneCount} onOpen={c => open(c.slug)} />
          )}
        </section>
      </div>
    </div>
  )
}

function CourseCard({ c, n }: { c: CourseMeta; n: number }) {
  const total = c.lessons.length
  return (
    <div className="courses-card-mini">
      <div className="courses-cover courses-cover-mini" style={{ '--accent-of': c.accent } as CSSProperties}>
        <span className="courses-cover-mark">{c.brand}</span>
      </div>
      <div className="courses-card-mini-body">
        <div className="courses-card-title">{c.title}</div>
        {c.subtitle && <div className="courses-card-sub">{cap(c.subtitle)}</div>}
        <div className="courses-card-foot">
          <span className="courses-meter" aria-hidden>
            <i style={{ width: `${total ? (n / total) * 100 : 0}%` }} />
          </span>
          <span>
            {n} of {total} done
          </span>
        </div>
      </div>
    </div>
  )
}

function Library({ courses, failed, doneCount, onOpen }: { courses: CourseMeta[] | null; failed: boolean; doneCount(c: CourseMeta): number; onOpen(c: CourseMeta): void }) {
  if (failed) return <p className="os-hint courses-empty">Couldn’t load the courses.</p>
  if (!courses) return <p className="os-hint courses-empty">Loading…</p>
  const last = readJson<Record<string, number>>(LAST, {})
  return (
    <div className="courses-library">
      <header className="courses-lib-head">
        <h1>Courses</h1>
        <p>Written for myself while learning hardware: one resource per module, a hook per lesson, and a bench to prove it on.</p>
      </header>
      <div className="courses-cards">
        {courses.map((c, i) => {
          const n = doneCount(c)
          const total = c.lessons.length
          const at = last[c.slug]
          const cta = n >= total && total ? 'Completed' : at !== undefined ? `Continue · ${num(at)} ${c.lessons[at]?.title ?? ''}` : 'Start'
          return (
            <button key={c.slug} type="button" className="courses-card" onClick={() => onOpen(c)}>
              <span className="courses-cover" style={{ '--accent-of': c.accent, '--h': (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 38 } as CSSProperties}>
                <span className="courses-cover-mark">{c.brand}</span>
              </span>
              <span className="courses-card-body">
                <span className="courses-card-title">{c.title}</span>
                {c.subtitle && <span className="courses-card-sub">{cap(c.subtitle)}</span>}
                {c.tagline && <span className="courses-card-tag">{c.tagline}</span>}
                <span className="courses-card-foot">
                  <span className="courses-meter" aria-hidden>
                    <i style={{ width: `${total ? (n / total) * 100 : 0}%` }} />
                  </span>
                  <span>
                    {n} of {total}
                  </span>
                </span>
                <span className="courses-cta">
                  <Sym name={n >= total && total ? 'check-circle' : 'play'} />
                  <span>{cta}</span>
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
