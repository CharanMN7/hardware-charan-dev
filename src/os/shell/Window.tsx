import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent } from 'react'
import { getApp } from '@os/core/apps'
import { useEnv } from '@os/core/env'
import { useTheme } from '@os/core/themes'
import type { WinState } from '@os/core/types'
import { canClose, closeWin, focus, minimize, setSideOpen, toggleCollapse, toggleMaximize, useIsFocused, useMenus, useWin, useZ, wm } from '@os/core/wm'
import { animateClose, animateMinimize, animateOpen, animateRestore, minimizeTarget } from './anim'
import { makeDoubleTap, NO_DRAG, startMove, startResize, type Edge } from './drag'
import { HostSlot } from './AppHosts'

const EDGES: Edge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']

/** Below this window width an app's sidebar stops taking room and slides over the content instead. */
const NARROW = 720
const SIDEBAR = ':is(.os-app-host > * > :is(.os-sidebar, [data-os-side]):first-child, .os-app-host > * > :first-child > :is(.os-sidebar, [data-os-side]):first-child)'

/** Where the open animation starts (the icon that was clicked), set by launchers. */
let launchOrigin: DOMRect | null = null
export function setLaunchOrigin(r: DOMRect | null) {
  launchOrigin = r
}

function WindowImpl({ id }: { id: string }) {
  const win = useWin(id) as WinState | undefined
  const active = useIsFocused(id)
  const z = useZ(id)
  const menus = useMenus(id)
  const theme = useTheme()
  const perf = useEnv('perf')
  const input = useEnv('input')
  const ref = useRef<HTMLElement>(null)
  const prevMode = useRef(win?.mode)
  const lastFocus = useRef<HTMLElement | null>(null)
  const [narrow, setNarrow] = useState(false)

  // Narrow windows overlay their sidebar instead of giving it a column.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    // The window's own width, borders included: a 720-wide window keeps its sidebar in every theme.
    const ro = new ResizeObserver(([e]) => setNarrow((e.borderBoxSize?.[0]?.inlineSize ?? el.offsetWidth) < NARROW))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // An on-demand sidebar closes when the window changes shape or mode.
  useEffect(() => {
    setSideOpen(id, false)
  }, [id, narrow, win?.full])

  // An overlaid sidebar closes on a click outside it, or once something in it is chosen.
  const overlay = narrow && !!win?.sideOpen
  useEffect(() => {
    const el = ref.current
    if (!overlay || !el) return
    const down = (e: PointerEvent) => {
      const t = e.target as Element
      if (!t.closest(SIDEBAR) && !t.closest('[data-sidebar-toggle]')) setSideOpen(id, false)
    }
    const click = (e: MouseEvent) => {
      const t = e.target as Element
      if (t.closest(`${SIDEBAR} :is(button, a, [role=option])`)) setSideOpen(id, false)
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setSideOpen(id, false)
    el.addEventListener('pointerdown', down, true)
    el.addEventListener('click', click)
    el.addEventListener('keydown', key)
    return () => {
      el.removeEventListener('pointerdown', down, true)
      el.removeEventListener('click', click)
      el.removeEventListener('keydown', key)
    }
  }, [overlay, id])

  // Native listeners: app content is a portal, so its React events don't bubble here.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const down = () => focus(id)
    const focusin = (e: FocusEvent) => {
      if (e.target !== el) lastFocus.current = e.target as HTMLElement
    }
    el.addEventListener('pointerdown', down, true)
    el.addEventListener('focusin', focusin)
    return () => {
      el.removeEventListener('pointerdown', down, true)
      el.removeEventListener('focusin', focusin)
    }
  }, [id])

  // Keyboard follows the active window: when this window becomes active from
  // elsewhere (taskbar, dock, Alt+\`, another window closing), move DOM focus
  // into it — back to the control that had focus last time.
  useEffect(() => {
    const el = ref.current
    if (!active || !el || el.contains(document.activeElement)) return
    const target = lastFocus.current?.isConnected && el.contains(lastFocus.current) ? lastFocus.current : el
    target.focus({ preventScroll: true })
  }, [active])

  const outline = theme.features.outlineDrag || perf === 'lite'
  // A bare window is an object (a sheet of paper): it doesn't snap into halves of the screen.
  const bare = !!win && !!getApp(win.appId)?.bare
  const snap = theme.features.snap && !bare

  // It has no frame to grab either, so a mouse drags it by any part. Fingers scroll it, and drag by the strip on top.
  useEffect(() => {
    const el = ref.current
    if (!bare || !el) return
    const down = (e: PointerEvent) => {
      const w = wm.get().wins[id]
      if (e.pointerType === 'touch' || w?.mode !== 'normal' || w.full || (e.target as Element).closest('.os-titlebar')) return
      startMove(e as unknown as RPointerEvent, id, el, { outline, snap: false })
    }
    el.addEventListener('pointerdown', down)
    return () => el.removeEventListener('pointerdown', down)
  }, [bare, id, outline])

  // Open animation once, on mount.
  useLayoutEffect(() => {
    if (ref.current && win && win.mode !== 'minimized') animateOpen(ref.current, theme.features.openAnimation, launchOrigin, theme.features.motion?.open)
    launchOrigin = null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Restore animation when coming back from minimized.
  useLayoutEffect(() => {
    if (!win) return
    if (prevMode.current === 'minimized' && win.mode !== 'minimized' && ref.current)
      animateRestore(ref.current, minimizeTarget(id, win.appId), theme.features.motion?.restore)
    prevMode.current = win.mode
  }, [win?.mode, id, win])

  const actions = useMemo(
    () => ({
      close: async () => {
        if (!(await canClose(id))) return
        const el = ref.current
        if (!el) return closeWin(id)
        await animateClose(el, theme.features.openAnimation, theme.features.motion?.close)
        closeWin(id)
      },
      minimize: () => {
        const el = ref.current
        const w = el && win ? minimizeTarget(id, win.appId) : null
        if (!el || !w) return minimize(id)
        void animateMinimize(el, w, theme.features.motion?.minimize).then(() => minimize(id))
      },
      toggleMaximize: () => toggleMaximize(id),
      toggleCollapse: () => toggleCollapse(id),
    }),
    [id, theme.features, win],
  )

  const doubleTap = useMemo(
    () => makeDoubleTap(() => (theme.features.windowShade ? toggleCollapse(id) : toggleMaximize(id))),
    [id, theme.features.windowShade],
  )

  const lastPointer = useRef('mouse')
  const onTitlePointerDown = useCallback(
    (e: RPointerEvent) => {
      lastPointer.current = e.pointerType
      if ((e.target as HTMLElement).closest(NO_DRAG)) return
      // The pointerdown that completes a double-tap toggles; it must not also start a drag.
      if (doubleTap(e)) return
      if (ref.current) startMove(e, id, ref.current, { outline, snap })
    },
    [doubleTap, id, outline, snap],
  )
  const onTitleDoubleClick = useCallback(
    (e: RMouseEvent) => {
      // Touch double-taps are handled by makeDoubleTap; browsers also fire dblclick for them.
      if (lastPointer.current !== 'mouse' || (e.target as HTMLElement).closest('button')) return
      if (theme.features.windowShade) toggleCollapse(id)
      else toggleMaximize(id)
    },
    [id, theme.features.windowShade],
  )
  const dragHandle = useMemo(
    () => ({ onPointerDown: onTitlePointerDown, onDoubleClick: onTitleDoubleClick }),
    [onTitlePointerDown, onTitleDoubleClick],
  )

  if (!win) return null
  const normal = win.mode === 'normal' && !win.full
  // shown: a column; hidden: none; overlay: over the content (narrow windows).
  const side = narrow ? (win.sideOpen ? 'overlay' : 'hidden') : win.full ? (win.sideOpen ? 'shown' : 'hidden') : win.side ? 'hidden' : 'shown'
  const style: CSSProperties = normal
    ? { transform: `translate(${win.x}px,${win.y}px)`, width: win.w, height: win.collapsed ? undefined : win.h, zIndex: 10 + z }
    : { zIndex: 10 + z }

  const Frame = theme.WindowFrame
  return (
    <section
      ref={ref}
      className="os-window"
      role="dialog"
      aria-labelledby={`${id}-title`}
      data-win={id}
      data-app={win.appId}
      data-active={active}
      data-state={win.mode}
      data-collapsed={win.collapsed || undefined}
      data-snap={win.snap ?? undefined}
      data-full={win.full || undefined}
      data-bare={(normal && bare) || undefined}
      data-narrow={narrow || undefined}
      data-side={side}
      style={style}
      tabIndex={-1}
    >
      <Frame win={win} active={active} touch={input === 'touch'} dragHandle={dragHandle} actions={actions} menus={menus}>
        <HostSlot id={id} />
      </Frame>
      {normal && win.resizable && !win.collapsed &&
        EDGES.map(edge => (
          <div
            key={edge}
            className="os-resize"
            data-edge={edge}
            onPointerDown={e => ref.current && startResize(e, id, edge, ref.current, { outline })}
          />
        ))}
    </section>
  )
}

export const Window = memo(WindowImpl)
