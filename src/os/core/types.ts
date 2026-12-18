import type { ComponentType, MouseEvent as RMouseEvent, PointerEvent as RPointerEvent, ReactNode } from 'react'

export type ThemeId = 'retro' | 'exp' | 'os7' | 'newos' | 'glass' | 'tron'
export type Form = 'desktop' | 'tablet' | 'phone'
export type Input = 'mouse' | 'touch'
export type Scheme = 'light' | 'dark'

/**
 * The shared icon vocabulary: every theme draws all of these (through its
 * icon kit, themes/<id>/icon-kit.tsx), so engine apps and every site's apps
 * can name them in any theme.
 */
export type BaseIconName =
  | 'computer' | 'folder' | 'folder-open' | 'document' | 'text' | 'image'
  | 'trash-empty' | 'trash-full' | 'settings' | 'notes' | 'calculator'
  | 'terminal' | 'paint' | 'web' | 'clock' | 'about' | 'files' | 'viewer'
  | 'search' | 'power' | 'help' | 'user' | 'drive' | 'app' | 'gallery'
  | 'blog' | 'resources' | 'courses' | 'link' | 'checklist' | 'projects'

/**
 * A site's own icon names (an app only one site has, like hardware's Parts
 * Cabinet). The site declares them with declaration merging in
 * src/site/icons.ts:
 *   declare module '@os/core/types' { interface SiteIcons { parts: true } }
 * and draws them per theme in src/site/themes/<theme>/ (a theme without the
 * drawing shows its generic 'app' icon).
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface SiteIcons {}

export type IconName = BaseIconName | Extract<keyof SiteIcons, string>

export const ICON_NAMES: readonly BaseIconName[] = [
  'computer', 'folder', 'folder-open', 'document', 'text', 'image',
  'trash-empty', 'trash-full', 'settings', 'notes', 'calculator',
  'terminal', 'paint', 'web', 'clock', 'about', 'files', 'viewer',
  'search', 'power', 'help', 'user', 'drive', 'app', 'gallery',
  'blog', 'resources', 'courses', 'link', 'checklist', 'projects',
]

export type IconComponent = ComponentType<{ size?: number; className?: string }>

/* ---------------------------------------------------------------- menus */

export type MenuItem =
  | {
      type?: 'item'
      label: string
      /** Display string, e.g. "⌘S" or "Ctrl+S". Use `shortcut()` helper to localise. */
      shortcut?: string
      disabled?: boolean
      checked?: boolean
      /** The default action (drawn bold, e.g. Close in a window's system menu). */
      default?: boolean
      icon?: IconName
      onSelect?: () => void
      submenu?: MenuItem[]
    }
  | { type: 'separator' }
  | { type: 'label'; label: string }

export interface MenuSpec {
  label: string
  items: MenuItem[]
}

/* ----------------------------------------------------------------- apps */

export interface AppProps {
  winId: string
  args?: Record<string, unknown>
}

export interface AppManifest {
  id: string
  /** Generic name; themes can override with `names`. */
  name: string
  names?: Partial<Record<ThemeId, string>>
  icon: IconName
  load: () => Promise<{ default: ComponentType<AppProps> }>
  /** Default window size in CSS px (content box of the window). */
  size?: { w: number; h: number }
  minSize?: { w: number; h: number }
  resizable?: boolean
  /**
   * The app draws an object of its own (a sheet of paper), so on the desktop its
   * window has no background, border or shadow, and the controls show on hover.
   */
  bare?: boolean
  /** One window only: opening again focuses it. */
  singleton?: boolean
  /** Shown in launchers (start menu, launchpad, home screen). */
  launcher?: boolean
  /** Pinned to taskbar / dock / phone dock, in this order. */
  pinned?: number
  /** Desktop shortcut on desktop forms. */
  desktop?: boolean
  /** Short description for launchers and Spotlight. */
  description?: string
  keywords?: string[]
}

/* -------------------------------------------------------------- windows */

export type WinMode = 'normal' | 'maximized' | 'minimized'
export type Snap = 'left' | 'right' | null

export interface Rect { x: number; y: number; w: number; h: number }

export interface WinState extends Rect {
  id: string
  appId: string
  title: string
  icon: IconName
  mode: WinMode
  /** Mode to return to when un-minimized. */
  restoreMode: 'normal' | 'maximized'
  snap: Snap
  /** Rect before maximize/snap, to restore. */
  restoreRect: Rect | null
  /** Retro window-shade: only the title bar shows. */
  collapsed: boolean
  minW: number
  minH: number
  resizable: boolean
  args?: Record<string, unknown>
  /** Monotonic open counter, used for cascade and stable keys. */
  seq: number
  /** The visitor hid the app's sidebar (wide windows). */
  side?: boolean
  /** Sidebar shown on demand where it starts hidden: over the content in narrow windows, beside it in full screen. Not saved. */
  sideOpen?: boolean
  /** Full screen: the window covers the whole screen; menu bar and Dock hide. Not saved. */
  full?: boolean
}

/* --------------------------------------------------------------- themes */

export interface WorkInsets { top: number; right: number; bottom: number; left: number }

export interface WindowFrameProps {
  win: WinState
  active: boolean
  touch: boolean
  /** Spread onto the element that drags the window (usually the title bar). */
  dragHandle: {
    onPointerDown: (e: RPointerEvent) => void
    onDoubleClick: (e: RMouseEvent) => void
  }
  actions: {
    close(): void
    minimize(): void
    toggleMaximize(): void
    toggleCollapse(): void
  }
  /** Menus for themes with per-window menu bars (exp, os7). */
  menus: MenuSpec[] | undefined
  children: ReactNode
}

export interface Wallpaper {
  id: string
  name: string
  /** CSS background shorthand applied to .os-wallpaper (cheapest). */
  css?: string
  /** Optional colour shown in lite mode and while anything heavier loads. */
  lite?: string
  /** Optional live renderer (WebGPU). Never used in lite mode. */
  live?: 'aurora'
  /**
   * Optional 2D painter the theme ships (canvas). Called with the wallpaper's
   * canvas; `animate` is false in lite mode, with reduced motion and while a
   * window covers the desktop (paint one still frame then). Returns a stop
   * function. Runs instead of `css` (which still shows while it starts).
   */
  paint?: (canvas: HTMLCanvasElement, o: { scheme: Scheme; animate: boolean }) => () => void
  scheme?: Scheme
}

/** One window animation's timing: duration, CSS easing (linear() springs welcome) and start/end scale. */
export interface WindowMotion {
  ms: number
  easing: string
  scale?: number
  /** Replace the theme family's keyframes (opacity/scale) with these (Web Animations keyframes). */
  keyframes?: Keyframe[]
}

export interface ThemeFeatures {
  /** Focused window's menus render in a global menu bar (retro, newos). */
  globalMenuBar: boolean
  /** Edge snapping while dragging (os7, newos). */
  snap: boolean
  /** Drag an outline instead of the window (retro default; every theme in lite). */
  outlineDrag: boolean
  /** Which side the window controls are on, for layout helpers. */
  controlsSide: 'left' | 'right'
  /** Desktop icon column side. */
  iconsSide: 'left' | 'right'
  /** Opening animation family. */
  openAnimation: 'zoomrect' | 'scale' | 'fade' | 'none'
  /** Supports data-scheme dark. */
  dark: boolean
  /** Window-shade (collapse to title bar) on double-click / collapse box. */
  windowShade: boolean
  /** Classic Mac desktop: the disk (Files) heads the icons' column and the Trash sits in its bottom corner, unless the visitor moved them. */
  diskAndTrash?: boolean
  /**
   * Optional timing overrides for the window animations (shell/anim.ts). Read at
   * animation time, so a theme can back them with getters that follow its own
   * preferences. `ms: 0` skips that animation.
   */
  motion?: Partial<Record<'open' | 'close' | 'minimize' | 'restore', WindowMotion>>
}

export interface ThemeModule {
  id: ThemeId
  name: string
  /** Theme stylesheet text (imported with ?inline). Injected on load, removed on switch. */
  css: string
  features: ThemeFeatures
  /** Space the shell chrome takes, per form. Windows maximize inside the rest. */
  insets(form: Form): WorkInsets
  /** Theme-specific labels for system items. */
  labels: { trash: string; computer: string; documents: string; settings: string; launcher: string }
  /** Every name in the shared vocabulary (a site's own names are added by the theme loader). */
  icons: Record<BaseIconName, IconComponent> & Partial<Record<IconName, IconComponent>>
  /** Pixel size of desktop icons (retro 32, exp/os7 48, newos 56). */
  desktopIconSize: number
  wallpapers: Wallpaper[]
  /** Desktop chrome: menu bar / taskbar / dock / launcher. Rendered above windows. */
  Shell: ComponentType
  WindowFrame: ComponentType<WindowFrameProps>
  /** Optional phone-form decorations; generic fallbacks are used when absent. */
  phone?: {
    StatusBar?: ComponentType
    AppBar?: ComponentType<{ win: WinState; onBack(): void; onMenu(): void }>
    /** Home screen columns (default 4). */
    columns?: number
  }
  /** Optional font loading: called once when the theme activates. */
  fonts?: () => Promise<unknown>
  /**
   * Optional theme-specific settings (e.g. accent, glass level), shown by the
   * Settings app as an extra section while this theme is active. May be lazy
   * (React.lazy): Settings renders it inside Suspense. Build it from @os/ui
   * primitives so it reads like the rest of Settings.
   */
  SettingsPanel?: ComponentType
  /** Sidebar label for SettingsPanel (default: the theme's name). */
  settingsLabel?: string
}

/** A theme's colours before its code loads (themes/<id>/boot.ts). */
export interface ThemeBoot {
  /** The page behind the boot screen, per scheme. */
  background: { light: string; dark?: string }
  /** Browser/OS chrome colour (<meta name="theme-color">). */
  themeColor: { light: string; dark?: string }
}

export interface ThemeManifest {
  id: ThemeId
  name: string
  /** Tiny preview for the theme picker (no theme code needed). */
  preview: { background: string; accent: string; chrome: string }
  /** Browser/OS chrome colour (<meta name="theme-color">): what sits under the title bar. */
  themeColor: { light: string; dark?: string }
  load: () => Promise<{ default: ThemeModule }>
}
