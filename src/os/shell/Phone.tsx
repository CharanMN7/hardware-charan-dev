import { memo, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { appName, launcherApps, pinnedApps } from '@os/core/apps'
import { formatTime, useClock } from '@os/core/clock'
import { useEnv } from '@os/core/env'
import { contextMenuHandlers } from '@os/core/gestures'
import { openMenu } from '@os/core/popups'
import { useSetting } from '@os/core/settings'
import { shallowArray, useStore } from '@os/core/store'
import { Icon, useTheme } from '@os/core/themes'
import type { AppManifest, MenuItem, WinState } from '@os/core/types'
import { focus, focusOrOpen, minimize, openApp, requestClose, useFocused, useMenus, useWin, useZ, wm } from '@os/core/wm'
import { motionOK } from './anim'
import { preloadApp } from './appComponent'
import { HostSlot } from './AppHosts'
import { PopupLayer } from './Popups'
import { phone, setSwitcher } from './phoneState'
import { Toaster } from './Toaster'
import { Wallpaper } from './Wallpaper'

/**
 * Phone form: a home screen of app icons, full-screen apps, a home indicator
 * with gestures (flick up = home, drag up and pause = app switcher), bottom
 * sheets for menus. Each "window" of the window manager is one app card; a
 * minimized window is an app in the background. Cards are never moved in the
 * DOM (switcher order is CSS `order`), so app state and iframes survive.
 */


const useIds = () => useStore(wm, s => Object.keys(s.wins), shallowArray)

function homeIconRect(appId: string): DOMRect | null {
  const el = document.querySelector<HTMLElement>(`.os-home [data-app-id="${appId}"] .os-icon-img, .os-home-dock [data-app-id="${appId}"] .os-icon-img`)
  return el?.getBoundingClientRect() ?? null
}

const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)'

function zoomFrom(el: HTMLElement, r: DOMRect | null, reverse = false): Promise<void> {
  if (!motionOK() || !r) return Promise.resolve()
  const vw = window.innerWidth
  const vh = window.innerHeight
  const from = `translate(${r.left}px, ${r.top}px) scale(${r.width / vw}, ${r.height / vh})`
  const frames = [
    { transform: from, borderRadius: '48px', opacity: 0.2 },
    { transform: 'translate(0,0) scale(1)', borderRadius: '0px', opacity: 1 },
  ]
  el.style.transformOrigin = '0 0'
  const a = el.animate(reverse ? frames.reverse() : frames, { duration: reverse ? 300 : 380, easing: EASE, fill: reverse ? 'forwards' : 'none' })
  return a.finished.then(
    () => {
      el.style.transformOrigin = ''
      if (reverse) a.cancel()
    },
    () => undefined,
  )
}

/* ------------------------------------------------------- status bar */

function useBattery() {
  const [b, setB] = useState<{ level: number; charging: boolean } | null>(null)
  useEffect(() => {
    const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean; addEventListener(t: string, f: () => void): void; removeEventListener(t: string, f: () => void): void }> }
    if (!nav.getBattery) return
    let bat: Awaited<ReturnType<NonNullable<typeof nav.getBattery>>> | null = null
    const upd = () => bat && setB({ level: bat.level, charging: bat.charging })
    nav.getBattery().then(x => {
      bat = x
      upd()
      x.addEventListener('levelchange', upd)
      x.addEventListener('chargingchange', upd)
    })
    return () => {
      bat?.removeEventListener('levelchange', upd)
      bat?.removeEventListener('chargingchange', upd)
    }
  }, [])
  return b
}

export function GenericStatusBar() {
  const now = useClock('minute')
  const h24 = useSetting('clock24')
  const bat = useBattery()
  const level = bat ? Math.round(bat.level * 100) : 100
  return (
    <div className="os-phone-status" role="status">
      <span className="os-phone-time">{formatTime(now, { h24 }).replace(/\s?[AP]M$/i, '')}</span>
      <span className="os-phone-indicators" aria-label={`Battery ${level}%`}>
        <svg width="17" height="11" viewBox="0 0 17 11" aria-hidden>
          <rect x="0" y="7" width="3" height="4" rx="0.7" fill="currentColor" />
          <rect x="4.5" y="5" width="3" height="6" rx="0.7" fill="currentColor" />
          <rect x="9" y="2.5" width="3" height="8.5" rx="0.7" fill="currentColor" />
          <rect x="13.5" y="0" width="3" height="11" rx="0.7" fill="currentColor" />
        </svg>
        <svg width="16" height="11" viewBox="0 0 16 11" aria-hidden>
          <path d="M8 10.5 5.6 8a3.4 3.4 0 0 1 4.8 0L8 10.5Zm-4.2-4.3L2.4 4.8a8 8 0 0 1 11.2 0l-1.4 1.4a6 6 0 0 0-8.4 0ZM.6 3 0 2.4a11.3 11.3 0 0 1 16 0l-.6.6-.8.8a10.2 10.2 0 0 0-13.2 0L.6 3Z" fill="currentColor" />
        </svg>
        <svg width="26" height="12" viewBox="0 0 26 12" aria-hidden>
          <rect x="0.5" y="0.5" width="22" height="11" rx="3" fill="none" stroke="currentColor" opacity="0.45" />
          <rect x="2" y="2" width={Math.max(1, 19 * (level / 100))} height="8" rx="1.6" fill="currentColor" />
          <rect x="23.5" y="4" width="1.6" height="4" rx="0.8" fill="currentColor" opacity="0.45" />
        </svg>
      </span>
    </div>
  )
}

/* ------------------------------------------------------- home screen */

function HomeIcon({ app }: { app: AppManifest }) {
  const theme = useTheme()
  const ctx = useMemo(
    () =>
      contextMenuHandlers(() => [
        { label: `Open ${appName(app, theme.id)}`, onSelect: () => focusOrOpen(app.id) },
        ...(app.singleton ? [] : [{ label: 'New Window', onSelect: () => openApp(app.id) }]),
        { label: 'Settings', onSelect: () => focusOrOpen('settings') },
      ], { title: appName(app, theme.id) }),
    [app, theme.id],
  )
  return (
    <button
      type="button"
      className="os-home-icon"
      data-app-id={app.id}
      onPointerDown={e => {
        ctx.onPointerDown(e)
        preloadApp(app.id)
      }}
      onPointerMove={ctx.onPointerMove}
      onPointerUp={ctx.onPointerUp}
      onPointerCancel={ctx.onPointerCancel}
      onContextMenu={ctx.onContextMenu}
      aria-label={appName(app, theme.id)}
      onClick={() => {
        if (ctx.consumedClick()) return
        focusOrOpen(app.id) // resume the running app, like a phone does
      }}
    >
      <span className="os-icon-img">
        <Icon name={app.icon} size={60} />
      </span>
      <span className="os-icon-label">{appName(app, theme.id)}</span>
    </button>
  )
}

function Home({ active }: { active: boolean }) {
  const theme = useTheme()
  const vh = useEnv('vh')
  const cols = theme.phone?.columns ?? 4
  const dock = useMemo(() => pinnedApps().slice(0, 4), [])
  const rest = useMemo(() => launcherApps().filter(a => !dock.includes(a)), [dock])
  const rows = Math.max(3, Math.floor((vh - 220) / 100))
  const per = cols * rows
  const pages = useMemo(() => {
    const out: AppManifest[][] = []
    for (let i = 0; i < rest.length; i += per) out.push(rest.slice(i, i + per))
    return out.length ? out : [[]]
  }, [rest, per])
  const [page, setPage] = useState(0)
  const scroller = useRef<HTMLDivElement>(null)

  return (
    <>
      <main className="os-home" aria-label="Home screen" inert={!active || undefined}>
        <div
          ref={scroller}
          className="os-home-pages"
          onScroll={e => {
            const el = e.currentTarget
            const p = Math.round(el.scrollLeft / Math.max(1, el.clientWidth))
            if (p !== page) setPage(p)
          }}
        >
          {pages.map((apps, i) => (
            <div key={i} className="os-home-page" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
              {apps.map(a => (
                <HomeIcon key={a.id} app={a} />
              ))}
            </div>
          ))}
        </div>
        {pages.length > 1 && (
          <div className="os-home-dots" role="tablist" aria-label="Pages">
            {pages.map((_, i) => (
              <button
                key={i}
                role="tab"
                aria-selected={i === page}
                aria-label={`Page ${i + 1}`}
                onClick={() => scroller.current?.scrollTo({ left: i * scroller.current.clientWidth, behavior: motionOK() ? 'smooth' : 'auto' })}
              />
            ))}
          </div>
        )}
      </main>
      <nav className="os-home-dock" aria-label="Dock" inert={!active || undefined}>
        {dock.map(a => (
          <HomeIcon key={a.id} app={a} />
        ))}
      </nav>
    </>
  )
}

/* ------------------------------------------------------------ apps */

function flattenMenus(menus: { label: string; items: MenuItem[] }[]): MenuItem[] {
  return menus.map(m => ({ label: m.label, submenu: m.items }))
}

function GenericAppBar({ win, onBack, onMenu, hasMenu }: { win: WinState; onBack(): void; onMenu(): void; hasMenu: boolean }) {
  return (
    <header className="os-appbar">
      <button className="os-appbar-back" aria-label="Home" onClick={onBack}>
        <svg width="12" height="20" viewBox="0 0 12 20" aria-hidden>
          <path d="M10 2 2 10l8 8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <h1 className="os-appbar-title" id={`${win.id}-title`}>
        {win.title}
      </h1>
      <button className="os-appbar-action" aria-label="Menu" onClick={onMenu} disabled={!hasMenu}>
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
          <circle cx="4" cy="10" r="1.8" fill="currentColor" />
          <circle cx="10" cy="10" r="1.8" fill="currentColor" />
          <circle cx="16" cy="10" r="1.8" fill="currentColor" />
        </svg>
      </button>
    </header>
  )
}

const PhoneApp = memo(function PhoneApp({ id }: { id: string }) {
  const win = useWin(id) as WinState | undefined
  const focused = useFocused()
  const switcher = useStore(phone, s => s.switcher)
  const z = useZ(id)
  const menus = useMenus(id)
  const theme = useTheme()
  const card = useRef<HTMLDivElement>(null)
  const prev = useRef<string | undefined>(undefined)

  const visible = !!win && (switcher || (focused === id && win.mode !== 'minimized'))

  // Zoom in from the home icon when this app comes to the front.
  useEffect(() => {
    if (!win) return
    const front = focused === id && win.mode !== 'minimized' && !switcher
    if (front && prev.current !== 'front' && card.current) void zoomFrom(card.current, homeIconRect(win.appId))
    prev.current = front ? 'front' : 'back'
  }, [focused, id, win, switcher])

  if (!win) return null
  const AppBar = theme.phone?.AppBar
  const goHome = () => {
    const el = card.current
    if (!el) return minimize(id)
    void zoomFrom(el, homeIconRect(win.appId), true).then(() => minimize(id))
  }
  const showMenu = () => menus?.length && openMenu({ items: flattenMenus(menus), x: 0, y: 0, sheet: true, title: win.title })

  return (
    <div
      ref={card}
      className="os-phone-card"
      data-app={win.appId}
      hidden={!visible}
      style={{ order: -z }}
      onClick={() => {
        if (!switcher) return
        setSwitcher(false)
        focus(id)
      }}
    >
      {switcher && (
        <SwipeToClose onClose={() => void requestClose(id)} label={win.title} icon={win.icon} />
      )}
      <section className="os-appframe" role="dialog" aria-labelledby={`${id}-title`} data-active={focused === id} inert={switcher || undefined}>
        {AppBar ? <AppBar win={win} onBack={goHome} onMenu={showMenu} /> : <GenericAppBar win={win} onBack={goHome} onMenu={showMenu} hasMenu={!!menus?.length} />}
        <div className="os-window-body">
          <HostSlot id={id} />
        </div>
      </section>
    </div>
  )
})

/** Switcher card header: label + swipe the card up to close it. */
function SwipeToClose({ onClose, label, icon }: { onClose(): void; label: string; icon: WinState['icon'] }) {
  return (
    <div
      className="os-switcher-label"
      onPointerDown={e => {
        const card = (e.currentTarget as HTMLElement).parentElement!
        const sy = e.clientY
        const el = e.currentTarget as HTMLElement
        el.setPointerCapture(e.pointerId)
        const move = (ev: PointerEvent) => {
          const dy = Math.min(0, ev.clientY - sy)
          card.style.transform = `translateY(${dy}px)`
          card.style.opacity = String(1 + dy / 400)
        }
        const done = () => {
          el.removeEventListener('pointermove', move)
          el.removeEventListener('pointerup', up)
          el.removeEventListener('pointercancel', done)
          card.style.transform = ''
          card.style.opacity = ''
        }
        const up = (ev: PointerEvent) => {
          const dy = ev.clientY - sy
          done()
          if (dy < -120) {
            ev.stopPropagation()
            onClose()
          }
        }
        el.addEventListener('pointermove', move)
        el.addEventListener('pointerup', up)
        el.addEventListener('pointercancel', done)
      }}
    >
      <Icon name={icon} size={24} />
      <span>{label}</span>
      <button
        className="os-switcher-close"
        aria-label={`Close ${label}`}
        onPointerDown={e => e.stopPropagation()}
        onClick={e => {
          e.stopPropagation()
          onClose()
        }}
      >
        ×
      </button>
    </div>
  )
}

/* ---------------------------------------------------- home indicator */

function HomeIndicator() {
  const focused = useFocused()
  const switcher = useStore(phone, s => s.switcher)
  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const sy = e.clientY
    let lastY = sy
    let lastT = e.timeStamp
    let still = 0
    const s = wm.get()
    const id = s.focused && s.wins[s.focused]?.mode !== 'minimized' ? s.focused : null
    const card = id ? document.querySelector<HTMLElement>(`.os-phone-card:not([hidden]) .os-appframe[data-active="true"]`)?.parentElement ?? null : null
    const move = (ev: PointerEvent) => {
      const dy = Math.max(0, sy - ev.clientY)
      if (Math.abs(ev.clientY - lastY) < 2) still += ev.timeStamp - lastT
      else still = 0
      lastY = ev.clientY
      lastT = ev.timeStamp
      if (card) {
        const k = Math.min(dy / window.innerHeight, 0.6)
        card.style.transform = `translateY(${-dy * 0.6}px) scale(${1 - k * 0.6})`
        card.style.borderRadius = `${Math.min(40, dy / 4)}px`
      }
    }
    const reset = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', reset)
      if (card) {
        card.style.transform = ''
        card.style.borderRadius = ''
      }
    }
    // pointercancel (the OS took the gesture) only resets: its coordinates are 0,0.
    const up = (ev: PointerEvent) => {
      reset()
      const dy = sy - lastY
      const paused = still > 140 || ev.timeStamp - lastT > 140
      if (dy > 110 && paused) setSwitcher(true)
      else if (dy > 50 && id) {
        setSwitcher(false)
        minimize(id)
      } else if (dy > 50 && switcher) setSwitcher(false)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', reset)
  }
  // Assistive tech, keyboards and switch control can't swipe: activating goes home, Shift opens the switcher.
  const activate = (toSwitcher: boolean) => {
    if (toSwitcher && wm.get().order.length) return setSwitcher(true)
    setSwitcher(false)
    const id = wm.get().focused
    if (id) minimize(id)
  }
  return (
    <div
      className="os-home-indicator"
      role="button"
      aria-label={focused ? 'Home (Shift: recent apps)' : 'Recent apps'}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          activate(e.shiftKey || !focused)
        }
      }}
      onClick={e => e.detail === 0 && activate(!focused)}
    >
      <i aria-hidden />
    </div>
  )
}

/* ------------------------------------------------------------ root */

export default function Phone() {
  const theme = useTheme()
  const ids = useIds()
  const switcher = useStore(phone, s => s.switcher)
  const inApp = useStore(wm, s => !!s.focused && s.wins[s.focused]?.mode !== 'minimized')
  const StatusBar = theme.phone?.StatusBar ?? GenericStatusBar
  const mode = switcher ? 'switcher' : inApp ? 'app' : 'home'

  useEffect(() => {
    if (switcher && !ids.length) setSwitcher(false)
  }, [switcher, ids.length])

  // Android/desktop Back goes home instead of leaving the page. One sentinel
  // history entry at most; it is removed when the app is left any other way.
  const popping = useRef(false)
  const selfPop = useRef(false)
  useEffect(() => {
    if (mode !== 'app') {
      selfPop.current = false
      return
    }
    if (!(history.state as { osApp?: boolean } | null)?.osApp) history.pushState({ osApp: true }, '')
    const onPop = () => {
      // Our own back() from a cleanup that was immediately re-run (React StrictMode in
      // development): not the visitor pressing Back. Put the sentinel back and stay.
      if (selfPop.current) {
        selfPop.current = false
        if (!(history.state as { osApp?: boolean } | null)?.osApp) history.pushState({ osApp: true }, '')
        return
      }
      popping.current = true
      const id = wm.get().focused
      if (id) minimize(id)
    }
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      if (!popping.current && (history.state as { osApp?: boolean } | null)?.osApp) {
        selfPop.current = true
        history.back()
      }
      popping.current = false
    }
  }, [mode])

  return (
    <div className="os-phone" data-mode={mode}>
      <Wallpaper covered={mode === 'app'} />
      <StatusBar />
      <Home active={mode === 'home'} />
      <div
        className="os-phone-apps"
        onClick={e => {
          if (switcher && e.target === e.currentTarget) setSwitcher(false)
        }}
      >
        {ids.map(id => (
          <PhoneApp key={id} id={id} />
        ))}
      </div>
      <HomeIndicator />
      <Toaster />
      <PopupLayer />
    </div>
  )
}
