import { env } from '@os/core/env'
import type { ThemeFeatures, WindowMotion } from '@os/core/types'

/**
 * Window open/close/minimize animations with the Web Animations API on
 * transform + opacity only (compositor-friendly, interruptible, no library).
 * All of them are skipped in lite mode and with reduced motion.
 */
export const motionOK = () => {
  const e = env.get()
  return e.perf === 'full' && e.motion === 'full'
}

const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'
const EASE_IN_OUT = 'cubic-bezier(0.77, 0, 0.175, 1)'

/** Optional per-theme timing (ThemeFeatures.motion) overrides the defaults below; ms 0 skips. */
export function animateOpen(el: HTMLElement, kind: ThemeFeatures['openAnimation'], from?: DOMRect | null, m?: WindowMotion) {
  if (!motionOK() || kind === 'none' || m?.ms === 0) return
  if (kind === 'zoomrect') {
    const to = el.getBoundingClientRect()
    return zoomRects(from ?? new DOMRect(to.left + to.width / 2 - 16, to.top + to.height / 2 - 16, 32, 32), to)
  }
  if (m?.keyframes) {
    el.animate(m.keyframes, { duration: m.ms, easing: m.easing })
    return
  }
  const base = getComputedStyle(el).transform
  const t = base === 'none' ? '' : base
  el.animate(
    kind === 'scale'
      ? [
          { opacity: 0, transform: `${t} scale(${m?.scale ?? 0.96})` },
          { opacity: 1, transform: `${t} scale(1)` },
        ]
      : [{ opacity: 0 }, { opacity: 1 }],
    { duration: m?.ms ?? (kind === 'scale' ? 220 : 160), easing: m?.easing ?? EASE_OUT },
  )
}

export function animateClose(el: HTMLElement, kind: ThemeFeatures['openAnimation'], m?: WindowMotion): Promise<void> {
  if (!motionOK() || kind === 'none' || m?.ms === 0) return Promise.resolve()
  if (kind === 'zoomrect') {
    // The window goes at once; outlines shrink back into its desktop icon (or its own centre).
    const icon = el.dataset.app ? document.querySelector(`.os-icon[data-app-id="${el.dataset.app}"] .os-icon-img`) : null
    const r = el.getBoundingClientRect()
    zoomRects(r, icon?.getBoundingClientRect() ?? new DOMRect(r.left + r.width / 2 - 16, r.top + r.height / 2 - 16, 32, 32))
    return Promise.resolve()
  }
  if (m?.keyframes) {
    const k = el.animate(m.keyframes, { duration: m.ms, easing: m.easing, fill: 'forwards' })
    return k.finished.then(() => undefined, () => undefined)
  }
  const base = getComputedStyle(el).transform
  const t = base === 'none' ? '' : base
  const a = el.animate(
    [
      { opacity: 1, transform: `${t} scale(1)` },
      { opacity: 0, transform: `${t} scale(${kind === 'scale' ? (m?.scale ?? 0.96) : 1})` },
    ],
    { duration: m?.ms ?? 150, easing: m?.easing ?? 'ease-in', fill: 'forwards' },
  )
  return a.finished.then(() => undefined, () => undefined)
}

/** Shrink a window into its taskbar button / dock icon. */
export function animateMinimize(el: HTMLElement, target: DOMRect | null, m?: WindowMotion): Promise<void> {
  if (!motionOK() || !target || m?.ms === 0) return Promise.resolve()
  const r = el.getBoundingClientRect()
  const sx = Math.max(0.05, target.width / r.width)
  const sy = Math.max(0.05, target.height / r.height)
  const dx = target.left - r.left
  const dy = target.top - r.top
  const base = getComputedStyle(el).transform
  const t = base === 'none' ? '' : base
  el.style.transformOrigin = '0 0'
  const a = el.animate(
    [
      { transform: `${t}`, opacity: 1 },
      { transform: `translate(${dx}px, ${dy}px) ${t} scale(${sx}, ${sy})`, opacity: 0 },
    ],
    { duration: m?.ms ?? 260, easing: m?.easing ?? EASE_IN_OUT, fill: 'forwards' },
  )
  return a.finished.then(
    () => {
      a.cancel()
      el.style.transformOrigin = ''
    },
    () => undefined,
  )
}

export function animateRestore(el: HTMLElement, from: DOMRect | null, m?: WindowMotion) {
  if (!motionOK() || !from || m?.ms === 0) return
  const r = el.getBoundingClientRect()
  const sx = Math.max(0.05, from.width / r.width)
  const sy = Math.max(0.05, from.height / r.height)
  const base = getComputedStyle(el).transform
  const t = base === 'none' ? '' : base
  el.style.transformOrigin = '0 0'
  const a = el.animate(
    [
      { transform: `translate(${from.left - r.left}px, ${from.top - r.top}px) ${t} scale(${sx}, ${sy})`, opacity: 0 },
      { transform: t || 'none', opacity: 1 },
    ],
    { duration: m?.ms ?? 240, easing: m?.easing ?? EASE_OUT },
  )
  a.finished.then(() => (el.style.transformOrigin = ''), () => undefined)
}

/**
 * Classic "zoom rects": outline rectangles stepping from the icon to the
 * window (and back on close). The steps follow a geometric curve (each gap
 * 0.7x the previous one), so they bunch up near the end like the original.
 */
function zoomRects(start: DOMRect, to: DOMRect) {
  const steps = 12
  const ratio = 0.7
  const total = (1 - ratio ** steps) / (1 - ratio)
  let acc = 0
  for (let i = 0; i < steps; i++) {
    acc += ratio ** i
    const k = acc / total
    const el = document.createElement('div')
    el.className = 'os-zoomrect'
    const x = start.left + (to.left - start.left) * k
    const y = start.top + (to.top - start.top) * k
    const w = start.width + (to.width - start.width) * k
    const h = start.height + (to.height - start.height) * k
    el.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:${w}px;height:${h}px;pointer-events:none;z-index:100001;opacity:0`
    document.body.appendChild(el)
    el.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], { duration: 110, delay: i * 16 }).finished.finally(() => el.remove())
  }
}

/** Where a window minimizes to: its taskbar button or dock tile, if the theme renders one. */
export function minimizeTarget(winId: string, appId: string): DOMRect | null {
  // Prefer the window's own taskbar button, then the app's dock tile / taskbar
  // button; a desktop icon with the same app id is only the last resort.
  const el =
    document.querySelector<HTMLElement>(`[data-task-id="${winId}"]`) ??
    document.querySelector<HTMLElement>(`:is(.os-dock-item, .os-taskbar-button)[data-app-id="${appId}"]`) ??
    document.querySelector<HTMLElement>(`[data-app-id="${appId}"]`)
  if (!el) return null
  const r = el.getBoundingClientRect()
  return r.width && r.height ? r : null
}
