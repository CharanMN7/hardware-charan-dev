/**
 * An app's stylesheet, added to the document when the app's code first loads.
 * Apps import their CSS as text (`import css from './x.css?inline'`) and call
 * `appStyle('x', css)` at module level, instead of a plain `import './x.css'`:
 * Astro puts every plainly imported stylesheet it can reach on every page,
 * dynamic imports included, so the desktop would load all apps' CSS up front.
 * This keeps each app's CSS in its own lazy chunk. The style goes after the
 * theme's, as Vite's lazy CSS did. Calling again replaces the text (HMR).
 */
export function appStyle(id: string, css: string) {
  if (typeof document === 'undefined') return
  const key = `os-app-css-${id}`
  const el = document.getElementById(key) ?? document.head.appendChild(Object.assign(document.createElement('style'), { id: key }))
  if (el.textContent !== css) el.textContent = css
}
