import { memo, Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { shallowArray, useStore } from '@os/core/store'
import { useWin, wm } from '@os/core/wm'
import { appComponent } from './appComponent'
import { AppErrorBoundary } from './ErrorBoundary'

/**
 * Apps live in their own React subtree, rendered through a portal into one
 * stable host element per window. Theme window frames (desktop) and app cards
 * (phone) only *attach* that host element where they want it. So switching
 * theme or form factor moves the same DOM and the same React state — nothing
 * remounts: text being typed, terminal history and scroll positions survive.
 *
 * Note for shell code: React events from inside an app bubble through
 * <AppPortals>, not through the window frame. Window-level listeners that must
 * see app events (focus on pointerdown, focus tracking) are native listeners.
 */
const hosts = new Map<string, HTMLDivElement>()

export function hostFor(id: string): HTMLDivElement {
  let el = hosts.get(id)
  if (!el) {
    el = document.createElement('div')
    el.className = 'os-app-host'
    el.dataset.win = id
    hosts.set(id, el)
  }
  return el
}

/** Placeholder inside a window frame / app card where the app's host gets attached. */
export function HostSlot({ id }: { id: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const slot = ref.current
    if (!slot) return
    const host = hostFor(id)
    slot.appendChild(host)
    return () => {
      if (host.parentNode === slot) slot.removeChild(host)
    }
  }, [id])
  return <div ref={ref} className="os-app-slot" />
}

const AppPortal = memo(function AppPortal({ id }: { id: string }) {
  const win = useWin(id)
  const appId = win?.appId
  const args = win?.args
  // Minimized apps stay fully mounted (the frame hides them with display:none).
  // We deliberately do NOT use <Activity mode="hidden">: it runs every effect
  // cleanup on hide, which wiped Paint's canvas and reset Notes. Apps that run
  // loops pause themselves with useWindowVisible() from @os/core/appkit.
  // Same element identity unless the app or its args change: moving, focusing
  // or retitling the window never re-renders the app.
  const element = useMemo(() => {
    if (!appId) return null
    const App = appComponent(appId)
    return (
      <AppErrorBoundary appId={appId}>
        <Suspense fallback={<div className="os-app-loading" aria-busy="true" />}>
          {App ? <App winId={id} args={args} /> : <p className="os-hint">This app is not available.</p>}
        </Suspense>
      </AppErrorBoundary>
    )
  }, [appId, args, id])
  useEffect(
    () => () => {
      // Drop the host only when the window is really gone (not on StrictMode re-runs).
      if (!wm.get().wins[id]) hosts.delete(id)
    },
    [id],
  )
  if (!element) return null
  return createPortal(element, hostFor(id), id)
})

export function AppPortals() {
  const ids = useStore(wm, s => Object.keys(s.wins), shallowArray)
  return (
    <>
      {ids.map(id => (
        <AppPortal key={id} id={id} />
      ))}
    </>
  )
}
