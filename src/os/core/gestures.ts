import type { MouseEvent as RMouseEvent, PointerEvent as RPointerEvent } from 'react'
import { env } from './env'
import { openMenu } from './popups'
import type { MenuItem } from './types'

/**
 * Context menus that work with a mouse (right click) and on touch (long
 * press, since iOS Safari does not fire `contextmenu` for most elements).
 * On phones the menu opens as a bottom sheet.
 */
export function contextMenuHandlers(getItems: (p: { x: number; y: number; target: HTMLElement }) => MenuItem[] | null, opts: { title?: string; source?: string } = {}) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let sx = 0
  let sy = 0
  let fired = false
  let touching = false

  const show = (x: number, y: number, target: HTMLElement) => {
    const items = getItems({ x, y, target })
    if (!items?.length) return
    openMenu({ items, x, y, sheet: env.get().form === 'phone', title: opts.title, source: opts.source })
  }

  return {
    onContextMenu(e: RMouseEvent) {
      e.preventDefault()
      e.stopPropagation()
      if (fired) return
      // Android fires its own contextmenu (~400 ms) before our timer: open once.
      if (touching) {
        clearTimeout(timer)
        fired = true
      }
      show(e.clientX, e.clientY, e.target as HTMLElement)
    },
    onPointerDown(e: RPointerEvent) {
      fired = false
      if (e.pointerType === 'mouse') return
      touching = true
      sx = e.clientX
      sy = e.clientY
      const target = e.target as HTMLElement
      clearTimeout(timer)
      timer = setTimeout(() => {
        fired = true
        if ('vibrate' in navigator) navigator.vibrate?.(8)
        show(sx, sy, target)
      }, 480)
    },
    onPointerMove(e: RPointerEvent) {
      if (timer && Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 10) clearTimeout(timer)
    },
    onPointerUp() {
      touching = false
      clearTimeout(timer)
    },
    onPointerCancel() {
      touching = false
      clearTimeout(timer)
    },
    /** True if the last press became a long-press: swallow the click. */
    consumedClick() {
      const f = fired
      fired = false
      return f
    },
  }
}
