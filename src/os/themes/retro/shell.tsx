import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { appName, getApp, launcherApps } from '@os/core/apps'
import { emit } from '@os/core/bus'
import { env, useEnv } from '@os/core/env'
import { DESKTOP, DOCS, mkdir, PICS } from '@os/core/fs'
import { toasts } from '@os/core/notify'
import { closeMenu, openMenu, shortcutLabel, useOpenMenu } from '@os/core/popups'
import { settings, updateSettings } from '@os/core/settings'
import { useStore } from '@os/core/store'
import { themeManifests, useTheme } from '@os/core/themes'
import type { AppManifest, MenuItem, MenuSpec, WinState } from '@os/core/types'
import { focus, minimize, openApp, requestClose, useFocusedWin, useMenus, wm } from '@os/core/wm'
import { Clock, launchOrFocus, MenuBarItems, quitApp, searchApps, useLauncher } from '@os/shell/parts'
import { Bitmap, icons, PatternDefs, SysGlyph } from './icons'
import { prefs, setPrefs, VARIATIONS, type Variation } from './state'
import { wallpapers } from './wallpapers'

/* ---------------------------------------------------------------- menu blink */

/**
 * A chosen menu item blinks once before its command runs (General Controls' "Menu Blinking: 1 time";
 * none in lite). The click is held in the capture phase, the row toggles [data-blink] every 50 ms, then
 * the same click is replayed for the menu's own handler.
 */
function useMenuBlink() {
  useEffect(() => {
    let replaying = false
    let timer = 0
    const onClick = (e: MouseEvent) => {
      if (replaying) return
      const el = (e.target as Element | null)?.closest?.<HTMLElement>('.os-menu-item')
      if (!el || el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('aria-haspopup') || el.querySelector('.os-menu-arrow')) return
      if (el.hasAttribute('data-blink-run')) return void (e.stopPropagation(), e.preventDefault())
      const n = env.get().perf === 'lite' ? 0 : 1
      if (!n) return
      e.stopPropagation()
      e.preventDefault()
      el.setAttribute('data-blink-run', '')
      let i = 0
      const step = () => {
        if (i < n * 2) {
          el.toggleAttribute('data-blink', i % 2 === 0)
          i++
          timer = window.setTimeout(step, 50)
          return
        }
        el.removeAttribute('data-blink')
        el.removeAttribute('data-blink-run')
        if (!el.isConnected) return
        replaying = true
        el.click()
        replaying = false
      }
      step()
    }
    window.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('click', onClick, true)
      clearTimeout(timer)
    }
  }, [])
}

/* ------------------------------------------------------------- alert flash */

/**
 * With the sound off, a classic alert "beep" blinked the menu bar once. New notifications do the
 * same: the bar inverts for two frames (CSS [data-flash]); never with reduced motion.
 */
function useAlertFlash() {
  useEffect(() => {
    let count = toasts.get().length
    let timer = 0
    const unsub = toasts.subscribe(() => {
      const n = toasts.get().length
      const bar = document.querySelector<HTMLElement>('.os-menubar')
      if (n > count && bar && env.get().motion === 'full') {
        bar.setAttribute('data-flash', '')
        clearTimeout(timer)
        timer = window.setTimeout(() => bar.removeAttribute('data-flash'), 34)
      }
      count = n
    })
    return () => {
      unsub()
      clearTimeout(timer)
    }
  }, [])
}

/* -------------------------------------------------------------------- menus */

const NAME = (a: AppManifest) => appName(a, 'retro')

/** The system menu: About, the apps (a 7.5-style launcher), Find, Control Panels, the theme switch. */
function systemMenu(): MenuItem[] {
  const list = launcherApps()
    .filter(a => a.id !== 'about')
    .sort((a, b) => NAME(a).localeCompare(NAME(b)))
  return [
    { label: 'About This Computer…', onSelect: () => openApp('about') },
    { type: 'separator' },
    ...list.map(a => ({ label: NAME(a), icon: a.icon, onSelect: () => launchOrFocus(a.id) })),
    { type: 'separator' },
    { label: 'Find…', shortcut: '⌘K', onSelect: () => emit('launcher:toggle') },
    { label: 'Theme', submenu: themeManifests.map(t => ({ label: t.name, checked: settings.get().theme === t.id, onSelect: () => updateSettings({ theme: t.id }) })) },
  ]
}

/** The desktop owns the menu bar while no window is active (the classic file-manager menus). */
const DESKTOP_MENUS: MenuSpec[] = [
  {
    label: 'File',
    items: [
      { label: 'New Folder', shortcut: '⌘N', onSelect: () => void mkdir(DESKTOP, 'New Folder') },
      { label: 'Open Disk', shortcut: '⌘O', onSelect: () => openApp('files') },
      { label: 'New Note', onSelect: () => openApp('notes', { new: true }) },
      { type: 'separator' },
      { label: 'Find…', shortcut: '⌘K', onSelect: () => emit('launcher:toggle') },
    ],
  },
  {
    label: 'Edit',
    items: [
      { label: 'Undo', shortcut: '⌘Z', disabled: true },
      { type: 'separator' },
      { label: 'Cut', shortcut: '⌘X', disabled: true },
      { label: 'Copy', shortcut: '⌘C', disabled: true },
      { label: 'Paste', shortcut: '⌘V', disabled: true },
      { label: 'Clear', disabled: true },
      { label: 'Select All', shortcut: '⌘A', disabled: true },
    ],
  },
  {
    label: 'Go',
    items: [
      { label: 'Documents', onSelect: () => openApp('files', { folder: DOCS }) },
      { label: 'Pictures', onSelect: () => openApp('files', { folder: PICS }) },
      { label: 'Desktop', onSelect: () => openApp('files', { folder: DESKTOP }) },
    ],
  },
  {
    label: 'Special',
    items: [
      { label: 'Clean Up Desktop', onSelect: () => updateSettings(s => ({ iconCells: { ...s.iconCells, retro: {} } })) },
      { label: 'Empty Trash…', onSelect: () => openApp('trash') },
      { type: 'separator' },
      { label: 'Control Panels', onSelect: () => openApp('settings') },
      { type: 'separator' },
      { label: 'Restart', onSelect: () => location.reload() },
    ],
  },
]

/**
 * The focused app's menus, the classic way: no app-name menu; Close Window and Quit live at the end
 * of File (a File menu is added when the app has none).
 */
function useRetroMenus(): MenuSpec[] {
  const win = useFocusedWin()
  const menus = useMenus(win?.id ?? null)
  const id = win?.id
  const appId = win?.appId
  return useMemo(() => {
    if (!id || !appId) return DESKTOP_MENUS
    const app = getApp(appId)
    const name = app ? NAME(app) : ''
    const own = menus ?? []
    const hasClose = (m: MenuSpec) => m.items.some(i => 'label' in i && /^close( window)?$/i.test(i.label))
    const tail: MenuItem[] = [{ label: `Quit ${name}`, shortcut: shortcutLabel('q', 'mac'), onSelect: () => quitApp(appId) }]
    const close: MenuItem = { label: 'Close Window', shortcut: '⌘W', onSelect: () => void requestClose(id) }
    const fi = own.findIndex(m => m.label === 'File')
    if (fi < 0) return [{ label: 'File', items: [close, { type: 'separator' }, ...tail] }, ...own]
    const file = own[fi]
    const items: MenuItem[] = [...file.items, { type: 'separator' }, ...(hasClose(file) ? [] : [close]), ...tail]
    return own.map((m, i) => (i === fi ? { ...m, items } : m))
  }, [id, appId, menus])
}

/** The application menu (right end): hide/show, then the running apps with a check on the front one. */
function applicationMenu(front: WinState | undefined): MenuItem[] {
  const s = wm.get()
  const running = [...new Set(s.order.map(id => s.wins[id]?.appId).filter(Boolean) as string[])]
  const frontApp = front ? getApp(front.appId) : undefined
  const ids = (pred: (w: WinState) => boolean) => s.order.filter(id => s.wins[id] && pred(s.wins[id]))
  return [
    {
      label: `Hide ${frontApp ? NAME(frontApp) : 'Desktop'}`,
      disabled: !front,
      onSelect: () => front && ids(w => w.appId === front.appId).forEach(minimize),
    },
    { label: 'Hide Others', disabled: !running.some(a => a !== front?.appId), onSelect: () => ids(w => w.appId !== front?.appId).forEach(minimize) },
    {
      label: 'Show All',
      disabled: !s.order.some(id => s.wins[id]?.mode === 'minimized'),
      onSelect: () => {
        const keep = wm.get().focused
        ids(w => w.mode === 'minimized').forEach(focus)
        if (keep) focus(keep)
      },
    },
    { type: 'separator' },
    { label: 'Desktop', icon: 'computer', checked: !front, onSelect: () => focus(null) },
    ...running.map(a => {
      const app = getApp(a)
      return { label: app ? NAME(app) : a, icon: app?.icon, checked: front?.appId === a, onSelect: () => launchOrFocus(a) }
    }),
  ]
}

/* ------------------------------------------------------------------ menu bar */

/** A menu-bar title that is an icon (system menu, help, application menu). */
function IconTitle({ source, kind, label, items, children }: { source: string; kind: string; label: string; items: () => MenuItem[]; children: ReactNode }) {
  const open = useOpenMenu()
  const expanded = open?.source === source
  const show = (el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    openMenu({ items: items(), x: r.left, y: r.bottom, anchor: { left: r.left, right: r.right, top: r.top, bottom: r.bottom }, source })
  }
  // Menu-bar tracking: while any bar menu is open, hovering this title switches to it (all titles use the "gmb:" sources).
  const tracking = !expanded && !!open?.source?.startsWith('gmb:')
  return (
    <button
      type="button"
      className="os-menubar-item"
      data-kind={kind}
      role="menuitem"
      aria-label={label}
      aria-haspopup="menu"
      aria-expanded={expanded}
      data-menu-source={source}
      onPointerDown={e => {
        if (e.button) return
        e.preventDefault()
        if (expanded) closeMenu()
        else show(e.currentTarget)
      }}
      onPointerEnter={e => tracking && e.pointerType === 'mouse' && show(e.currentTarget)}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
          e.preventDefault()
          show(e.currentTarget)
        }
      }}
    >
      {children}
    </button>
  )
}

/** Help: a text menu after the app's own (Mac OS 8/9 moved it out of the balloon icon). */
const helpMenu = (): MenuItem[] => [
  { label: 'Find…', shortcut: '⌘K', onSelect: () => emit('launcher:toggle') },
  { label: 'About This Computer…', onSelect: () => openApp('about') },
  { type: 'separator' },
  { label: 'Lite Mode', checked: env.get().perf === 'lite', onSelect: () => updateSettings({ perf: env.get().perf === 'lite' ? 'full' : 'lite' }) },
]

const frontWin = () => {
  const s = wm.get()
  return s.focused ? s.wins[s.focused] : undefined
}

const MenuBar = memo(function MenuBar() {
  const menus = useRetroMenus()
  const front = useFocusedWin()
  const [date, setDate] = useState(false)
  // The active module's icons: retro's own plus the site's (src/site/themes/retro).
  const all = useTheme().icons
  const app = front ? getApp(front.appId) : undefined
  const FrontIcon = all[app?.icon ?? front?.icon ?? 'computer'] ?? icons.app
  return (
    <nav className="os-menubar" role="menubar" aria-label="Menu bar">
      <IconTitle source="gmb:sys" kind="system" label="System" items={systemMenu}>
        <SysGlyph />
      </IconTitle>
      <MenuBarItems menus={menus} source="gmb" />
      <IconTitle source="gmb:help" kind="help" label="Help" items={helpMenu}>
        Help
      </IconTitle>
      <span className="rx-spacer" aria-hidden />
      <button type="button" className="os-menubar-item" data-kind="clock" aria-label="Clock (click for the date)" onClick={() => setDate(d => !d)}>
        <Clock render={date ? d => d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : undefined} />
      </button>
      <IconTitle source="gmb:app" kind="app" label="Application menu" items={() => applicationMenu(frontWin())}>
        <FrontIcon size={16} />
        <span className="rx-appname">{app ? NAME(app) : 'Desktop'}</span>
      </IconTitle>
    </nav>
  )
})

/* ------------------------------------------------------------- Find dialog */

/** The launcher (Ctrl/⌘+K): a classic modal "Find" dialog listing the apps whose name matches. */
function Find({ onClose }: { onClose(): void }) {
  const all = useTheme().icons
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const list = useMemo(() => searchApps(q, 'retro'), [q])
  const input = useRef<HTMLInputElement>(null)
  const listEl = useRef<HTMLUListElement>(null)
  const pick = list[Math.min(sel, list.length - 1)]
  useEffect(() => {
    input.current?.focus()
  }, [])
  useEffect(() => {
    setSel(0)
  }, [q])
  useEffect(() => {
    // (scrollIntoView returns a promise in current Chromium: never return it from an effect)
    void listEl.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [sel])
  const open = (a: AppManifest | undefined) => {
    if (!a) return
    onClose()
    launchOrFocus(a.id)
  }
  return (
    <div className="rx-modal" onPointerDown={e => e.target === e.currentTarget && onClose()}>
      <div
        className="rx-dialog rx-find"
        role="dialog"
        aria-modal="true"
        aria-label="Find"
        onKeyDown={e => {
          if (e.key === 'Escape' || (e.key === '.' && (e.metaKey || e.ctrlKey))) {
            e.preventDefault()
            onClose()
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            const d = e.key === 'ArrowDown' ? 1 : -1
            setSel(i => Math.max(0, Math.min(list.length - 1, i + d)))
          } else if (e.key === 'Enter') {
            e.preventDefault()
            open(pick)
          }
        }}
      >
        <div className="rx-dialog-title" aria-hidden>
          <span>Find</span>
        </div>
        <div className="rx-dialog-body">
        <div className="rx-find-head">
          <Bitmap name="search" grid={32} px={32} />
          <label className="os-label" htmlFor="rx-find-q">
            Find:
          </label>
          <input
            ref={input}
            id="rx-find-q"
            className="os-input"
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={q}
            onChange={e => setQ(e.target.value)}
            aria-controls="rx-find-list"
            aria-activedescendant={pick ? `rx-find-${pick.id}` : undefined}
          />
        </div>
        <ul ref={listEl} id="rx-find-list" className="os-list rx-find-list" role="listbox" aria-label="Matching items">
          {list.map((a, i) => {
            const I = all[a.icon] ?? icons.app
            return (
              <li
                key={a.id}
                id={`rx-find-${a.id}`}
                className="os-list-item"
                role="option"
                aria-selected={a === pick}
                onPointerDown={e => (e.preventDefault(), setSel(i))}
                onDoubleClick={() => open(a)}
              >
                <span className="os-list-icon">
                  <I size={16} />
                </span>
                <span className="os-list-label">{NAME(a)}</span>
              </li>
            )
          })}
          {!list.length && <li className="os-list-item rx-find-none">No items found.</li>}
        </ul>
        <div className="os-dialog-actions">
          <button type="button" className="os-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="os-btn" data-variant="primary" disabled={!pick} onClick={() => open(pick)}>
            Open
          </button>
        </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------ Control Strip */

interface Module {
  id: string
  label: string
  icon: string
  items: () => MenuItem[]
}

const MODULES: Module[] = [
  {
    id: 'appearance',
    label: 'Appearance',
    icon: 'appearance',
    items: () => [
      ...(Object.keys(VARIATIONS) as Variation[]).map(v => ({ label: VARIATIONS[v].name, checked: prefs.get().variation === v, onSelect: () => setPrefs({ variation: v }) })),
      { type: 'separator' as const },
      { label: 'Appearance…', onSelect: () => openApp('settings') },
    ],
  },
  {
    id: 'desktop',
    label: 'Desktop Pictures',
    icon: 'image',
    items: () => {
      const cur = settings.get().wallpaper.retro ?? wallpapers[0].id
      return wallpapers.map(w => ({ label: w.name, checked: cur === w.id, onSelect: () => updateSettings(s => ({ wallpaper: { ...s.wallpaper, retro: w.id } })) }))
    },
  },
  {
    id: 'perf',
    label: 'Performance',
    icon: 'gauge',
    items: () => {
      const p = settings.get().perf
      return [
        { label: 'Automatic', checked: p === 'auto', onSelect: () => updateSettings({ perf: 'auto' }) },
        { label: 'Full Effects', checked: p === 'full', onSelect: () => updateSettings({ perf: 'full' }) },
        { label: 'Lite', checked: p === 'lite', onSelect: () => updateSettings({ perf: 'lite' }) },
      ]
    },
  },
  {
    id: 'clock',
    label: 'Clock',
    icon: 'clock',
    items: () => [
      { label: '12-Hour Clock', checked: !settings.get().clock24, onSelect: () => updateSettings({ clock24: false }) },
      { label: '24-Hour Clock', checked: settings.get().clock24, onSelect: () => updateSettings({ clock24: true }) },
      { type: 'separator' as const },
      { label: 'Alarm Clock…', onSelect: () => launchOrFocus('clock') },
    ],
  },
]

/**
 * The Control Strip (5.11): flush in the screen's bottom-left corner, in front of windows. A collapse
 * box, the modules (each pops its menu upward in the small font), and the tab that folds the strip
 * away and back. Desktop form only.
 */
function ControlStrip() {
  const open = useStore(prefs, p => p.strip)
  const menu = useOpenMenu()
  const all = useTheme().icons
  useEffect(() => {
    const on = !!menu?.source?.startsWith('rxcs:')
    document.documentElement.toggleAttribute('data-rx-cs-menu', on)
    return () => document.documentElement.removeAttribute('data-rx-cs-menu')
  }, [menu])
  const show = (m: Module, el: HTMLElement) => {
    if (menu?.source === `rxcs:${m.id}`) return closeMenu()
    const r = el.getBoundingClientRect()
    openMenu({ items: m.items(), x: r.left, y: r.top, anchor: { left: r.left, right: r.right, top: r.top, bottom: r.bottom }, source: `rxcs:${m.id}` })
  }
  return (
    <div className="rx-cs" role="toolbar" aria-label="Control Strip" data-collapsed={!open || undefined}>
      {open && (
        <>
          <button type="button" className="rx-cs-box" aria-label="Collapse Control Strip" onClick={() => setPrefs({ strip: false })} />
          <span className="rx-cs-arrow" data-dir="left" aria-hidden />
          {MODULES.map(m => {
            const I = m.icon in all ? all[m.icon as keyof typeof all] : null
            return (
              <button
                key={m.id}
                type="button"
                className="rx-cs-mod"
                aria-label={m.label}
                aria-haspopup="menu"
                aria-expanded={menu?.source === `rxcs:${m.id}`}
                data-menu-source={`rxcs:${m.id}`}
                onPointerDown={e => {
                  if (e.button) return
                  e.preventDefault()
                  show(m, e.currentTarget)
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowUp') {
                    e.preventDefault()
                    show(m, e.currentTarget)
                  }
                }}
              >
                {I ? <I size={16} /> : <Bitmap name={m.icon} grid={16} px={16} />}
              </button>
            )
          })}
          <span className="rx-cs-arrow" data-dir="right" aria-hidden />
        </>
      )}
      <button type="button" className="rx-cs-tab" aria-label={open ? 'Hide Control Strip' : 'Show Control Strip'} aria-expanded={open} onClick={() => setPrefs({ strip: !open })} />
    </div>
  )
}

/* -------------------------------------------------------------------- shell */

export function Shell() {
  const [find, setFind] = useLauncher()
  const form = useEnv('form')
  useMenuBlink()
  useAlertFlash()
  return (
    <>
      <PatternDefs />
      <MenuBar />
      {form === 'desktop' && <ControlStrip />}
      {find && <Find onClose={() => setFind(false)} />}
    </>
  )
}
