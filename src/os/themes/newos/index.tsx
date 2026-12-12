import { useEffect, useRef, useState } from 'react'
import { formatTime, useClock } from '@os/core/clock'
import { openMenu } from '@os/core/popups'
import { useSetting } from '@os/core/settings'
import { addThemeFont } from '@os/core/themes'
import type { Form, ThemeModule, WindowFrameProps, WinState } from '@os/core/types'
import { snapTo, toggleMaximize, useMenus } from '@os/core/wm'
import geistMonoUrl from '@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url'
import geistUrl from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url'
import { G, Glyph, icons } from './icons'
import { Shell, useToastStack } from './shell'
import css from './theme.css?inline'
import { wallpapers } from './wallpapers'

/* ---------------------------------------------------------------- window */

/** Hovering the green light for a moment offers tiling (macOS Sequoia "Tile Window"). */
function tileMenu(win: WinState, el: HTMLElement) {
  const r = el.getBoundingClientRect()
  const restore = win.mode === 'maximized' || !!win.snap
  openMenu({
    x: r.left,
    y: r.bottom + 6,
    anchor: { left: r.left - 4, right: r.right, top: r.top, bottom: r.bottom + 6 },
    source: `tile:${win.id}`,
    items: [
      { label: 'Fill', onSelect: () => snapTo(win.id, 'max') },
      { label: 'Left Half', onSelect: () => snapTo(win.id, 'left') },
      { label: 'Right Half', onSelect: () => snapTo(win.id, 'right') },
      ...(restore ? [{ type: 'separator' as const }, { label: 'Return to Previous Size', onSelect: () => toggleMaximize(win.id) }] : []),
    ],
  })
}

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
            aria-label={win.mode === 'maximized' ? 'Restore' : 'Zoom'}
            disabled={!win.resizable}
            data-menu-source={`tile:${win.id}`}
            onClick={e => {
              clearTimeout(timer.current)
              // ⌥-click: true full screen, like macOS.
              if (e.altKey && !document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => undefined)
              actions.toggleMaximize()
            }}
            onPointerEnter={e => {
              if (e.pointerType !== 'mouse' || touch) return
              const el = e.currentTarget
              timer.current = window.setTimeout(() => tileMenu(win, el), 700)
            }}
            onPointerLeave={() => clearTimeout(timer.current)}
            onContextMenu={e => {
              e.preventDefault()
              tileMenu(win, e.currentTarget)
            }}
          />
        </div>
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

function StatusBar() {
  useToastStack(true)
  const now = useClock('minute')
  const h24 = useSetting('clock24')
  const level = useBattery()
  return (
    <div className="os-phone-status" role="status">
      <span className="os-phone-time">{formatTime(now, { h24 }).replace(/\s?[AP]M$/i, '')}</span>
      <span className="os-phone-indicators" aria-label={`Battery ${Math.round(level * 100)}%`}>
        <svg width="17" height="12" viewBox="0 0 17 12" aria-hidden fill="currentColor">
          <rect x="0" y="8" width="3" height="4" rx="1" />
          <rect x="4.5" y="5.5" width="3" height="6.5" rx="1" />
          <rect x="9" y="3" width="3" height="9" rx="1" />
          <rect x="13.5" y="0" width="3" height="12" rx="1" />
        </svg>
        <Glyph d="M2.5 9.5a13.5 13.5 0 0 1 19 0M6 13a8.5 8.5 0 0 1 12 0M9.5 16.5a3.5 3.5 0 0 1 5 0M12 20h.01" size={17} w={2.4} />
        <svg width="27" height="12" viewBox="0 0 27 12" aria-hidden>
          <rect x=".5" y=".5" width="23" height="11" rx="2" fill="none" stroke="currentColor" opacity=".4" />
          <rect x="2" y="2" width={Math.max(1.5, 20 * level)} height="8" rx="1" fill="currentColor" />
          <rect x="24.5" y="4" width="1.5" height="4" rx=".75" fill="currentColor" opacity=".4" />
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
        <Glyph d={G.back} size={22} />
      </button>
      <h1 className="os-appbar-title" id={`${win.id}-title`}>
        {win.title}
      </h1>
      <button type="button" className="os-appbar-action" aria-label="Menu" onClick={onMenu} disabled={!menus?.length}>
        <Glyph d={G.more} size={22} w={3} />
      </button>
    </header>
  )
}

/* ----------------------------------------------------------------- theme */

const insets = (form: Form) =>
  form === 'phone' ? { top: 0, right: 0, bottom: 0, left: 0 } : form === 'tablet' ? { top: 32, right: 0, bottom: 92, left: 0 } : { top: 28, right: 0, bottom: 76, left: 0 }

const theme: ThemeModule = {
  id: 'newos',
  name: 'new os',
  css,
  features: {
    globalMenuBar: true,
    snap: true,
    outlineDrag: false,
    controlsSide: 'left',
    iconsSide: 'right',
    openAnimation: 'scale',
    dark: true,
    windowShade: false,
  },
  insets,
  labels: { trash: 'Trash', computer: 'Disk', documents: 'Documents', settings: 'Settings', launcher: 'Search' },
  icons,
  desktopIconSize: 56,
  wallpapers,
  Shell,
  WindowFrame,
  phone: { StatusBar, AppBar, columns: 4 },
  // Geist and Geist Mono (OFL) Latin variable subsets, self-hosted.
  fonts: () =>
    Promise.all([
      addThemeFont('newos', 'Geist', `url(${geistUrl}) format("woff2")`, { weight: '100 900' }),
      addThemeFont('newos', 'Geist Mono', `url(${geistMonoUrl}) format("woff2")`, { weight: '100 900' }),
    ]),
}

export default theme
