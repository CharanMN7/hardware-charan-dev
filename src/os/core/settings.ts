import { createStore, debounce, keep, useStore } from './store'
import { site } from './site'
import type { Form, Input, Scheme, ThemeId } from './types'

export type PerfSetting = 'auto' | 'full' | 'lite'

export interface Settings {
  theme: ThemeId
  perf: PerfSetting
  form: 'auto' | Form
  input: 'auto' | Input
  scheme: 'auto' | Scheme
  /** Wallpaper id per theme; `custom` means the user's image in IndexedDB. */
  wallpaper: Partial<Record<ThemeId, string>>
  /** Allow the WebGPU live wallpaper when the theme offers one (never in lite). */
  liveWallpaper: boolean
  /** Reopen windows from the last visit. */
  restoreSession: boolean
  clock24: boolean
  showSeconds: boolean
  sounds: boolean
  /** Desktop icon positions per theme, in grid cells. */
  iconCells: Partial<Record<ThemeId, Record<string, { c: number; r: number }>>>
  /** Pinned website shortcuts shown in Web and on the desktop. */
  bookmarks: { title: string; url: string }[]
  /** Search engine used by the launcher and Web app. `%s` is the query. */
  searchUrl: string
  onboarded: boolean
}

const KEY = 'os.settings'

const DEFAULTS: Settings = {
  theme: site.theme,
  perf: 'auto',
  form: 'auto',
  input: 'auto',
  scheme: 'auto',
  wallpaper: {},
  liveWallpaper: true,
  restoreSession: true,
  clock24: false,
  showSeconds: false,
  sounds: false,
  iconCells: {},
  bookmarks: [
    { title: 'Wikipedia', url: 'https://en.wikipedia.org' },
    { title: 'GitHub', url: 'https://github.com' },
    { title: 'YouTube', url: 'https://www.youtube.com' },
    { title: 'Hacker News', url: 'https://news.ycombinator.com' },
  ],
  searchUrl: 'https://duckduckgo.com/?q=%s',
  onboarded: false,
}

function read(): Settings {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { ...DEFAULTS }
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) }
  } catch {
    return { ...DEFAULTS }
  }
}

/**
 * URL overrides (?theme=exp&form=phone&input=touch&perf=lite&scheme=dark) give
 * an *ephemeral* session: nothing is read from or written to storage beyond
 * the base settings, and other tabs are ignored. Used for QA, demos and links
 * like "open os in the retro theme".
 */
const OVERRIDABLE = ['theme', 'form', 'input', 'perf', 'scheme'] as const
function urlOverrides(): Partial<Settings> {
  const q = new URLSearchParams(location.search)
  const o: Partial<Record<(typeof OVERRIDABLE)[number], string>> = {}
  for (const k of OVERRIDABLE) {
    const v = q.get(k)
    if (v) o[k] = v
  }
  return o as Partial<Settings>
}
const overrides = typeof location === 'undefined' ? {} : urlOverrides()
export const ephemeral = Object.keys(overrides).length > 0

export const settings = keep('settings', () => createStore<Settings>({ ...read(), ...overrides }))

const persist = debounce((s: Settings) => {
  if (ephemeral) return
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* quota or private mode: settings stay in memory */
  }
}, 250)
settings.subscribe(() => persist(settings.get()))

// Keep tabs/windows of the same origin in sync (e.g. homepage open twice).
if (typeof window !== 'undefined') {
  window.addEventListener('storage', e => {
    if (e.key === KEY && e.newValue && !ephemeral) {
      try {
        settings.set({ ...DEFAULTS, ...(JSON.parse(e.newValue) as Partial<Settings>) })
      } catch {
        /* ignore */
      }
    }
  })
}

export function updateSettings(patch: Partial<Settings> | ((s: Settings) => Partial<Settings>)) {
  settings.set(s => ({ ...s, ...(typeof patch === 'function' ? patch(s) : patch) }))
}

export function useSetting<K extends keyof Settings>(key: K): Settings[K] {
  return useStore(settings, s => s[key])
}
