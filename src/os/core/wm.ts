import { appName, getApp } from './apps'
import { env } from './env'
import { ephemeral, settings } from './settings'
import { createStore, debounce, keep, log, shallowArray, useStore } from './store'
import type { MenuSpec, Rect, Snap, WinState, WorkInsets } from './types'

/**
 * Window manager state. Each window is an immutable record; changing one
 * window replaces only that record, so `useWin(id)` subscribers of other
 * windows never re-render. Drag and resize do NOT go through this store while
 * the pointer moves — they write transforms to the DOM and commit once on
 * pointerup (see shell/drag.ts).
 */
export interface WMState {
  wins: Record<string, WinState>
  /** z-order, last = top-most */
  order: string[]
  focused: string | null
  menus: Record<string, MenuSpec[] | undefined>
  seq: number
  /** Windows hidden by "show desktop", to bring back on the second press. */
  peeked: string[] | null
  /**
   * Stacking values. Separate from `order` so focusing a window changes the
   * z of exactly one window (re-rendering two windows, not all above it).
   */
  z: Record<string, number>
  zTop: number
}

const SESSION_KEY = 'os.session'

export const wm = keep('wm', () => createStore<WMState>({ wins: {}, order: [], focused: null, menus: {}, seq: 0, peeked: null, z: {}, zTop: 0 }))

/* ------------------------------------------------------------ work area */

export const insets = keep('insets', () => createStore<WorkInsets>({ top: 0, right: 0, bottom: 0, left: 0 }))

export function workArea(): Rect {
  const i = insets.get()
  const { vw, vh } = env.get()
  return { x: i.left, y: i.top, w: Math.max(200, vw - i.left - i.right), h: Math.max(160, vh - i.top - i.bottom) }
}

/* ------------------------------------------------------------- helpers */

const patch = (id: string, p: Partial<WinState>) =>
  wm.set(s => {
    const w = s.wins[id]
    if (!w) return s
    return { ...s, wins: { ...s.wins, [id]: { ...w, ...p } } }
  })

function topVisible(s: WMState, except?: string): string | null {
  for (let i = s.order.length - 1; i >= 0; i--) {
    const id = s.order[i]
    if (id !== except && s.wins[id]?.mode !== 'minimized') return id
  }
  return null
}

function clampRect(r: Rect, minW: number, minH: number): Rect {
  const a = workArea()
  const w = Math.max(minW, Math.min(r.w, a.w))
  const h = Math.max(minH, Math.min(r.h, a.h))
  // Keep at least the title bar reachable.
  const x = Math.min(Math.max(r.x, a.x - w + 96), a.x + a.w - 96)
  const y = Math.min(Math.max(r.y, a.y), a.y + a.h - 32)
  return { x, y, w, h }
}

/* -------------------------------------------------------------- actions */

/**
 * Phones show one app at a time: bringing a window to the front sends every
 * other visible window to the background (minimized), so "Home" reveals the
 * home screen and background apps stop drawing.
 */
function onlyFront(wins: Record<string, WinState>, front: string): Record<string, WinState> {
  if (env.get().form !== 'phone') return wins
  let out = wins
  for (const [id, w] of Object.entries(wins)) {
    if (id === front || w.mode === 'minimized') continue
    if (out === wins) out = { ...wins }
    out[id] = { ...w, mode: 'minimized', restoreMode: w.mode === 'maximized' ? 'maximized' : 'normal' }
  }
  return out
}

export function openApp(appId: string, args?: Record<string, unknown>): string | null {
  const app = getApp(appId)
  if (!app) {
    log('wm', 'unknown app', appId)
    return null
  }
  const s = wm.get()
  if (app.singleton) {
    const existing = s.order.find(id => s.wins[id]?.appId === appId)
    if (existing) {
      if (args) patch(existing, { args })
      focus(existing)
      return existing
    }
  }
  const seq = s.seq + 1
  const id = `w${seq}`
  const a = workArea()
  const size = app.size ?? { w: 640, h: 440 }
  const min = app.minSize ?? { w: 240, h: 160 }
  const open = s.order.filter(i => s.wins[i]?.mode !== 'minimized').length
  const w = Math.min(size.w, a.w - 16)
  const h = Math.min(size.h, a.h - 16)
  // First window centred slightly high; others cascade from it.
  const step = 26
  const baseX = a.x + Math.round((a.w - w) / 2) - 3 * step
  const baseY = a.y + Math.max(8, Math.round((a.h - h) / 3)) - 2 * step
  const n = open % 6
  const rect = clampRect({ x: Math.max(a.x + 8, baseX + n * step), y: Math.max(a.y + 8, baseY + n * step), w, h }, min.w, min.h)
  const form = env.get().form
  const win: WinState = {
    id,
    appId,
    title: appName(app, settings.get().theme),
    icon: app.icon,
    ...rect,
    mode: form === 'desktop' ? 'normal' : 'maximized',
    restoreMode: 'normal',
    snap: null,
    restoreRect: null,
    collapsed: false,
    minW: min.w,
    minH: min.h,
    resizable: app.resizable !== false,
    args,
    seq,
  }
  wm.set(st => ({
    ...st,
    seq,
    wins: onlyFront({ ...st.wins, [id]: win }, id),
    order: [...st.order, id],
    focused: id,
    peeked: null,
    z: { ...st.z, [id]: st.zTop + 1 },
    zTop: st.zTop + 1,
  }))
  log('wm', 'open', appId, id)
  return id
}

/* ---------------------------------------------------------- close guards */

const closeGuards = new Map<string, () => boolean | Promise<boolean>>()

/** Apps with unsaved work register a guard; it can ask the user and veto the close. */
export function setCloseGuard(id: string, guard: (() => boolean | Promise<boolean>) | null) {
  if (guard) closeGuards.set(id, guard)
  else closeGuards.delete(id)
}

export async function canClose(id: string): Promise<boolean> {
  const g = closeGuards.get(id)
  if (!g) return true
  try {
    return await g()
  } catch {
    return true
  }
}

/** Close with the app's permission (use this from menus, shortcuts, taskbars). */
export async function requestClose(id: string): Promise<boolean> {
  if (!(await canClose(id))) {
    focus(id)
    return false
  }
  closeWin(id)
  return true
}

/** Rename windows that still carry an app's default name when the theme changes. */
export function retitleForTheme(theme: import('./types').ThemeId) {
  wm.set(s => {
    let changed = false
    const wins = { ...s.wins }
    for (const id of s.order) {
      const w = wins[id]
      const app = getApp(w.appId)
      if (!app) continue
      const names = [app.name, ...Object.values(app.names ?? {})]
      const next = appName(app, theme)
      if (names.includes(w.title) && w.title !== next) {
        wins[id] = { ...w, title: next }
        changed = true
      }
    }
    return changed ? { ...s, wins } : s
  })
}

/** Bring the app's most recent window to the front, or open it (dock, launchers, phone home). */
export function focusOrOpen(appId: string, args?: Record<string, unknown>): string | null {
  const s = wm.get()
  for (let i = s.order.length - 1; i >= 0; i--) {
    const w = s.wins[s.order[i]]
    if (w?.appId === appId) {
      if (args) patch(w.id, { args: { ...w.args, ...args } })
      focus(w.id)
      return w.id
    }
  }
  return openApp(appId, args)
}

export function closeWin(id: string) {
  closeGuards.delete(id)
  wm.set(s => {
    if (!s.wins[id]) return s
    const wins = { ...s.wins }
    delete wins[id]
    const menus = { ...s.menus }
    delete menus[id]
    const z = { ...s.z }
    delete z[id]
    const order = s.order.filter(i => i !== id)
    const next = { ...s, wins, menus, order, z }
    return { ...next, focused: s.focused === id ? topVisible(next) : s.focused }
  })
}

export function focus(id: string | null) {
  wm.set(s => {
    if (id === null) return s.focused === null ? s : { ...s, focused: null }
    const w = s.wins[id]
    if (!w) return s
    const isTop = s.order[s.order.length - 1] === id
    if (isTop && s.focused === id && w.mode !== 'minimized') return s
    const order = isTop ? s.order : [...s.order.filter(i => i !== id), id]
    const wins = onlyFront(w.mode === 'minimized' ? { ...s.wins, [id]: { ...w, mode: w.restoreMode } } : s.wins, id)
    const z = isTop && s.z[id] === s.zTop ? s.z : { ...s.z, [id]: s.zTop + 1 }
    return { ...s, order, wins, focused: id, peeked: null, z, zTop: z === s.z ? s.zTop : s.zTop + 1 }
  })
}

export function minimize(id: string) {
  wm.set(s => {
    const w = s.wins[id]
    if (!w || w.mode === 'minimized') return s
    const wins = { ...s.wins, [id]: { ...w, mode: 'minimized' as const, restoreMode: w.mode } }
    const next = { ...s, wins }
    return { ...next, focused: s.focused === id ? topVisible(next, id) : s.focused }
  })
}

/** Taskbar-button behaviour: focus, or minimize if already focused. */
export function toggleFromTaskbar(id: string) {
  const s = wm.get()
  const w = s.wins[id]
  if (!w) return
  if (s.focused === id && w.mode !== 'minimized') minimize(id)
  else focus(id)
}

export function toggleMaximize(id: string) {
  const w = wm.get().wins[id]
  if (!w || !w.resizable) return
  if (w.mode === 'maximized') {
    const r = w.restoreRect ?? { x: w.x, y: w.y, w: w.w, h: w.h }
    patch(id, { mode: 'normal', ...clampRect(r, w.minW, w.minH), restoreRect: null, snap: null })
  } else {
    const restoreRect = w.snap && w.restoreRect ? w.restoreRect : { x: w.x, y: w.y, w: w.w, h: w.h }
    patch(id, { mode: 'maximized', restoreRect, snap: null, collapsed: false })
  }
  focus(id)
}

/* ------------------------------------------------- sidebar & full screen */

/**
 * The app's sidebar (its first `.os-sidebar`) collapses on the visitor's
 * say-so. In a wide window that hides it (and remembers); where it starts
 * hidden (narrow windows, full screen) it shows it until dismissed. The
 * window works out which from its own width (shell/Window.tsx), so callers
 * just toggle.
 */
export function toggleSidebar(id: string) {
  const w = wm.get().wins[id]
  if (!w) return
  const el = document.querySelector<HTMLElement>(`.os-window[data-win="${CSS.escape(id)}"]`)
  const startsHidden = !!w.full || el?.dataset.narrow !== undefined
  if (startsHidden) patch(id, { sideOpen: !w.sideOpen })
  else patch(id, { side: !w.side, sideOpen: false })
}

export function setSideOpen(id: string, open: boolean) {
  if (!!wm.get().wins[id]?.sideOpen !== open) patch(id, { sideOpen: open })
}

/** True while the browser itself is full screen because a window asked for it. */
let browserFull = false

/**
 * Full screen, as on the Mac: the window takes the whole screen, the menu
 * bar and Dock slide away (they come back at the screen's top and bottom
 * edges), and the app shows its content without sidebars. The browser goes
 * full screen too where it can, so short laptop screens get every pixel;
 * leaving the browser's full screen (Esc) leaves the window's.
 */
export function toggleFullScreen(id: string) {
  const w = wm.get().wins[id]
  if (!w) return
  const full = !w.full
  wm.set(s => {
    const wins = { ...s.wins }
    // One full-screen window at a time.
    for (const k of Object.keys(wins)) if (wins[k].full && k !== id) wins[k] = { ...wins[k], full: false, sideOpen: false }
    wins[id] = { ...w, full, sideOpen: false, collapsed: false, mode: w.mode === 'minimized' ? w.restoreMode : w.mode }
    return { ...s, wins }
  })
  focus(id)
  const doc = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => Promise<void> }
  const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }
  try {
    if (full && !(doc.fullscreenElement ?? doc.webkitFullscreenElement)) {
      const req = root.requestFullscreen?.bind(root) ?? root.webkitRequestFullscreen?.bind(root)
      void req?.()
        .then(() => (browserFull = true))
        .catch(() => undefined)
    } else if (!full && browserFull && (doc.fullscreenElement ?? doc.webkitFullscreenElement)) {
      browserFull = false
      void (doc.exitFullscreen?.bind(doc) ?? doc.webkitExitFullscreen?.bind(doc))?.().catch(() => undefined)
    }
  } catch {
    /* no Fullscreen API (iPhone): the window still fills the page */
  }
}

/** Mirror "a full-screen window is in front" onto <html data-full-screen> for the shell chrome. */
function syncFullScreenRoot() {
  const s = wm.get()
  const w = s.focused ? s.wins[s.focused] : undefined
  const on = !!w?.full && w.mode !== 'minimized'
  document.documentElement.toggleAttribute('data-full-screen', on)
}

export function toggleCollapse(id: string) {
  const w = wm.get().wins[id]
  if (w) patch(id, { collapsed: !w.collapsed })
}

export function commitMove(id: string, x: number, y: number) {
  const w = wm.get().wins[id]
  if (!w) return
  const r = clampRect({ x, y, w: w.w, h: w.h }, w.minW, w.minH)
  patch(id, { x: r.x, y: r.y })
}

export function commitRect(id: string, rect: Rect) {
  const w = wm.get().wins[id]
  if (!w) return
  patch(id, { ...clampRect(rect, w.minW, w.minH), snap: null })
}

/** Leave maximize/snap at the start of a drag, keeping the grab point under the pointer. */
export function unsnapForDrag(id: string, pointerX: number): Rect | null {
  const w = wm.get().wins[id]
  if (!w || (w.mode !== 'maximized' && !w.snap)) return null
  const r = w.restoreRect ?? { x: w.x, y: w.y, w: Math.round(w.w * 0.7), h: Math.round(w.h * 0.7) }
  const a = workArea()
  const curLeft = w.mode === 'maximized' ? a.x : w.x
  const curW = w.mode === 'maximized' ? a.w : w.w
  const ratio = (pointerX - curLeft) / Math.max(1, curW)
  const x = Math.round(pointerX - r.w * ratio)
  const y = w.mode === 'maximized' ? a.y : w.y
  const next = { x, y, w: r.w, h: r.h }
  patch(id, { mode: 'normal', snap: null, restoreRect: null, ...next })
  return next
}

export function snapTo(id: string, side: Exclude<Snap, null> | 'max') {
  const w = wm.get().wins[id]
  if (!w) return
  if (side === 'max') {
    if (w.mode !== 'maximized') toggleMaximize(id)
    return
  }
  const a = workArea()
  const half = Math.round(a.w / 2)
  const restoreRect = w.snap ? w.restoreRect : { x: w.x, y: w.y, w: w.w, h: w.h }
  patch(id, {
    mode: 'normal',
    snap: side,
    restoreRect,
    x: side === 'left' ? a.x : a.x + half,
    y: a.y,
    w: side === 'left' ? half : a.w - half,
    h: a.h,
  })
}

export function setTitle(id: string, title: string) {
  if (wm.get().wins[id]?.title !== title) patch(id, { title })
}

export function setArgs(id: string, args: Record<string, unknown>) {
  patch(id, { args })
}

export function setMenus(id: string, menus: MenuSpec[] | undefined) {
  wm.set(s => (s.menus[id] === menus ? s : { ...s, menus: { ...s.menus, [id]: menus } }))
}

/** Show desktop / Aero Peek: minimize everything, press again to bring it back. */
export function toggleShowDesktop() {
  const s = wm.get()
  if (s.peeked) {
    const ids = s.peeked
    wm.set(st => {
      const wins = { ...st.wins }
      for (const id of ids) {
        const w = wins[id]
        if (w && w.mode === 'minimized') wins[id] = { ...w, mode: w.restoreMode }
      }
      return { ...st, wins, peeked: null, focused: ids[ids.length - 1] ?? st.focused }
    })
    return
  }
  const visible = s.order.filter(id => s.wins[id]?.mode !== 'minimized')
  if (!visible.length) return
  wm.set(st => {
    const wins = { ...st.wins }
    for (const id of visible) wins[id] = { ...wins[id], mode: 'minimized', restoreMode: wins[id].mode === 'maximized' ? 'maximized' : 'normal' }
    return { ...st, wins, peeked: visible, focused: null }
  })
}

export async function closeAll() {
  for (const id of [...wm.get().order].reverse()) await requestClose(id)
}

/** Keep windows reachable after the viewport or shell insets change. */
export function clampAll() {
  wm.set(s => {
    let changed = false
    const wins = { ...s.wins }
    for (const id of s.order) {
      const w = wins[id]
      // Clamp by the mode the window will show in, so minimized windows come back on-screen.
      const shown = w.mode === 'minimized' ? w.restoreMode : w.mode
      if (shown !== 'normal') continue
      if (w.snap) {
        changed = true
        const a = workArea()
        const half = Math.round(a.w / 2)
        wins[id] = { ...w, x: w.snap === 'left' ? a.x : a.x + half, y: a.y, w: w.snap === 'left' ? half : a.w - half, h: a.h }
        continue
      }
      const r = clampRect(w, w.minW, w.minH)
      if (r.x !== w.x || r.y !== w.y || r.w !== w.w || r.h !== w.h) {
        changed = true
        wins[id] = { ...w, ...r }
      }
    }
    return changed ? { ...s, wins } : s
  })
}

/* ---------------------------------------------------------- persistence */

const saveSession = debounce(() => {
  if (!settings.get().restoreSession || ephemeral) return
  const { wins: all, order, focused, seq } = wm.get()
  // Full screen and on-demand sidebars are moments, not places to come back to.
  const wins: Record<string, WinState> = {}
  for (const [k, w] of Object.entries(all)) wins[k] = w.full || w.sideOpen ? { ...w, full: false, sideOpen: false } : w
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ wins, order, focused, seq }))
  } catch {
    /* ignore quota */
  }
}, 600)

export function startWM() {
  if (settings.get().restoreSession && !ephemeral) {
    try {
      const raw = localStorage.getItem(SESSION_KEY)
      if (raw) {
        const saved = JSON.parse(raw) as Pick<WMState, 'wins' | 'order' | 'focused' | 'seq'>
        const order = saved.order.filter(id => saved.wins[id] && getApp(saved.wins[id].appId))
        const wins: Record<string, WinState> = {}
        for (const id of order) wins[id] = { ...saved.wins[id], full: false, sideOpen: false }
        const z: Record<string, number> = {}
        order.forEach((id, i) => (z[id] = i + 1))
        wm.set({ wins, order, focused: saved.focused && wins[saved.focused] ? saved.focused : null, menus: {}, seq: saved.seq ?? order.length, peeked: null, z, zTop: order.length })
      }
    } catch {
      /* corrupted session: start clean */
    }
  }
  wm.subscribe(saveSession)
  wm.subscribe(syncFullScreenRoot)
  const onBrowserFull = () => {
    const doc = document as Document & { webkitFullscreenElement?: Element }
    if (doc.fullscreenElement ?? doc.webkitFullscreenElement) return
    if (!browserFull) return
    browserFull = false
    // Esc (or the browser's own control) left full screen: so does the window.
    const s = wm.get()
    for (const [k, w] of Object.entries(s.wins)) if (w.full) patch(k, { full: false, sideOpen: false })
  }
  document.addEventListener('fullscreenchange', onBrowserFull)
  document.addEventListener('webkitfullscreenchange', onBrowserFull)
  insets.subscribe(clampAll)
  clampAll() // a session saved on a bigger screen
  let last = env.get()
  env.subscribe(() => {
    const e = env.get()
    if (e.vw !== last.vw || e.vh !== last.vh) clampAll()
    last = e
  })
}

/* ---------------------------------------------------------------- hooks */

export const useWin = (id: string) => useStore(wm, s => s.wins[id])
export const useOrder = () => useStore(wm, s => s.order, shallowArray)
export const useFocused = () => useStore(wm, s => s.focused)
export const useIsFocused = (id: string) => useStore(wm, s => s.focused === id)
export const useZ = (id: string) => useStore(wm, s => s.z[id] ?? 0)
export const useMenus = (id: string | null) => useStore(wm, s => (id ? s.menus[id] : undefined))
export const useFocusedWin = () => useStore(wm, s => (s.focused ? s.wins[s.focused] : undefined))

/** Windows in open order (for taskbars/docks), re-rendering only on real changes. */
export function useTaskList(): WinState[] {
  return useStore(
    wm,
    s => s.order.map(id => s.wins[id]).sort((a, b) => a.seq - b.seq),
    shallowArray,
  )
}
