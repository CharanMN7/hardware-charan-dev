import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as RKeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { appName, getApp, launcherApps, pinnedApps } from '@os/core/apps'
import { emit } from '@os/core/bus'
import { site } from '@os/core/site'
import { useEnv } from '@os/core/env'
import { DOCS, fsStore, PICS } from '@os/core/fs'
import { openMenu } from '@os/core/popups'
import { fullscreenSupported, toggleFullscreen, usePwa } from '@os/core/pwa'
import { updateSettings } from '@os/core/settings'
import { useStore } from '@os/core/store'
import { Icon, useTheme } from '@os/core/themes'
import type { AppManifest, IconName, MenuItem } from '@os/core/types'
import { closeAll, focusOrOpen, openApp, toggleShowDesktop } from '@os/core/wm'
import { preloadApp } from '@os/shell/appComponent'
import { MenuList } from '@os/shell/Menu'
import { Clock, launchOrFocus, searchApps, TaskButtons, useLauncher } from '@os/shell/parts'
import { ExpDefs, Glyph } from './icons'

/* ----------------------------------------------------------- shared bits */

// Pinned at the top of the left column, bold with a subtitle (SiteConfig.start).
const TOP = site.start?.top ?? ['web', 'files']
const SUB: Record<string, string> = site.start?.sub ?? { web: 'Browse the internet', files: 'Browse your files' }
const USER_NAME = site.start?.user ?? site.name
const useTrashFull = () => useStore(fsStore, s => Object.values(s.nodes).some(n => n.trashed))

function frequentApps(): AppManifest[] {
  const seen = new Set([...TOP, 'settings', 'trash', 'about']) // those live in the right column
  return [...pinnedApps(), ...launcherApps()].filter(a => !seen.has(a.id) && (seen.add(a.id), true)).slice(0, 6)
}

/** Real system actions only: the footer's "Close all" stands in for Log Off, Power for Turn Off. */
function powerItems(lite: boolean, fullscreen: boolean, done: () => void): MenuItem[] {
  return [
    { label: 'Lite Mode', checked: lite, onSelect: () => (done(), updateSettings({ perf: lite ? 'full' : 'lite' })) },
    ...(fullscreenSupported() ? [{ label: 'Full Screen', checked: fullscreen, onSelect: () => (done(), void toggleFullscreen()) }] : []),
  ]
}

/** The orbit mark on the start pill (ours: a ring + a small orbiting dot, never a flag). */
const Mark = ({ size = 18 }: { size?: number }) => <Glyph name="mark" size={size} />

/* ------------------------------------------------------------ start menu */

type Fly = { kind: 'all' | 'power'; rect: DOMRect }

function Item({ icon, size, label, sub, strong, onSelect, onHover, flyout, expanded }: {
  icon: IconName; size: number; label: string; sub?: string; strong?: boolean; onSelect: (el: HTMLElement) => void; onHover?: (el: HTMLElement | null) => void; flyout?: boolean; expanded?: boolean
}) {
  return (
    <button
      type="button"
      className="exp-sm-item"
      role="menuitem"
      data-strong={strong || undefined}
      aria-haspopup={flyout ? 'menu' : undefined}
      aria-expanded={flyout ? !!expanded : undefined}
      onPointerEnter={e => e.pointerType === 'mouse' && onHover?.(flyout ? e.currentTarget : null)}
      onClick={e => onSelect(e.currentTarget)}
    >
      <Icon name={icon} size={size} />
      {sub ? (
        <span>
          <b>{label}</b>
          <small>{sub}</small>
        </span>
      ) : (
        <span>{label}</span>
      )}
    </button>
  )
}

function StartMenu({ onClose }: { onClose: () => void }) {
  const theme = useTheme()
  const perf = useEnv('perf')
  const { fullscreen } = usePwa()
  const trashFull = useTrashFull()
  const ref = useRef<HTMLDivElement>(null)
  const [fly, setFly] = useState<Fly | null>(null)
  const [query, setQuery] = useState<string | null>(null)
  const timer = useRef(0)
  const top = useMemo(() => TOP.map(getApp).filter((a): a is AppManifest => !!a), [])
  const freq = useMemo(frequentApps, [])
  const name = (a: AppManifest) => appName(a, theme.id)

  const launch = (id: string, args?: Record<string, unknown>) => {
    onClose()
    if (args) focusOrOpen(id, args)
    else launchOrFocus(id)
  }

  useLayoutEffect(() => {
    ref.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as Element
      if (!t.closest?.('.os-startmenu, .exp-sm-flyout, .os-start-button')) onClose()
    }
    window.addEventListener('pointerdown', down, true)
    return () => {
      window.removeEventListener('pointerdown', down, true)
      clearTimeout(timer.current)
    }
  }, [onClose])

  // Esc steps back: flyout, then the Run box, then the menu. Native, because the flyout's
  // MenuList keeps its keys from bubbling through the React tree.
  const esc = useRef({ fly, query })
  esc.current = { fly, query }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.ctrlKey) return // Ctrl+Esc is the Start toggle itself
      e.preventDefault()
      const { fly, query } = esc.current
      if (fly) {
        setFly(null)
        ref.current?.focus({ preventScroll: true })
      } else if (query !== null) setQuery(null)
      else onClose()
    }
    // Capture: MenuList stops its keys from propagating.
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [onClose])

  const hover = (kind: Fly['kind']) => (el: HTMLElement | null) => {
    clearTimeout(timer.current)
    if (!el) return setFly(null)
    // XP's MenuShowDelay is 400 ms; a little shorter feels right with a mouse.
    timer.current = window.setTimeout(() => setFly({ kind, rect: el.getBoundingClientRect() }), 300)
  }
  const toggleFly = (kind: Fly['kind']) => (el: HTMLElement) => {
    clearTimeout(timer.current)
    setFly(f => (f?.kind === kind ? null : { kind, rect: el.getBoundingClientRect() }))
  }

  const onKey = (e: RKeyboardEvent) => {
    const items = [...(ref.current?.querySelectorAll<HTMLElement>('.exp-sm-item') ?? [])]
    const i = items.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const n = items.length
      items[i < 0 ? 0 : (i + (e.key === 'ArrowDown' ? 1 : -1) + n) % n]?.focus()
    } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && i >= 0 && !(e.target instanceof HTMLInputElement)) {
      const cur = items[i]
      if (e.key === 'ArrowRight' && cur.getAttribute('aria-haspopup')) {
        e.preventDefault()
        cur.click()
        return
      }
      const other = ref.current?.querySelector<HTMLElement>(cur.closest('.exp-sm-left') ? '.exp-sm-right .exp-sm-item' : '.exp-sm-left .exp-sm-item')
      if (other) {
        e.preventDefault()
        other.focus()
      }
    } else if (query === null && e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // Type to find a program (our "Run" box).
      e.preventDefault()
      setQuery(e.key)
    }
  }

  const results = query === null ? [] : searchApps(query, theme.id).slice(0, 7)
  const allItems: MenuItem[] = launcherApps()
    .map(a => ({ label: name(a), icon: a.icon, onSelect: () => launch(a.id) }))
    .sort((x, y) => x.label.localeCompare(y.label))

  return (
    <div ref={ref} className="os-startmenu" role="dialog" aria-label="Start menu" tabIndex={-1} onKeyDown={onKey}>
      <header className="exp-sm-head">
        <span className="exp-sm-pic">
          <Icon name="user" size={48} />
        </span>
        <span className="exp-sm-name">{USER_NAME}</span>
      </header>
      <div className="exp-sm-cols">
        <div className="exp-sm-left" role="menu" aria-label="Programs">
          {query === null ? (
            <>
              {top.map(a => (
                <Item key={a.id} icon={a.icon} size={32} label={name(a)} sub={SUB[a.id] ?? a.description} strong onHover={hover('all')} onSelect={() => launch(a.id)} />
              ))}
              <hr className="exp-sm-sep" />
              {freq.map(a => (
                <Item key={a.id} icon={a.icon} size={32} label={name(a)} onHover={hover('all')} onSelect={() => launch(a.id)} />
              ))}
              <hr className="exp-sm-sep exp-sm-sep-end" />
              <button
                type="button"
                className="exp-sm-item exp-sm-all"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={fly?.kind === 'all'}
                onPointerEnter={e => e.pointerType === 'mouse' && hover('all')(e.currentTarget)}
                onClick={e => toggleFly('all')(e.currentTarget)}
              >
                All Programs
              </button>
            </>
          ) : (
            <div className="exp-sm-run">
              <label className="exp-sm-run-label" htmlFor="exp-run">
                Type the name of a program:
              </label>
              <input
                id="exp-run"
                className="os-input"
                type="search"
                data-kind="search"
                autoFocus
                onFocus={e => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)}
                autoComplete="off"
                spellCheck={false}
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && results[0]) launch(results[0].id)
                }}
              />
              {results.map(a => (
                <Item key={a.id} icon={a.icon} size={32} label={name(a)} onSelect={() => launch(a.id)} />
              ))}
              {!results.length && <p className="os-hint">No programs match “{query}”.</p>}
            </div>
          )}
        </div>
        <div className="exp-sm-right" role="menu" aria-label="Places">
          <Item icon="folder-open" size={24} label={theme.labels.documents} strong onHover={hover('all')} onSelect={() => launch('files', { folder: DOCS })} />
          <Item icon="image" size={24} label="Pictures" strong onHover={hover('all')} onSelect={() => launch('files', { folder: PICS })} />
          <Item icon="computer" size={24} label={theme.labels.computer} strong onHover={hover('all')} onSelect={() => launch('files')} />
          <Item icon={trashFull ? 'trash-full' : 'trash-empty'} size={24} label={theme.labels.trash} strong onHover={hover('all')} onSelect={() => launch('trash')} />
          <hr className="exp-sm-sep" />
          <Item icon="settings" size={24} label={theme.labels.settings} onHover={hover('all')} onSelect={() => launch('settings')} />
          <Item icon="about" size={24} label="About" onHover={hover('all')} onSelect={() => launch('about')} />
          <hr className="exp-sm-sep" />
          <Item icon="search" size={24} label="Run…" onHover={hover('all')} onSelect={() => setQuery(q => q ?? '')} />
        </div>
      </div>
      <footer className="exp-sm-foot">
        <button type="button" onClick={() => (onClose(), void closeAll())} title="Close every open window">
          <Glyph name="logoff" size={22} />
          Close all
        </button>
        <button type="button" aria-haspopup="menu" aria-expanded={fly?.kind === 'power'} onClick={e => toggleFly('power')(e.currentTarget)}>
          <Icon name="power" size={22} />
          Power
        </button>
      </footer>
      {fly &&
        createPortal(
          <div className="exp-sm-flyout">
            <MenuList
              key={fly.kind}
              items={fly.kind === 'all' ? allItems : powerItems(perf === 'lite', fullscreen, onClose)}
              // Grow upward from the item (All Programs: to its right; Power: above it), never over the taskbar.
              at={{
                x: fly.rect.left,
                y: fly.rect.top,
                anchor: fly.kind === 'all'
                  ? { left: fly.rect.right, right: fly.rect.right, top: fly.rect.bottom + 2, bottom: innerHeight }
                  : { left: fly.rect.left, right: fly.rect.right, top: fly.rect.top - 1, bottom: innerHeight },
              }}
              onDone={() => {
                setFly(null)
                ref.current?.focus({ preventScroll: true })
              }}
            />
          </div>,
          document.body,
        )}
    </div>
  )
}

/* --------------------------------------------------------------- taskbar */

const online = () => (typeof navigator === 'undefined' ? true : navigator.onLine)
function useOnline() {
  const [on, setOn] = useState(online)
  useEffect(() => {
    const f = () => setOn(online())
    addEventListener('online', f)
    addEventListener('offline', f)
    return () => {
      removeEventListener('online', f)
      removeEventListener('offline', f)
    }
  }, [])
  return on
}

const Tray = memo(function Tray() {
  const on = useOnline()
  return (
    <div className="os-tray">
      <span className="exp-tray-icon" role="img" aria-label={on ? 'Connected' : 'Offline'} title={on ? 'Connected to the internet' : 'Offline'} data-off={!on || undefined}>
        <Glyph name="tray-network" />
      </span>
      <span className="exp-clock-hit" onDoubleClick={() => focusOrOpen('clock')}>
        <Clock />
      </span>
    </div>
  )
})

const QuickLaunch = memo(function QuickLaunch() {
  const theme = useTheme()
  const quick = useMemo(() => TOP.map(getApp).filter((a): a is AppManifest => !!a), [])
  return (
    <div className="exp-quicklaunch" role="toolbar" aria-label="Quick Launch">
      <button type="button" className="exp-ql-btn os-show-desktop" aria-label="Show desktop" title="Show desktop" onClick={toggleShowDesktop}>
        <Glyph name="show-desktop" />
      </button>
      {quick.map(a => (
        <button key={a.id} type="button" className="exp-ql-btn" aria-label={appName(a, theme.id)} title={appName(a, theme.id)} onPointerEnter={() => preloadApp(a.id)} onClick={e => launchOrFocus(a.id, e.currentTarget)}>
          <Icon name={a.icon} size={16} />
        </button>
      ))}
    </div>
  )
})

const Taskbar = memo(function Taskbar({ open, setOpen }: { open: boolean; setOpen: (v: boolean | ((p: boolean) => boolean)) => void }) {
  return (
    <footer
      className="os-taskbar"
      aria-label="Taskbar"
      onContextMenu={e => {
        if (e.defaultPrevented || (e.target as Element).closest('.os-start-button')) return
        e.preventDefault()
        openMenu({
          x: e.clientX,
          y: e.clientY,
          source: 'taskbar',
          items: [
            { label: 'Show the Desktop', onSelect: toggleShowDesktop },
            { label: 'Close All Windows', onSelect: () => void closeAll() },
            { type: 'separator' },
            { label: 'Properties', onSelect: () => openApp('settings', { tab: 'appearance' }) },
          ],
        })
      }}
    >
      <button type="button" className="os-start-button" aria-haspopup="dialog" aria-expanded={open} title="Start here" onClick={() => setOpen(o => !o)}>
        <Mark />
        <span>start</span>
      </button>
      <QuickLaunch />
      <div className="exp-tasks" role="toolbar" aria-label="Open windows">
        <TaskButtons showLabels />
      </div>
      <Tray />
    </footer>
  )
})

/* ----------------------------------------------------------------- shell */

export function Shell() {
  const [open, setOpen] = useLauncher()
  useEffect(() => {
    // Ctrl+Esc opens Start (the Windows key belongs to the host OS in a browser).
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === 'Escape') {
        e.preventDefault()
        emit('launcher:toggle')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const close = useMemo(() => () => setOpen(false), [setOpen])
  return (
    <>
      <ExpDefs />
      <Taskbar open={open} setOpen={setOpen} />
      {open && <StartMenu onClose={close} />}
    </>
  )
}

/* ------------------------------------------------------ phone start sheet */

function SheetItem({ icon, size, label, sub, strong, onClick }: { icon: IconName; size: number; label: string; sub?: string; strong?: boolean; onClick(): void }) {
  return (
    <button type="button" className="exp-sm-item" role="menuitem" data-strong={strong || undefined} onClick={onClick}>
      <Icon name={icon} size={size} />
      {sub ? (
        <span>
          <b>{label}</b>
          <small>{sub}</small>
        </span>
      ) : (
        <span>{label}</span>
      )}
    </button>
  )
}

function StartSheet({ onClose }: { onClose(): void }) {
  const theme = useTheme()
  const perf = useEnv('perf')
  const trashFull = useTrashFull()
  const list = useMemo(() => {
    const top = TOP.map(getApp).filter((a): a is AppManifest => !!a)
    return [...top, ...launcherApps().filter(a => !TOP.includes(a.id) && a.id !== 'settings' && a.id !== 'trash')]
  }, [])
  const go = (id: string, args?: Record<string, unknown>) => {
    onClose()
    focusOrOpen(id, args)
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
      <div className="os-sheet exp-start-sheet" role="dialog" aria-label="Start">
        <div className="os-sheet-grabber" aria-hidden />
        <header className="exp-sm-head">
          <span className="exp-sm-pic">
            <Icon name="user" size={48} />
          </span>
          <span className="exp-sm-name">{USER_NAME}</span>
        </header>
        <div className="exp-ss-list" role="menu" aria-label="Programs">
          {list.map(a => (
            <SheetItem key={a.id} icon={a.icon} size={32} label={appName(a, theme.id)} sub={TOP.includes(a.id) ? (SUB[a.id] ?? a.description) : undefined} strong={TOP.includes(a.id)} onClick={() => go(a.id)} />
          ))}
        </div>
        <div className="exp-ss-list exp-ss-places" role="menu" aria-label="Places">
          <SheetItem icon="folder-open" size={24} label={theme.labels.documents} strong onClick={() => go('files', { folder: DOCS })} />
          <SheetItem icon="image" size={24} label="Pictures" strong onClick={() => go('files', { folder: PICS })} />
          <SheetItem icon={trashFull ? 'trash-full' : 'trash-empty'} size={24} label={theme.labels.trash} onClick={() => go('trash')} />
          <SheetItem icon="settings" size={24} label={theme.labels.settings} onClick={() => go('settings')} />
        </div>
        <footer className="exp-sm-foot">
          <button type="button" onClick={() => (onClose(), void closeAll())}>
            <Glyph name="logoff" size={28} />
            Close all
          </button>
          <button type="button" onClick={() => (onClose(), updateSettings({ perf: perf === 'lite' ? 'full' : 'lite' }))}>
            <Icon name="power" size={28} />
            {perf === 'lite' ? 'Full mode' : 'Lite mode'}
          </button>
        </footer>
      </div>
    </div>
  )
}

/** Phone: the green start pill on the dock strip + the Start sheet, portalled into `.os-phone`. */
export function PhoneStart({ host }: { host: HTMLElement }): ReactNode {
  const [open, setOpen] = useLauncher()
  const close = useMemo(() => () => setOpen(false), [setOpen])
  return createPortal(
    <>
      <button type="button" className="os-start-button exp-phone-start" aria-label="Start" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <Mark size={26} />
      </button>
      {open && <StartSheet onClose={close} />}
    </>,
    host,
  )
}
