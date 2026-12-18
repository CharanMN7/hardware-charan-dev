import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { apps, appName } from '@os/core/apps'
import { useShortcutStyle } from '@os/core/appkit'
import { formatTime, useClock } from '@os/core/clock'
import { useEnv } from '@os/core/env'
import { DESKTOP, ensureFs, fsStore, iconForNode, mkdir, pathOf, type FsNode } from '@os/core/fs'
import { openNode } from '@os/core/open'
import { pwa, toggleFullscreen } from '@os/core/pwa'
import { settings, updateSettings, useSetting } from '@os/core/settings'
import { useStore } from '@os/core/store'
import { Icon, themeManifests } from '@os/core/themes'
import { closeAll, openApp } from '@os/core/wm'
import { motionOK } from '@os/shell/anim'
import { launchOrFocus, searchApps } from '@os/shell/parts'
import { Segmented } from '@os/ui'
import { G, Glyph } from './icons'
import { accent, ACCENTS, closePanel, history, togglePanel, type Accent, type Panel } from './state'
import { wallpapers } from './wallpapers'

/* ---------------------------------------------------------------- helpers */

const EASE = 'cubic-bezier(0.23, 1, 0.32, 1)'

/** Enter animation, only when opened by pointer (keyboard-opened panels appear instantly). */
function useEnter(ref: RefObject<HTMLElement | null>, anim: boolean, frames: Keyframe[], ms: number) {
  useLayoutEffect(() => {
    if (anim && motionOK()) ref.current?.animate(frames, { duration: ms, easing: EASE })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

/** Exit faster than the entry (Emil), then unmount. */
function useLeave(ref: RefObject<HTMLElement | null>, frames: Keyframe[], ms: number, id: Panel) {
  const done = () => closePanel(id)
  return useCallback(() => {
    const el = ref.current
    if (!el || !motionOK() || el.dataset.leaving) return done()
    el.dataset.leaving = ''
    el.animate(frames, { duration: ms, easing: EASE, fill: 'forwards' }).finished.then(done, done)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

/** Close on a pointerdown outside (ignoring the panel's own trigger) and on Escape. */
function useDismiss(ref: RefObject<HTMLElement | null>, close: () => void, trigger: string, esc = true) {
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as Element
      if (ref.current?.contains(t) || t.closest?.(`[data-nos-trigger="${trigger}"], .os-menu`)) return
      close()
    }
    const key = (e: globalThis.KeyboardEvent) => {
      if (esc && e.key === 'Escape' && !document.querySelector('.os-menu')) close()
    }
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('keydown', key)
    }
  }, [ref, close, trigger, esc])
}

/* ----------------------------------------------------------------- search */

interface Row { id: string; group: string; title: string; sub?: string; icon: ReactNode; s: number; run(alt: boolean): void | 'keep' }

/** Small cmdk-like score: prefix > word start > substring > in-order letters. */
function score(text: string, q: string): number {
  if (!q) return 1
  const t = text.toLowerCase()
  if (t.startsWith(q)) return 4
  const i = t.indexOf(q)
  if (i > 0) return /[\s\-_./]/.test(t[i - 1]) ? 3 : 2
  let j = 0
  for (let k = 0; k < t.length && j < q.length; k++) if (t[k] === q[j]) j++
  return j === q.length && q.length > 1 ? 1 : 0
}

const glyph = (d: string) => <Glyph d={d} size={18} />
/** Keyword hit: 2 at a word start, 1 inside a word. */
const words = (kw: string, q: string) => {
  const i = q ? kw.indexOf(q) : -1
  return i < 0 ? 0 : i === 0 || kw[i - 1] === ' ' ? 2 : 1
}
let lastQuery = ''

function build(raw: string, nodes: Record<string, FsNode>, dark: boolean, lite: boolean, setQ: (v: string) => void): Row[] {
  const q = raw.toLowerCase()
  const groups: Row[][] = []
  const add = (list: Row[], max: number) => groups.push(list.filter(r => r.s > 0).sort((a, b) => b.s - a.s).slice(0, max))

  add(
    apps
      .filter(a => a.launcher !== false)
      .map(a => {
        const name = appName(a, 'newos')
        const kw = q && [a.description ?? '', ...(a.keywords ?? [])].some(k => k.toLowerCase().includes(q)) ? 1 : 0
        return { id: `app:${a.id}`, group: 'Applications', title: name, sub: 'Application', icon: <Icon name={a.icon} size={24} />, s: Math.max(score(name, q), kw), run: () => launchOrFocus(a.id) }
      }),
    q ? 6 : 20,
  )

  const action = (id: string, title: string, kw: string, d: string, run: Row['run'], onlyOnQuery = false): Row => ({
    id,
    group: 'Actions',
    title,
    sub: 'Action',
    icon: glyph(d),
    s: onlyOnQuery && !q ? 0 : Math.max(score(title, q), words(kw, q)),
    run,
  })
  add(
    [
      action('dark', dark ? 'Switch to Light Mode' : 'Switch to Dark Mode', 'toggle dark mode appearance light night scheme', dark ? G.sun : G.moon, () => updateSettings({ scheme: dark ? 'light' : 'dark' })),
      action('lite', lite ? 'Turn Off Lite Mode' : 'Turn On Lite Mode', 'performance lite mode faster battery', G.gauge, () => updateSettings({ perf: lite ? 'full' : 'lite' })),
      ...(themeManifests.length > 1 ? [action('theme', 'Switch Theme…', 'theme look skin style', G.palette, () => (setQ('theme '), 'keep'))] : []),
      ...themeManifests
        .filter(t => t.id !== 'newos')
        .map(t => action(`theme:${t.id}`, `Switch Theme to ${t.name}`, `theme ${t.name.toLowerCase()} ${t.id}`, G.palette, () => updateSettings({ theme: t.id }), true)),
      action('apps', 'Show Apps', 'launcher launchpad all apps grid', G.grid, () => togglePanel('apps', false)),
      action('controls', 'Open Controls', 'control center settings toggles', G.sliders, () => togglePanel('controls', false)),
      action('note', 'New Note', 'create write text', G.notes, () => void openApp('notes', { new: true })),
      action('folder', 'New Folder on Desktop', 'create directory', G.folder, () => void mkdir(DESKTOP, 'New Folder')),
      action('close', 'Close All Windows', 'quit windows', G.x, () => void closeAll()),
    ],
    q ? 5 : 8,
  )

  if (q.length > 1) {
    add(
      Object.values(nodes)
        .filter(n => n.parent && !n.trashed)
        .map(n => ({
          id: `fs:${n.id}`,
          group: 'Files',
          title: n.name,
          sub: n.parent ? pathOf(n.parent) : '',
          icon: <Icon name={iconForNode(n)} size={20} />,
          s: score(n.name, q),
          run: (alt: boolean) => void (alt && n.parent ? openApp('files', { folder: n.parent }) : openNode(n)),
        })),
      6,
    )
  }

  if (raw) {
    const site = /^https?:\/\//i.test(raw) ? raw : /^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(raw) ? `https://${raw}` : null
    const url = site ?? settings.get().searchUrl.replace('%s', encodeURIComponent(raw))
    groups.push([{ id: 'web', group: 'Web', title: site ? `Open ${raw}` : `Search the web for “${raw}”`, sub: 'Web', icon: glyph(site ? G.globe : G.search), s: 1, run: () => void openApp('web', { url }) }])
  }
  // Groups follow their best match (cmdk); ties keep Applications, Actions, Files, Web.
  return groups.map((g, i) => ({ g, i, top: g[0]?.s ?? 0 })).sort((a, b) => b.top - a.top || a.i - b.i).flatMap(x => x.g)
}

export function Spotlight({ onClose }: { onClose(): void }) {
  const [q, setQ] = useState(lastQuery)
  const [sel, setSel] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const nodes = useStore(fsStore, s => s.nodes)
  const dark = useEnv('scheme') === 'dark'
  const lite = useEnv('perf') === 'lite'
  const mac = useShortcutStyle() === 'mac'
  const query = q.trim()
  const rows = useMemo(() => build(query, nodes, dark, lite, setQ), [query, nodes, dark, lite])
  const cur = rows[Math.min(sel, rows.length - 1)]

  useEffect(() => void ensureFs(), [])
  // Opens instantly with the previous query selected (macOS).
  useLayoutEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])
  useEffect(() => {
    lastQuery = q
    setSel(0)
  }, [q])
  useLayoutEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [sel, rows])
  useDismiss(box, onClose, 'search', false)

  const run = (i: number, alt: boolean) => {
    const r = rows[i]
    if (!r) return
    if (r.run(alt) === 'keep') return input.current?.focus()
    onClose()
  }
  const groupStart = (from: number, dir: 1 | -1) => {
    const g = rows[from]?.group
    let i = from
    if (dir > 0) {
      while (i < rows.length && rows[i].group === g) i++
      return i < rows.length ? i : from
    }
    while (i > 0 && rows[i - 1].group === g) i--
    if (i === 0) return 0
    const prev = rows[i - 1].group
    while (i > 0 && rows[i - 1].group === prev) i--
    return i
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    const last = rows.length - 1
    const go = (i: number) => {
      e.preventDefault()
      setSel(Math.max(0, Math.min(last, i)))
    }
    const k = e.key
    if (k === 'ArrowDown' || (e.ctrlKey && k === 'n')) go(e.metaKey ? last : e.altKey ? groupStart(sel, 1) : sel + 1)
    else if (k === 'ArrowUp' || (e.ctrlKey && k === 'p')) go(e.metaKey ? 0 : e.altKey ? groupStart(sel, -1) : sel - 1)
    else if (k === 'Home') go(0)
    else if (k === 'End') go(last)
    else if (k === 'Enter') {
      e.preventDefault()
      run(sel, e.metaKey || e.ctrlKey)
    } else if (k === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (q) setQ('')
      else onClose()
    }
  }

  let group = ''
  return (
    <div ref={box} className="os-spotlight" role="dialog" aria-label="Search">
      <div className="nos-sp-input">
        <Glyph d={G.search} size={20} />
        <input
          ref={input}
          value={q}
          placeholder="Search apps, files, actions and the web"
          role="combobox"
          aria-expanded
          aria-controls="nos-sp-list"
          aria-activedescendant={cur ? `nos-sp-${sel}` : undefined}
          aria-autocomplete="list"
          spellCheck={false}
          autoComplete="off"
          onChange={e => setQ(e.target.value)}
          onKeyDown={onKeyDown}
        />
      </div>
      {rows.length ? (
        <div ref={list} id="nos-sp-list" className="nos-sp-list" role="listbox" aria-label="Results">
          {rows.map((r, i) => {
            const head = r.group !== group && (group = r.group)
            return (
              <div key={r.id} role="presentation">
                {head && <div className="nos-sp-heading">{head}</div>}
                <div
                  id={`nos-sp-${i}`}
                  role="option"
                  aria-selected={i === sel}
                  className="nos-sp-item"
                  onPointerMove={() => i !== sel && setSel(i)}
                  onPointerDown={e => e.preventDefault()}
                  onClick={e => run(i, e.metaKey || e.ctrlKey)}
                >
                  <span className="nos-sp-icon">{r.icon}</span>
                  <span className="nos-sp-title">{r.title}</span>
                  {r.sub && <span className="nos-sp-sub">{r.sub}</span>}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="nos-sp-empty">No results.</div>
      )}
      <footer className="nos-sp-foot">
        <span>
          <kbd className="os-kbd">↑</kbd>
          <kbd className="os-kbd">↓</kbd> Navigate
        </span>
        <span>
          <kbd className="os-kbd">↵</kbd> Open
        </span>
        {cur?.group === 'Files' && (
          <span>
            <kbd className="os-kbd">{mac ? '⌘↵' : 'Ctrl ↵'}</kbd> Show in Files
          </span>
        )}
        <span>
          <kbd className="os-kbd">esc</kbd> {q ? 'Clear' : 'Close'}
        </span>
      </footer>
    </div>
  )
}

/* --------------------------------------------------------------- controls */

function Toggle({ d, label, sub, on, disabled, onClick }: { d: string; label: string; sub: string; on: boolean; disabled?: boolean; onClick(): void }) {
  return (
    <button type="button" className="nos-cc-row" aria-pressed={on} disabled={disabled} onClick={onClick}>
      <span className="nos-cc-btn">
        <Glyph d={d} />
      </span>
      <span className="nos-cc-text">
        <b>{label}</b>
        <small>{sub}</small>
      </span>
    </button>
  )
}

function Tile({ d, label, on, onClick }: { d: string; label: string; on: boolean; onClick(): void }) {
  return (
    <button type="button" className="nos-mod nos-mod-tile" aria-pressed={on} onClick={onClick}>
      <span className="nos-cc-btn">
        <Glyph d={d} />
      </span>
      {label}
    </button>
  )
}

export function Controls({ anim }: { anim: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEnter(ref, anim, [{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], 150)
  const close = useLeave(ref, [{ opacity: 1 }, { opacity: 0, transform: 'scale(.97)' }], 100, 'controls')
  useDismiss(ref, close, 'controls')
  const s = useStore(settings, x => x)
  const tint = useStore(accent, x => x)
  const perf = useEnv('perf')
  const reason = useEnv('perfReason')
  const full = useStore(pwa, x => x.fullscreen)
  const live = !!wallpapers.find(w => w.id === (s.wallpaper.newos ?? 'haze'))?.live
  const gpu = 'gpu' in navigator
  const motion = s.liveWallpaper && live && gpu
  const flip = (k: 'clock24' | 'showSeconds' | 'sounds' | 'restoreSession') => () => updateSettings(x => ({ [k]: !x[k] }))

  return (
    <div ref={ref} className="nos-panel nos-cc" role="dialog" aria-label="Controls">
      <div className="nos-cc-grid">
        <div className="nos-mod nos-mod-list">
          <Toggle
            d={G.spark}
            label="Wallpaper"
            sub={!gpu ? 'Needs WebGPU' : perf === 'lite' ? 'Still in Lite' : motion ? 'Motion on' : 'Motion off'}
            on={motion && perf === 'full'}
            disabled={!gpu || perf === 'lite'}
            onClick={() => updateSettings(x => (motion ? { liveWallpaper: false } : { liveWallpaper: true, wallpaper: live ? x.wallpaper : { ...x.wallpaper, newos: 'aurora' } }))}
          />
          <Toggle d={G.expand} label="Full Screen" sub={full ? 'On' : 'Off'} on={full} onClick={() => void toggleFullscreen()} />
        </div>
        <Tile d={G.clock} label="24-Hour" on={s.clock24} onClick={flip('clock24')} />
        <Tile d={G.timer} label="Seconds" on={s.showSeconds} onClick={flip('showSeconds')} />
        <Tile d={G.bell} label="Sounds" on={s.sounds} onClick={flip('sounds')} />
        <Tile d={G.history} label="Reopen" on={s.restoreSession} onClick={flip('restoreSession')} />
        <div className="nos-mod nos-mod-wide">
          <span className="nos-mod-title">Appearance</span>
          <Segmented
            label="Appearance"
            value={s.scheme}
            onChange={v => updateSettings({ scheme: v })}
            options={[
              { id: 'light', label: 'Light' },
              { id: 'dark', label: 'Dark' },
              { id: 'auto', label: 'Auto' },
            ]}
          />
        </div>
        <div className="nos-mod nos-mod-wide">
          <span className="nos-mod-title">Accent</span>
          <div className="nos-swatches" role="radiogroup" aria-label="Accent colour">
            {(Object.keys(ACCENTS) as Accent[]).map(a => (
              <button key={a} type="button" role="radio" aria-checked={tint === a} aria-label={a} title={a} style={{ ['--c' as string]: ACCENTS[a] }} onClick={() => accent.set(a)} />
            ))}
          </div>
        </div>
        <div className="nos-mod nos-mod-wide">
          <span className="nos-mod-title">Performance{s.perf === 'auto' && reason ? ` · Lite: ${reason}` : ''}</span>
          <Segmented
            label="Performance"
            value={s.perf}
            onChange={v => updateSettings({ perf: v })}
            options={[
              { id: 'auto', label: 'Auto' },
              { id: 'full', label: 'Full' },
              { id: 'lite', label: 'Lite' },
            ]}
          />
        </div>
      </div>
      <div className="nos-cc-foot">
        <span className="os-hint">⌥C Controls · ⌥N Notifications</span>
        <button
          type="button"
          className="os-btn"
          data-variant="ghost"
          data-size="sm"
          onClick={() => {
            openApp('settings')
            closePanel('controls')
          }}
        >
          Settings…
        </button>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------- notifications */

const ago = (at: number, now: number) => {
  const m = Math.floor((now - at) / 60000)
  return m < 1 ? 'now' : m < 60 ? `${m}m` : `${Math.floor(m / 60)}h`
}

function Month({ d }: { d: Date }) {
  const y = d.getFullYear()
  const m = d.getMonth()
  const first = new Date(y, m, 1).getDay()
  const days = new Date(y, m + 1, 0).getDate()
  // 1 Jan 2023 was a Sunday: localised narrow weekday names.
  const names = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i).toLocaleDateString(undefined, { weekday: 'narrow' }))
  return (
    <section className="nos-widget nos-w-cal" aria-label="Calendar">
      <header>
        <b>{d.toLocaleDateString(undefined, { month: 'long' })}</b>
        <span>{y}</span>
      </header>
      <ol>
        {names.map((n, i) => (
          <li key={`n${i}`}>{n}</li>
        ))}
        {Array.from({ length: first }, (_, i) => (
          <li key={`b${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => (
          <li key={i} data-today={i + 1 === d.getDate() || undefined}>
            {i + 1}
          </li>
        ))}
      </ol>
    </section>
  )
}

export function Notifications({ anim }: { anim: boolean }) {
  const ref = useRef<HTMLElement>(null)
  const away = 'translateX(calc(100% + 8px))'
  useEnter(ref, anim, [{ transform: away }, { transform: 'none' }], 250)
  const close = useLeave(ref, [{ transform: 'none' }, { transform: away }], 200, 'notifs')
  useDismiss(ref, close, 'notifs')
  const list = useStore(history, h => h)
  const now = useClock('minute')
  const h24 = useSetting('clock24')
  const d = new Date(now)
  return (
    <aside ref={ref} className="nos-panel nos-nc nos-scroll" aria-label="Notifications" onWheel={e => e.deltaX > 40 && close()}>
      <header className="nos-nc-head">
        <h2>{d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
        {list.length > 0 && (
          <button type="button" className="os-btn" data-variant="ghost" data-size="sm" onClick={() => history.set([])}>
            Clear
          </button>
        )}
      </header>
      <div className="nos-nc-list">
        {list.length ? (
          list.map(n => (
            <article key={n.id} className="nos-nc-card">
              {n.icon ? <Icon name={n.icon} size={18} /> : <Glyph d={G.bell} size={18} />}
              <div>
                <div className="nos-nc-top">
                  <strong>{n.title}</strong>
                  <time>{ago(n.at, now)}</time>
                </div>
                {n.body && <p>{n.body}</p>}
              </div>
            </article>
          ))
        ) : (
          <p className="nos-nc-empty">No notifications</p>
        )}
      </div>
      <div className="nos-nc-widgets">
        <Month d={d} />
        <section className="nos-widget nos-w-clock" aria-label="Clock">
          <small>{d.toLocaleDateString(undefined, { weekday: 'long' })}</small>
          <time>{formatTime(now, { h24 }).replace(/\s?[AP]M$/i, '')}</time>
          <small>{d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</small>
        </section>
      </div>
    </aside>
  )
}

/* ------------------------------------------------------------------- apps */

export function AppsGrid({ anim }: { anim: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const [q, setQ] = useState('')
  const list = useMemo(() => searchApps(q, 'newos'), [q])
  useEnter(ref, anim, [{ opacity: 0 }, { opacity: 1 }], 200)
  useEnter(grid, anim, [{ opacity: 0, transform: 'scale(1.04)' }, { opacity: 1, transform: 'none' }], 200)
  const close = useLeave(ref, [{ opacity: 1 }, { opacity: 0 }], 150, 'apps')
  useDismiss(ref, close, 'apps')
  const launch = (id: string, el?: HTMLElement | null) => {
    launchOrFocus(id, el ?? undefined)
    closePanel('apps')
  }
  return (
    <div ref={ref} className="nos-apps" role="dialog" aria-label="Apps" onPointerDown={e => (e.target === e.currentTarget || e.target === grid.current) && close()}>
      <input
        className="os-input"
        data-kind="search"
        type="search"
        placeholder="Search"
        aria-label="Search apps"
        value={q}
        autoFocus
        onChange={e => setQ(e.target.value)}
        onKeyDown={e => e.key === 'Enter' && list[0] && launch(list[0].id, grid.current?.querySelector('.os-icon-img'))}
      />
      <div ref={grid} className="nos-apps-grid nos-scroll" role="list">
        {list.map((a, i) => (
          <button key={a.id} type="button" role="listitem" className="nos-apps-item" data-first={(q && i === 0) || undefined} onClick={e => launch(a.id, e.currentTarget.querySelector<HTMLElement>('.os-icon-img'))}>
            <span className="os-icon-img">
              <Icon name={a.icon} size={64} />
            </span>
            <span className="nos-apps-label">{appName(a, 'newos')}</span>
          </button>
        ))}
        {!list.length && <p className="nos-apps-none">No apps match “{q}”.</p>}
      </div>
    </div>
  )
}
