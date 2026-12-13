import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { saveWindowArgs, useThemeTick, useWindowMenus, useWindowTitle } from '@os/core/appkit'
import { useEnv } from '@os/core/env'
import { notify } from '@os/core/notify'
import { themeFontSources } from '@os/core/themes'
import type { AppProps, MenuSpec } from '@os/core/types'
import { Button, Sidebar, SidebarItem } from '@os/ui'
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

/** A short word mark for a course's tile: "128×64", "2730", "ES101". */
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
    <span
      className="courses-tile"
      aria-hidden
      style={{ '--c': c.accent, '--s': `${size}px`, '--f': `${Math.min(0.42, 1.9 / Math.max(3, m.length))}` } as CSSProperties}
    >
      {m}
    </span>
  )
}

/**
 * Courses: the courses Charan wrote for himself, each a self-contained HTML
 * document shown in a frame. The sidebar lists courses and their lessons
 * (read from the document's sections) and drives the course's own
 * navigation; the desktop skin restyles the document in the theme's fonts
 * and colours (View ▸ Original Style shows it as written). Lessons can be
 * marked done; progress is kept in this browser.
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
    win.__osSkin?.({ skin: style, nav: phone })
  }, [style, phone])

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
    else want.current = n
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

  return (
    <div className="courses-wrap">
      <div className="courses-root" data-course={course ? '' : undefined}>
        {!phone && (
          <Sidebar label="Courses">
            <div className="os-sidebar-section">Library</div>
            <SidebarItem icon="courses" label="All Courses" current={!slug} onClick={() => open(null)} />
            <div className="os-sidebar-section">Courses</div>
            {(courses ?? []).map(c => (
              <div key={c.slug} className="courses-side-course">
                <SidebarItem
                  label={
                    <span className="courses-row">
                      <Tile c={c} size={20} />
                      <span className="courses-row-title">{c.title}</span>
                      <span className="courses-row-n">
                        {done[c.slug]?.length ?? 0}/{c.lessons.length}
                      </span>
                    </span>
                  }
                  current={c.slug === slug}
                  onClick={() => c.slug !== slug && open(c.slug)}
                />
                {c.slug === slug && (
                  <ol className="courses-lessons" aria-label={`${c.title} lessons`}>
                    {c.lessons.map((l, i) => (
                      <li key={i}>
                        <button type="button" className="courses-lesson" aria-current={i === lesson ? 'step' : undefined} onClick={() => go(i)}>
                          <span className="courses-n">{num(i)}</span>
                          <span className="courses-lesson-title">{l.title}</span>
                          {isDone(c.slug, i) && (
                            <span className="courses-check" aria-label="done">
                              ✓
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            ))}
          </Sidebar>
        )}

        <section className="courses-main" aria-label={course?.title ?? 'Courses'}>
          {course ? (
            <>
              <div className="courses-bar">
                {phone && (
                  <Button variant="ghost" onClick={() => open(null)}>
                    ‹ Courses
                  </Button>
                )}
                <span className="courses-nav">
                  <Button variant="ghost" aria-label="Previous lesson" disabled={lesson <= 0} onClick={() => go(lesson - 1)}>
                    ‹
                  </Button>
                  <Button variant="ghost" aria-label="Next lesson" disabled={lesson >= course.lessons.length - 1} onClick={() => go(lesson + 1)}>
                    ›
                  </Button>
                </span>
                <span className="courses-where">
                  {lessonInfo ? (
                    <>
                      <span className="courses-where-n">
                        {num(lesson)} / {num(course.lessons.length - 1)}
                      </span>
                      <span className="courses-where-t">{lessonInfo.title}</span>
                    </>
                  ) : (
                    course.title
                  )}
                </span>
                <Button className="courses-done" aria-pressed={isDone(course.slug, lesson)} disabled={lesson < 0} onClick={toggleDone}>
                  {isDone(course.slug, lesson) ? '✓ Done' : 'Mark as Done'}
                </Button>
              </div>
              <div className="courses-doc">
                <iframe
                  key={course.slug}
                  ref={frame}
                  className="courses-frame"
                  src={fileUrl(course.slug)}
                  title={course.title}
                  onLoad={onLoad}
                  data-loaded={loaded || undefined}
                />
                {!loaded && <p className="os-hint courses-empty">Opening {course.title}…</p>}
              </div>
            </>
          ) : (
            <Library courses={courses} failed={failed} done={done} onOpen={c => open(c.slug)} />
          )}
        </section>
      </div>
    </div>
  )
}

function Library({ courses, failed, done, onOpen }: { courses: CourseMeta[] | null; failed: boolean; done: Record<string, number[]>; onOpen(c: CourseMeta): void }) {
  if (failed) return <p className="os-hint courses-empty">Couldn’t load the courses.</p>
  if (!courses) return <p className="os-hint courses-empty">Loading…</p>
  return (
    <div className="courses-library">
      <header className="courses-lib-head">
        <h1>Courses</h1>
        <p>Written for myself while learning hardware: one resource per module, a hook per lesson, and a bench to prove it on.</p>
      </header>
      <div className="courses-cards">
        {courses.map((c, i) => {
          const n = done[c.slug]?.length ?? 0
          const total = c.lessons.length
          return (
            <button key={c.slug} type="button" className="courses-card" onClick={() => onOpen(c)}>
              <span className="courses-cover" style={{ '--accent-of': c.accent, '--h': (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 38 } as CSSProperties}>
                <span className="courses-cover-mark">{c.brand}</span>
              </span>
              <span className="courses-card-body">
                <span className="courses-card-title">{c.title}</span>
                {c.subtitle && <span className="courses-card-sub">{c.subtitle}</span>}
                {c.tagline && <span className="courses-card-tag">{c.tagline}</span>}
                <span className="courses-card-foot">
                  <span className="courses-meter" aria-hidden>
                    <i style={{ width: `${total ? (n / total) * 100 : 0}%` }} />
                  </span>
                  <span>
                    {n ? `${n} of ${total} done` : `${total} sections`}
                  </span>
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
