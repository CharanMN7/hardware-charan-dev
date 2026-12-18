import { getApp, launcherApps, pinnedApps } from '@os/core/apps'
import { DOCS, fsStore, PICS, ROOT, type FsNode } from '@os/core/fs'
import { fullscreenSupported, toggleFullscreen } from '@os/core/pwa'
import { updateSettings } from '@os/core/settings'
import type { AppManifest, IconName, MenuItem, ThemeModule } from '@os/core/types'
import { closeAll, focusOrOpen } from '@os/core/wm'

/** Pinned at the top of the Start menu's left pane (§3.25). */
export const TOP = ['web', 'notes']
const RIGHT_COLUMN = new Set(['settings', 'trash', 'about'])

export const topApps = () => TOP.map(getApp).filter((a): a is AppManifest => !!a)

export function frequentApps(): AppManifest[] {
  const seen = new Set([...TOP, ...RIGHT_COLUMN])
  return [...pinnedApps(), ...launcherApps()].filter(a => !seen.has(a.id) && (seen.add(a.id), true)).slice(0, 7)
}

export type Place = { label: string; icon: IconName; go(): void }

/** The Start menu's right column (on glass): real places and real settings only; null = separator. */
export function places(t: ThemeModule, trashFull: boolean): (Place | null)[] {
  return [
    { label: t.labels.documents, icon: 'folder-open', go: () => focusOrOpen('files', { folder: DOCS }) },
    { label: 'Pictures', icon: 'image', go: () => focusOrOpen('files', { folder: PICS }) },
    null,
    { label: t.labels.computer, icon: 'computer', go: () => focusOrOpen('files', { folder: ROOT }) },
    { label: t.labels.trash, icon: trashFull ? 'trash-full' : 'trash-empty', go: () => focusOrOpen('trash') },
    null,
    { label: t.labels.settings, icon: 'settings', go: () => focusOrOpen('settings') },
    { label: 'Personalize', icon: 'paint', go: () => focusOrOpen('settings', { tab: 'appearance' }) },
    { label: 'Help and About', icon: 'help', go: () => focusOrOpen('about') },
  ]
}

export const isTrashFull = (s: ReturnType<typeof fsStore.get>) => Object.values(s.nodes).some(n => n.trashed)

/** "Search programs and files": file names too (they open with their default app). */
export function searchFiles(q: string): FsNode[] {
  const s = q.trim().toLowerCase()
  if (!s) return []
  return Object.values(fsStore.get().nodes)
    .filter(n => !n.trashed && n.parent !== null && n.name.toLowerCase().includes(s))
    .sort((a, b) => Number(!a.name.toLowerCase().startsWith(s)) - Number(!b.name.toLowerCase().startsWith(s)) || a.name.localeCompare(b.name))
    .slice(0, 5)
}

/** The Shut down split button's menu, mapped to real actions. */
export function powerItems(lite: boolean, fullscreen: boolean, done: () => void): MenuItem[] {
  return [
    { label: 'Close all windows', onSelect: () => (done(), void closeAll()) },
    { type: 'separator' },
    { label: 'Lite mode (Basic)', checked: lite, onSelect: () => (done(), updateSettings({ perf: lite ? 'full' : 'lite' })) },
    ...(fullscreenSupported() ? [{ label: 'Full screen', checked: fullscreen, onSelect: () => (done(), void toggleFullscreen()) }] : []),
  ]
}
