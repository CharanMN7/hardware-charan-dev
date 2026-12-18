import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { formatTime, useClock } from '@os/core/clock'
import { useEnv } from '@os/core/env'
import { openMenu, popups, closeMenu } from '@os/core/popups'
import { useSetting } from '@os/core/settings'
import { addThemeFont, Icon } from '@os/core/themes'
import type { Form, MenuItem, ThemeModule, WindowFrameProps, WinState } from '@os/core/types'
import { requestClose, snapTo, useMenus } from '@os/core/wm'
import { MenuBarItems } from '@os/shell/parts'
import dejavuBold from '@fontsource/dejavu-sans/files/dejavu-sans-latin-700-normal.woff2?url'
import dejavu from '@fontsource/dejavu-sans/files/dejavu-sans-latin-400-normal.woff2?url'
import { ExpDefs, Glyph, icons } from './icons'
import { PhoneStart, Shell } from './shell'
import css from './theme.css?inline'
import { wallpapers } from './wallpapers'

/* ---------------------------------------------------------------- window */

/** System menu (window icon click, caption right-click), docs/research/exp.md §3.24. */
function systemMenu(win: WinState, actions: WindowFrameProps['actions'], tablet: boolean, at: { x: number; y: number; anchor?: { left: number; right: number; top: number; bottom: number } }) {
  const max = win.mode === 'maximized'
  const items: MenuItem[] = [
    { label: 'Restore', disabled: !max, onSelect: actions.toggleMaximize },
    { label: 'Minimize', onSelect: actions.minimize },
    { label: 'Maximize', disabled: max || !win.resizable, onSelect: actions.toggleMaximize },
    // Tablets get half-screen placement here (spec §4.6), there is no edge snapping.
    ...(tablet && win.resizable
      ? ([{ type: 'separator' }, { label: 'Left Half', onSelect: () => snapTo(win.id, 'left') }, { label: 'Right Half', onSelect: () => snapTo(win.id, 'right') }] as MenuItem[])
      : []),
    { type: 'separator' },
    { label: 'Close', shortcut: 'Alt+F4', onSelect: actions.close },
  ]
  openMenu({ ...at, items, source: `sys:${win.id}` })
}

function WindowFrame({ win, active, touch, dragHandle, actions, menus, children }: WindowFrameProps) {
  const tablet = useEnv('form') === 'tablet'
  const max = win.mode === 'maximized'
  return (
    <>
      <header
        className="os-titlebar"
        {...dragHandle}
        onContextMenu={e => {
          e.preventDefault()
          systemMenu(win, actions, tablet, { x: e.clientX, y: e.clientY })
        }}
      >
        <span
          className="os-titlebar-icon"
          data-no-drag
          data-menu-source={`sys:${win.id}`}
          onClick={e => {
            if (popups.get().menu?.source === `sys:${win.id}`) return closeMenu()
            const r = e.currentTarget.getBoundingClientRect()
            systemMenu(win, actions, tablet, { x: r.left, y: r.bottom, anchor: { left: r.left - 4, right: r.right, top: r.top, bottom: r.bottom + 4 } })
          }}
          onDoubleClick={e => {
            // XP: double-clicking the window icon closes the window.
            e.stopPropagation()
            closeMenu()
            actions.close()
          }}
        >
          <Icon name={win.icon} size={touch ? 20 : 16} />
        </span>
        <h2 className="os-titlebar-title" id={`${win.id}-title`}>
          {win.title}
        </h2>
        <div className="os-wc-group" data-no-drag>
          <button type="button" className="os-wc" data-action="minimize" aria-label="Minimize" title={touch ? undefined : 'Minimize'} onClick={actions.minimize} />
          <button
            type="button"
            className="os-wc"
            data-action={max ? 'restore' : 'maximize'}
            aria-label={max ? 'Restore Down' : 'Maximize'}
            title={touch ? undefined : max ? 'Restore Down' : 'Maximize'}
            disabled={!win.resizable}
            onClick={actions.toggleMaximize}
          />
          <button type="button" className="os-wc" data-action="close" aria-label="Close" title={touch ? undefined : 'Close'} onClick={actions.close} />
        </div>
      </header>
      {menus && menus.length > 0 && (
        <nav className="os-window-menubar" role="menubar" aria-label={`${win.title} menu`}>
          <MenuBarItems menus={menus} source={`win:${win.id}`} />
        </nav>
      )}
      <div className="os-window-body" data-active={active}>
        {children}
      </div>
    </>
  )
}

/* ----------------------------------------------------------------- phone */

function useBattery(): number | null {
  const [level, setLevel] = useState<number | null>(null)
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

function useOnline() {
  const [on, setOn] = useState(() => navigator.onLine)
  useEffect(() => {
    const f = () => setOn(navigator.onLine)
    addEventListener('online', f)
    addEventListener('offline', f)
    return () => {
      removeEventListener('online', f)
      removeEventListener('offline', f)
    }
  }, [])
  return on
}

/** A mini taskbar: time on the left, a tray segment (Wi-Fi, battery) on the right (spec §7.2). */
function StatusBar() {
  const ref = useRef<HTMLDivElement>(null)
  const [host, setHost] = useState<HTMLElement | null>(null)
  const now = useClock('minute')
  const h24 = useSetting('clock24')
  const level = useBattery()
  const on = useOnline()
  useLayoutEffect(() => setHost(ref.current?.closest<HTMLElement>('.os-phone') ?? null), [])
  const pct = level === null ? null : Math.round(level * 100)
  return (
    <div ref={ref} className="os-phone-status" role="status">
      <ExpDefs />
      <span className="os-phone-time">{formatTime(now, { h24 }).replace(/\s?[AP]M$/i, '')}</span>
      <span className="os-phone-indicators" aria-label={`${on ? 'Online' : 'Offline'}${pct === null ? '' : `, battery ${pct}%`}`}>
        <span className="exp-tray-icon" data-off={!on || undefined}>
          <Glyph name="tray-wifi" />
        </span>
        {pct === null ? (
          <Glyph name="tray-battery" />
        ) : (
          <svg className="exp-i" width="16" height="16" viewBox="0 0 16 16" aria-hidden>
            <rect x="1" y="4.5" width="12.4" height="7" rx="1.2" fill="#fff" stroke="#2B3A55" strokeWidth=".8" />
            <rect x="13.4" y="6.4" width="1.6" height="3.2" rx=".5" fill="#2B3A55" />
            <rect x="2.3" y="5.8" width={Math.max(1, 9.8 * (level ?? 1))} height="4.4" rx=".5" fill={pct <= 15 ? '#E35C2F' : 'url(#eg-green-disc)'} />
          </svg>
        )}
      </span>
      {host && <PhoneStart host={host} />}
    </div>
  )
}

/** 48 px Luna caption: green back disc, title, blue "more" tile (menus as a sheet), red close tile. */
function AppBar({ win, onBack, onMenu }: { win: WinState; onBack(): void; onMenu(): void }) {
  const menus = useMenus(win.id)
  return (
    <header className="os-appbar">
      <button type="button" className="os-appbar-back" aria-label="Home" onClick={onBack}>
        <Glyph name="nav-back" size={32} />
      </button>
      <h1 className="os-appbar-title" id={`${win.id}-title`}>
        {win.title}
      </h1>
      <div className="exp-appbar-actions">
        <button type="button" className="os-appbar-action" aria-label="Menu" onClick={onMenu} disabled={!menus?.length} />
        <button type="button" className="os-wc" data-action="close" aria-label="Close" onClick={() => void requestClose(win.id)} />
      </div>
    </header>
  )
}

/* ----------------------------------------------------------------- theme */

const ZERO = { top: 0, right: 0, bottom: 0, left: 0 }
/** The taskbar: 30 px (spec), 44 px on tablets so every bar target reaches 44 px. Phones have no taskbar. */
const insets = (form: Form) => (form === 'phone' ? ZERO : { ...ZERO, bottom: form === 'tablet' ? 44 : 30 })

const theme: ThemeModule = {
  id: 'exp',
  name: 'exp',
  css,
  features: {
    globalMenuBar: false,
    snap: false,
    outlineDrag: false,
    controlsSide: 'right',
    iconsSide: 'left',
    openAnimation: 'none',
    dark: false,
    windowShade: false,
  },
  insets,
  labels: { trash: 'Bin', computer: 'Computer', documents: 'Documents', settings: 'Settings', launcher: 'Start' },
  icons,
  desktopIconSize: 48,
  wallpapers,
  Shell,
  WindowFrame,
  phone: { StatusBar, AppBar, columns: 4 },
  // The user's own Tahoma where installed, else the bundled DejaVu Sans (Vera
  // family, permissive licence). Titles: a local Trebuchet MS Bold, else the
  // bold UI face via the CSS stack. Nothing else is downloaded.
  fonts: () =>
    Promise.all([
      addThemeFont('exp', 'Exp Sans', `local("Tahoma"), url(${dejavu}) format("woff2")`, { weight: '400' }),
      addThemeFont('exp', 'Exp Sans', `local("Tahoma Bold"), local("Tahoma-Bold"), url(${dejavuBold}) format("woff2")`, { weight: '700' }),
      addThemeFont('exp', 'Exp Title', 'local("Trebuchet MS Bold"), local("TrebuchetMS-Bold")', { weight: '700' }),
    ]),
}

export default theme
