import { site } from './site'
import type { AppManifest, ThemeId } from './types'

/**
 * App registry. Every app is a folder with a tiny `manifest.ts` (eagerly
 * bundled: a few hundred bytes each) whose `load()` dynamically imports the
 * app itself, so app code is only downloaded when opened. Adding an app =
 * adding a folder; no shared file to edit.
 *
 * Two places: the engine's apps (src/os/apps/<id>/, every site gets them
 * unless its config excludes them) and the site's own (src/site/apps/<id>/).
 * A site app with an engine app's id replaces it. The site's config can
 * adjust any manifest (Dock order, names, descriptions, window size).
 */
const engine = import.meta.glob<{ default: AppManifest }>('../apps/*/manifest.ts', { eager: true })
const own = import.meta.glob<{ default: AppManifest }>('../../site/apps/*/manifest.ts', { eager: true })

const excluded = new Set(site.apps?.exclude ?? [])
const overrides = site.apps?.overrides ?? {}

const merged = new Map<string, AppManifest>()
for (const m of Object.values(engine)) if (!excluded.has(m.default.id)) merged.set(m.default.id, m.default)
for (const m of Object.values(own)) merged.set(m.default.id, m.default)

export const apps: AppManifest[] = [...merged.values()]
  .map(a => (overrides[a.id] ? { ...a, ...overrides[a.id] } : a))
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
