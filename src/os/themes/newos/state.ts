import { emit } from '@os/core/bus'
import type { Toast } from '@os/core/notify'
import { ephemeral } from '@os/core/settings'
import { createStore } from '@os/core/store'

/** Which transient shell panel is open, and whether it was opened by pointer (animated) or keyboard (instant). */
export type Panel = 'controls' | 'notifs' | 'apps'
export const ui = createStore<{ panel: Panel | null; anim: boolean }>({ panel: null, anim: false })

export function togglePanel(p: Panel, anim = true) {
  const open = ui.get().panel === p
  if (!open) emit('launcher:close')
  ui.set({ panel: open ? null : p, anim })
}
/** Close the open panel (only `p`, when given: a panel finishing its exit must not close its successor). */
export function closePanel(p?: Panel) {
  const cur = ui.get().panel
  if (cur && (!p || cur === p)) ui.set({ panel: null, anim: false })
}

/** Notification history for the Notifications panel (recorded while the shell is mounted). */
export interface Entry { id: number; title: string; body?: string; icon?: Toast['icon']; at: number }
export const history = createStore<Entry[]>([])

/**
 * Accent colour (macOS "Accent color" = shadcn colour themes, newos.md 2.4).
 * Theme-local: stored under its own key and written to <html data-accent>
 * when the theme module loads, i.e. before its stylesheet is applied, so the
 * first themed frame already has it. URL-override sessions never persist it.
 */
export const ACCENTS = { graphite: '#52525c', blue: '#155dfc', violet: '#7f22fe', rose: '#ec003f', orange: '#ca3500', green: '#008236' } as const
export type Accent = keyof typeof ACCENTS
const KEY = 'os.newos.accent'
const read = (): Accent => {
  try {
    const v = localStorage.getItem(KEY)
    return v && v in ACCENTS ? (v as Accent) : 'graphite'
  } catch {
    return 'graphite'
  }
}
export const accent = createStore<Accent>(read())
const apply = () => void (document.documentElement.dataset.accent = accent.get())
apply()
accent.subscribe(() => {
  apply()
  if (!ephemeral)
    try {
      localStorage.setItem(KEY, accent.get())
    } catch {
      /* private mode */
    }
})
