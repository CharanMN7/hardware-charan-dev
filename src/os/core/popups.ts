import { createStore, keep, useStore } from './store'
import type { MenuItem } from './types'

/**
 * One global popup layer for context menus and menu-bar menus. Only one menu
 * tree is open at a time (like every real OS), which keeps this trivially
 * cheap: zero DOM for menus when nothing is open.
 */
export interface OpenMenu {
  items: MenuItem[]
  /** Viewport point (context menu) or anchor rect (menu bar / button). */
  x: number
  y: number
  anchor?: { left: number; top: number; right: number; bottom: number }
  /** Who opened it, so a second click on the same trigger closes it. */
  source?: string
  /** Render as a bottom sheet (phone) instead of a floating menu. */
  sheet?: boolean
  title?: string
  onClose?: () => void
}

export const popups = keep('popups', () => createStore<{ menu: OpenMenu | null }>({ menu: null }))

export function openMenu(m: OpenMenu) {
  const cur = popups.get().menu
  if (cur?.onClose) cur.onClose()
  popups.set({ menu: m })
}

export function closeMenu() {
  const cur = popups.get().menu
  if (!cur) return
  popups.set({ menu: null })
  cur.onClose?.()
}

export const useOpenMenu = () => useStore(popups, s => s.menu)

/** Platform-appropriate shortcut label: ⌘S on Apple-ish themes, Ctrl+S on others. */
export function shortcutLabel(key: string, style: 'mac' | 'win', mods: { shift?: boolean; alt?: boolean } = {}) {
  if (style === 'mac') return `${mods.alt ? '⌥' : ''}${mods.shift ? '⇧' : ''}⌘${key.toUpperCase()}`
  return `Ctrl+${mods.alt ? 'Alt+' : ''}${mods.shift ? 'Shift+' : ''}${key.toUpperCase()}`
}
