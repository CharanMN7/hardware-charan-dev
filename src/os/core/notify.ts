import { createStore, keep, useStore } from './store'

/**
 * Notifications. Themes skin `.os-toast` (new os: a stacked toast; exp/os7: a
 * tray balloon; retro: a small alert box). At most 3 are kept; each removes
 * itself after its duration, and nothing ticks while none are shown.
 */
export interface Toast {
  id: number
  title: string
  body?: string
  icon?: import('./types').IconName
  action?: { label: string; run(): void }
  duration: number
}

export const toasts = keep('toasts', () => createStore<Toast[]>([]))
let seq = 0

/* Timers pause while the pointer is over the toasts or the tab is hidden (Sonner behaviour). */
const timers = new Map<number, { handle?: ReturnType<typeof setTimeout>; end: number; remaining: number }>()
let hovering = false
const paused = () => hovering || (typeof document !== 'undefined' && document.visibilityState === 'hidden')

function arm(id: number, ms: number) {
  const t = { handle: undefined as ReturnType<typeof setTimeout> | undefined, end: Date.now() + ms, remaining: ms }
  timers.set(id, t)
  if (!paused()) t.handle = setTimeout(() => dismiss(id), ms)
}

function syncTimers() {
  const p = paused()
  for (const [id, t] of timers) {
    if (p && t.handle) {
      clearTimeout(t.handle)
      t.handle = undefined
      t.remaining = Math.max(0, t.end - Date.now())
    } else if (!p && !t.handle) {
      t.end = Date.now() + t.remaining
      t.handle = setTimeout(() => dismiss(id), t.remaining)
    }
  }
}

/** Called by the toaster on pointerenter/leave. */
export function holdToasts(hold: boolean) {
  hovering = hold
  syncTimers()
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', syncTimers)

export function notify(t: Omit<Toast, 'id' | 'duration'> & { duration?: number }): number {
  const id = ++seq
  const toast: Toast = { duration: 5000, ...t, id }
  toasts.set(list => {
    const next = [...list.slice(-2), toast]
    for (const old of list) if (!next.includes(old)) timers.delete(old.id)
    return next
  })
  if (toast.duration > 0) arm(id, toast.duration)
  return id
}

export function dismiss(id: number) {
  const t = timers.get(id)
  if (t?.handle) clearTimeout(t.handle)
  timers.delete(id)
  toasts.set(list => (list.some(t => t.id === id) ? list.filter(t => t.id !== id) : list))
}

export const useToasts = () => useStore(toasts, s => s)
