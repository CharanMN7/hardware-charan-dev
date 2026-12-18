import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { startEnv } from '@os/core/env'
import { handleLaunch, handlePageLaunch, listenForUpdates } from '@os/core/launch'
import { hasFeature } from '@os/core/site'
import { startThemes } from '@os/core/themes'
import { startWM } from '@os/core/wm'
import { App } from '@os/shell/App'
import './styles/base.css'

/**
 * Boots the desktop into #root. Loaded by src/os/astro/Desktop.astro on every
 * page; the page says which app to open (data-open / data-args on #root), so
 * /blog/<slug> opens that post in the Blog app.
 */
async function boot() {
  startEnv()
  startWM()
  // Keep the static boot screen until the active theme (CSS + components) is ready,
  // so the first React frame is already the finished desktop.
  await startThemes()

  // Dev-only handle for QA scripts and builders (stripped from production builds).
  if (import.meta.env.DEV) {
    const [wmMod, settingsMod, fsMod, ditherMod] = await Promise.all([import('@os/core/wm'), import('@os/core/settings'), import('@os/core/fs'), import('@os/core/dither')])
    Object.assign(window, { __os: { ...wmMod, ...settingsMod, fs: fsMod, dither: ditherMod.dither } })
  }

  const root = document.getElementById('root')!
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  handleLaunch()
  handlePageLaunch(root)
  // The static page under the desktop (for search engines and no-JS visitors) hides from here on.
  document.documentElement.dataset.booted = ''

  // After first paint: register the offline shell (sites with the pwa feature).
  // Durable storage is requested after an explicit action — first saved file,
  // install, "Make it your desktop".
  if (hasFeature('pwa')) {
    const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 300))
    idle(() => {
      if ('serviceWorker' in navigator && import.meta.env.PROD) {
        void navigator.serviceWorker.register('/sw.js')
        listenForUpdates()
      }
    })
  }
}

void boot()
