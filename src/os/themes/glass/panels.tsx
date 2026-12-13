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
import { G, Glyph, type GlyphSpec } from './icons'
import css from './panels.css?inline'
import { closePanel, history, prefs, setPrefs, togglePanel, type Panel } from './state'

/** The panels' own CSS, in the document only while a panel is open. */
// Tron reuses these panels on Glass's desktop: the same rules apply to it, recoloured by its tokens.
const scoped = css.replaceAll('[data-theme=glass]', ':is([data-theme=glass], [data-theme=tron])')
const Style = () => <style>{scoped}</style>

/* ---------------------------------------------------------------- helpers */

/** Spec 9.1 "glass" spring (d .35, bounce .2) for popovers. */
const SPRING = 'linear(0, .052, .17, .316, .463, .598, .712, .804, .875, .927, .963, .988, 1.002, 1.011, 1.014, 1.015, 1.014, 1.012, 1.01, 1.008, 1.006, 1.004, 1.003, 1.002, 1)'
const EASE_IN = 'cubic-bezier(.4, 0, 1, 1)'

/** Enter animation, only when opened by pointer (keyboard-opened panels appear instantly). */
function useEnter(ref: RefObject<HTMLElement | null>, anim: boolean, frames: Keyframe[], ms: number, easing = SPRING) {
  useLayoutEffect(() => {
    if (anim && motionOK()) ref.current?.animate(frames, { duration: ms, easing })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

/** Exit faster than the entry, then unmount. */
function useLeave(ref: RefObject<HTMLElement | null>, frames: Keyframe[], ms: number, id: Panel) {
  const done = () => closePanel(id)
  return useCallback(() => {
    const el = ref.current
    if (!el || !motionOK() || el.dataset.leaving) return done()
    el.dataset.leaving = ''
    el.animate(frames, { duration: ms, easing: EASE_IN, fill: 'forwards' }).finished.then(done, done)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

/** Close on a pointerdown outside (ignoring the panel's own trigger and open menus) and on Escape. */
function useDismiss(ref: RefObject<HTMLElement | null>, close: () => void, trigger: string, esc = true) {
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as Element
      if (ref.current?.contains(t) || t.closest?.(`[data-g-trigger="${trigger}"], .os-menu`)) return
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

const glyph = (g: GlyphSpec) => (
  <span className="g-sp-glyph">
    <Glyph g={g} size={18} />
  </span>
)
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
        const name = appName(a, 'glass')
        const kw = q && [a.description ?? '', ...(a.keywords ?? [])].some(k => k.toLowerCase().includes(q)) ? 1 : 0
        return { id: `app:${a.id}`, group: 'Applications', title: name, sub: 'Application', icon: <Icon name={a.icon} size={32} />, s: Math.max(score(name, q), kw), run: () => launchOrFocus(a.id) }
      }),
    q ? 6 : 8,
  )

  const action = (id: string, title: string, kw: string, g: GlyphSpec, run: Row['run'], onlyOnQuery = false): Row => ({
    id,
    group: 'Actions',
    title,
    sub: 'Action',
    icon: glyph(g),
    s: onlyOnQuery && !q ? 0 : Math.max(score(title, q), words(kw, q)),
    run,
  })
  add(
    [
      action('dark', dark ? 'Switch to Light Mode' : 'Switch to Dark Mode', 'toggle dark mode appearance light night scheme', dark ? G.sun : G.moon, () => updateSettings({ scheme: dark ? 'light' : 'dark' })),
      action('lite', lite ? 'Turn Off Lite Mode' : 'Turn On Lite Mode', 'performance lite mode faster battery', G.bolt, () => updateSettings({ perf: lite ? 'full' : 'lite' })),
      ...(themeManifests.length > 1 ? [action('theme', 'Switch Theme…', 'theme look skin style', G.palette, () => (setQ('theme '), 'keep'))] : []),
      ...themeManifests
        .filter(t => t.id !== 'glass')
        .map(t => action(`theme:${t.id}`, `Switch Theme to ${t.name}`, `theme ${t.name.toLowerCase()} ${t.id}`, G.palette, () => updateSettings({ theme: t.id }), true)),
      action('glass', 'Appearance Settings', 'glass accent colour color icons dock tint highlight', G.drop, () => void openApp('settings', { tab: 'theme' })),
      action('apps', 'Show Apps', 'launcher launchpad all apps grid', G.grid, () => togglePanel('apps', false)),
      action('controls', 'Open Control Center', 'control center settings toggles', G.cc, () => togglePanel('controls', false)),
      action('note', 'New Note', 'create write text', G.note, () => void openApp('notes', { new: true })),
      action('folder', 'New Folder on Desktop', 'create directory', G.folder, () => void mkdir(DESKTOP, 'New Folder')),
      action('close', 'Close All Windows', 'quit windows', G.x, () => void closeAll()),
    ],
    q ? 5 : 6,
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
          icon: <Icon name={iconForNode(n)} size={32} />,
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

/**
 * Spotlight, 27 style (spec 5.11): a "Search or Ask" capsule at 22 % of the
 * screen height; results appear in a separate glass panel below it once
 * there is a query (↓ on an empty bar shows suggestions). Opens instantly.
 */
export function Spotlight({ onClose }: { onClose(): void }) {
  const [q, setQ] = useState(lastQuery)
  const [browse, setBrowse] = useState(false)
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
  const open = !!query || browse
  const cur = open ? rows[Math.min(sel, rows.length - 1)] : undefined

  useEffect(() => void ensureFs(), [])
  // Opens instantly with the previous query selected.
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
      if (!open) return setBrowse(true)
      setSel(Math.max(0, Math.min(last, i)))
    }
    const k = e.key
    if (k === 'ArrowDown' || (e.ctrlKey && k === 'n')) go(e.metaKey ? last : e.altKey ? groupStart(sel, 1) : sel + 1)
    else if (k === 'ArrowUp' || (e.ctrlKey && k === 'p')) go(e.metaKey ? 0 : e.altKey ? groupStart(sel, -1) : sel - 1)
    else if (k === 'Enter') {
      e.preventDefault()
      if (open) run(sel, e.metaKey || e.ctrlKey)
    } else if (k === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (q) setQ('')
      else if (browse) setBrowse(false)
      else onClose()
    }
  }

  let group = ''
  return (
    <div ref={box} className="os-spotlight" role="dialog" aria-label="Search">
      <Style />
      <div className="g-sp-bar">
        <Glyph g={G.search} size={20} w={1.5} />
        <input
          ref={input}
          value={q}
          placeholder="Search or Ask"
          role="combobox"
          aria-expanded={open}
          aria-controls="g-sp-list"
          aria-activedescendant={cur ? `g-sp-${sel}` : undefined}
          aria-autocomplete="list"
          spellCheck={false}
          autoComplete="off"
          onChange={e => setQ(e.target.value)}
          onKeyDown={onKeyDown}
        />
      </div>
      {open && (
        <div className="g-sp-panel">
          {rows.length ? (
            <div ref={list} id="g-sp-list" className="g-sp-list" role="listbox" aria-label="Results">
              {rows.map((r, i) => {
                const head = r.group !== group && (group = r.group)
                return (
                  <div key={r.id} role="presentation">
                    {head && <div className="g-sp-heading">{head}</div>}
                    <div
                      id={`g-sp-${i}`}
                      role="option"
                      aria-selected={i === sel}
                      className="g-sp-item"
                      onPointerMove={() => i !== sel && setSel(i)}
                      onPointerDown={e => e.preventDefault()}
                      onClick={e => run(i, e.metaKey || e.ctrlKey)}
                    >
                      <span className="g-sp-icon">{r.icon}</span>
                      <span className="g-sp-title">{r.title}</span>
                      {r.sub && <span className="g-sp-sub">{r.sub}</span>}
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="g-sp-empty">No results</div>
          )}
          <footer className="g-sp-foot">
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
          </footer>
        </div>
      )}
    </div>
  )
}

/* --------------------------------------------------------- control center */

/** A 1×1 control (spec 5.8): 48 px glass circle, label under it. */
function Toggle({ g, label, on, disabled, onClick }: { g: GlyphSpec; label: string; on: boolean; disabled?: boolean; onClick(): void }) {
  return (
    <button type="button" className="g-cc-toggle" aria-pressed={on} disabled={disabled} onClick={onClick}>
      <span className="g-cc-dot">
        <Glyph g={g} size={20} w={1.3} />
      </span>
      <span className="g-cc-label">{label}</span>
    </button>
  )
}

/** A row of a 2×1 tile: 32 px circle, title, status. */
function Row({ g, label, sub, on, onClick }: { g: GlyphSpec; label: string; sub: string; on: boolean; onClick(): void }) {
  return (
    <button type="button" className="g-cc-row" aria-pressed={on} onClick={onClick}>
      <span className="g-cc-dot">
        <Glyph g={g} size={16} />
      </span>
      <span className="g-cc-text">
        <b>{label}</b>
        <small>{sub}</small>
      </span>
    </button>
  )
}

/** Remembered level for the Glass toggle (off = fully tinted). */
let glassBefore = 0.5

export function ControlCenter({ anim }: { anim: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEnter(ref, anim, [{ opacity: 0, transform: 'scale(.95)' }, { opacity: 1, transform: 'none' }], 300)
  const close = useLeave(ref, [{ opacity: 1 }, { opacity: 0, transform: 'scale(.97)' }], 150, 'controls')
  useDismiss(ref, close, 'controls')
  const s = useStore(settings, x => x)
  const level = useStore(prefs, p => p.glass)
  const scheme = useEnv('scheme')
  const perf = useEnv('perf')
  const reduced = useEnv('transparency') === 'reduced'
  const full = useStore(pwa, x => x.fullscreen)
  const flip = (k: 'clock24' | 'showSeconds' | 'sounds' | 'restoreSession') => () => updateSettings(x => ({ [k]: !x[k] }))
  const glassOn = level < 1 && !reduced

  return (
    <div ref={ref} className="g-panel g-cc" role="dialog" aria-label="Control Center">
      <Style />
      <div className="g-cc-tile g-cc-wide">
        <Row g={G.clock} label="24-Hour" sub={s.clock24 ? 'Clock on' : 'Clock off'} on={s.clock24} onClick={flip('clock24')} />
        <Row g={G.timer} label="Seconds" sub={s.showSeconds ? (perf === 'lite' ? 'Off in Lite' : 'On') : 'Off'} on={s.showSeconds} onClick={flip('showSeconds')} />
      </div>
      <div className="g-cc-tile g-cc-wide g-cc-center">
        <Row g={G.history} label="Reopen" sub={s.restoreSession ? 'Windows on' : 'Windows off'} on={s.restoreSession} onClick={flip('restoreSession')} />
      </div>
      <Toggle g={G.moon} label="Dark Mode" on={scheme === 'dark'} onClick={() => updateSettings({ scheme: scheme === 'dark' ? 'light' : 'dark' })} />
      <Toggle
        g={G.drop}
        label="Glass"
        on={glassOn}
        disabled={reduced}
        onClick={() => {
          if (glassOn) {
            glassBefore = level
            setPrefs({ glass: 1 })
          } else setPrefs({ glass: glassBefore < 1 ? glassBefore : 0.5 })
        }}
      />
      <Toggle g={G.bolt} label="Lite Mode" on={perf === 'lite'} onClick={() => updateSettings({ perf: perf === 'lite' ? 'full' : 'lite' })} />
      <Toggle g={G.expand} label="Full Screen" on={full} onClick={() => void toggleFullscreen()} />
      <div className="g-cc-slider">
        <b>Glass</b>
        <label className="g-cc-track" style={{ ['--v' as string]: 1 - level }}>
          <i aria-hidden />
          <Glyph g={G.drop} size={16} />
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={1 - level}
            disabled={reduced}
            aria-label="Glass clarity"
            onChange={e => setPrefs({ glass: 1 - Number(e.target.value) })}
          />
        </label>
      </div>
      <div className="g-cc-foot">
        <span className="os-hint">⌥C Control Center · ⌥N Notifications</span>
        <button
          type="button"
          className="os-btn"
          data-variant="ghost"
          data-size="sm"
          onClick={() => {
            openApp('settings', { tab: 'theme' })
            closePanel('controls')
          }}
        >
          Appearance…
        </button>
      </div>
    </div>
  )
}

/* ---------------------------------------------------- notification center */

const ago = (at: number, now: number) => {
  const m = Math.floor((now - at) / 60000)
  return m < 1 ? 'now' : m < 60 ? `${m}m ago` : `${Math.floor(m / 60)}h ago`
}

function Month({ d }: { d: Date }) {
  const y = d.getFullYear()
  const m = d.getMonth()
  const first = new Date(y, m, 1).getDay()
  const days = new Date(y, m + 1, 0).getDate()
  // 1 Jan 2023 was a Sunday: localised narrow weekday names.
  const names = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i).toLocaleDateString(undefined, { weekday: 'narrow' }))
  return (
    <section className="g-widget g-w-cal" aria-label="Calendar">
      <header>{d.toLocaleDateString(undefined, { month: 'long' }).toUpperCase()}</header>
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

export function NotificationCenter({ anim }: { anim: boolean }) {
  const ref = useRef<HTMLElement>(null)
  const away = 'translateX(calc(100% + 12px))'
  useEnter(ref, anim, [{ transform: away }, { transform: 'none' }], 450)
  const close = useLeave(ref, [{ transform: 'none' }, { transform: away }], 200, 'notifs')
  useDismiss(ref, close, 'notifs')
  const list = useStore(history, h => h)
  const now = useClock('minute')
  const h24 = useSetting('clock24')
  const d = new Date(now)
  return (
    <aside ref={ref} className="g-nc" aria-label="Notification Center" onWheel={e => e.deltaX > 40 && close()}>
      <Style />
      <div className="g-nc-list">
        {list.length > 0 && (
          <header className="g-nc-head">
            <h2>Notifications</h2>
            <button type="button" className="g-nc-clear" aria-label="Clear all" onClick={() => history.set([])}>
              <Glyph g={G.x} size={12} w={1.8} />
            </button>
          </header>
        )}
        {list.map(n => (
          <article key={n.id} className="g-nc-card">
            <span className="g-nc-icon">{n.icon ? <Icon name={n.icon} size={32} /> : <Glyph g={G.bell} size={18} />}</span>
            <div>
              <div className="g-nc-top">
                <strong>{n.title}</strong>
                <time>{ago(n.at, now)}</time>
              </div>
              {n.body && <p>{n.body}</p>}
            </div>
          </article>
        ))}
      </div>
      <div className="g-nc-widgets">
        <section className="g-widget g-w-clock" aria-label="Clock">
          <small>{d.toLocaleDateString(undefined, { weekday: 'long' })}</small>
          <time>{formatTime(now, { h24 }).replace(/\s?[AP]M$/i, '')}</time>
          <small>{d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</small>
        </section>
        <Month d={d} />
        {!list.length && <p className="g-nc-empty">No Notifications</p>}
      </div>
    </aside>
  )
}

/* ------------------------------------------------------------------- apps */

/** Apps view (spec 5.10): full-screen blurred backdrop, a search field and a grid of up to 7 columns. */
export function AppsGrid({ anim }: { anim: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const [q, setQ] = useState('')
  const list = useMemo(() => searchApps(q, 'glass'), [q])
  useEnter(ref, anim, [{ opacity: 0 }, { opacity: 1 }], 220, 'ease-out')
  useEnter(grid, anim, [{ opacity: 0, transform: 'scale(1.06)' }, { opacity: 1, transform: 'none' }], 420)
  const close = useLeave(ref, [{ opacity: 1 }, { opacity: 0 }], 160, 'apps')
  useDismiss(ref, close, 'apps')
  const launch = (id: string, el?: HTMLElement | null) => {
    launchOrFocus(id, el ?? undefined)
    closePanel('apps')
  }
  return (
    <div ref={ref} className="g-apps" role="dialog" aria-label="Apps" onPointerDown={e => (e.target === e.currentTarget || e.target === grid.current) && close()}>
      <Style />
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
      <div ref={grid} className="g-apps-grid" role="list">
        {list.map((a, i) => (
          <button key={a.id} type="button" role="listitem" className="g-apps-item" data-first={(q && i === 0) || undefined} onClick={e => launch(a.id, e.currentTarget.querySelector<HTMLElement>('.os-icon-img'))}>
            <span className="os-icon-img">
              <Icon name={a.icon} size={80} />
            </span>
            <span className="g-apps-label">{appName(a, 'glass')}</span>
          </button>
        ))}
        {!list.length && <p className="g-apps-none">No apps match “{q}”.</p>}
      </div>
    </div>
  )
}
