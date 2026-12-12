import { emit } from '@os/core/bus'
import { env } from '@os/core/env'
import { kv } from '@os/core/kv'
import type { Toast } from '@os/core/notify'
import { ephemeral, settings } from '@os/core/settings'
import { createStore } from '@os/core/store'
import { refreshInsets } from '@os/core/themes'
import { wallpapers } from './wallpapers'

/* ------------------------------------------------------------ shell panels */

/** Which transient shell panel is open, and whether it was opened by pointer (animated) or keyboard (instant). */
export type Panel = 'controls' | 'notifs' | 'apps'
export const ui = createStore<{ panel: Panel | null; anim: boolean }>({ panel: null, anim: false })

export function togglePanel(p: Panel, anim = true) {
  const open = ui.get().panel === p
  if (!open) emit('launcher:close')
  ui.set({ panel: open ? null : p, anim })
}
/** Close the open panel (only `p`, when given: a panel finishing its exit must not close its successor). */
export function closePanel(p?: Panel) {
  const cur = ui.get().panel
  if (cur && (!p || cur === p)) ui.set({ panel: null, anim: false })
}

/** Notification history for Notification Center (recorded while the shell is mounted). */
export interface Entry { id: number; title: string; body?: string; icon?: Toast['icon']; at: number }
export const history = createStore<Entry[]>([])

/* ------------------------------------------------------------ preferences */

/**
 * Accent colours (spec 7.4). Multicolor = blue for system UI. Values are the
 * light-scheme swatches; theme.css holds the per-scheme tokens.
 */
export const ACCENTS = {
  multicolor: '#0088ff',
  blue: '#0088ff',
  purple: '#953d96',
  pink: '#f74f9e',
  red: '#e0383e',
  orange: '#f7821b',
  yellow: '#ffc600',
  green: '#62ba46',
  graphite: '#989898',
} as const
export type Accent = keyof typeof ACCENTS
export type Highlight = 'accent' | Exclude<Accent, 'multicolor'>
export type IconStyle = 'default' | 'dark' | 'clear' | 'tinted'
export type SidebarSize = 's' | 'm' | 'l'

/**
 * Glass's own appearance preferences (macOS Settings › Appearance and
 * Desktop & Dock, spec 7.5). Theme-local: stored under its own key and
 * written to <html> data attributes and CSS variables when the theme module
 * loads, i.e. before its stylesheet is applied, so the first themed frame
 * already has them. URL-override (QA) sessions never persist them.
 */
export interface Prefs {
  accent: Accent
  highlight: Highlight
  /** Liquid-glass level: 0 clear, .5 default, 1 tinted (spec 1.2). */
  glass: number
  icons: IconStyle
  sidebar: SidebarSize
  /** Tint window toolbars and status bars with the wallpaper colour. */
  tint: boolean
  /** Draw a tinted bar behind the menu bar (off: fully transparent). */
  menubarBg: boolean
  /** Dock tile size in px. */
  dock: number
  magnify: boolean
  /** Minimize effect: the scale animation or none (no genie). */
  minimize: 'scale' | 'off'
  /** Bounce Dock icons while an app opens. */
  bounce: boolean
}

export const DEFAULT_PREFS: Prefs = {
  accent: 'multicolor',
  highlight: 'accent',
  glass: 0.5,
  icons: 'default',
  sidebar: 'm',
  tint: true,
  menubarBg: false,
  dock: 48,
  magnify: true,
  minimize: 'scale',
  bounce: true,
}
export const DOCK_MIN = 32
export const DOCK_MAX = 80

const KEY = 'os.glass.prefs'
const ICONS: IconStyle[] = ['default', 'dark', 'clear', 'tinted']
const SIZES: SidebarSize[] = ['s', 'm', 'l']

function read(): Prefs {
  const d = DEFAULT_PREFS
  let v: Partial<Prefs> = {}
  try {
    v = JSON.parse(localStorage.getItem(KEY) || '{}') || {}
  } catch {
    /* private mode or junk */
  }
  const num = (x: unknown, lo: number, hi: number, def: number) => (typeof x === 'number' && isFinite(x) ? Math.min(hi, Math.max(lo, x)) : def)
  const bool = (x: unknown, def: boolean) => (typeof x === 'boolean' ? x : def)
  return {
    accent: v.accent && v.accent in ACCENTS ? v.accent : d.accent,
    highlight: v.highlight === 'accent' || (typeof v.highlight === 'string' && v.highlight in ACCENTS && (v.highlight as string) !== 'multicolor') ? v.highlight : d.highlight,
    glass: num(v.glass, 0, 1, d.glass),
    icons: ICONS.includes(v.icons as IconStyle) ? (v.icons as IconStyle) : d.icons,
    sidebar: SIZES.includes(v.sidebar as SidebarSize) ? (v.sidebar as SidebarSize) : d.sidebar,
    tint: bool(v.tint, d.tint),
    menubarBg: bool(v.menubarBg, d.menubarBg),
    dock: Math.round(num(v.dock, DOCK_MIN, DOCK_MAX, d.dock)),
    magnify: bool(v.magnify, d.magnify),
    minimize: v.minimize === 'off' ? 'off' : 'scale',
    bounce: bool(v.bounce, d.bounce),
  }
}

export const prefs = createStore<Prefs>(read())
export const setPrefs = (p: Partial<Prefs>) => prefs.set(s => ({ ...s, ...p }))

function apply(p: Prefs) {
  const d = document.documentElement
  d.dataset.glassAccent = p.accent
  d.dataset.glassHighlight = p.highlight
  d.dataset.glassIcons = p.icons
  d.dataset.glassSidebar = p.sidebar
  d.toggleAttribute('data-glass-tint', p.tint)
  d.toggleAttribute('data-glass-menubar-bg', p.menubarBg)
  d.style.setProperty('--glass', String(Math.round(p.glass * 100) / 100))
  d.style.setProperty('--g-dock', `${p.dock}px`)
}
apply(prefs.get())

let last = prefs.get()
prefs.subscribe(() => {
  const p = prefs.get()
  apply(p)
  if (p.dock !== last.dock) refreshInsets()
  last = p
  if (!ephemeral)
    try {
      localStorage.setItem(KEY, JSON.stringify(p))
    } catch {
      /* quota or private mode: kept in memory */
    }
})

/* ------------------------------------------------- wallpaper-derived colours */

/**
 * Menu-bar text colour and the wallpaper's average colour, per wallpaper and
 * scheme (spec 2.1, 10). Built-in pictures carry them in wallpapers.ts; for a
 * custom photo we sample it once on a tiny canvas: white text when the top
 * strip's mean L* is under 60.
 */
const sampled = new Map<Blob, { menubar: 'light' | 'dark'; avg: string }>()

async function sample(b: Blob) {
  const hit = sampled.get(b)
  if (hit) return hit
  const bmp = await createImageBitmap(b, { resizeWidth: 48, resizeHeight: 30, resizeQuality: 'medium' })
  const c = new OffscreenCanvas(48, 30)
  const g = c.getContext('2d')!
  g.drawImage(bmp, 0, 0)
  bmp.close()
  const px = g.getImageData(0, 0, 48, 30).data
  let r = 0
  let gg = 0
  let bb = 0
  let top = 0
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  for (let i = 0; i < px.length; i += 4) {
    r += px[i]
    gg += px[i + 1]
    bb += px[i + 2]
    if (i < 48 * 4) {
      const y = 0.2126 * lin(px[i]) + 0.7152 * lin(px[i + 1]) + 0.0722 * lin(px[i + 2])
      top += y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y
    }
  }
  const n = px.length / 4
  const hex = (v: number) => Math.round(v / n).toString(16).padStart(2, '0')
  const out = { menubar: top / 48 < 60 ? ('light' as const) : ('dark' as const), avg: `#${hex(r)}${hex(gg)}${hex(bb)}` }
  sampled.set(b, out)
  return out
}

let wallKey = ''
let wallMap: object | null = null
function syncWallpaper() {
  const map = settings.get().wallpaper
  const id = map.glass ?? wallpapers[0].id
  const scheme = env.get().scheme
  const key = `${id} ${scheme}`
  // A new photo keeps the id "custom" but replaces the wallpaper map: sample again.
  if (key === wallKey && (id !== 'custom' || map === wallMap)) return
  wallKey = key
  wallMap = map
  const set = (m: { menubar: 'light' | 'dark'; avg: string }) => {
    if (wallKey !== key) return
    const d = document.documentElement
    d.dataset.glassMenubar = m.menubar
    d.style.setProperty('--g-wall-avg', m.avg)
  }
  const wp = wallpapers.find(w => w.id === id) ?? wallpapers[0]
  set(wp.meta[scheme])
  if (id === 'custom')
    kv.get<Blob>('wallpaper:glass', 'blobs')
      .then(b => b && sample(b))
      .then(m => m && set(m), () => undefined)
}
syncWallpaper()
settings.subscribe(syncWallpaper)
env.subscribe(syncWallpaper)
