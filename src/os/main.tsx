import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { startEnv } from '@os/core/env'
import { handleLaunch, handlePageLaunch } from '@os/core/launch'
import { startThemes } from '@os/core/themes'
import { startWM } from '@os/core/wm'
import { App } from '@os/shell/App'
import './styles/base.css'

/**
 * Boots the desktop into #root. Loaded by src/layouts/Desktop.astro on every
 * page; the page says which app to open (data-open / data-args on #root), so
 * /blog/<slug> opens that post in the Blog app.
 */
async function boot() {
  startEnv()
  startWM()
  // Keep the static boot screen until the active theme (CSS + components) is ready,
  // so the first React frame is already the finished desktop.
  await startThemes()

  // Dev-only handle for QA scripts (stripped from production builds).
  if (import.meta.env.DEV) {
    const [wmMod, settingsMod, fsMod] = await Promise.all([import('@os/core/wm'), import('@os/core/settings'), import('@os/core/fs')])
    Object.assign(window, { __os: { ...wmMod, ...settingsMod, fs: fsMod } })
  }

  const root = document.getElementById('root')!
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  handleLaunch()
  handlePageLaunch(root)
  document.documentElement.dataset.booted = ''
}

void boot()
