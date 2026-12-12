import type { AppManifest, ThemeId } from './types'

/**
 * App registry. Every folder in src/apps/<id>/ ships a tiny `manifest.ts`
 * (eagerly bundled: a few hundred bytes each) whose `load()` dynamically
 * imports the app itself, so app code is only downloaded when opened.
 * Adding an app = adding a folder; no shared file to edit.
 */
const modules = import.meta.glob<{ default: AppManifest }>('../apps/*/manifest.ts', { eager: true })

export const apps: AppManifest[] = Object.values(modules)
  .map(m => m.default)
  .sort((a, b) => a.name.localeCompare(b.name))

const byId = new Map(apps.map(a => [a.id, a]))

export function getApp(id: string): AppManifest | undefined {
  return byId.get(id)
}

export function appName(app: AppManifest, theme: ThemeId): string {
  return app.names?.[theme] ?? app.name
}

export const pinnedApps = () =>
  apps.filter(a => a.pinned !== undefined).sort((a, b) => (a.pinned ?? 0) - (b.pinned ?? 0))

export const launcherApps = () => apps.filter(a => a.launcher !== false)
