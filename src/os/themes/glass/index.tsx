import { lazy, useEffect, useRef, useState } from 'react'
import { formatTime, useClock } from '@os/core/clock'
import { openMenu } from '@os/core/popups'
import { useSetting } from '@os/core/settings'
import { addThemeFont } from '@os/core/themes'
import type { Form, ThemeModule, WindowFrameProps, WindowMotion, WinState } from '@os/core/types'
import { snapTo, toggleFullScreen, toggleMaximize, toggleSidebar, useMenus } from '@os/core/wm'
import interUrl from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url'
import { G, Glyph, icons } from './icons'
import { Shell, useToastStack } from './shell'
import { prefs } from './state'
import css from './theme.css?inline'
import { wallpaperCss, wallpapers } from './wallpapers'

/* ---------------------------------------------------------------- motion */

/** Spec 9.1 springs as linear() easings (Apple's duration + bounce model). */
const SMOOTH = 'linear(0, .057, .18, .32, .455, .572, .671, .75, .812, .86, .896, .924, .944, .959, .971, .979, .985, .989, .992, .994, .996, .997, .998, .999, 1)'
const OPEN: WindowMotion = { ms: 300, easing: SMOOTH, scale: 0.92 }
const CLOSE: WindowMotion = { ms: 180, easing: 'cubic-bezier(.4, 0, 1, 1)', scale: 0.94 }
const MINIMIZE: WindowMotion = { ms: 350, easing: SMOOTH }
const RESTORE: WindowMotion = { ms: 300, easing: SMOOTH }
const OFF: WindowMotion = { ms: 0, easing: 'linear' }

/* ---------------------------------------------------------------- window */

/** Hovering the green light for a moment offers tiling (spec 3.2). */
function tileMenu(win: WinState, el: HTMLElement) {
  const r = el.getBoundingClientRect()
  const restore = win.mode === 'maximized' || !!win.snap
  openMenu({
    x: r.left,
    y: r.bottom + 6,
    anchor: { left: r.left - 4, right: r.right, top: r.top, bottom: r.bottom + 6 },
    source: `tile:${win.id}`,
    items: [
      { label: win.full ? 'Exit Full Screen' : 'Enter Full Screen', shortcut: '⌃⌘F', onSelect: () => toggleFullScreen(win.id) },
      { type: 'separator' },
      { type: 'label', label: 'Move & Resize' },
      { label: 'Left Half', disabled: win.full, onSelect: () => snapTo(win.id, 'left') },
      { label: 'Right Half', disabled: win.full, onSelect: () => snapTo(win.id, 'right') },
      { type: 'separator' },
      { label: 'Fill', disabled: win.full, onSelect: () => snapTo(win.id, 'max') },
      ...(restore && !win.full ? [{ type: 'separator' as const }, { label: 'Return to Previous Size', onSelect: () => toggleMaximize(win.id) }] : []),
    ],
  })
}

/**
 * 27-style frame: 20 px corners, a 52 px unified title bar with a 15 px bold
 * title after the lights, glassy traffic lights (theme.css). When the body
 * starts with an .os-sidebar, theme.css turns it into the edge-to-edge glass
 * sidebar running under the lights, and the title moves right of it.
 */
function WindowFrame({ win, active, touch, dragHandle, actions, children }: WindowFrameProps) {
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <>
      <header className="os-titlebar" {...dragHandle}>
        <div className="os-wc-group" data-no-drag>
          <button type="button" className="os-wc" data-action="close" aria-label="Close" onClick={actions.close} />
          <button type="button" className="os-wc" data-action="minimize" aria-label="Minimize" onClick={actions.minimize} />
          <button
            type="button"
            className="os-wc"
            data-action="maximize"
            aria-label={win.full ? 'Exit Full Screen' : 'Enter Full Screen'}
            disabled={!win.resizable}
            data-menu-source={`tile:${win.id}`}
            onClick={e => {
              clearTimeout(timer.current)
              // As on the Mac: the green button goes full screen; Option-click zooms.
              if (e.altKey && !win.full) actions.toggleMaximize()
              else toggleFullScreen(win.id)
            }}
            onPointerEnter={e => {
              if (e.pointerType !== 'mouse' || touch) return
              const el = e.currentTarget
              timer.current = window.setTimeout(() => tileMenu(win, el), 650)
            }}
            onPointerLeave={() => clearTimeout(timer.current)}
            onContextMenu={e => {
              e.preventDefault()
              tileMenu(win, e.currentTarget)
            }}
          />
        </div>
        <button type="button" className="g-sidebar-btn" data-no-drag data-sidebar-toggle aria-label="Show or hide the sidebar" onClick={() => toggleSidebar(win.id)}>
          <svg viewBox="0 0 20 20" aria-hidden>
            <rect x="2.5" y="4" width="15" height="12" rx="3" fill="none" stroke="currentColor" strokeWidth="1.4" />
            <path d="M8 4.5v11" stroke="currentColor" strokeWidth="1.4" />
            <path d="M4.7 7.4h1.6M4.7 9.6h1.6M4.7 11.8h1.6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        </button>
        <h2 className="os-titlebar-title" id={`${win.id}-title`}>
          {win.title}
        </h2>
      </header>
      <div className="os-window-body" data-active={active}>
        {children}
      </div>
    </>
  )
}

/* ----------------------------------------------------------------- phone */

function useBattery() {
  const [level, setLevel] = useState(1)
  useEffect(() => {
    type B = { level: number; addEventListener(t: string, f: () => void): void; removeEventListener(t: string, f: () => void): void }
    const nav = navigator as Navigator & { getBattery?: () => Promise<B> }
    let bat: B | null = null
    const upd = () => bat && setLevel(bat.level)
    nav.getBattery?.().then(b => {
      bat = b
      upd()
      b.addEventListener('levelchange', upd)
    }, () => undefined)
    return () => bat?.removeEventListener('levelchange', upd)
  }, [])
  return level
}

/** iOS-like status bar: time on the left, signal, Wi-Fi and battery on the right. */
function StatusBar() {
  useToastStack(true)
  const now = useClock('minute')
  const h24 = useSetting('clock24')
  const level = useBattery()
  return (
    <div className="os-phone-status" role="status">
      <span className="os-phone-time">{formatTime(now, { h24 }).replace(/\s?[AP]M$/i, '')}</span>
      <span className="os-phone-indicators" aria-label={`Battery ${Math.round(level * 100)}%`}>
        <svg width="18" height="12" viewBox="0 0 18 12" aria-hidden fill="currentColor">
          <rect x="0" y="8" width="3.2" height="4" rx="1" />
          <rect x="4.8" y="5.5" width="3.2" height="6.5" rx="1" />
          <rect x="9.6" y="3" width="3.2" height="9" rx="1" />
          <rect x="14.4" y="0" width="3.2" height="12" rx="1" />
        </svg>
        <svg width="16" height="12" viewBox="0 0 16 12" aria-hidden fill="currentColor">
          <path d="M8 11.6 5.7 9.2a3.3 3.3 0 0 1 4.6 0L8 11.6zM3.6 7.1 2.2 5.7a8.2 8.2 0 0 1 11.6 0l-1.4 1.4a6.2 6.2 0 0 0-8.8 0zM1.4 4.9 0 3.5a11.3 11.3 0 0 1 16 0l-1.4 1.4a9.3 9.3 0 0 0-13.2 0z" />
        </svg>
        <svg width="27" height="13" viewBox="0 0 27 13" aria-hidden>
          <rect x=".5" y=".5" width="23" height="12" rx="3.8" fill="none" stroke="currentColor" opacity=".4" />
          <rect x="2" y="2" width={Math.max(2, 20 * level)} height="9" rx="2.4" fill="currentColor" />
          <path d="M25 4.5v4a2 2 0 0 0 0-4z" fill="currentColor" opacity=".4" />
        </svg>
      </span>
    </div>
  )
}

function AppBar({ win, onBack, onMenu }: { win: WinState; onBack(): void; onMenu(): void }) {
  const menus = useMenus(win.id)
  return (
    <header className="os-appbar">
      <button type="button" className="os-appbar-back" aria-label="Home" onClick={onBack}>
        <Glyph g={G.back} size={20} w={1.8} />
      </button>
      <h1 className="os-appbar-title" id={`${win.id}-title`}>
        {win.title}
      </h1>
      <button type="button" className="os-appbar-action" aria-label="Menu" onClick={onMenu} disabled={!menus?.length}>
        <Glyph g={G.more} size={20} w={2.4} />
      </button>
    </header>
  )
}

/* ----------------------------------------------------------------- theme */

/** Menu bar 24 px (spec 2.1); Dock shelf = tile + 14, 4 px off the edge, plus a little air. */
const insets = (form: Form) => {
  if (form === 'phone') return { top: 0, right: 0, bottom: 0, left: 0 }
  const tile = form === 'tablet' ? Math.max(64, prefs.get().dock) : prefs.get().dock
  return { top: form === 'tablet' ? 30 : 24, right: 0, bottom: tile + 14 + 4 + 6, left: 0 }
}

const theme: ThemeModule = {
  id: 'glass',
  name: 'Glass',
  css: css + wallpaperCss,
  features: {
    globalMenuBar: true,
    snap: true,
    outlineDrag: false,
    controlsSide: 'left',
    iconsSide: 'right',
    openAnimation: 'scale',
    dark: true,
    windowShade: false,
    motion: {
      open: OPEN,
      close: CLOSE,
      get minimize() {
        return prefs.get().minimize === 'off' ? OFF : MINIMIZE
      },
      restore: RESTORE,
    },
  },
  insets,
  labels: { trash: 'Trash', computer: 'Disk', documents: 'Documents', settings: 'Settings', launcher: 'Search' },
  icons,
  desktopIconSize: 64,
  wallpapers,
  Shell,
  WindowFrame,
  phone: { StatusBar, AppBar, columns: 4 },
  // Inter (OFL) Latin variable subset, self-hosted; no SF fonts are shipped.
  fonts: () => addThemeFont('glass', 'InterVariable', `url(${interUrl}) format("woff2")`, { weight: '100 900' }),
  SettingsPanel: lazy(() => import('./settings')),
  settingsLabel: 'Appearance',
}

export default theme

/* Shared with themes built on Glass's desktop (Tron): the same chrome, re-skinned by their own CSS. */
export { AppBar, css as glassCss, insets as glassInsets, StatusBar, WindowFrame }
