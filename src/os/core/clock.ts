import { useSyncExternalStore } from 'react'

/**
 * One shared clock for every clock in the UI (menu bar, tray, widgets).
 * It ticks once per minute, aligned to the minute boundary, unless something
 * subscribes with second precision. It stops entirely while the tab is hidden.
 */
type Precision = 'minute' | 'second'

const subs = { minute: new Set<() => void>(), second: new Set<() => void>() }
let now = Date.now()
let timer: ReturnType<typeof setTimeout> | undefined

function precision(): Precision | null {
  if (subs.second.size) return 'second'
  if (subs.minute.size) return 'minute'
  return null
}

function schedule() {
  if (timer) clearTimeout(timer)
  timer = undefined
  const p = precision()
  if (!p || document.visibilityState === 'hidden') return
  const t = Date.now()
  const ms = p === 'second' ? 1000 - (t % 1000) : 60_000 - (t % 60_000)
  timer = setTimeout(tick, ms + 5)
}

function tick() {
  now = Date.now()
  const minuteChanged = Math.floor(now / 60_000) !== Math.floor(lastMinute / 60_000)
  lastMinute = now
  for (const l of subs.second) l()
  if (minuteChanged) for (const l of subs.minute) l()
  schedule()
}
let lastMinute = now

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') tick()
    else schedule()
  })
}

function subscribe(p: Precision) {
  return (l: () => void) => {
    subs[p].add(l)
    now = Date.now()
    schedule()
    return () => {
      subs[p].delete(l)
      schedule()
    }
  }
}
const subMinute = subscribe('minute')
const subSecond = subscribe('second')
const snapMinute = () => Math.floor(now / 60_000) * 60_000
const snapSecond = () => Math.floor(now / 1000) * 1000

/** Returns the current time (ms), re-rendering once per minute or second. */
export function useClock(p: Precision = 'minute'): number {
  return useSyncExternalStore(p === 'second' ? subSecond : subMinute, p === 'second' ? snapSecond : snapMinute)
}

export function formatTime(ms: number, opts: { h24?: boolean; seconds?: boolean } = {}) {
  return new Date(ms).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    second: opts.seconds ? '2-digit' : undefined,
    hour12: !opts.h24,
  })
}
