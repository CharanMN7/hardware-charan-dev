/**
 * Reusable shell building blocks for themes. Each renders contract markup
 * (docs/architecture/dom-contract.md); themes compose and skin them, or write
 * their own when the structure differs.
 */
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { apps, appName, getApp, pinnedApps } from '@os/core/apps'
import { on } from '@os/core/bus'
import { formatTime, useClock } from '@os/core/clock'
import { useEnv } from '@os/core/env'
import { closeMenu, openMenu, popups, shortcutLabel, useOpenMenu } from '@os/core/popups'
import { useSetting } from '@os/core/settings'
import { shallowArray, useStore } from '@os/core/store'
import { Icon, useTheme } from '@os/core/themes'
import type { MenuItem, MenuSpec, WinState } from '@os/core/types'
import { focus, focusOrOpen, minimize, openApp, requestClose, toggleFromTaskbar, toggleFullScreen, toggleMaximize, toggleSidebar, useFocusedWin, useMenus, useTaskList, wm } from '@os/core/wm'
import { setLaunchOrigin } from './Window'
import { preloadApp } from './appComponent'

/* ------------------------------------------------------------ menu bar */

/** Standard first menu of an app in a global menu bar (bold app name). */
export function appMenu(win: WinState | undefined, style: 'mac' | 'win' = 'mac'): MenuSpec | null {
  if (!win) return null
  const app = getApp(win.appId)
  const name = app?.name ?? win.title
  return {
    label: name,
    items: [
      { label: `About ${name}`, onSelect: () => openApp('about', { app: win.appId }) },
      { type: 'separator' },
      { label: 'Settings…', shortcut: style === 'mac' ? '⌘,' : undefined, onSelect: () => openApp('settings') },
      { type: 'separator' },
      { label: `Quit ${name}`, shortcut: shortcutLabel('q', style), onSelect: () => quitApp(win.appId) },
    ],
  }
}

/** Whether a window's app shows a sidebar right now (the first .os-sidebar of its content). */
export const hasSidebar = (id: string) =>
  !!document.querySelector(`.os-window[data-win="${CSS.escape(id)}"] :is(.os-app-host > * > :is(.os-sidebar, [data-os-side]):first-child, .os-app-host > * > :first-child > :is(.os-sidebar, [data-os-side]):first-child)`)

export function windowMenu(win: WinState | undefined): MenuSpec {
  return {
    label: 'Window',
    items: [
      { label: 'Minimize', disabled: !win, onSelect: () => win && minimize(win.id) },
      { label: 'Zoom', disabled: !win?.resizable || !!win?.full, onSelect: () => win && toggleMaximize(win.id) },
      { label: win?.full ? 'Exit Full Screen' : 'Enter Full Screen', shortcut: '⌃⌘F', disabled: !win?.resizable, onSelect: () => win && toggleFullScreen(win.id) },
      { type: 'separator' },
      { label: 'Show or Hide Sidebar', shortcut: '⌃⌘S', disabled: !win || !hasSidebar(win.id), onSelect: () => win && toggleSidebar(win.id) },
      { type: 'separator' },
      { label: 'Close Window', disabled: !win, onSelect: () => win && void requestClose(win.id) },
    ],
  }
}

export function quitApp(appId: string) {
  const s = wm.get()
  for (const id of s.order) if (s.wins[id]?.appId === appId) void requestClose(id)
}

/**
 * Menu-bar items: click opens, then hovering a neighbour switches menus
 * (menu-bar tracking, like every desktop OS). Works for global menu bars and
 * per-window menu bars alike.
 */
export const MenuBarItems = memo(function MenuBarItems({ menus, source, boldFirst = false }: { menus: MenuSpec[]; source: string; boldFirst?: boolean }) {
  const open = useOpenMenu()
  const tracking = !!open?.source?.startsWith(`${source}:`)
  const show = (i: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    openMenu({ items: menus[i].items, x: r.left, y: r.bottom, anchor: { left: r.left, right: r.right, top: r.top, bottom: r.bottom }, source: `${source}:${i}` })
  }
  return (
    <>
      {menus.map((m, i) => {
        const id = `${source}:${i}`
        const expanded = open?.source === id
        return (
          <button
            key={`${m.label}-${i}`}
            type="button"
            className="os-menubar-item"
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={expanded}
            data-menu-source={id}
            data-bold={(boldFirst && i === 0) || undefined}
            onPointerDown={e => {
              if (e.button !== 0) return
              e.preventDefault()
              if (expanded) closeMenu()
              else show(i, e.currentTarget)
            }}
            onPointerEnter={e => {
              if (tracking && !expanded && e.pointerType === 'mouse') show(i, e.currentTarget)
            }}
            onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
                e.preventDefault()
                show(i, e.currentTarget)
              }
            }}
          >
            {m.label}
          </button>
        )
      })}
    </>
  )
})

/** Menus of the focused window (for global menu bars), with app + window menus around them. */
export function useGlobalMenus(style: 'mac' | 'win' = 'mac', extra: { finder?: MenuSpec[] } = {}): MenuSpec[] {
  const win = useFocusedWin()
  const menus = useMenus(win?.id ?? null)
  return useMemo(() => {
    if (!win) return extra.finder ?? []
    const first = appMenu(win, style)
    return [...(first ? [first] : []), ...(menus ?? []), windowMenu(win)]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [win?.id, win?.appId, win?.resizable, menus, style, extra.finder])
}

/* --------------------------------------------------------------- clock */

export function Clock({ seconds, date, className = 'os-clock', render }: { seconds?: boolean; date?: boolean; className?: string; render?: (now: Date, text: string) => ReactNode }) {
  const showSeconds = useSetting('showSeconds')
  const h24 = useSetting('clock24')
  const perf = useEnv('perf')
  const secs = (seconds ?? showSeconds) && perf === 'full'
  const now = useClock(secs ? 'second' : 'minute')
  const text = formatTime(now, { h24, seconds: secs })
  const d = new Date(now)
  return (
    <time className={className} dateTime={d.toISOString()} title={d.toLocaleDateString(undefined, { dateStyle: 'full' })}>
      {render ? render(d, text) : date ? `${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}  ${text}` : text}
    </time>
  )
}

/* -------------------------------------------------------- task buttons */

export const TaskButtons = memo(function TaskButtons({ showLabels = true, group = false }: { showLabels?: boolean; group?: boolean }) {
  const list = useTaskList()
  const focused = useStore(wm, s => s.focused)
  const theme = useTheme()
  const shown = useMemo(() => {
    if (!group) return list
    const seen = new Set<string>()
    return list.filter(w => (seen.has(w.appId) ? false : (seen.add(w.appId), true)))
  }, [list, group])
  return (
    <>
      {shown.map(w => {
        const active = focused === w.id && w.mode !== 'minimized'
        const count = group ? list.filter(x => x.appId === w.appId).length : 1
        return (
          <button
            key={w.id}
            type="button"
            className="os-taskbar-button"
            data-task-id={w.id}
            data-app-id={w.appId}
            data-count={count > 1 ? count : undefined}
            aria-pressed={active}
            title={w.title}
            onClick={() => toggleFromTaskbar(w.id)}
            onContextMenu={e => {
              e.preventDefault()
              openMenu({
                x: e.clientX,
                y: e.clientY,
                source: `task:${w.id}`,
                items: [
                  { label: 'Restore', disabled: w.mode !== 'minimized', onSelect: () => focus(w.id) },
                  { label: 'Minimize', disabled: w.mode === 'minimized', onSelect: () => minimize(w.id) },
                  { label: w.mode === 'maximized' ? 'Restore Down' : 'Maximize', disabled: !w.resizable, onSelect: () => toggleMaximize(w.id) },
                  { type: 'separator' },
                  { label: 'Close', shortcut: 'Alt+F4', onSelect: () => void requestClose(w.id) },
                ],
              })
            }}
          >
            <Icon name={w.icon} size={16} />
            {showLabels && <span className="os-taskbar-label">{w.title || appName(getApp(w.appId)!, theme.id)}</span>}
          </button>
        )
      })}
    </>
  )
})

/* ---------------------------------------------------------------- dock */

/** Pinned apps plus running unpinned apps; dots for running; optional magnification. */
export const Dock = memo(function Dock({ magnify = true, size = 48, extraEnd }: { magnify?: boolean; size?: number; extraEnd?: ReactNode }) {
  const running = useStore(wm, s => [...new Set(Object.values(s.wins).map(w => w.appId))], shallowArray)
  const input = useEnv('input')
  const perf = useEnv('perf')
  const motion = useEnv('motion')
  const theme = useTheme()
  const pinned = useMemo(() => pinnedApps(), [])
  const items = useMemo(() => [...pinned, ...apps.filter(a => running.includes(a.id) && !pinned.includes(a))], [pinned, running])
  const ref = useRef<HTMLElement>(null)
  const canMagnify = magnify && input === 'mouse' && perf === 'full' && motion === 'full'

  useEffect(() => {
    const el = ref.current
    if (!el || !canMagnify) return
    let raf = 0
    let x = 0
    const tiles = () => Array.from(el.querySelectorAll<HTMLElement>('.os-dock-item'))
    const apply = () => {
      raf = 0
      for (const t of tiles()) {
        const r = t.getBoundingClientRect()
        const d = Math.abs(x - (r.left + r.width / 2)) / size
        const s = d > 3 ? 1 : 1 + 0.55 * Math.cos((d / 3) * (Math.PI / 2)) ** 2
        t.style.setProperty('--s', s.toFixed(3))
      }
    }
    const move = (e: PointerEvent) => {
      x = e.clientX
      if (!raf) raf = requestAnimationFrame(apply)
    }
    const leave = () => {
      cancelAnimationFrame(raf)
      raf = 0
      for (const t of tiles()) t.style.setProperty('--s', '1')
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    return () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
      cancelAnimationFrame(raf)
    }
  }, [canMagnify, size])

  return (
    <nav ref={ref} className="os-dock" aria-label="Dock" style={{ ['--dock-size' as string]: `${size}px` }}>
      {items.map((a, i) => {
        const isRunning = running.includes(a.id)
        const prevPinned = i > 0 && pinned.includes(items[i - 1]) && !pinned.includes(a)
        return (
          <span key={a.id} className="os-dock-slot">
            {prevPinned && <span className="os-dock-sep" aria-hidden />}
            <button
              type="button"
              className="os-dock-item"
              data-app-id={a.id}
              data-running={isRunning || undefined}
              aria-label={appName(a, theme.id)}
              title={appName(a, theme.id)}
              onPointerEnter={() => preloadApp(a.id)}
              onClick={e => launchOrFocus(a.id, e.currentTarget)}
            >
              <Icon name={a.icon} size={size} />
            </button>
          </span>
        )
      })}
      {extraEnd}
    </nav>
  )
})

/** Dock/launcher click: focus the app's most recent window, or open it. */
export function launchOrFocus(appId: string, from?: HTMLElement) {
  if (!wm.get().order.some(id => wm.get().wins[id]?.appId === appId)) setLaunchOrigin(from?.getBoundingClientRect() ?? null)
  focusOrOpen(appId)
}

/* ------------------------------------------------------------ launcher */

/** Open state for a theme's launcher (start menu, spotlight, apple menu). Toggled by Ctrl/⌘+K. */
export function useLauncher(): [boolean, (v: boolean | ((p: boolean) => boolean)) => void] {
  const [open, setOpen] = useState(false)
  useEffect(() => on('launcher:toggle', () => setOpen(o => !o)), [])
  useEffect(() => on('launcher:close', () => setOpen(false)), [])
  useEffect(() => {
    if (!open) return
    // Close when a window or menu takes focus elsewhere.
    const unsub = popups.subscribe(() => popups.get().menu && setOpen(false))
    return () => {
      unsub()
    }
  }, [open])
  return [open, setOpen]
}

/** Simple, fast fuzzy-ish search over apps and bookmarks for launchers. */
export function searchApps(q: string, themeId: Parameters<typeof appName>[1]) {
  const query = q.trim().toLowerCase()
  if (!query) return apps.filter(a => a.launcher !== false)
  return apps
    .filter(a => a.launcher !== false)
    .map(a => {
      const name = appName(a, themeId).toLowerCase()
      const hay = [name, a.description ?? '', ...(a.keywords ?? [])].join(' ').toLowerCase()
      const score = name.startsWith(query) ? 3 : name.includes(query) ? 2 : hay.includes(query) ? 1 : 0
      return { a, score }
    })
    .filter(x => x.score > 0)
    .sort((x, y) => y.score - x.score)
    .map(x => x.a)
}

export type { MenuItem }
