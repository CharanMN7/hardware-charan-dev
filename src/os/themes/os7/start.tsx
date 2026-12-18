import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as RKeyboardEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { appName, getApp, launcherApps } from '@os/core/apps'
import { useClock } from '@os/core/clock'
import { useEnv } from '@os/core/env'
import { DOCS, fsStore, iconForNode, PICS, type FsNode } from '@os/core/fs'
import { openNode } from '@os/core/open'
import { fullscreenSupported, toggleFullscreen, usePwa } from '@os/core/pwa'
import { updateSettings } from '@os/core/settings'
import { shallowArray, useStore } from '@os/core/store'
import { Icon, useTheme } from '@os/core/themes'
import type { AppManifest, IconName } from '@os/core/types'
import { closeAll, focus, focusOrOpen, openApp, requestClose, wm } from '@os/core/wm'
import { MenuList } from '@os/shell/Menu'
import { launchOrFocus, searchApps } from '@os/shell/parts'
import type * as Kit from './kit'
import css from './start.css?inline'

/**
 * The Start menu and the superbar's flyouts (jump list, window list, calendar, hidden
 * icons): docs/research/os7.md §3.25. A lazy chunk: loaded at idle or when first opened.
 */
export type Pop = { kind: 'jump' | 'list' | 'tray' | 'clock'; appId?: string; x: number }

/** Close on a press outside (except `keep`) and on Escape. */
function useDismiss(ref: RefObject<HTMLElement | null>, onClose: () => void, keep: string) {
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as Element
      if (ref.current?.contains(t) || t.closest?.(keep)) return
      onClose()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      onClose()
    }
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('keydown', key)
    }
  }, [ref, onClose, keep])
}

/** A jump-list style panel above the superbar: 7 px glass frame, light panel (§2.4). */
function Flyout({ x, width, label, keep, className, onClose, children }: { x: number; width: number; label: string; keep: string; className: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, onClose, keep)
  const left = Math.round(Math.min(Math.max(4, x - width / 2), innerWidth - width - 4))
  return (
    <div ref={ref} className={`os7-flyout ${className}`} role="dialog" aria-label={label} style={{ left, width, ['--wx' as string]: `${left}px` } as CSSProperties}>
      <div className="os7-flyout-panel">{children}</div>
    </div>
  )
}

function FlyItem({ icon, label, checked, onClick }: { icon?: IconName; label: string; checked?: boolean; onClick(): void }) {
  return (
    <button type="button" className="os7-jump-item" role="menuitem" aria-checked={checked} onClick={onClick}>
      {icon ? <Icon name={icon} size={16} /> : <span className="os7-jump-glyph" aria-hidden />}
      <span>{label}</span>
    </button>
  )
}

/** App-specific "Tasks" in a jump list (real actions only). */
const TASKS: Record<string, { label: string; icon: IconName; run(): void }[]> = {
  files: [
    { label: 'Documents', icon: 'folder-open', run: () => openApp('files', { folder: DOCS }) },
    { label: 'Pictures', icon: 'image', run: () => openApp('files', { folder: PICS }) },
  ],
  notes: [{ label: 'New note', icon: 'text', run: () => openApp('notes', { new: true }) }],
  settings: [
    { label: 'Appearance', icon: 'paint', run: () => focusOrOpen('settings', { tab: 'appearance' }) },
    { label: 'Performance', icon: 'settings', run: () => focusOrOpen('settings', { tab: 'performance' }) },
  ],
}

function JumpList({ appId, x, onClose }: { appId: string; x: number; onClose(): void }) {
  const theme = useTheme()
  const wins = useStore(wm, s => s.order.filter(id => s.wins[id]?.appId === appId), shallowArray)
  const app = getApp(appId)
  if (!app) return null
  const name = appName(app, theme.id)
  const go = (f: () => void) => () => {
    onClose()
    f()
  }
  const tasks = TASKS[appId] ?? []
  return (
    <Flyout x={x} width={231} label={`${name} jump list`} keep={`.os-taskbar-button[data-app-id="${appId}"]`} className="os7-jump" onClose={onClose}>
      <div role="menu" aria-label={name}>
        {tasks.length > 0 && (
          <>
            <div className="os7-jump-head" role="presentation">
              Tasks
            </div>
            {tasks.map(t => (
              <FlyItem key={t.label} icon={t.icon} label={t.label} onClick={go(t.run)} />
            ))}
          </>
        )}
        <div className="os7-jump-foot">
          <FlyItem icon={app.icon} label={name} onClick={go(() => (app.singleton ? focusOrOpen(appId) : openApp(appId)))} />
          {wins.length > 0 && <FlyItem label={wins.length > 1 ? 'Close all windows' : 'Close window'} onClick={go(() => wins.forEach(id => void requestClose(id)))} />}
        </div>
      </div>
    </Flyout>
  )
}

/** Clicking a group of windows lists them (the Basic form of the live thumbnails, §3.25). */
function WindowList({ appId, x, onClose }: { appId: string; x: number; onClose(): void }) {
  const theme = useTheme()
  const wins = useStore(wm, s => s.order.map(id => s.wins[id]).filter(w => w?.appId === appId).sort((a, b) => a.seq - b.seq), shallowArray)
  const focused = useStore(wm, s => s.focused)
  const app = getApp(appId)
  useEffect(() => {
    if (!wins.length) onClose()
  }, [wins.length, onClose])
  return (
    <Flyout x={x} width={250} label={`${app ? appName(app, theme.id) : appId} windows`} keep={`.os-taskbar-button[data-app-id="${appId}"]`} className="os7-wins" onClose={onClose}>
      {wins.map(w => (
        <div key={w.id} className="os7-win-row" data-active={focused === w.id && w.mode !== 'minimized'}>
          <button
            type="button"
            className="os7-jump-item"
            onClick={() => {
              onClose()
              focus(w.id)
            }}
          >
            <Icon name={w.icon} size={16} />
            <span>{w.title}</span>
          </button>
          <button type="button" className="os7-win-x" aria-label={`Close ${w.title}`} title="Close" onClick={() => void requestClose(w.id)} />
        </div>
      ))}
    </Flyout>
  )
}

function Calendar({ x, onClose }: { x: number; onClose(): void }) {
  const now = new Date(useClock('minute'))
  const y = now.getFullYear()
  const m = now.getMonth()
  const first = new Date(y, m, 1).getDay()
  const days = new Date(y, m + 1, 0).getDate()
  const names = [...Array(7)].map((_, i) => new Date(2023, 0, 1 + i).toLocaleDateString(undefined, { weekday: 'narrow' }))
  return (
    <Flyout x={x} width={236} label="Calendar" keep=".os7-clock" className="os7-cal" onClose={onClose}>
      <div className="os7-cal-date">{now.toLocaleDateString(undefined, { dateStyle: 'full' })}</div>
      <div className="os7-cal-month">{now.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</div>
      <div className="os7-cal-grid" role="grid" aria-label="This month">
        {names.map((n, i) => (
          <span key={`h${i}`} className="os7-cal-wd" role="columnheader">
            {n}
          </span>
        ))}
        {[...Array(first)].map((_, i) => (
          <span key={`e${i}`} />
        ))}
        {[...Array(days)].map((_, i) => (
          <span key={i} role="gridcell" aria-current={i + 1 === now.getDate() ? 'date' : undefined}>
            {i + 1}
          </span>
        ))}
      </div>
      <button
        type="button"
        className="os-link os7-cal-link"
        onClick={() => {
          onClose()
          focusOrOpen('clock')
        }}
      >
        Open Clock…
      </button>
    </Flyout>
  )
}

function TrayOverflow({ x, onClose }: { x: number; onClose(): void }) {
  const perf = useEnv('perf')
  const { fullscreen } = usePwa()
  const go = (f: () => void) => () => {
    onClose()
    f()
  }
  return (
    <Flyout x={x} width={190} label="Hidden icons" keep=".os7-tray-up" className="os7-overflow" onClose={onClose}>
      <div role="menu" aria-label="Hidden icons">
        <FlyItem icon="power" label="Lite mode (Basic)" checked={perf === 'lite'} onClick={go(() => updateSettings({ perf: perf === 'lite' ? 'full' : 'lite' }))} />
        {fullscreenSupported() && <FlyItem icon="computer" label="Full screen" checked={fullscreen} onClick={go(() => void toggleFullscreen())} />}
        <FlyItem icon="settings" label="Settings" onClick={go(() => focusOrOpen('settings'))} />
      </div>
    </Flyout>
  )
}

/* ------------------------------------------------------------ start menu */

function SmItem({ icon, size = 32, label, onSelect }: { icon: IconName; size?: number; label: string; onSelect(): void }) {
  return (
    <button type="button" className="os7-sm-item" role="menuitem" data-size={size < 32 ? 'sm' : undefined} onClick={onSelect}>
      <Icon name={icon} size={size} />
      <span>{label}</span>
    </button>
  )
}

export function makeStart(k: typeof Kit) {
  function StartMenu({ onClose }: { onClose(): void }) {
    const theme = useTheme()
    const perf = useEnv('perf')
    const { fullscreen } = usePwa()
    const trashFull = useStore(fsStore, k.isTrashFull)
    const ref = useRef<HTMLDivElement>(null)
    const input = useRef<HTMLInputElement>(null)
    const [q, setQ] = useState('')
    const [all, setAll] = useState(false)
    const [hover, setHover] = useState<IconName | null>(null)
    const [power, setPower] = useState<DOMRect | null>(null)
    const top = useMemo(k.topApps, [])
    const freq = useMemo(k.frequentApps, [])
    const name = (a: AppManifest) => appName(a, theme.id)
    const query = q.trim()
    const apps = query ? searchApps(query, theme.id).slice(0, 8) : []
    const files = query ? k.searchFiles(query) : []
    const allList = useMemo(() => [...launcherApps()].sort((a, b) => appName(a, theme.id).localeCompare(appName(b, theme.id))), [theme.id])

    const launch = (id: string) => {
      onClose()
      launchOrFocus(id)
    }
    const openFile = (n: FsNode) => {
      onClose()
      openNode(n)
    }

    useLayoutEffect(() => input.current?.focus({ preventScroll: true }), [])

    useEffect(() => {
      const down = (e: PointerEvent) => {
        if (!(e.target as Element).closest?.('.os-startmenu, .os7-sm-flyout, .os-start-button')) onClose()
      }
      window.addEventListener('pointerdown', down, true)
      return () => window.removeEventListener('pointerdown', down, true)
    }, [onClose])

    // Esc steps back: the power menu, the search text, All Programs, then the menu.
    const esc = useRef({ power, q, all })
    esc.current = { power, q, all }
    useEffect(() => {
      const key = (e: KeyboardEvent) => {
        if (e.key !== 'Escape' || e.ctrlKey) return
        e.preventDefault()
        const s = esc.current
        if (s.power) setPower(null)
        else if (s.q) setQ('')
        else if (s.all) setAll(false)
        else onClose()
      }
      window.addEventListener('keydown', key, true)
      return () => window.removeEventListener('keydown', key, true)
    }, [onClose])

    const onKey = (e: RKeyboardEvent) => {
      const items = [...(ref.current?.querySelectorAll<HTMLElement>('.os7-sm-left [role="menuitem"], .os7-sm-all, .os7-sm-link') ?? [])]
      const left = items.filter(el => !el.classList.contains('os7-sm-link'))
      const right = items.filter(el => el.classList.contains('os7-sm-link'))
      const cur = document.activeElement as HTMLElement
      const inInput = cur === input.current
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const list = right.includes(cur) ? right : left
        const i = list.indexOf(cur)
        const n = list.length
        if (inInput) (e.key === 'ArrowDown' ? left[0] : left[n - 1])?.focus()
        else list[(i + (e.key === 'ArrowDown' ? 1 : -1) + n) % n]?.focus()
      } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !inInput) {
        e.preventDefault()
        ;(e.key === 'ArrowRight' ? right[0] : left[0])?.focus()
      } else if (!inInput && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // Type to search from anywhere in the menu.
        e.preventDefault()
        setQ(v => v + e.key)
        input.current?.focus()
      }
    }

    return (
      <div ref={ref} className="os-startmenu" role="dialog" aria-label="Start menu" onKeyDown={onKey}>
        <div className="os7-sm-left">
          <div className="os7-sm-list" role="menu" aria-label={query ? 'Search results' : all ? 'All Programs' : 'Programs'} data-all={all || undefined}>
            {query ? (
              <>
                {apps.length > 0 && <div className="os7-jump-head">Programs ({apps.length})</div>}
                {apps.map(a => (
                  <SmItem key={a.id} icon={a.icon} size={16} label={name(a)} onSelect={() => launch(a.id)} />
                ))}
                {files.length > 0 && <div className="os7-jump-head">Files ({files.length})</div>}
                {files.map(n => (
                  <SmItem key={n.id} icon={iconForNode(n)} size={16} label={n.name} onSelect={() => openFile(n)} />
                ))}
                {!apps.length && !files.length && <p className="os7-sm-none">No items match your search.</p>}
              </>
            ) : all ? (
              allList.map(a => <SmItem key={a.id} icon={a.icon} size={16} label={name(a)} onSelect={() => launch(a.id)} />)
            ) : (
              <>
                {top.map(a => (
                  <SmItem key={a.id} icon={a.icon} label={name(a)} onSelect={() => launch(a.id)} />
                ))}
                <hr className="os7-sm-sep" />
                {freq.map(a => (
                  <SmItem key={a.id} icon={a.icon} label={name(a)} onSelect={() => launch(a.id)} />
                ))}
              </>
            )}
          </div>
          {!query && (
            <>
              <hr className="os7-sm-sep" />
              <button type="button" className="os7-sm-all" data-back={all || undefined} aria-expanded={all} onClick={() => setAll(v => !v)}>
                {all ? 'Back' : 'All Programs'}
              </button>
            </>
          )}
        </div>
        <div className="os7-sm-right" role="menu" aria-label="Places">
          <span className="os7-sm-pic" aria-hidden>
            <Icon name="user" size={64} />
            <span className="os7-sm-pic-alt" data-on={hover ? true : undefined}>
              {hover && <Icon name={hover} size={48} />}
            </span>
          </span>
          {k.places(theme, trashFull).map((p, i) =>
            p ? (
              <button
                key={p.label}
                type="button"
                className="os7-sm-link"
                role="menuitem"
                onPointerEnter={() => setHover(p.icon)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(p.icon)}
                onBlur={() => setHover(null)}
                onClick={() => {
                  onClose()
                  p.go()
                }}
              >
                {p.label}
              </button>
            ) : (
              <span key={`gap${i}`} className="os7-sm-gap" role="separator" />
            ),
          )}
        </div>
        <div className="os7-sm-search">
          <input
            ref={input}
            className="os-input"
            type="search"
            data-kind="search"
            placeholder="Search programs and files"
            aria-label="Search programs and files"
            autoComplete="off"
            spellCheck={false}
            value={q}
            onChange={e => setQ(e.target.value)}
            onKeyDown={e => {
              if (e.key !== 'Enter') return
              if (apps[0]) launch(apps[0].id)
              else if (files[0]) openFile(files[0])
            }}
          />
        </div>
        <div className="os7-sm-power">
          <button type="button" title="Close every open window" onClick={() => (onClose(), void closeAll())}>
            Close all
          </button>
          <button type="button" aria-label="More options" aria-haspopup="menu" aria-expanded={!!power} onClick={e => setPower(p => (p ? null : e.currentTarget.getBoundingClientRect()))} />
        </div>
        {power &&
          createPortal(
            <div className="os7-sm-flyout">
              <MenuList
                items={k.powerItems(perf === 'lite', fullscreen, onClose)}
                at={{ x: power.left, y: power.top, anchor: { left: power.left, right: power.right, top: power.top - 1, bottom: innerHeight } }}
                onDone={() => setPower(null)}
              />
            </div>,
            document.body,
          )}
      </div>
    )
  }

  /** Whatever is open, plus the CSS for all of it (in the document only while something is open). */
  return function Popups({ start, closeStart, pop, closePop }: { start: boolean; closeStart(): void; pop: Pop | null; closePop(): void }) {
    return (
      <>
        <style>{css}</style>
        {start && <StartMenu onClose={closeStart} />}
        {pop?.kind === 'jump' && pop.appId && <JumpList key={pop.appId} appId={pop.appId} x={pop.x} onClose={closePop} />}
        {pop?.kind === 'list' && pop.appId && <WindowList key={pop.appId} appId={pop.appId} x={pop.x} onClose={closePop} />}
        {pop?.kind === 'clock' && <Calendar x={pop.x} onClose={closePop} />}
        {pop?.kind === 'tray' && <TrayOverflow x={pop.x} onClose={closePop} />}
      </>
    )
  }
}
