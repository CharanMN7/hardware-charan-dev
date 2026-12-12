import { lazy, Suspense } from 'react'
import { useEnv } from '@os/core/env'
import { AppPortals } from './AppHosts'
import { Desktop } from './Desktop'

// The phone shell is its own chunk: desktops never download it.
const Phone = lazy(() => import('./Phone'))

export function App() {
  const form = useEnv('form')
  return (
    <>
      {form === 'phone' ? (
        <Suspense fallback={null}>
          <Phone />
        </Suspense>
      ) : (
        <Desktop />
      )}
      {/* After the shell, so window slots exist before app layout effects run. */}
      <AppPortals />
    </>
  )
}
