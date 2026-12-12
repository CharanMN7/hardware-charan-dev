import { lazy, Suspense, useEffect, useState } from 'react'
import { useOpenMenu } from '@os/core/popups'

/**
 * Entry-light popup host: the menu renderer (shell/Menu.tsx) is a lazy chunk,
 * preloaded when the browser is idle after boot, and mounted from the first
 * time a menu opens. Keeps ~3 KB gzip out of the initial load.
 */
const load = () => import('./Menu')
const Impl = lazy(() => load().then(m => ({ default: m.PopupLayer })))

const idle = (cb: () => void) => (window.requestIdleCallback ? window.requestIdleCallback(cb, { timeout: 3000 }) : setTimeout(cb, 1500))

export function PopupLayer() {
  const menu = useOpenMenu()
  const [used, setUsed] = useState(false)
  useEffect(() => {
    idle(() => void load())
  }, [])
  useEffect(() => {
    if (menu) setUsed(true)
  }, [menu])
  if (!menu && !used) return null
  return (
    <Suspense fallback={null}>
      <Impl />
    </Suspense>
  )
}
