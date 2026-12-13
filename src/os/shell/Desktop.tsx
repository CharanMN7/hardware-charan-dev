import { useEffect, useMemo } from 'react'
import { emit } from '@os/core/bus'
import { DESKTOP, mkdir } from '@os/core/fs'
import { useEnv } from '@os/core/env'
import { contextMenuHandlers } from '@os/core/gestures'
import { updateSettings } from '@os/core/settings'
import { shallowArray, useStore } from '@os/core/store'
import { useTheme } from '@os/core/themes'
import { focus, minimize, openApp, requestClose, toggleFullScreen, toggleMaximize, toggleSidebar, useFocusedWin, wm } from '@os/core/wm'
import { DesktopIcons } from './DesktopIcons'
import { PopupLayer } from './Popups'
import { Wallpaper } from './Wallpaper'
import { Toaster } from './Toaster'
import { Window } from './Window'

/** Window ids in *open* order: DOM order never changes on focus (z-index does the stacking). */
const useWinIds = () => useStore(wm, s => Object.keys(s.wins), shallowArray)

export function Desktop() {
  const theme = useTheme()
  const ids = useWinIds()
  const Shell = theme.Shell

  const ctx = useMemo(
    () =>
      contextMenuHandlers(
        () => [
          { label: 'Change Wallpaper…', onSelect: () => openApp('settings', { tab: 'appearance' }) },
          { label: 'Settings…', onSelect: () => openApp('settings') },
          { type: 'separator' },
          { label: 'Clean Up Icons', onSelect: () => updateSettings(s => ({ iconCells: { ...s.iconCells, [theme.id]: {} } })) },
          { label: 'New Folder', onSelect: () => void mkdir(DESKTOP, 'New Folder') },
          { label: 'New Note', onSelect: () => openApp('notes', { new: true }) },
        ],
        { source: 'desktop' },
      ),
    [theme.id],
  )

  useGlobalKeys()

  return (
    <div className="os-desktop">
      <Wallpaper />
      <div
        className="os-desktop-hit"
        onPointerDown={e => {
          ctx.onPointerDown(e)
          focus(null)
        }}
        onPointerMove={ctx.onPointerMove}
        onPointerUp={ctx.onPointerUp}
        onPointerCancel={ctx.onPointerCancel}
        onContextMenu={ctx.onContextMenu}
      />
      <DesktopIcons />
      <div className="os-windows">
        {ids.map(id => (
          <Window key={id} id={id} />
        ))}
      </div>
      <Shell />
      {!theme.features.globalMenuBar && <WcoStrip />}
      <Toaster />
      <PopupLayer />
    </div>
  )
}

/** Installed app with Window Controls Overlay and no menu bar of ours at the top: a caption strip. */
function WcoStrip() {
  const wco = useEnv('wco')
  const win = useFocusedWin()
  if (!wco) return null
  return (
    <div className="os-wco-strip" role="presentation">
      <span className="os-wco-title">{win ? `${win.title} — os` : 'os'}</span>
    </div>
  )
}

/**
 * Global shortcuts that browsers let a page have. (Ctrl/Cmd+W, Ctrl+Tab etc.
 * belong to the browser; in an installed app or fullscreen with Keyboard Lock
 * more become available.)
 */
function useGlobalKeys() {
  useEffect(() => {
    // On Apple platforms Option types characters (∑, µ, è…), so window shortcuts
    // use Ctrl+Option there; elsewhere plain Alt.
    const apple = /Mac|iPhone|iPad/.test(navigator.platform)
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return
      const mod = e.metaKey || e.ctrlKey
      if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        emit('launcher:toggle')
        return
      }
      // ⌃⌘F full screen and ⌃⌘S sidebar, as on the Mac (Ctrl+Alt elsewhere, where ⌘ doesn't exist).
      const sysCombo = apple ? e.ctrlKey && e.metaKey && !e.altKey : e.ctrlKey && e.altKey && !e.metaKey
      if (sysCombo && !e.shiftKey && (e.code === 'KeyF' || e.code === 'KeyS')) {
        const id = wm.get().focused
        if (!id) return
        e.preventDefault()
        if (e.code === 'KeyF') {
          if (wm.get().wins[id]?.resizable) toggleFullScreen(id)
        } else toggleSidebar(id)
        return
      }
      const winCombo = apple ? e.altKey && e.ctrlKey && !e.metaKey : e.altKey && !mod
      if (!winCombo) return
      const t = e.target as Element | null
      if (t?.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return
      // Alt+` cycles windows (Alt+Tab belongs to the operating system).
      if (e.code === 'Backquote') {
        e.preventDefault()
        const s = wm.get()
        const ids = s.order.filter(i => s.wins[i]?.mode !== 'minimized')
        if (ids.length > 1) focus(ids[0])
        return
      }
      const id = wm.get().focused
      if (!id) return
      if (e.key === 'F4' || e.code === 'KeyW') {
        e.preventDefault()
        void requestClose(id)
      } else if (e.code === 'KeyM') {
        e.preventDefault()
        minimize(id)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        toggleMaximize(id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
