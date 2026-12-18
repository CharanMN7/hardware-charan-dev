import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { appName, launcherApps } from '@os/core/apps'
import { formatTime, useClock } from '@os/core/clock'
import { useEnv } from '@os/core/env'
import { fsStore, iconForNode } from '@os/core/fs'
import { useToasts } from '@os/core/notify'
import { openNode } from '@os/core/open'
import { openMenu } from '@os/core/popups'
import { usePwa } from '@os/core/pwa'
import { useSetting } from '@os/core/settings'
import { useStore } from '@os/core/store'
import { Icon, useTheme } from '@os/core/themes'
import type { WinState } from '@os/core/types'
import { closeAll, focusOrOpen, requestClose, useMenus } from '@os/core/wm'
import { searchApps, useLauncher } from '@os/shell/parts'
import type * as Kit from './kit'
import css from './phone.css?inline'

/**
 * Phone (docs/research/os7.md §7.1): a phone OS made of the same glass. The status bar is
 * a 24 px strip of superbar glass; the dock becomes a mini superbar with the orb (portalled
 * into Phone.tsx's dock); apps get a 44 px glass app bar; Start is a bottom sheet.
 * A lazy chunk (with its CSS): desktops and tablets never load it.
 */
export function makePhone(k: typeof Kit) {
  function StatusBar() {
    const ref = useRef<HTMLDivElement>(null)
    const [host, setHost] = useState<{ phone: HTMLElement; dock: HTMLElement } | null>(null)
    const now = useClock('minute')
    const h24 = useSetting('clock24')
    const bat = k.useBattery()
    const on = k.useOnline()
    const toasts = useToasts().length
    useLayoutEffect(() => {
      const phone = ref.current?.closest<HTMLElement>('.os-phone')
      const dock = phone?.querySelector<HTMLElement>('.os-home-dock')
      if (phone && dock) setHost({ phone, dock })
    }, [])
    const pct = bat ? Math.round(bat.level * 100) : null
    return (
      <div ref={ref} className="os-phone-status" role="status">
        <style>{css}</style>
        <k.Os7Defs />
        <k.GlassStyle />
        <k.AppStyle phone />
        {toasts > 0 && <k.Glyph name="tray-bell" />}
        <span className="os-phone-indicators" aria-label={`${on ? 'Online' : 'Offline'}${pct === null ? '' : `, battery ${pct}%`}`}>
          <span className="os7-tray-icon" data-off={!on || undefined}>
            <k.Glyph name="tray-net" />
          </span>
          {bat && <k.Battery level={bat.level} />}
        </span>
        <span className="os-phone-time">{formatTime(now, { h24 })}</span>
        {host && <PhoneStart {...host} />}
      </div>
    )
  }

  /** The window frame as a 44 px glass app bar: round back button, icon, title, menu, minimize + close. */
  function AppBar({ win, onBack, onMenu }: { win: WinState; onBack(): void; onMenu(): void }) {
    const menus = useMenus(win.id)
    return (
      <header className="os-appbar">
        <button type="button" className="os-appbar-back" aria-label="Home" onClick={onBack}>
          <k.BackArrow />
        </button>
        <span className="os-titlebar-icon">
          <Icon name={win.icon} size={20} />
        </span>
        <h1 className="os-appbar-title" id={`${win.id}-title`}>
          {win.title}
        </h1>
        {!!menus?.length && (
          <button type="button" className="os-appbar-action" aria-label="Menu" onClick={onMenu}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
              <path d="M3 4.5h10M3 8h10M3 11.5h10" stroke="currentColor" strokeWidth="1.6" />
            </svg>
          </button>
        )}
        <div className="os-wc-group">
          <button type="button" className="os-wc" data-action="minimize" aria-label="Minimize" onClick={onBack} />
          <button type="button" className="os-wc" data-action="close" aria-label="Close" onClick={() => void requestClose(win.id)} />
        </div>
      </header>
    )
  }

  function PhoneStart({ phone, dock }: { phone: HTMLElement; dock: HTMLElement }) {
    const [open, setOpen] = useLauncher()
    return (
      <>
        {createPortal(
          <button type="button" className="os-start-button" aria-label="Start" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(o => !o)}>
            <span className="os7-orb" />
          </button>,
          dock,
        )}
        {open && createPortal(<StartSheet onClose={() => setOpen(false)} />, phone)}
      </>
    )
  }

  /** The Start menu reflowed as a bottom sheet: search first, programs, place tiles, power. */
  function StartSheet({ onClose }: { onClose(): void }) {
    const theme = useTheme()
    const perf = useEnv('perf')
    const { fullscreen } = usePwa()
    const trashFull = useStore(fsStore, k.isTrashFull)
    const [q, setQ] = useState('')
    const list = useMemo(() => [...k.topApps(), ...launcherApps().filter(a => !k.TOP.includes(a.id) && a.id !== 'trash')], [])
    const query = q.trim()
    const apps = query ? searchApps(query, theme.id) : list
    const files = query ? k.searchFiles(query) : []
    const go = (f: () => void) => () => {
      onClose()
      f()
    }
    useEffect(() => {
      const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
      window.addEventListener('keydown', key)
      return () => window.removeEventListener('keydown', key)
    }, [onClose])
    // A tap's late compatibility click can land on the backdrop that just appeared under the finger.
    const opened = useRef(performance.now())
    return (
      <div className="os-sheet-backdrop" onClick={e => e.target === e.currentTarget && performance.now() - opened.current > 400 && onClose()}>
        <div className="os-sheet os7-start-sheet" role="dialog" aria-label="Start">
          <div className="os-sheet-grabber" aria-hidden />
          <span className="os7-sm-pic" aria-hidden>
            <Icon name="user" size={64} />
          </span>
          <input
            className="os-input"
            type="search"
            data-kind="search"
            placeholder="Search programs and files"
            aria-label="Search programs and files"
            autoComplete="off"
            value={q}
            onChange={e => setQ(e.target.value)}
            onKeyDown={e => {
              if (e.key !== 'Enter') return
              if (apps[0]) go(() => focusOrOpen(apps[0].id))()
              else if (files[0]) go(() => openNode(files[0]))()
            }}
          />
          <div className="os7-sm-left" role="menu" aria-label="Programs">
            {apps.map(a => (
              <button key={a.id} type="button" className="os7-sm-item" role="menuitem" onClick={go(() => focusOrOpen(a.id))}>
                <Icon name={a.icon} size={32} />
                <span>{appName(a, theme.id)}</span>
              </button>
            ))}
            {files.map(n => (
              <button key={n.id} type="button" className="os7-sm-item" role="menuitem" onClick={go(() => openNode(n))}>
                <Icon name={iconForNode(n)} size={32} />
                <span>{n.name}</span>
              </button>
            ))}
            {query && !apps.length && !files.length && <p className="os7-sm-none">No items match your search.</p>}
          </div>
          {!query && (
            <div className="os7-ss-places" role="menu" aria-label="Places">
              {k
                .places(theme, trashFull)
                .filter((p): p is NonNullable<typeof p> => !!p)
                .slice(0, 4)
                .map(p => (
                  <button key={p.label} type="button" className="os7-sm-link" role="menuitem" onClick={go(p.go)}>
                    <Icon name={p.icon} size={32} />
                    <span>{p.label}</span>
                  </button>
                ))}
            </div>
          )}
          <div className="os7-sm-power">
            <button type="button" onClick={go(() => void closeAll())}>
              Close all
            </button>
            <button
              type="button"
              aria-label="More options"
              aria-haspopup="menu"
              onClick={() => openMenu({ items: k.powerItems(perf === 'lite', fullscreen, () => undefined), x: 0, y: 0, sheet: true, title: 'Power' })}
            />
          </div>
        </div>
      </div>
    )
  }

  return { StatusBar, AppBar }
}
