import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { appName, getApp, pinnedApps } from '@os/core/apps'
import { emit } from '@os/core/bus'
import { useEnv } from '@os/core/env'
import { openMenu } from '@os/core/popups'
import { shallowArray, useStore } from '@os/core/store'
import { Icon, useTheme } from '@os/core/themes'
import { closeAll, focusOrOpen, openApp, toggleShowDesktop, wm } from '@os/core/wm'
import { preloadApp } from '@os/shell/appComponent'
import { Clock, launchOrFocus, TaskButtons, useLauncher } from '@os/shell/parts'
import { AppStyle, GlassStyle } from './glass'
import { Battery, Glyph, Os7Defs } from './icons'
import * as kit from './kit'
import type { Pop } from './start'
import { useBattery, useOnline } from './status'

/**
 * The superbar (docs/research/os7.md §3.25): the orb, pinned + running icon-only buttons
 * grouped by app (colour hot-track, jump lists), the notification area, the two-line
 * clock and the Show desktop sliver. The Start menu and the flyouts are a lazy chunk
 * (start.tsx), fetched at idle and on first use.
 */
const loadStart = () => import('./start')
const Popups = lazy(() => loadStart().then(m => ({ default: m.makeStart(kit) })))

/* --------------------------------------------------------------- taskbar */

const btnOf = (t: EventTarget) => (t as Element).closest?.<HTMLElement>('.os-taskbar-button') ?? null
const center = (el: Element) => {
  const r = el.getBoundingClientRect()
  return r.left + r.width / 2
}

const Tray = memo(function Tray({ expanded, onOverflow }: { expanded: boolean; onOverflow(x: number): void }) {
  const on = useOnline()
  const bat = useBattery()
  const pct = bat ? Math.round(bat.level * 100) : 0
  return (
    <div className="os-tray" role="group" aria-label="Notification area">
      <button type="button" className="os7-tray-up" aria-label="Show hidden icons" title="Show hidden icons" aria-expanded={expanded} onClick={e => onOverflow(center(e.currentTarget))}>
        <Glyph name="tray-up" />
      </button>
      <span className="os7-tray-icon" role="img" aria-label={on ? 'Online' : 'Offline'} title={on ? 'Internet access' : 'Not connected'} data-off={!on || undefined}>
        <Glyph name="tray-net" />
      </span>
      {bat && (
        <span className="os7-tray-icon" role="img" aria-label={`Battery ${pct}%`} title={`${pct}% ${bat.charging ? 'available (plugged in, charging)' : 'remaining'}`}>
          <Battery level={bat.level} />
        </span>
      )}
    </div>
  )
})

/** Show desktop: the glass sliver at the far right. Hover 500 ms = peek at the desktop (full mode, §4.3). */
function ShowDesktop() {
  const ref = useRef<HTMLButtonElement>(null)
  const timer = useRef(0)
  const perf = useEnv('perf')
  const peek = (on: boolean) => ref.current?.closest('.os-desktop')?.toggleAttribute('data-os7-peek', on)
  useEffect(() => {
    const el = ref.current
    return () => {
      clearTimeout(timer.current)
      el?.closest('.os-desktop')?.removeAttribute('data-os7-peek')
    }
  }, [])
  return (
    <button
      ref={ref}
      type="button"
      className="os-show-desktop"
      aria-label="Show desktop"
      title="Show desktop"
      onPointerEnter={e => {
        if (e.pointerType !== 'mouse' || perf === 'lite') return
        timer.current = window.setTimeout(() => peek(true), 500)
      }}
      onPointerLeave={() => {
        clearTimeout(timer.current)
        peek(false)
      }}
      onClick={() => {
        clearTimeout(timer.current)
        peek(false)
        toggleShowDesktop()
      }}
    />
  )
}

type SetPop = (v: Pop | null | ((p: Pop | null) => Pop | null)) => void

const Taskbar = memo(function Taskbar({ open, setOpen, pop, setPop }: { open: boolean; setOpen(v: boolean | ((p: boolean) => boolean)): void; pop: Pop | null; setPop: SetPop }) {
  const theme = useTheme()
  const running = useStore(wm, s => [...new Set(Object.values(s.wins).map(w => w.appId))], shallowArray)
  const pinned = useMemo(pinnedApps, [])
  const swallow = useRef(false)
  const toggle = (next: Pop) => setPop(p => (p?.kind === next.kind && p.appId === next.appId ? null : next))

  return (
    <footer
      className="os-taskbar"
      aria-label="Taskbar"
      onContextMenu={e => {
        if (e.defaultPrevented || (e.target as Element).closest('button')) return
        e.preventDefault()
        openMenu({
          x: e.clientX,
          y: e.clientY,
          source: 'taskbar',
          items: [
            { label: 'Show the desktop', onSelect: toggleShowDesktop },
            { label: 'Close all windows', onSelect: () => void closeAll() },
            { type: 'separator' },
            { label: 'Properties', onSelect: () => focusOrOpen('settings', { tab: 'appearance' }) },
          ],
        })
      }}
    >
      <button
        type="button"
        className="os-start-button"
        aria-label="Start"
        title="Start"
        aria-haspopup="dialog"
        aria-expanded={open}
        onPointerEnter={() => void loadStart()}
        onClick={() => setOpen(o => !o)}
      >
        <span className="os7-orb" />
      </button>
      <div
        className="os7-tasks"
        role="toolbar"
        aria-label="Taskbar buttons"
        onPointerMove={e => {
          const b = btnOf(e.target)
          if (b && e.pointerType === 'mouse') b.style.setProperty('--mx', `${Math.round(e.clientX - b.getBoundingClientRect().left)}px`)
        }}
        onPointerDownCapture={e => {
          // Touch: drag a button upward to open its jump list (§7.1).
          const b = btnOf(e.target)
          if (!b || e.pointerType === 'mouse') return
          const sy = e.clientY
          const move = (ev: PointerEvent) => {
            if (sy - ev.clientY < 24) return
            swallow.current = true
            toggle({ kind: 'jump', appId: b.dataset.appId, x: center(b) })
            end()
          }
          const end = () => {
            removeEventListener('pointermove', move)
            removeEventListener('pointerup', end)
            removeEventListener('pointercancel', end)
          }
          addEventListener('pointermove', move)
          addEventListener('pointerup', end)
          addEventListener('pointercancel', end)
        }}
        onClickCapture={e => {
          const b = btnOf(e.target)
          if (!b) return
          if (swallow.current) {
            swallow.current = false
            e.stopPropagation()
            return
          }
          // A group of windows: list them instead of switching to the first one.
          if (b.dataset.count) {
            e.stopPropagation()
            toggle({ kind: 'list', appId: b.dataset.appId, x: center(b) })
          } else if (pop) setPop(null)
        }}
        onContextMenuCapture={e => {
          // Right-click: the jump list (instead of the generic window menu).
          const b = btnOf(e.target)
          if (!b) return
          e.preventDefault()
          e.stopPropagation()
          toggle({ kind: 'jump', appId: b.dataset.appId, x: center(b) })
        }}
        onAuxClick={e => {
          // Middle-click: a new window of the app.
          const b = btnOf(e.target)
          const app = e.button === 1 && b ? getApp(b.dataset.appId ?? '') : undefined
          if (app && !app.singleton) openApp(app.id)
        }}
      >
        {pinned
          .filter(a => !running.includes(a.id))
          .map(a => (
            <button
              key={a.id}
              type="button"
              className="os-taskbar-button"
              data-app-id={a.id}
              aria-label={appName(a, theme.id)}
              title={appName(a, theme.id)}
              aria-expanded={pop?.kind === 'jump' && pop.appId === a.id}
              onPointerEnter={() => preloadApp(a.id)}
              onClick={e => launchOrFocus(a.id, e.currentTarget)}
            >
              <Icon name={a.icon} size={32} />
            </button>
          ))}
        <TaskButtons group showLabels={false} />
      </div>
      <Tray expanded={pop?.kind === 'tray'} onOverflow={x => toggle({ kind: 'tray', x })} />
      <button type="button" className="os7-clock" aria-label="Date and time" aria-expanded={pop?.kind === 'clock'} onClick={e => toggle({ kind: 'clock', x: center(e.currentTarget) })}>
        <Clock
          render={(d, text) => (
            <>
              <span>{text}</span>
              <span>{d.toLocaleDateString()}</span>
            </>
          )}
        />
      </button>
      <ShowDesktop />
    </footer>
  )
})

/* ----------------------------------------------------------------- shell */

export function Shell() {
  const [open, setOpen] = useLauncher()
  const [pop, setPop] = useState<Pop | null>(null)
  const closePop = useCallback(() => setPop(null), [])
  const closeStart = useCallback(() => setOpen(false), [setOpen])
  useEffect(() => {
    // Ctrl+Esc opens Start (the Windows key belongs to the host OS in a browser).
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === 'Escape') {
        e.preventDefault()
        emit('launcher:toggle')
      }
    }
    window.addEventListener('keydown', onKey)
    // Fetch the Start menu chunk once the desktop is idle.
    const idle = (window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1500)))(() => void loadStart())
    return () => {
      window.removeEventListener('keydown', onKey)
      ;(window.cancelIdleCallback ?? clearTimeout)(idle)
    }
  }, [])
  useEffect(() => {
    if (open) setPop(null)
  }, [open])
  return (
    <>
      <Os7Defs />
      <GlassStyle />
      <AppStyle />
      <Taskbar open={open} setOpen={setOpen} pop={pop} setPop={setPop} />
      {(open || pop) && (
        <Suspense fallback={null}>
          <Popups start={open} closeStart={closeStart} pop={pop} closePop={closePop} />
        </Suspense>
      )}
    </>
  )
}
