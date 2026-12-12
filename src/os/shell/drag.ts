import type { PointerEvent as RPointerEvent } from 'react'
import { env } from '@os/core/env'
import { log } from '@os/core/store'
import type { Rect } from '@os/core/types'
import { commitMove, commitRect, focus, snapTo, unsnapForDrag, wm, workArea } from '@os/core/wm'

/**
 * Window drag and resize. While the pointer moves nothing goes through React:
 * we write a transform (or the outline's transform) once per animation frame
 * and commit the final rect to the store on pointerup. `will-change` is set
 * only for the duration of the drag so the compositor layer is released after.
 */

export const NO_DRAG = 'button, input, select, textarea, a, [data-no-drag]'

type SnapZone = 'left' | 'right' | 'max' | null

/** After a commit, make the DOM match the store even if React saw no prop change. */
function syncEl(el: HTMLElement, id: string) {
  const w = wm.get().wins[id]
  if (!w || w.mode !== 'normal') return
  // 2D at rest: a 3D transform would keep the window on its own GPU layer forever.
  el.style.transform = `translate(${w.x}px,${w.y}px)`
  el.style.width = `${w.w}px`
  el.style.height = `${w.h}px`
}

function overlay(className: string, r: Rect): HTMLDivElement {
  const el = document.createElement('div')
  el.className = className
  el.style.cssText = `position:fixed;left:0;top:0;width:${r.w}px;height:${r.h}px;transform:translate(${r.x}px,${r.y}px);will-change:transform;pointer-events:none;z-index:100000`
  document.body.appendChild(el)
  return el
}

function snapRect(zone: Exclude<SnapZone, null>): Rect {
  const a = workArea()
  if (zone === 'max') return a
  const half = Math.round(a.w / 2)
  return zone === 'left' ? { x: a.x, y: a.y, w: half, h: a.h } : { x: a.x + half, y: a.y, w: a.w - half, h: a.h }
}

export function startMove(e: RPointerEvent, id: string, el: HTMLElement, opts: { outline: boolean; snap: boolean }) {
  if (e.button !== 0 || (e.target as HTMLElement).closest(NO_DRAG)) return
  focus(id)
  const w0 = wm.get().wins[id]
  if (!w0) return
  const handle = e.currentTarget as HTMLElement
  const pointerId = e.pointerId
  const startX = e.clientX
  const startY = e.clientY
  let ox = w0.x
  let oy = w0.y
  let ww = w0.w
  let wh = w0.h
  let started = false
  let lastX = startX
  let lastY = startY
  let raf = 0
  let outline: HTMLDivElement | null = null
  let preview: HTMLDivElement | null = null
  let zone: SnapZone = null
  let x = ox
  let y = oy
  // Fingers jitter: a tap must not start a drag (and un-maximize the window).
  const slop = e.pointerType === 'mouse' ? 4 : 10

  const apply = () => {
    raf = 0
    const a = workArea()
    const { vw, vh } = env.get()
    x = Math.min(Math.max(ox + (lastX - startX), a.x - ww + 96), a.x + a.w - 96)
    y = Math.min(Math.max(oy + (lastY - startY), a.y), vh - 32)
    if (outline) outline.style.transform = `translate(${x}px,${y}px)`
    else el.style.transform = `translate(${x}px,${y}px)` // will-change (set on start) gives it a layer only while dragging
    if (opts.snap) {
      const z: SnapZone = lastY <= a.y + 2 ? 'max' : lastX <= 2 ? 'left' : lastX >= vw - 3 ? 'right' : null
      if (z !== zone) {
        zone = z
        preview?.remove()
        preview = z ? overlay('os-snap-preview', snapRect(z)) : null
      }
    }
  }

  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return
    lastX = ev.clientX
    lastY = ev.clientY
    if (!started) {
      const dx = lastX - startX
      const dy = lastY - startY
      if (dx * dx + dy * dy < slop * slop) return
      started = true
      const r = unsnapForDrag(id, startX)
      if (r) {
        ox = r.x
        oy = r.y
        ww = r.w
        wh = r.h
      }
      if (opts.outline) outline = overlay('os-drag-outline', { x: ox, y: oy, w: ww, h: wh })
      else el.style.willChange = 'transform'
      document.documentElement.dataset.dragging = 'move'
    }
    if (!raf) raf = requestAnimationFrame(apply)
  }

  const end = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return
    handle.removeEventListener('pointermove', move)
    handle.removeEventListener('pointerup', end)
    handle.removeEventListener('pointercancel', end)
    if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId)
    if (!started) return
    if (raf) {
      cancelAnimationFrame(raf)
      apply()
    }
    outline?.remove()
    preview?.remove()
    el.style.willChange = ''
    delete document.documentElement.dataset.dragging
    if (zone && ev.type === 'pointerup') snapTo(id, zone)
    else {
      commitMove(id, x, y)
      syncEl(el, id)
    }
    log('drag', 'move', id, Math.round(x), Math.round(y), zone ?? '')
  }

  capture(handle, pointerId)
  handle.addEventListener('pointermove', move)
  handle.addEventListener('pointerup', end)
  handle.addEventListener('pointercancel', end)
}

/** Pointer capture can throw for synthetic or already-released pointers; dragging still works without it. */
function capture(el: HTMLElement, id: number) {
  try {
    el.setPointerCapture(id)
  } catch {
    /* ignore */
  }
}

export type Edge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

export function startResize(e: RPointerEvent, id: string, edge: Edge, el: HTMLElement, opts: { outline: boolean }) {
  if (e.button !== 0) return
  e.stopPropagation()
  focus(id)
  const w0 = wm.get().wins[id]
  if (!w0 || !w0.resizable || w0.mode !== 'normal') return
  const handle = e.currentTarget as HTMLElement
  const pointerId = e.pointerId
  const sx = e.clientX
  const sy = e.clientY
  const r0: Rect = { x: w0.x, y: w0.y, w: w0.w, h: w0.h }
  let r: Rect = r0
  let px = sx
  let py = sy
  let raf = 0
  let outline: HTMLDivElement | null = null

  const apply = () => {
    raf = 0
    const dx = px - sx
    const dy = py - sy
    const a = workArea()
    let { x, y, w, h } = r0
    if (edge.includes('e')) w = r0.w + dx
    if (edge.includes('s')) h = r0.h + dy
    if (edge.includes('w')) {
      w = r0.w - dx
      x = r0.x + dx
    }
    if (edge.includes('n')) {
      const ny = Math.max(a.y, r0.y + dy)
      h = r0.h - (ny - r0.y)
      y = ny
    }
    if (w < w0.minW) {
      if (edge.includes('w')) x -= w0.minW - w
      w = w0.minW
    }
    if (h < w0.minH) {
      if (edge.includes('n')) y -= w0.minH - h
      h = w0.minH
    }
    r = { x, y, w, h }
    const target = outline ?? el
    target.style.transform = `translate(${x}px,${y}px)`
    target.style.width = `${w}px`
    target.style.height = `${h}px`
  }

  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return
    px = ev.clientX
    py = ev.clientY
    if (!outline && opts.outline) outline = overlay('os-drag-outline', r0)
    if (!raf) raf = requestAnimationFrame(apply)
  }
  const end = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return
    handle.removeEventListener('pointermove', move)
    handle.removeEventListener('pointerup', end)
    handle.removeEventListener('pointercancel', end)
    if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId)
    if (raf) {
      cancelAnimationFrame(raf)
      apply()
    }
    outline?.remove()
    el.style.willChange = ''
    delete document.documentElement.dataset.dragging
    if (r !== r0) {
      commitRect(id, r)
      syncEl(el, id)
    }
  }
  document.documentElement.dataset.dragging = 'resize'
  if (!opts.outline) el.style.willChange = 'transform'
  capture(handle, pointerId)
  handle.addEventListener('pointermove', move)
  handle.addEventListener('pointerup', end)
  handle.addEventListener('pointercancel', end)
}

/** Double-tap detector for touch title bars (dblclick is unreliable on touch). */
/** Returns a handler that reports whether this pointerdown completed a double-tap. */
export function makeDoubleTap(onDouble: () => void, ms = 320) {
  let last = 0
  let lx = 0
  let ly = 0
  return (e: RPointerEvent): boolean => {
    if (e.pointerType === 'mouse') return false
    const t = e.timeStamp
    if (t - last < ms && Math.abs(e.clientX - lx) < 24 && Math.abs(e.clientY - ly) < 24) {
      last = 0
      onDouble()
      return true
    } else {
      last = t
      lx = e.clientX
      ly = e.clientY
      return false
    }
  }
}
