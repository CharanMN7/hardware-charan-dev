import { memo, useEffect, useMemo, useRef } from 'react'
import { apps, appName, getApp, pinnedApps } from '@os/core/apps'
import { BRAND } from '@os/core/brand'
import { emit } from '@os/core/bus'
import { useEnv } from '@os/core/env'
import { DESKTOP, DOCS, fsStore, mkdir, PICS } from '@os/core/fs'
import { contextMenuHandlers } from '@os/core/gestures'
import { toasts } from '@os/core/notify'
import { closeMenu, openMenu, useOpenMenu } from '@os/core/popups'
import { settings, updateSettings } from '@os/core/settings'
import { shallowArray, useStore } from '@os/core/store'
import { Icon, themeManifests } from '@os/core/themes'
import type { AppManifest, MenuItem, MenuSpec } from '@os/core/types'
import { closeAll, focus, minimize, openApp, wm } from '@os/core/wm'
import { motionOK } from '@os/shell/anim'
import { preloadApp } from '@os/shell/appComponent'
import { Clock, launchOrFocus, MenuBarItems, quitApp, useGlobalMenus, useLauncher, windowMenu } from '@os/shell/parts'
import { AppsTile, G, Glyph } from './icons'
import { AppsGrid, Controls, Notifications, Spotlight } from './panels'
import { closePanel, history, togglePanel, ui } from './state'

/* ------------------------------------------------------------------ menus */

const osMenu = (): MenuItem[] => [
  { label: BRAND.about, onSelect: () => openApp('about') },
  { type: 'separator' },
  { label: 'Settings…', shortcut: '⌘,', onSelect: () => openApp('settings') },
  { label: 'Apps', shortcut: 'F4', onSelect: () => togglePanel('apps') },
  { type: 'separator' },
  { label: 'Theme', submenu: themeManifests.map(t => ({ label: t.name, checked: settings.get().theme === t.id, onSelect: () => updateSettings({ theme: t.id }) })) },
  { label: 'Lite Mode', checked: document.documentElement.dataset.perf === 'lite', onSelect: () => updateSettings({ perf: document.documentElement.dataset.perf === 'lite' ? 'full' : 'lite' }) },
  { type: 'separator' },
  { label: 'Close All Windows', onSelect: () => void closeAll() },
]

/** Menus shown while no window is focused: the file manager owns the bar (macOS Finder). */
const FINDER: MenuSpec[] = [
  { label: 'Files', items: [{ label: BRAND.about, onSelect: () => openApp('about') }, { type: 'separator' }, { label: 'Settings…', shortcut: '⌘,', onSelect: () => openApp('settings') }] },
  {
    label: 'File',
    items: [
      { label: 'New Files Window', onSelect: () => openApp('files') },
      { label: 'New Folder', onSelect: () => void mkdir(DESKTOP, 'New Folder') },
      { label: 'New Note', onSelect: () => openApp('notes', { new: true }) },
    ],
  },
  {
    label: 'Go',
    items: [
      { label: 'Apps', shortcut: 'F4', onSelect: () => togglePanel('apps') },
      { type: 'separator' },
      { label: 'Documents', onSelect: () => openApp('files', { folder: DOCS }) },
      { label: 'Pictures', onSelect: () => openApp('files', { folder: PICS }) },
      { label: 'Desktop', onSelect: () => openApp('files', { folder: DESKTOP }) },
      { type: 'separator' },
      { label: 'Trash', onSelect: () => openApp('trash') },
    ],
  },
  windowMenu(undefined),
  { label: 'Help', items: [{ label: 'Search', shortcut: '⌘K', onSelect: () => emit('launcher:toggle') }, { label: BRAND.about, onSelect: () => openApp('about') }] },
]

/** Our mark: two overlapping circles, the left filled, the right outlined. */
const Mark = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
    <circle cx="5.75" cy="8" r="4.5" fill="currentColor" />
    <circle cx="10.25" cy="8" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
  </svg>
)

const clockText = (d: Date, t: string) =>
  `${d.toLocaleDateString(undefined, { weekday: 'short' })} ${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}  ${t}`

const MenuBar = memo(function MenuBar({ search }: { search: boolean }) {
  const menus = useGlobalMenus('mac', { finder: FINDER })
  const panel = useStore(ui, s => s.panel)
  const open = useOpenMenu()
  const showOs = (el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    openMenu({ items: osMenu(), x: r.left, y: r.bottom, anchor: { left: r.left, right: r.right, top: r.top, bottom: r.bottom }, source: 'osmenu' })
  }
  return (
    <nav className="os-menubar" role="menubar" aria-label="Menu bar">
      <button
        type="button"
        className="os-menubar-item"
        data-kind="system"
        role="menuitem"
        aria-label={BRAND.name}
        aria-haspopup="menu"
        aria-expanded={open?.source === 'osmenu'}
        data-menu-source="osmenu"
        onPointerDown={e => {
          if (e.button) return
          e.preventDefault()
          if (open?.source === 'osmenu') closeMenu()
          else showOs(e.currentTarget)
        }}
        onKeyDown={e => (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') && (e.preventDefault(), showOs(e.currentTarget))}
      >
        <Mark />
      </button>
      <MenuBarItems menus={menus} source="gmb" boldFirst />
      <span className="nos-spacer" />
      <button type="button" className="os-menubar-item" data-kind="status" aria-label="Search" aria-pressed={search} data-nos-trigger="search" onClick={() => emit('launcher:toggle')}>
        <Glyph d={G.search} />
      </button>
      <button type="button" className="os-menubar-item" data-kind="status" aria-label="Controls" aria-pressed={panel === 'controls'} aria-haspopup="dialog" data-nos-trigger="controls" onClick={e => togglePanel('controls', e.detail > 0)}>
        <Glyph d={G.sliders} />
      </button>
      <button type="button" className="os-menubar-item" data-kind="status" aria-label="Notifications" aria-pressed={panel === 'notifs'} aria-haspopup="dialog" data-nos-trigger="notifs" onClick={e => togglePanel('notifs', e.detail > 0)}>
        <Clock render={clockText} />
      </button>
    </nav>
  )
})

/* ------------------------------------------------------------------- dock */

/** Transform-only dock magnification (newos.md 3.14): one rAF per move, no React, no layout. */
function magnify(dock: HTMLElement, base: number) {
  const MAX = 1.5
  const R = base * 3.25
  const EASE = 'cubic-bezier(0.23, 1, 0.32, 1)'
  const plate = dock.querySelector<HTMLElement>('.os-dock-plate')
  const ac = new AbortController()
  const opts = { signal: ac.signal }
  type Part = { el: HTMLElement; img: HTMLElement | null; label: HTMLElement | null; c: number }
  let parts: Part[] = []
  let n = 0
  let W = 0
  let x = 0
  let raf = 0
  let enterT = 0
  let leaveT = 0
  const measure = () => {
    const left = dock.getBoundingClientRect().left
    parts = [...dock.querySelectorAll<HTMLElement>(':scope > .os-dock-item, :scope > .os-dock-sep')].map(el => ({
      el,
      img: el.querySelector<HTMLElement>('.os-icon-img'),
      label: el.querySelector<HTMLElement>('.os-dock-label'),
      c: el.classList.contains('os-dock-item') ? left + el.offsetLeft + el.offsetWidth / 2 : NaN,
    }))
    W = dock.offsetWidth
    n = dock.childElementCount
  }
  const ease = (v: string) =>
    parts.forEach(({ el, img, label }) => {
      el.style.transition = v && `translate ${v}`
      if (img) img.style.transition = v && `scale ${v}`
      if (label) label.style.transition = v && `translate ${v}`
    })
  const frame = () => {
    raf = 0
    const s = parts.map(p => {
      const d = Math.abs(x - p.c)
      return d < R ? 1 + (MAX - 1) * Math.cos((d / R) * (Math.PI / 2)) ** 2 : 1
    })
    const grow = s.reduce((a, v) => a + (v - 1) * base, 0)
    let acc = -grow / 2
    parts.forEach(({ el, img, label }, i) => {
      const extra = (s[i] - 1) * base
      el.style.translate = `${acc + extra / 2}px 0`
      if (img) img.style.scale = String(s[i])
      if (label) label.style.translate = `-50% ${-extra}px`
      acc += extra
    })
    if (plate) plate.style.width = `${W + grow}px`
  }
  dock.addEventListener('pointerenter', e => {
    if (e.pointerType !== 'mouse') return void (parts = [])
    clearTimeout(leaveT)
    if (plate) plate.style.transition = `width 120ms ${EASE}`
    measure()
    ease(`120ms ${EASE}`)
    clearTimeout(enterT)
    enterT = window.setTimeout(() => {
      ease('')
      if (plate) plate.style.transition = ''
    }, 120)
  }, opts)
  dock.addEventListener('pointermove', e => {
    if (!parts.length || e.pointerType !== 'mouse') return
    if (dock.childElementCount !== n) measure() // an app launched or quit under the pointer
    x = e.clientX
    if (!raf) raf = requestAnimationFrame(frame)
  }, opts)
  dock.addEventListener('pointerleave', () => {
    if (!parts.length) return
    cancelAnimationFrame(raf)
    raf = 0
    clearTimeout(enterT)
    ease(`200ms ${EASE}`)
    if (plate) {
      plate.style.transition = `width 200ms ${EASE}`
      plate.style.width = ''
    }
    parts.forEach(({ el, img, label }) => {
      el.style.translate = ''
      if (img) img.style.scale = ''
      if (label) label.style.translate = ''
    })
    const done = parts
    leaveT = window.setTimeout(() => {
      if (plate) plate.style.transition = ''
      done.forEach(({ el, img, label }) => {
        el.style.transition = ''
        if (img) img.style.transition = ''
        if (label) label.style.transition = ''
      })
    }, 220)
  }, opts)
  addEventListener('resize', () => (parts = []), { passive: true, signal: ac.signal })
  return () => {
    ac.abort()
    cancelAnimationFrame(raf)
    clearTimeout(enterT)
    clearTimeout(leaveT)
    parts.forEach(({ el, img, label }) => {
      el.style.translate = el.style.transition = ''
      if (img) img.style.scale = img.style.transition = ''
      if (label) label.style.translate = label.style.transition = ''
    })
    if (plate) plate.style.width = plate.style.transition = ''
  }
}

function dockMenu(a: AppManifest, wins: string[]): MenuItem[] {
  const s = wm.get()
  const visible = wins.filter(id => s.wins[id]?.mode !== 'minimized')
  return [
    ...wins.map(id => ({ label: s.wins[id]?.title || appName(a, 'newos'), checked: s.focused === id, onSelect: () => focus(id) })),
    ...(wins.length ? [{ type: 'separator' as const }] : []),
    { label: wins.length && !a.singleton ? 'New Window' : 'Open', onSelect: () => (wins.length && !a.singleton ? openApp(a.id) : launchOrFocus(a.id)) },
    ...(wins.length
      ? [
          { label: 'Hide', disabled: !visible.length, onSelect: () => visible.forEach(minimize) },
          { type: 'separator' as const },
          { label: 'Quit', onSelect: () => quitApp(a.id) },
        ]
      : []),
  ]
}

function hop(el: HTMLElement) {
  if (!motionOK()) return
  el.setAttribute('data-launching', '')
  setTimeout(() => el.removeAttribute('data-launching'), 420)
}

const DockApp = memo(function DockApp({ app, wins, icon, size }: { app: AppManifest; wins: string; icon?: AppManifest['icon']; size: number }) {
  const ids = wins ? wins.split(' ') : []
  const name = appName(app, 'newos')
  const ctx = useMemo(() => contextMenuHandlers(() => dockMenu(app, wins ? wins.split(' ') : []), { title: name, source: `dock:${app.id}` }), [app, wins, name])
  return (
    <button
      type="button"
      className="os-dock-item"
      data-app-id={app.id}
      data-running={ids.length > 0 || undefined}
      aria-label={name}
      onPointerEnter={() => preloadApp(app.id)}
      onPointerDown={ctx.onPointerDown}
      onPointerMove={ctx.onPointerMove}
      onPointerUp={ctx.onPointerUp}
      onPointerCancel={ctx.onPointerCancel}
      onContextMenu={e => {
        e.preventDefault()
        if (ctx.consumedClick()) return
        // Above the icon, like a Dock menu (place() flips up when the anchor bottom overflows).
        const r = e.currentTarget.getBoundingClientRect()
        openMenu({ items: dockMenu(app, ids), x: r.left, y: r.top, anchor: { left: r.left, right: r.right, top: r.top - 8, bottom: innerHeight }, source: `dock:${app.id}` })
      }}
      onClick={e => {
        if (ctx.consumedClick()) return
        if (!ids.length) hop(e.currentTarget)
        launchOrFocus(app.id, e.currentTarget)
      }}
    >
      <span className="os-icon-img">
        <Icon name={icon ?? app.icon} size={size} />
      </span>
      <span className="os-dock-label" aria-hidden>
        {name}
      </span>
      {/* Minimize/restore animation targets (shell/anim.ts looks up [data-task-id]). */}
      {ids.map(id => (
        <i key={id} className="nos-anchor" data-task-id={id} aria-hidden />
      ))}
    </button>
  )
})

const Dock = memo(function Dock() {
  const form = useEnv('form')
  const input = useEnv('input')
  const perf = useEnv('perf')
  const motion = useEnv('motion')
  const size = form === 'tablet' ? 64 : 48
  // "appId winId" in open order: stable while focus changes, so focusing never re-renders the dock.
  const pairs = useStore(wm, s => Object.keys(s.wins).map(id => `${s.wins[id].appId} ${id}`), shallowArray)
  const trashFull = useStore(fsStore, s => Object.values(s.nodes).some(n => n.trashed))
  const byApp = useMemo(() => {
    const m = new Map<string, string>()
    for (const p of pairs) {
      const [a, id] = p.split(' ')
      m.set(a, m.has(a) ? `${m.get(a)} ${id}` : id)
    }
    return m
  }, [pairs])
  const pinned = useMemo(() => pinnedApps().filter(a => a.id !== 'trash'), [])
  const extra = apps.filter(a => byApp.has(a.id) && a.id !== 'trash' && !pinned.includes(a))
  const trash = getApp('trash')
  const ref = useRef<HTMLElement>(null)
  const canMagnify = input === 'mouse' && perf === 'full' && motion === 'full' && form === 'desktop'

  useEffect(() => (ref.current && canMagnify ? magnify(ref.current, size) : undefined), [canMagnify, size])

  const item = (a: AppManifest) => <DockApp key={a.id} app={a} wins={byApp.get(a.id) ?? ''} size={size} />
  return (
    <nav ref={ref} className="os-dock" aria-label="Dock">
      <span className="os-dock-plate" aria-hidden />
      {pinned.slice(0, 1).map(item)}
      <button type="button" className="os-dock-item" aria-label="Apps" onClick={e => togglePanel('apps', e.detail > 0)} data-nos-trigger="apps">
        <span className="os-icon-img">
          <AppsTile size={size} />
        </span>
        <span className="os-dock-label" aria-hidden>
          Apps
        </span>
      </button>
      {pinned.slice(1).map(item)}
      {extra.length > 0 && <span className="os-dock-sep" aria-hidden />}
      {extra.map(item)}
      {trash && (
        <>
          <span className="os-dock-sep" aria-hidden />
          <DockApp app={trash} wins={byApp.get('trash') ?? ''} icon={trashFull ? 'trash-full' : 'trash-empty'} size={size} />
        </>
      )}
    </nav>
  )
})

/* ------------------------------------------------------ toasts (Sonner) */

const heights = new WeakMap<HTMLElement, number>()

/** Measure the stack once per change and write per-toast offsets (never a container variable). */
function layoutToasts() {
  const box = document.querySelector('.os-toaster')
  if (!box) return
  const list = [...box.querySelectorAll<HTMLElement>(':scope > .os-toast')].reverse()
  const hs = list.map(el => {
    let h = heights.get(el)
    if (h === undefined) {
      el.style.height = 'auto'
      h = el.offsetHeight
      el.style.height = ''
      heights.set(el, h)
    }
    return h
  })
  let y = 0
  list.forEach((el, i) => {
    el.style.setProperty('--y', `${y}px`)
    el.style.setProperty('--fh', `${hs[0]}px`)
    y += hs[i] + 14
  })
}

/** Swipe a toast away (right on desktop, up on phones): 1:1 drag, wrong direction damped. */
function swipe(e: PointerEvent, up: boolean) {
  const t = e.target as HTMLElement
  const el = t.closest?.<HTMLElement>('.os-toast')
  if (!el || t.closest('button') || e.button) return
  const s0 = up ? e.clientY : e.clientX
  const t0 = e.timeStamp
  let d = 0
  try {
    el.setPointerCapture(e.pointerId)
  } catch {
    /* pointer already gone */
  }
  el.style.transition = 'none'
  const move = (ev: PointerEvent) => {
    const raw = (up ? ev.clientY : ev.clientX) - s0
    d = (up ? raw < 0 : raw > 0) ? raw : raw / (1.5 + Math.abs(raw) / 20)
    el.style.translate = up ? `0 ${d}px` : `${d}px 0`
  }
  const end = (ev: PointerEvent) => {
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', end)
    el.removeEventListener('pointercancel', end)
    el.style.transition = ''
    const v = Math.abs(d) / Math.max(1, ev.timeStamp - t0)
    if ((up ? d < 0 : d > 0) && (Math.abs(d) >= 45 || v > 0.11)) {
      el.style.translate = up ? '0 -130%' : 'calc(100% + 32px) 0'
      el.style.opacity = '0'
      setTimeout(() => el.querySelector<HTMLElement>('.os-toast-close')?.click(), motionOK() ? 200 : 0)
    } else el.style.translate = ''
  }
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', end)
  el.addEventListener('pointercancel', end)
}

/** Toast stack + swipe + history recording. Used by the desktop shell and the phone status bar. */
export function useToastStack(phone: boolean) {
  useEffect(() => {
    let raf = 0
    const seen = new Set(toasts.get().map(t => t.id))
    const unsub = toasts.subscribe(() => {
      if (!raf) raf = requestAnimationFrame(() => ((raf = 0), layoutToasts()))
      const fresh = toasts.get().filter(t => !seen.has(t.id))
      if (!fresh.length) return
      fresh.forEach(t => seen.add(t.id))
      const now = Date.now()
      history.set(h => [...fresh.reverse().map(t => ({ id: t.id, title: t.title, body: t.body, icon: t.icon, at: now })), ...h].slice(0, 30))
    })
    const down = (e: PointerEvent) => swipe(e, phone)
    // Alt+T focuses the newest toast (Sonner's hotkey).
    const key = (e: KeyboardEvent) => e.altKey && e.code === 'KeyT' && document.querySelector<HTMLElement>('.os-toast:last-child .os-btn, .os-toast:last-child .os-toast-close')?.focus()
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key)
    return () => {
      unsub()
      cancelAnimationFrame(raf)
      document.removeEventListener('pointerdown', down)
      document.removeEventListener('keydown', key)
    }
  }, [phone])
}

/* ------------------------------------------------------------------ shell */

const editable = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))

export function Shell() {
  const [search, setSearch] = useLauncher()
  const { panel, anim } = useStore(ui, s => s)
  useToastStack(false)

  // Opening Search closes any panel.
  useEffect(() => void (search && closePanel()), [search])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F4') {
        e.preventDefault()
        togglePanel('apps', false)
        return
      }
      if (!e.altKey || e.metaKey || e.ctrlKey || editable(e.target)) return
      if (e.code === 'KeyC') togglePanel('controls', false)
      else if (e.code === 'KeyN') togglePanel('notifs', false)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <MenuBar search={search} />
      <Dock />
      {search && <Spotlight onClose={() => setSearch(false)} />}
      {panel === 'controls' && <Controls anim={anim} />}
      {panel === 'notifs' && <Notifications anim={anim} />}
      {panel === 'apps' && <AppsGrid anim={anim} />}
    </>
  )
}

