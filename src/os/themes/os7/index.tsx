import { lazy, Suspense, useRef } from 'react'
import { env, useEnv } from '@os/core/env'
import { closeMenu, openMenu, popups } from '@os/core/popups'
import { addThemeFont, Icon } from '@os/core/themes'
import type { Form, MenuItem, ThemeModule, WindowFrameProps, WinState } from '@os/core/types'
import { snapTo } from '@os/core/wm'
import { MenuBarItems } from '@os/shell/parts'
import sans400 from '@fontsource/open-sans/files/open-sans-latin-400-normal.woff2?url'
import sans600 from '@fontsource/open-sans/files/open-sans-latin-600-normal.woff2?url'
import sans700 from '@fontsource/open-sans/files/open-sans-latin-700-normal.woff2?url'
import { useGlassAnchor } from './glass'
import { icons } from './icons'
import * as kit from './kit'
import { Shell } from './shell'
import css from './theme.css?inline'
import { wallpapers } from './wallpapers'

/* ---------------------------------------------------------------- window */

/** The window menu (title-bar icon click, caption right-click, Alt+Space): docs/research/os7.md §3.2. */
function windowMenu(win: WinState, actions: WindowFrameProps['actions'], tablet: boolean, at: { x: number; y: number; anchor?: { left: number; right: number; top: number; bottom: number } }) {
  const max = win.mode === 'maximized'
  const items: MenuItem[] = [
    { label: 'Restore', disabled: !max, onSelect: actions.toggleMaximize },
    { label: 'Minimize', onSelect: actions.minimize },
    { label: 'Maximize', disabled: max || !win.resizable, onSelect: actions.toggleMaximize },
    // Tablets have no pointer drag to the screen edge: offer Snap here (§7.2).
    ...(tablet && win.resizable
      ? ([{ type: 'separator' }, { label: 'Snap Left', onSelect: () => snapTo(win.id, 'left') }, { label: 'Snap Right', onSelect: () => snapTo(win.id, 'right') }] as MenuItem[])
      : []),
    { type: 'separator' },
    { label: 'Close', shortcut: 'Alt+F4', default: true, onSelect: actions.close },
  ]
  openMenu({ ...at, items, source: `sys:${win.id}` })
}

/**
 * The glass frame (§3.1–3.3). The glass itself is four strips behind the content
 * (`.os7-glass > i`: title area, left, right, bottom), anchored to the screen by
 * useGlassAnchor, so the light streaks stay put while the window moves and a drag only
 * repaints the 8 px strips. Caption buttons: minimize, maximize/restore, close.
 */
function WindowFrame({ win, touch, dragHandle, actions, menus, children }: WindowFrameProps) {
  const glass = useRef<HTMLDivElement>(null)
  useGlassAnchor(glass)
  const tablet = useEnv('form') === 'tablet'
  const max = win.mode === 'maximized'
  const tip = (t: string) => (touch ? undefined : t)
  return (
    <>
      <div ref={glass} className="os7-glass" aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </div>
      <header
        className="os-titlebar"
        {...dragHandle}
        onContextMenu={e => {
          e.preventDefault()
          windowMenu(win, actions, tablet, { x: e.clientX, y: e.clientY })
        }}
      >
        <span
          className="os-titlebar-icon"
          data-no-drag
          data-menu-source={`sys:${win.id}`}
          onClick={e => {
            if (popups.get().menu?.source === `sys:${win.id}`) return closeMenu()
            const r = e.currentTarget.getBoundingClientRect()
            windowMenu(win, actions, tablet, { x: r.left, y: r.bottom, anchor: { left: r.left - 3, right: r.right, top: r.top, bottom: r.bottom + 6 } })
          }}
          onDoubleClick={e => {
            // Double-clicking the window icon closes the window.
            e.stopPropagation()
            closeMenu()
            actions.close()
          }}
        >
          <Icon name={win.icon} size={tablet ? 20 : 16} />
        </span>
        <h2 className="os-titlebar-title" id={`${win.id}-title`}>
          {win.title}
        </h2>
        <div className="os-wc-group" data-no-drag>
          <button type="button" className="os-wc" data-action="minimize" aria-label="Minimize" title={tip('Minimize')} tabIndex={-1} onClick={actions.minimize} />
          <button
            type="button"
            className="os-wc"
            data-action={max ? 'restore' : 'maximize'}
            aria-label={max ? 'Restore Down' : 'Maximize'}
            title={tip(max ? 'Restore Down' : 'Maximize')}
            tabIndex={-1}
            disabled={!win.resizable}
            onClick={actions.toggleMaximize}
          />
          <button type="button" className="os-wc" data-action="close" aria-label="Close" title={tip('Close')} tabIndex={-1} onClick={actions.close} />
        </div>
      </header>
      {menus && menus.length > 0 && (
        <nav className="os-window-menubar" role="menubar" aria-label={`${win.title} menu`}>
          <MenuBarItems menus={menus} source={`win:${win.id}`} />
        </nav>
      )}
      <div className="os-window-body">{children}</div>
    </>
  )
}

/* ----------------------------------------------------------------- phone */

// The phone parts (and their CSS) are a separate chunk: desktops and tablets never load them.
let phone: Promise<ReturnType<typeof import('./phone').makePhone>> | null = null
const phoneParts = () => (phone ??= import('./phone').then(m => m.makePhone(kit)))
const LazyStatus = lazy(() => phoneParts().then(m => ({ default: m.StatusBar })))
const LazyAppBar = lazy(() => phoneParts().then(m => ({ default: m.AppBar })))
const StatusBar = () => (
  <Suspense fallback={<div className="os-phone-status" role="status" />}>
    <LazyStatus />
  </Suspense>
)
const AppBar = (p: { win: WinState; onBack(): void; onMenu(): void }) => (
  <Suspense fallback={<header className="os-appbar" />}>
    <LazyAppBar {...p} />
  </Suspense>
)

/* ----------------------------------------------------------------- theme */

const ZERO = { top: 0, right: 0, bottom: 0, left: 0 }
/** The superbar: 40 px (§2.6), 48 px on tablets (§7.2). Phones have none. The core adds the device safe area. */
const insets = (form: Form) => (form === 'phone' ? ZERO : { ...ZERO, bottom: form === 'tablet' ? 48 : 40 })

const theme: ThemeModule = {
  id: 'os7',
  name: 'OS 7',
  css,
  features: {
    globalMenuBar: false,
    snap: true,
    outlineDrag: false,
    controlsSide: 'right',
    iconsSide: 'left',
    openAnimation: 'scale',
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
  // The user's own Segoe UI where installed (nothing downloaded on Windows), else the
  // bundled Open Sans (OFL). Monospace stays local (Consolas, Menlo…), see theme.css.
  fonts: () =>
    Promise.all([
      // Not a font: on phones, fetch the phone parts with the fonts so the first frame has them.
      env.get().form === 'phone' ? phoneParts() : null,
      addThemeFont('os7', 'OS7 UI', `local("Segoe UI"), local("SegoeUI"), url(${sans400}) format("woff2")`, { weight: '400' }),
      addThemeFont('os7', 'OS7 UI', `local("Segoe UI Semibold"), local("SegoeUI-Semibold"), url(${sans600}) format("woff2")`, { weight: '600' }),
      addThemeFont('os7', 'OS7 UI', `local("Segoe UI Bold"), local("SegoeUI-Bold"), url(${sans700}) format("woff2")`, { weight: '700' }),
    ]),
}

export default theme
