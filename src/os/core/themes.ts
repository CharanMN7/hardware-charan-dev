import { createElement } from 'react'
import { flushSync } from 'react-dom'
import { env } from './env'
import { settings } from './settings'
import { site, type SiteThemeExtension } from './site'
import { createStore, keep, log, useStore } from './store'
import type { IconName, ThemeId, ThemeManifest, ThemeModule } from './types'
import { insets, retitleForTheme } from './wm'

/**
 * Theme registry + loader. Manifests are tiny and eager; the theme module
 * (components, icons, CSS text) is a lazy chunk. Only the active theme's CSS
 * is in the document: switching removes the old <style> so the browser can
 * drop its parsed rules, and the old module becomes garbage once unreferenced.
 * Adding a theme = adding src/os/themes/<id>/manifest.ts + index.ts (+ boot.ts).
 *
 * The site picks which themes it offers (SiteConfig.themes, default all) and
 * can extend each one (src/site/themes/<id>/index.ts or .tsx: icons for its own apps,
 * CSS for them in that theme); the extension loads with the theme.
 */
const modules = import.meta.glob<{ default: ThemeManifest }>('../themes/*/manifest.ts', { eager: true })
const extensions = import.meta.glob<{ default: SiteThemeExtension }>('../../site/themes/*/index.{ts,tsx}')

/** Every theme the engine knows, in picker order. */
export const THEME_ORDER: ThemeId[] = ['retro', 'exp', 'os7', 'newos', 'glass', 'tron']
const offered = site.themes ? new Set(site.themes) : null
export const themeManifests: ThemeManifest[] = Object.values(modules)
  .map(m => m.default)
  .filter(m => !offered || offered.has(m.id) || m.id === site.theme)
  .sort((a, b) => THEME_ORDER.indexOf(a.id) - THEME_ORDER.indexOf(b.id))

/** The theme module with the site's additions: its own icons drawn for this theme, and CSS for its apps. */
function extend(mod: ThemeModule, ext: SiteThemeExtension | undefined): ThemeModule {
  if (!ext) return mod
  return { ...mod, css: ext.css ? `${mod.css}\n${ext.css}` : mod.css, icons: ext.icons ? { ...mod.icons, ...ext.icons } : mod.icons }
}

interface ThemeState {
  id: ThemeId
  module: ThemeModule | null
  loading: ThemeId | null
}

export const theme = keep('theme', () => createStore<ThemeState>({ id: settings.get().theme, module: null, loading: null }))

/* ---------------------------------------------------------------- fonts */

const fontsByTheme = keep('fonts', () => new Map<ThemeId, FontFace[]>())
/** The same fonts as sources, so an embedded same-origin document can register them too. */
const fontSources = keep('fontSources', () => new Map<ThemeId, { family: string; src: string; descriptors: FontFaceDescriptors }[]>())

/** Fonts of the active theme as FontFace arguments (for iframes: their document has its own font set). */
export function themeFontSources() {
  return [...fontSources.values()].flat()
}

/**
 * Register a web font for a theme. `src` is a CSS src list, so themes can
 * prefer the user's installed copy: `local("Tahoma"), url(${dejavu}) format("woff2")`.
 * Fonts of inactive themes are removed from document.fonts on switch, so the
 * browser can drop them from memory.
 */
export function addThemeFont(themeId: ThemeId, family: string, src: string, descriptors: FontFaceDescriptors = {}): Promise<FontFace | null> {
  const face = new FontFace(family, src, { display: 'swap', ...descriptors })
  document.fonts.add(face)
  const list = fontsByTheme.get(themeId)
  if (list) list.push(face)
  else fontsByTheme.set(themeId, [face])
  const srcs = fontSources.get(themeId) ?? []
  srcs.push({ family, src, descriptors: { display: 'swap', ...descriptors } })
  fontSources.set(themeId, srcs)
  return face.load().catch(() => null)
}

function dropFontsExcept(id: ThemeId) {
  for (const [tid, list] of fontsByTheme) {
    if (tid === id) continue
    for (const f of list) document.fonts.delete(f)
    fontsByTheme.delete(tid)
    fontSources.delete(tid)
  }
}

let styleEl: HTMLStyleElement | null = null
let seq = 0

/** Safe-area insets in px (env() can't be read from JS directly: measure a probe once per call). */
function safeArea() {
  const p = document.createElement('div')
  p.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)'
  document.body.appendChild(p)
  const cs = getComputedStyle(p)
  const r = { top: parseFloat(cs.paddingTop) || 0, right: parseFloat(cs.paddingRight) || 0, bottom: parseFloat(cs.paddingBottom) || 0, left: parseFloat(cs.paddingLeft) || 0 }
  p.remove()
  return r
}

function applyInsets(m: ThemeModule) {
  const e = env.get()
  const raw = m.insets(e.form)
  // Desktop/tablet shells sit inside the device safe area (iPad status bar, home indicator).
  const sa = e.form === 'phone' ? { top: 0, right: 0, bottom: 0, left: 0 } : safeArea()
  const base = { top: raw.top + sa.top, right: raw.right + sa.right, bottom: raw.bottom + sa.bottom, left: raw.left + sa.left }
  // Installed app with Window Controls Overlay: a global menu bar moves into the
  // title bar area (at least as tall as it); other themes get a caption strip.
  const top = e.wco ? (m.features.globalMenuBar ? Math.max(base.top, e.wco) : base.top + e.wco) : base.top
  const i = { ...base, top }
  insets.set(i)
  document.documentElement.style.setProperty('--os-wco-h', `${e.wco}px`)
  // Mirror as CSS vars: maximized windows and shell layout use them.
  const st = document.documentElement.style
  st.setProperty('--os-work-top', `${i.top}px`)
  st.setProperty('--os-work-right', `${i.right}px`)
  st.setProperty('--os-work-bottom', `${i.bottom}px`)
  st.setProperty('--os-work-left', `${i.left}px`)
}

/** Re-apply the active theme's work-area insets, e.g. after a theme preference changed its Dock size. */
export function refreshInsets() {
  const m = theme.get().module
  if (m) applyInsets(m)
}

export async function activateTheme(id: ThemeId) {
  const manifest = themeManifests.find(t => t.id === id) ?? themeManifests.find(t => t.id === site.theme) ?? themeManifests[0]
  if (!manifest) throw new Error('no themes registered')
  const mySeq = ++seq
  theme.set(s => ({ ...s, loading: manifest.id }))
  const t0 = performance.now()
  const ext = extensions[`../../site/themes/${manifest.id}/index.ts`] ?? extensions[`../../site/themes/${manifest.id}/index.tsx`]
  const [loaded, extra] = await Promise.all([manifest.load(), ext?.()])
  const mod = extend(loaded.default, extra?.default)
  if (mySeq !== seq) return // a newer switch won
  // Fonts first (with a short cap) so the first frame isn't a fallback flash.
  if (mod.fonts && !fontsByTheme.has(mod.id)) await Promise.race([mod.fonts().catch(() => undefined), new Promise(r => setTimeout(r, 250))])
  if (mySeq !== seq) return
  const first = !styleEl
  if (!styleEl) {
    styleEl = document.createElement('style')
    styleEl.id = 'os-theme'
    document.head.appendChild(styleEl)
  }
  const el = styleEl
  const apply = () => {
    el.textContent = mod.css
    document.documentElement.dataset.theme = mod.id
    applyInsets(mod)
    // Synchronous render so the view transition captures the finished new theme.
    if (first) theme.set({ id: mod.id, module: mod, loading: null })
    else flushSync(() => theme.set({ id: mod.id, module: mod, loading: null }))
  }
  // Cross-fade between themes with the View Transitions API (one GPU snapshot,
  // no per-element animation). Skipped on first load, in lite mode and with reduced motion.
  const e = env.get()
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } }
  if (!first && doc.startViewTransition && e.perf === 'full' && e.motion === 'full') await doc.startViewTransition(apply).finished.catch(() => undefined)
  else apply()
  dropFontsExcept(mod.id)
  retitleForTheme(mod.id)
  log('theme', `activated ${mod.id} in ${Math.round(performance.now() - t0)} ms`)
}

/** <meta name="theme-color">: colours the installed window's title bar and mobile browser chrome. */
function applyThemeColor() {
  const id = theme.get().id
  const man = themeManifests.find(t => t.id === id)
  if (!man) return
  const c = env.get().scheme === 'dark' ? (man.themeColor.dark ?? man.themeColor.light) : man.themeColor.light
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (!meta) {
    meta = document.createElement('meta')
    meta.name = 'theme-color'
    document.head.appendChild(meta)
  }
  if (meta.content !== c) meta.content = c
}

export function startThemes() {
  let last = env.get()
  env.subscribe(() => {
    const e = env.get()
    const m = theme.get().module
    if (m && (e.form !== last.form || e.wco !== last.wco || e.vw !== last.vw)) applyInsets(m)
    if (e.scheme !== last.scheme) applyThemeColor()
    last = e
  })
  theme.subscribe(applyThemeColor)
  let lastId = settings.get().theme
  settings.subscribe(() => {
    const id = settings.get().theme
    if (id !== lastId) {
      lastId = id
      void activateTheme(id)
    }
  })
  return activateTheme(settings.get().theme)
}

export function useTheme(): ThemeModule {
  const m = useStore(theme, s => s.module)
  if (!m) throw new Error('useTheme() before a theme loaded')
  return m
}

export const useThemeLoading = () => useStore(theme, s => s.loading)

export function Icon({ name, size = 32, className }: { name: IconName; size?: number; className?: string }) {
  const icons = useStore(theme, s => s.module?.icons)
  const C = icons?.[name] ?? icons?.app
  return C ? createElement(C, { size, className }) : null
}
