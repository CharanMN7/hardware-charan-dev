import { ephemeral } from '@os/core/settings'
import { createStore } from '@os/core/store'

/**
 * Tron's preferences: the grid colour (everything lit is drawn in it; light
 * trails race in a rival colour) and whether the trails run. Stored apart
 * from Glass's; Dock size is shared with Glass (its prefs).
 */
export const GRIDS = {
  cyan: { name: 'Cyan', acc: '#5ff2ff', rgb: '95 242 255', ink: '#e8fdff', sub: '#8ecbd2', warn: '#ff9a3c', rival: '255 154 60' },
  orange: { name: 'Orange', acc: '#ffa03a', rgb: '255 160 58', ink: '#fff3e6', sub: '#d9b48c', warn: '#ff4a4a', rival: '95 242 255' },
  red: { name: 'Red', acc: '#ff3448', rgb: '255 52 72', ink: '#ffeaec', sub: '#dea1a8', warn: '#ffffff', rival: '235 240 255' },
  green: { name: 'Green', acc: '#4dff9a', rgb: '77 255 154', ink: '#eafff2', sub: '#94d1ae', warn: '#ff9a3c', rival: '255 52 72' },
} as const
export type Grid = keyof typeof GRIDS

export interface TronPrefs {
  grid: Grid
  trails: boolean
}

const KEY = 'os.tron.prefs'
const DEFAULTS: TronPrefs = { grid: 'cyan', trails: true }

function read(): TronPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<TronPrefs>
    return { grid: v.grid && v.grid in GRIDS ? v.grid : DEFAULTS.grid, trails: typeof v.trails === 'boolean' ? v.trails : DEFAULTS.trails }
  } catch {
    return DEFAULTS
  }
}

export const prefs = createStore<TronPrefs>(read())
export const setPrefs = (p: Partial<TronPrefs>) => prefs.set(s => ({ ...s, ...p }))

const apply = (p: TronPrefs) => {
  document.documentElement.dataset.tronGrid = p.grid
}
apply(prefs.get())
prefs.subscribe(() => {
  const p = prefs.get()
  apply(p)
  if (!ephemeral)
    try {
      localStorage.setItem(KEY, JSON.stringify(p))
    } catch {
      /* private mode */
    }
})
