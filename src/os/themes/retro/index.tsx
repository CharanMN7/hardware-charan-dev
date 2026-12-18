import { lazy, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { formatTime, useClock } from '@os/core/clock'
import { useSetting } from '@os/core/settings'
import { useStore } from '@os/core/store'
import { addThemeFont } from '@os/core/themes'
import type { Form, ThemeModule, WindowFrameProps, WinState } from '@os/core/types'
import { useMenus, wm } from '@os/core/wm'
import { quitApp } from '@os/shell/parts'
import monoUrl from './fonts/retro-mono.woff?url'
import smallUrl from './fonts/retro-small.woff?url'
import uiUrl from './fonts/retro-ui.woff?url'
import { icons, PatternDefs } from './icons'
import { Shell } from './shell'
import './state'
import css from './theme.css?inline'
import { wallpapers } from './wallpapers'

/* ---------------------------------------------------------------- window */

/**
 * The Platinum document window (docs/research/retro.md 5.3, 5.4): a pinstriped title bar with the
 * title centred, the close box at the left, the zoom box and the collapse (WindowShade) box at the
 * right; the frame around the content moves the window from any side (.rx-frame, under the body).
 * Inactive windows go flat and lose their boxes (CSS). Double-click on the title bar collapses the
 * window (features.windowShade). Option/Alt-click on the close box closes every window of the app.
 * Menus live in the global menu bar, so `menus` is not used.
 */
function WindowFrame({ win, dragHandle, actions, children }: WindowFrameProps) {
  return (
    <>
      <div className="rx-frame" aria-hidden="true" {...dragHandle} />
      <header className="os-titlebar" {...dragHandle}>
        <div className="os-wc-group" data-no-drag>
          <button type="button" className="os-wc" data-action="close" aria-label="Close" onClick={e => (e.altKey ? quitApp(win.appId) : actions.close())} />
          {win.resizable && <button type="button" className="os-wc" data-action="zoom" aria-label={win.mode === 'maximized' ? 'Restore' : 'Zoom'} onClick={actions.toggleMaximize} />}
          <button type="button" className="os-wc" data-action="collapse" aria-label={win.collapsed ? 'Expand' : 'Collapse'} aria-pressed={win.collapsed} onClick={actions.toggleCollapse} />
        </div>
        <h2 className="os-titlebar-title" id={`${win.id}-title`}>
          {win.title}
        </h2>
      </header>
      <div className="os-window-body">{children}</div>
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

/** A platinum strip that reads as the menu bar: time, signal bars, a 14x7 battery. */
function StatusBar() {
  const now = useClock('minute')
  const h24 = useSetting('clock24')
  const level = useBattery()
  const fill = Math.max(1, Math.round(10 * (level ?? 1)))
  return (
    <div className="os-phone-status" role="status">
      <PatternDefs />
      <span className="os-phone-time">{formatTime(now, { h24 })}</span>
      <span className="os-phone-indicators" aria-label={level === null ? 'Signal' : `Battery ${Math.round(level * 100)}%`}>
        <svg width="11" height="9" viewBox="0 0 11 9" aria-hidden="true">
          <path d="M0 6h2v3H0zM3 4h2v5H3zM6 2h2v7H6zM9 0h2v9H9z" />
        </svg>
        <svg width="16" height="7" viewBox="0 0 16 7" aria-hidden="true">
          <path d="M0 0h14v1H0zM0 6h14v1H0zM0 1h1v5H0zM13 1h1v5h-1zM14 2h2v3h-2z" />
          <path d={`M2 2h${fill}v3H2z`} />
        </svg>
      </span>
    </div>
  )
}

/**
 * The phone app bar is a full-screen window's title bar (zoomed 2x by CSS): the close box goes home,
 * the right box opens the app's menus as a sheet. It also tells its switcher card where it sits in
 * the window stack (--i, --n), so the switcher can cascade cards +20/+20 like the window manager.
 */
function AppBar({ win, onBack, onMenu }: { win: WinState; onBack(): void; onMenu(): void }) {
  const menus = useMenus(win.id)
  const ref = useRef<HTMLElement>(null)
  const rank = useStore(wm, s => s.order.indexOf(win.id))
  const n = useStore(wm, s => s.order.length)
  useLayoutEffect(() => {
    const card = ref.current?.closest<HTMLElement>('.os-phone-card')
    card?.style.setProperty('--i', String(Math.max(0, rank)))
    card?.style.setProperty('--n', String(n))
  }, [rank, n])
  return (
    <header ref={ref} className="os-appbar">
      <button type="button" className="os-appbar-back" aria-label="Home" onClick={onBack} />
      <h1 className="os-appbar-title" id={`${win.id}-title`}>
        {win.title}
      </h1>
      <button type="button" className="os-appbar-action" aria-label="Menu" onClick={onMenu} disabled={!menus?.length} />
    </header>
  )
}

/* ----------------------------------------------------------------- theme */

/** Menu bar: 20 px on desktops; 30 px on tablets so titles are easier to hit; phones draw their own bars. */
const insets = (form: Form) => ({ top: form === 'phone' ? 0 : form === 'tablet' ? 30 : 20, right: 0, bottom: 0, left: 0 })

const theme: ThemeModule = {
  id: 'retro',
  name: 'retro',
  css,
  features: {
    globalMenuBar: true,
    snap: false,
    // Mac OS 9 moved and resized windows as a grey outline, then redrew them once.
    outlineDrag: true,
    controlsSide: 'left',
    iconsSide: 'right',
    openAnimation: 'zoomrect',
    dark: false,
    windowShade: true,
    diskAndTrash: true,
  },
  insets,
  labels: { trash: 'Trash', computer: 'Disk', documents: 'Documents', settings: 'Control Panels', launcher: 'Find' },
  icons,
  desktopIconSize: 32,
  wallpapers,
  Shell,
  WindowFrame,
  phone: { StatusBar, AppBar, columns: 4 },
  // Control Panels › Appearance: the variation, the highlight colour, the desktop picture or pattern.
  SettingsPanel: lazy(() => import('./settings')),
  settingsLabel: 'Appearance',
  // Pixel fonts (renamed subsets, see fonts/LICENSE-*): the UI and small faces block briefly rather
  // than flash a smoothed fallback; mono can swap.
  fonts: () =>
    Promise.all([
      addThemeFont('retro', 'os-retro-ui', `url(${uiUrl}) format("woff")`, { display: 'block' }),
      addThemeFont('retro', 'os-retro-small', `url(${smallUrl}) format("woff")`, { display: 'block' }),
      addThemeFont('retro', 'os-retro-mono', `url(${monoUrl}) format("woff")`),
    ]),
}

export default theme
