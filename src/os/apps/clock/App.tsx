import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { appName, getApp } from '@os/core/apps'
import { saveWindowArgs, useWindowMenus, useWindowTitle, useWindowVisible } from '@os/core/appkit'
import { formatTime, useClock } from '@os/core/clock'
import { useEnv } from '@os/core/env'
import { notify } from '@os/core/notify'
import { settings, useSetting } from '@os/core/settings'
import { Icon, useTheme } from '@os/core/themes'
import type { AppProps, MenuSpec } from '@os/core/types'
import { focus, useIsFocused, wm } from '@os/core/wm'
import { appStyle } from '@os/core/styles'
import { Button, TabPanel, Tabs } from '@os/ui'
import { Calendar } from './Calendar'
import { ClockFace } from './ClockFace'
import { fmtCountdown, fmtLength, fmtStopwatch, longDate, timeZone } from './time'
import css from './clock.css?inline'

appStyle('clock', css)

type Tab = 'clock' | 'calendar' | 'timer' | 'stopwatch'
const TABS: { id: Tab; label: string }[] = [
  { id: 'clock', label: 'Clock' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'timer', label: 'Timer' },
  { id: 'stopwatch', label: 'Stopwatch' },
]
const isTab = (v: unknown): v is Tab => TABS.some(t => t.id === v)

/** Timer: `end` is set while running; `left` holds the remaining time while paused or idle. */
interface TimerState { total: number; end: number | null; left: number; done: boolean }
/** Stopwatch: `start` (wall clock) while running; `acc` is time from earlier runs; `laps` are totals at each lap. */
interface SwState { start: number | null; acc: number; laps: number[] }

const MAX_LAPS = 99
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

function readTimer(v: unknown): TimerState {
  const t = (v ?? {}) as Partial<TimerState>
  const total = num(t.total, 5 * 60_000)
  return { total, end: typeof t.end === 'number' ? t.end : null, left: num(t.left, total), done: !!t.done }
}
function readSw(v: unknown): SwState {
  const s = (v ?? {}) as Partial<SwState>
  return { start: typeof s.start === 'number' ? s.start : null, acc: num(s.acc, 0), laps: Array.isArray(s.laps) ? s.laps.filter(x => typeof x === 'number').slice(-MAX_LAPS) : [] }
}

export default function ClockApp({ winId, args }: AppProps) {
  const theme = useTheme()
  const form = useEnv('form')
  const perf = useEnv('perf')
  const visible = useWindowVisible(winId)
  const focused = useIsFocused(winId)
  const [tab, setTab] = useState<Tab>(() => (isTab(args?.tab) ? args.tab : 'clock'))
  const [timer, setTimer] = useState<TimerState>(() => readTimer(args?.timer))
  const [sw, setSw] = useState<SwState>(() => readSw(args?.sw))

  // `openApp('clock', { tab })` on the open window switches tabs.
  const argTab = args?.tab
  useEffect(() => {
    if (isTab(argTab)) setTab(argTab)
  }, [argTab])

  // Persist small state in the window args so a reload resumes a running timer/stopwatch.
  // Also re-saves when someone replaced the args (openApp('clock', { tab }) on this window).
  useEffect(() => {
    if (args?.tab !== tab || args?.timer !== timer || args?.sw !== sw) saveWindowArgs(winId, { tab, timer, sw })
  }, [winId, tab, timer, sw, args])

  /* ------------------------------------------------ timer completion */
  // One timeout aligned to the end time (no 1 s interval). It does not depend on the
  // window being visible: minimized (or a phone app in the background) the timer still
  // goes off. Background tabs may delay timeouts, so becoming visible again re-checks
  // immediately (catching up from the end timestamp).
  const fired = useRef<number | null>(null)
  const announce = useCallback(
    (total: number) => {
      const body = `Your ${fmtLength(total)} timer has finished.`
      const s = wm.get()
      const seen = document.visibilityState === 'visible' && s.focused === winId && s.wins[winId]?.mode !== 'minimized'
      if (!seen) notify({ title: 'Timer done', body, icon: 'clock', duration: 15_000, action: { label: 'Show', run: () => focus(winId) } })
      if (document.visibilityState === 'hidden' && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification('Timer done', { body, tag: `os-timer-${winId}` })
        } catch {
          /* some browsers only allow notifications from a service worker */
        }
      }
      if (settings.get().sounds) chime()
    },
    [winId],
  )
  useEffect(() => {
    const end = timer.end
    if (end === null) return
    let id: ReturnType<typeof setTimeout> | undefined
    let active = true
    const check = () => {
      // Re-checks replace the pending timeout: an orphaned one would announce a paused or reset timer.
      clearTimeout(id)
      if (!active) return
      const left = end - Date.now()
      if (left > 0) {
        id = setTimeout(check, left)
        return
      }
      if (fired.current === end) return
      fired.current = end
      setTimer(t => (t.end === end ? { ...t, end: null, left: 0, done: true } : t))
      announce(timer.total)
    }
    check()
    const onVis = () => document.visibilityState === 'visible' && check()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      active = false
      clearTimeout(id)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [timer.end, timer.total, announce])

  const timerActions = useMemo(
    () => ({
      setTotal: (total: number) => setTimer(t => (t.end === null ? { total, end: null, left: total, done: false } : t)),
      start: () => setTimer(t => (t.end === null && t.left > 0 ? { ...t, end: Date.now() + t.left, done: false } : t)),
      pause: () => setTimer(t => (t.end !== null ? { ...t, end: null, left: Math.max(0, t.end - Date.now()) } : t)),
      reset: () => setTimer(t => ({ total: t.total, end: null, left: t.total, done: false })),
      restart: () => setTimer(t => ({ ...t, end: Date.now() + t.total, left: t.total, done: false })),
    }),
    [],
  )

  const swActions = useMemo(
    () => ({
      toggle: () => setSw(s => (s.start === null ? { ...s, start: Date.now() } : { ...s, start: null, acc: s.acc + Date.now() - s.start })),
      lap: () => setSw(s => (s.start === null ? s : { ...s, laps: [...s.laps, s.acc + Date.now() - s.start].slice(-MAX_LAPS) })),
      reset: () => setSw({ start: null, acc: 0, laps: [] }),
    }),
    [],
  )

  const name = appName(getApp('clock')!, theme.id)
  useWindowTitle(winId, timer.done ? `Timer done · ${name}` : name)

  useWindowMenus(
    winId,
    useMemo<MenuSpec[]>(
      () => [
        { label: 'View', items: TABS.map(t => ({ label: t.label, checked: t.id === tab, onSelect: () => setTab(t.id) })) },
        {
          label: 'Timer',
          items: [
            timer.end !== null
              ? { label: 'Pause', onSelect: timerActions.pause }
              : { label: timer.left < timer.total && timer.left > 0 ? 'Resume' : 'Start', disabled: timer.left <= 0, onSelect: () => (setTab('timer'), timerActions.start()) },
            { label: 'Reset', disabled: timer.end === null && timer.left === timer.total, onSelect: timerActions.reset },
          ],
        },
        {
          label: 'Stopwatch',
          items: [
            { label: sw.start === null ? 'Start' : 'Stop', onSelect: () => (setTab('stopwatch'), swActions.toggle()) },
            { label: 'Lap', disabled: sw.start === null, onSelect: swActions.lap },
            { label: 'Reset', disabled: sw.start !== null || (sw.acc === 0 && !sw.laps.length), onSelect: swActions.reset },
          ],
        },
      ],
      [tab, timer.end, timer.left, timer.total, sw.start, sw.acc, sw.laps.length, timerActions, swActions],
    ),
  )

  const live = perf === 'full' && visible

  return (
    <div className="clock-root" data-form={form}>
      <Tabs<Tab> label="Clock sections" tabs={TABS} value={tab} onChange={setTab} />
      <TabPanel className="os-tabpanel clock-panel" aria-label={TABS.find(t => t.id === tab)!.label}>
        {tab === 'clock' && <ClockTab live={live} />}
        {tab === 'calendar' && <Calendar />}
        {tab === 'timer' && <TimerTab t={timer} live={live} actions={timerActions} />}
        {tab === 'stopwatch' && <StopwatchTab sw={sw} visible={visible} lite={perf === 'lite'} actions={swActions} />}
      </TabPanel>
      {timer.done && <TimerAlert total={timer.total} autoFocus={focused} onOk={timerActions.reset} onRestart={timerActions.restart} />}
    </div>
  )
}

/* -------------------------------------------------------------- clock */

/** Second precision only when it can be seen and perf is full; otherwise the shared minute clock. */
const ClockTab = memo(function ClockTab({ live }: { live: boolean }) {
  const now = useClock(live ? 'second' : 'minute')
  const h24 = useSetting('clock24')
  const d = new Date(now)
  const time = formatTime(now, { h24, seconds: live })
  return (
    <div className="clock-now">
      <ClockFace h={d.getHours()} m={d.getMinutes()} s={live ? d.getSeconds() : null} label={`Analog clock, ${time}`} />
      <div className="clock-digital">
        <time className="clock-time" dateTime={d.toISOString()}>
          {time}
        </time>
        <span className="clock-date">{longDate.format(d)}</span>
        <span className="os-hint">{timeZone.replace(/_/g, ' ')}</span>
      </div>
    </div>
  )
})

/* -------------------------------------------------------------- timer */

type TimerActions = { setTotal(ms: number): void; start(): void; pause(): void; reset(): void; restart(): void }
const PRESETS = [1, 3, 5, 10, 15, 30, 60]

/**
 * Countdown display. Full perf + visible: re-render exactly when the shown
 * second changes (timeouts aligned to the end time). Lite or hidden: the shared
 * minute clock only, and the display switches to minutes + end time.
 */
function useCountdownNow(end: number | null, precise: boolean): number {
  const minute = useClock('minute')
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (end === null || !precise) return
    let id: ReturnType<typeof setTimeout> | undefined
    const tick = () => {
      const t = Date.now()
      setNow(t)
      const left = end - t
      if (left > 0) id = setTimeout(tick, (left % 1000 || 1000) + 2)
    }
    tick()
    return () => clearTimeout(id)
  }, [end, precise])
  return precise ? now : Math.max(minute, Date.now())
}

const TimerTab = memo(function TimerTab({ t, live, actions }: { t: TimerState; live: boolean; actions: TimerActions }) {
  const h24 = useSetting('clock24')
  const now = useCountdownNow(t.end, live)
  const running = t.end !== null
  const left = running ? Math.max(0, t.end! - now) : t.left
  const idle = !running && t.left === t.total && !t.done

  if (idle) return <TimerSetup total={t.total} actions={actions} />

  const frac = t.total ? left / t.total : 0
  const C = 2 * Math.PI * 88
  // Seconds in the end time keep short timers exact even when the display only updates per minute (lite).
  const endsAt = running ? formatTime(t.end!, { h24, seconds: t.total < 3_600_000 }) : null
  return (
    <div className="clock-timer">
      <div className="clock-ring">
        <svg viewBox="0 0 200 200" aria-hidden>
          <circle className="clock-ring-track" cx="100" cy="100" r="88" />
          <circle className="clock-ring-bar" cx="100" cy="100" r="88" strokeDasharray={C.toFixed(1)} strokeDashoffset={(C * (1 - frac)).toFixed(1)} transform="rotate(-90 100 100)" />
        </svg>
        <div className="clock-ring-text" role="timer" aria-live="off">
          {live || !running ? (
            <span className="clock-big">{fmtCountdown(left)}</span>
          ) : (
            <span className="clock-big clock-big-lite">{left < 60_000 ? '< 1 min' : `${Math.ceil(left / 60_000)} min`}</span>
          )}
          <span className="os-hint">{running ? `Ends at ${endsAt}` : t.done ? 'Done' : 'Paused'}</span>
        </div>
      </div>
      <div className="clock-actions">
        <Button onClick={actions.reset}>{t.done ? 'Done' : 'Cancel'}</Button>
        <Button variant="primary" onClick={running ? actions.pause : t.done ? actions.restart : actions.start}>
          {running ? 'Pause' : t.done ? 'Restart' : 'Resume'}
        </Button>
      </div>
    </div>
  )
})

function TimerSetup({ total, actions }: { total: number; actions: TimerActions }) {
  const s = Math.round(total / 1000)
  const parts = { h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 }
  const set = (k: 'h' | 'm' | 's', v: string) => {
    const max = k === 'h' ? 23 : 59
    const n = Math.min(max, Math.max(0, Math.floor(Number(v) || 0)))
    const p = { ...parts, [k]: n }
    actions.setTotal((p.h * 3600 + p.m * 60 + p.s) * 1000)
  }
  return (
    <form
      className="clock-timer"
      onSubmit={e => {
        e.preventDefault()
        actions.start()
      }}
    >
      <div className="clock-timer-set" role="group" aria-label="Timer length">
        {(['h', 'm', 's'] as const).map((k, i) => (
          <label key={k} className="clock-unit">
            <input
              className="os-input"
              type="number"
              inputMode="numeric"
              min={0}
              max={k === 'h' ? 23 : 59}
              value={parts[k]}
              onChange={e => set(k, e.target.value)}
              onFocus={e => e.currentTarget.select()}
              aria-label={['Hours', 'Minutes', 'Seconds'][i]}
            />
            <span className="os-hint" aria-hidden>
              {['hours', 'min', 'sec'][i]}
            </span>
          </label>
        ))}
      </div>
      <div className="clock-presets" role="group" aria-label="Presets">
        {PRESETS.map(m => (
          <Button key={m} size="sm" aria-pressed={total === m * 60_000} onClick={() => actions.setTotal(m * 60_000)}>
            {m === 60 ? '1 hr' : `${m} min`}
          </Button>
        ))}
      </div>
      <div className="clock-actions">
        <Button type="submit" variant="primary" disabled={!total}>
          Start
        </Button>
      </div>
    </form>
  )
}

function TimerAlert({ total, autoFocus, onOk, onRestart }: { total: number; autoFocus: boolean; onOk(): void; onRestart(): void }) {
  const ok = useRef<HTMLButtonElement>(null)
  // Only take keyboard focus if this window is the active one (never steal it from another app).
  useEffect(() => {
    if (autoFocus) ok.current?.focus()
  }, [autoFocus])
  return (
    <div className="clock-alert" onKeyDown={e => e.key === 'Escape' && onOk()}>
      <div className="os-dialog clock-dialog" role="alertdialog" aria-modal="true" aria-labelledby="clock-alert-title" aria-describedby="clock-alert-body">
        <div className="os-dialog-icon">
          <Icon name="clock" size={32} />
        </div>
        <div className="os-dialog-message">
          <strong id="clock-alert-title">Timer done</strong>
          <p id="clock-alert-body">Your {fmtLength(total)} timer has finished.</p>
        </div>
        <div className="os-dialog-actions">
          <Button onClick={onRestart}>Restart</Button>
          <Button ref={ok} variant="primary" onClick={onOk}>
            OK
          </Button>
        </div>
      </div>
    </div>
  )
}

/** Three short beeps (only when Sounds are on in Settings). The audio context is closed right after. */
function chime() {
  const Ctx = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return
  try {
    const ctx = new Ctx()
    const t0 = ctx.currentTime + 0.02
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = 880
      o.connect(g).connect(ctx.destination)
      const t = t0 + i * 0.28
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18)
      o.start(t)
      o.stop(t + 0.2)
    }
    setTimeout(() => void ctx.close(), 1200)
  } catch {
    /* audio unavailable */
  }
}

/* ---------------------------------------------------------- stopwatch */

type SwActions = { toggle(): void; lap(): void; reset(): void }

/**
 * The running display is written straight to two text nodes (no React render
 * per update), and only while the stopwatch runs and the window can be seen;
 * the time itself is always derived from the start timestamp. Full mode uses a
 * requestAnimationFrame loop. Lite mode shows tenths and wakes only at each
 * tenth (a timeout chain, ~10×/s) instead of every frame.
 */
const StopwatchTab = memo(function StopwatchTab({ sw, visible, lite, actions }: { sw: SwState; visible: boolean; lite: boolean; actions: SwActions }) {
  const main = useRef<HTMLSpanElement>(null)
  const lapEl = useRef<HTMLSpanElement>(null)
  const running = sw.start !== null
  const lastLap = sw.laps.length ? sw.laps[sw.laps.length - 1] : 0

  useLayoutEffect(() => {
    const a = main.current
    const b = lapEl.current
    if (!a || !b) return
    const write = () => {
      const el = sw.acc + (sw.start !== null ? Date.now() - sw.start : 0)
      const s1 = fmtStopwatch(el, lite)
      const s2 = sw.laps.length ? `Lap ${sw.laps.length + 1}  ${fmtStopwatch(el - lastLap, lite)}` : ''
      if (a.textContent !== s1) a.textContent = s1
      if (b.textContent !== s2) b.textContent = s2
    }
    write()
    if (!running || !visible) return
    if (lite) {
      // Wake at the next tenth of the main time or of the lap time, whichever comes first.
      let id: ReturnType<typeof setTimeout>
      const tick = () => {
        const el = sw.acc + Date.now() - sw.start!
        const next = Math.min(100 - (el % 100), sw.laps.length ? 100 - ((el - lastLap) % 100) : 100)
        id = setTimeout(() => {
          write()
          tick()
        }, next + 1)
      }
      tick()
      return () => clearTimeout(id)
    }
    let raf = requestAnimationFrame(function loop() {
      write()
      raf = requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(raf)
  }, [sw, running, visible, lite, lastLap])

  // Fastest / slowest laps, marked once there are at least three.
  const laps = useMemo(() => {
    const list = sw.laps.map((total, i) => ({ n: i + 1, total, split: total - (i ? sw.laps[i - 1] : 0) }))
    let best = -1
    let worst = -1
    if (list.length >= 3) {
      best = list.reduce((b, l) => (l.split < list[b].split ? l.n - 1 : b), 0)
      worst = list.reduce((w, l) => (l.split > list[w].split ? l.n - 1 : w), 0)
    }
    return list.reverse().map(l => ({ ...l, tag: l.n - 1 === best ? 'Fastest' : l.n - 1 === worst ? 'Slowest' : '' }))
  }, [sw.laps])

  const hasTime = running || sw.acc > 0
  return (
    <div className="clock-sw">
      <div className="clock-sw-display" role="timer" aria-live="off">
        <span ref={main} className="clock-big" />
        <span ref={lapEl} className="os-hint clock-sw-lap" />
      </div>
      <div className="clock-actions">
        {running ? (
          <Button onClick={actions.lap}>Lap</Button>
        ) : (
          <Button onClick={actions.reset} disabled={!hasTime && !sw.laps.length}>
            Reset
          </Button>
        )}
        <Button variant="primary" onClick={actions.toggle}>
          {running ? 'Stop' : hasTime ? 'Resume' : 'Start'}
        </Button>
      </div>
      {laps.length > 0 && (
        <div className="clock-laps os-scroll">
          <table className="os-table clock-laps-table">
            <thead>
              <tr>
                <th scope="col">Lap</th>
                <th scope="col">Split</th>
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {laps.map(l => (
                <tr key={l.n} data-tag={l.tag || undefined}>
                  <td>
                    {l.n}
                    {l.tag && <span className="os-hint"> · {l.tag}</span>}
                  </td>
                  <td>{fmtStopwatch(l.split)}</td>
                  <td>{fmtStopwatch(l.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
})
