import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { env, useEnv } from '@os/core/env'
import { kv } from '@os/core/kv'
import { useSetting } from '@os/core/settings'
import { useStore } from '@os/core/store'
import { pinnedApps, apps } from '@os/core/apps'
import { wm } from '@os/core/wm'
import { HOT } from './icons'
import { auroraSvg, svgUrl, TINTS } from './wallpapers'

/**
 * The glass (docs/research/os7.md §8, docs/research/performance.md §1.4).
 *
 * One small, softened copy of the wallpaper (1/4 of the CSS viewport) is drawn once per
 * wallpaper and screen size, and every glass surface paints it as a screen-anchored
 * background (`--os7-wall-blur`, 100vw × 100vh). No per-window backdrop-filter layers;
 * the active window alone may use a real blur in full mode (theme.css).
 */
async function makeGlass(src: { svg: string } | { blob: Blob }, vw: number, vh: number): Promise<string | null> {
  const w = Math.max(48, Math.round(vw / 4))
  const h = Math.max(48, Math.round(vh / 4))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  let img: CanvasImageSource
  let iw = w
  let ih = h
  let bitmap: ImageBitmap | null = null
  if ('svg' in src) {
    const el = new Image()
    el.src = svgUrl(src.svg.replace('<svg ', `<svg width='${w}' height='${h}' `))
    await el.decode()
    img = el
  } else {
    bitmap = await createImageBitmap(src.blob, { resizeWidth: w * 2, resizeQuality: 'low' })
    img = bitmap
    iw = bitmap.width
    ih = bitmap.height
  }
  // Cover-fit like the wallpaper, a few px larger so the blur has no soft edge.
  const k = Math.max((w + 8) / iw, (h + 8) / ih)
  if ('filter' in ctx) ctx.filter = 'blur(2px)'
  ctx.drawImage(img, (w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k)
  bitmap?.close()
  const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/png'))
  return blob ? URL.createObjectURL(blob) : null
}

/**
 * `<style>` with the glass inputs for the current wallpaper: the colour preset (`--os7-sky`),
 * the average colour under the glass, and the blurred copy. Rendered by the desktop Shell and
 * the phone status bar (whichever is mounted). Nothing is drawn in lite / reduced transparency.
 */
export function GlassStyle() {
  const chosen = useSetting('wallpaper').os7 ?? 'aurora'
  const perf = useEnv('perf')
  const transparency = useEnv('transparency')
  // Regenerate only for a real change of screen shape (rotation, window resize), not for each pixel.
  const vw = Math.round(useEnv('vw') / 32) * 32
  const vh = Math.round(useEnv('vh') / 32) * 32
  const [url, setUrl] = useState<string | null>(null)
  const want = perf === 'full' && transparency === 'full'

  useEffect(() => {
    if (!want) return setUrl(null)
    let dead = false
    const t = setTimeout(async () => {
      const src =
        chosen === 'custom'
          ? await kv.get<Blob>('wallpaper:os7', 'blobs').then(b => (b ? { blob: b } : null), () => null)
          : { svg: auroraSvg(TINTS[chosen] ? chosen : 'aurora', 2.2) }
      if (!src || dead) return
      const made = await makeGlass(src, vw, vh).catch(() => null)
      if (dead) {
        if (made) URL.revokeObjectURL(made)
        return
      }
      setUrl(made)
    }, 120)
    return () => {
      dead = true
      clearTimeout(t)
    }
  }, [chosen, want, vw, vh])

  // Free the previous bitmap once the new one is in use (and the last one on unmount).
  useEffect(() => () => void (url && setTimeout(() => URL.revokeObjectURL(url), 1000)), [url])

  const tint = TINTS[chosen] ?? TINTS.aurora
  const css = `:root[data-theme="os7"]{--os7-sky:${tint.sky};--os7-glass-fallback:${tint.fill}${url ? `;--os7-wall-blur:url(${url})` : ''}}`
  return <style>{css}</style>
}

/**
 * Per-app taskbar / dock rules: the hot-track colour of each app's icon, the pinned order
 * (so a running pinned app keeps its slot) and which dock icons are running (phone).
 */
export function AppStyle({ phone = false }: { phone?: boolean }) {
  const running = useStore(wm, s => [...new Set(Object.values(s.wins).map(w => w.appId))].sort().join(' '))
  const pre = ':root[data-theme="os7"] :is(.os7-tasks,.os-home-dock)>'
  const pinned = pinnedApps()
  let css = apps
    .map(a => {
      const i = pinned.indexOf(a)
      return `${pre}[data-app-id="${a.id}"]{--hot:${HOT[a.icon] ?? '#8ecbff'}${i >= 0 && !phone ? `;order:${i}` : ''}}`
    })
    .join('')
  if (phone && running)
    css +=
      running
        .split(' ')
        .map(id => `${pre}[data-app-id="${id}"]`)
        .join(',') +
      '{border-color:rgb(0 0 0/.8);background:linear-gradient(rgb(255 255 255/.28),rgb(255 255 255/.1) 50%,rgb(255 255 255/.04) 50%,rgb(255 255 255/.12));box-shadow:inset 0 0 0 1px rgb(255 255 255/.5)}'
  return <style>{css}</style>
}

/**
 * Screen-anchors a window's glass strips: writes the window's padding-box edges in screen
 * px (--gx, --gy, --gr, --gb) on the small glass element only, so a drag restyles five
 * elements and repaints ~8 px strips, never the window content. Follows the WM's own
 * writes (React style, drag/resize transforms) with a MutationObserver: no polling.
 */
export function useGlassAnchor(ref: RefObject<HTMLElement | null>) {
  const last = useRef('')
  useLayoutEffect(() => {
    const glass = ref.current
    const win = glass?.closest<HTMLElement>('.os-window')
    if (!glass || !win) return
    const sync = () => {
      const st = win.style
      const m = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(st.transform)
      let x: number
      let y: number
      let w: number
      let h: number
      const b = win.dataset.state === 'maximized' ? 0 : 1
      if (win.dataset.state === 'normal' && m && st.width.endsWith('px') && st.height.endsWith('px')) {
        x = +m[1]
        y = +m[2]
        w = parseFloat(st.width)
        h = parseFloat(st.height)
      } else {
        if (win.dataset.state === 'minimized') return
        const r = win.getBoundingClientRect()
        x = r.left
        y = r.top
        w = r.width
        h = r.height
      }
      const v = `--gx:${x + b}px;--gy:${y + b}px;--gr:${x + w - b}px;--gb:${y + h - b}px`
      if (v === last.current) return
      last.current = v
      glass.style.cssText = v
    }
    sync()
    const mo = new MutationObserver(sync)
    mo.observe(win, { attributes: true, attributeFilter: ['style', 'data-state'] })
    const unsub = env.subscribe(sync)
    return () => {
      mo.disconnect()
      unsub()
    }
  }, [ref])
}
