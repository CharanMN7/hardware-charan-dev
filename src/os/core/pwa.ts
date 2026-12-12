import { requestPersistence } from './kv'
import { createStore, keep, useStore } from './store'

/** Install prompt + display-mode state for "make os your desktop". */
interface BIPEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const standaloneQ = typeof matchMedia === 'function' ? matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: window-controls-overlay), (display-mode: minimal-ui)') : null

export const pwa = keep('pwa', () => createStore<{ canInstall: boolean; installed: boolean; fullscreen: boolean }>({
  canInstall: false,
  installed: !!standaloneQ?.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true,
  fullscreen: !!document.fullscreenElement,
}))

let deferred: BIPEvent | null = null
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault()
  deferred = e as BIPEvent
  pwa.set(s => ({ ...s, canInstall: true }))
})
window.addEventListener('appinstalled', () => {
  deferred = null
  pwa.set(s => ({ ...s, canInstall: false, installed: true }))
})
standaloneQ?.addEventListener('change', () => pwa.set(s => ({ ...s, installed: !!standaloneQ?.matches })))
document.addEventListener('fullscreenchange', () => pwa.set(s => ({ ...s, fullscreen: !!document.fullscreenElement })))

/** Web Install API (Chrome 158+) first, then the deferred beforeinstallprompt. Call from a click. */
export async function install(): Promise<boolean> {
  const nav = navigator as Navigator & { install?: () => Promise<unknown> }
  if (nav.install) {
    try {
      await nav.install()
      void requestPersistence()
      return true
    } catch {
      /* user dismissed or not allowed: fall through */
    }
  }
  if (!deferred) return false
  await deferred.prompt()
  const { outcome } = await deferred.userChoice
  deferred = null
  pwa.set(s => ({ ...s, canInstall: false }))
  if (outcome === 'accepted') void requestPersistence()
  return outcome === 'accepted'
}

export const canInstallNow = () => 'install' in navigator || !!deferred

/** iPhone has no element fullscreen (video only). */
export const fullscreenSupported = () => !!document.documentElement.requestFullscreen && !/iPhone|iPod/.test(navigator.userAgent)

/**
 * Fullscreen + Keyboard Lock, so os can use keys the browser normally keeps
 * (Esc, Ctrl/Cmd+W/N/T, Tab). Order matters: start keyboard.lock() first and
 * call requestFullscreen() synchronously in the same click (awaiting anything
 * first loses the user activation). `keyboardLock: 'browser'` is the newer
 * fullscreen option (Firefox 151+, Safari 26.4+); Chromium ignores it. Holding
 * Esc always exits, by design.
 */
export function toggleFullscreen(): Promise<void> {
  const kb = (navigator as Navigator & { keyboard?: { lock(keys?: string[]): Promise<void>; unlock(): void } }).keyboard
  if (document.fullscreenElement) {
    kb?.unlock()
    return document.exitFullscreen()
  }
  kb?.lock(['Escape', 'KeyW', 'KeyN', 'KeyT', 'Tab']).catch(() => undefined)
  const opts = { navigationUI: 'hide', keyboardLock: 'browser' } as FullscreenOptions
  return document.documentElement.requestFullscreen(opts).catch(() => kb?.unlock())
}

export const usePwa = () => useStore(pwa, s => s)
