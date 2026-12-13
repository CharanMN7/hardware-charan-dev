/**
 * Hooks apps use to talk to their window: useWindowMenus, useWindowTitle,
 * useCloseGuard (veto closing with unsaved work), useWindowVisible (pause
 * loops while minimized or hidden), saveWindowArgs, closeWindow,
 * useShortcutStyle. Apps never import theme code: they render primitives
 * from '@os/ui' and declare menus/titles here.
 */
import { useEffect, useSyncExternalStore } from 'react'
import { env } from './env'
import { useStore } from './store'
import { useTheme } from './themes'
import type { MenuSpec } from './types'
import { requestClose, setArgs, setCloseGuard, setMenus, setTitle, wm } from './wm'

/** Declare this window's menus. Pass a memoized array (useMemo) to avoid churn. */
export function useWindowMenus(winId: string, menus: MenuSpec[] | undefined) {
  useEffect(() => {
    setMenus(winId, menus)
  }, [winId, menus])
  useEffect(() => () => setMenus(winId, undefined), [winId])
}

export function useWindowTitle(winId: string, title: string) {
  useEffect(() => {
    setTitle(winId, title)
  }, [winId, title])
}

/** Close this window, honouring its close guard. */
export const closeWindow = (winId: string) => requestClose(winId)

/**
 * Ask before the window closes (unsaved changes). The guard returns true to
 * allow closing; it may show an in-app confirmation and resolve later.
 * Keep the callback stable or cheap: it is re-registered when it changes.
 */
export function useCloseGuard(winId: string, guard: (() => boolean | Promise<boolean>) | null) {
  useEffect(() => {
    setCloseGuard(winId, guard)
    return () => setCloseGuard(winId, null)
  }, [winId, guard])
}

/** Persist small per-window state (survives reloads via the session). */
export function saveWindowArgs(winId: string, args: Record<string, unknown>) {
  const cur = wm.get().wins[winId]?.args
  setArgs(winId, { ...cur, ...args })
}

/** "mac" themes (a global menu bar: retro, new os, glass) show ⌘ shortcuts, "win" themes show Ctrl+. */
export function useShortcutStyle(): 'mac' | 'win' {
  const t = useTheme()
  return t.features.globalMenuBar ? 'mac' : 'win'
}

/**
 * True while this window can be seen: not minimized and the tab is visible
 * (on phones minimized = in the background). Apps pause timers, animation
 * loops and polling when it turns false; state is kept either way.
 */
export function useWindowVisible(winId: string): boolean {
  const shown = useStore(wm, s => s.wins[winId]?.mode !== 'minimized')
  const tab = useStore(env, e => e.visible)
  return shown && tab
}

let rootTick = 0
const rootListeners = new Set<() => void>()
let rootObserver: MutationObserver | null = null

/**
 * A number that changes whenever the root's theme attributes do (theme,
 * scheme, accent, inline token overrides). Apps that read CSS tokens in
 * script (WebGL colours, an embedded document's skin) re-read on change.
 */
export function useThemeTick(): number {
  return useSyncExternalStore(
    cb => {
      rootListeners.add(cb)
      if (!rootObserver) {
        rootObserver = new MutationObserver(() => {
          rootTick++
          for (const l of rootListeners) l()
        })
        rootObserver.observe(document.documentElement, { attributes: true })
      }
      return () => {
        rootListeners.delete(cb)
        if (!rootListeners.size) {
          rootObserver?.disconnect()
          rootObserver = null
        }
      }
    },
    () => rootTick,
    () => 0,
  )
}

/** Read a CSS custom property from the root (resolved, trimmed). */
export const rootToken = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()
