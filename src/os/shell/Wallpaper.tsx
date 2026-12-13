import { memo, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useEnv } from '@os/core/env'
import { kv } from '@os/core/kv'
import { useSetting } from '@os/core/settings'
import { useStore } from '@os/core/store'
import { useTheme } from '@os/core/themes'
import { wm } from '@os/core/wm'

/**
 * The wallpaper is a plain CSS background whenever possible (no image decode,
 * no download). A custom photo is decoded once at screen size via
 * createImageBitmap-resized blob, so a 12 MP photo never sits in memory at
 * full resolution. The optional live wallpaper is a WebGPU shader in a lazy
 * chunk, rendered at reduced resolution, paused when hidden, never in lite.
 */
export const Wallpaper = memo(function Wallpaper({ covered: coveredProp }: { covered?: boolean }) {
  const theme = useTheme()
  const chosen = useSetting('wallpaper')[theme.id]
  const live = useSetting('liveWallpaper')
  const perf = useEnv('perf')
  const scheme = useEnv('scheme')
  const visible = useEnv('visible')
  // A maximized window hides the wallpaper: stop the GPU entirely meanwhile.
  // On phones the shell says when an app covers the screen (windows there may be 'normal').
  const coveredDesktop = useStore(wm, s => s.order.some(id => s.wins[id]?.mode === 'maximized'))
  const covered = coveredProp ?? coveredDesktop
  const canvas = useRef<HTMLCanvasElement>(null)
  const [customUrl, setCustomUrl] = useState<string | null>(null)

  const list = theme.wallpapers.filter(w => !w.scheme || w.scheme === scheme)
  const wp = (chosen && chosen !== 'custom' && theme.wallpapers.find(w => w.id === chosen)) || list[0] || theme.wallpapers[0]
  const wantLive = perf === 'full' && live && !!wp?.live && 'gpu' in navigator && chosen !== 'custom'
  const painter = chosen !== 'custom' ? wp?.paint : undefined
  const reduced = useEnv('motion') === 'reduced'
  const paintCanvas = useRef<HTMLCanvasElement>(null)

  // A theme's 2D wallpaper: animated when it can be seen and motion is welcome, else one still frame.
  useEffect(() => {
    const c = paintCanvas.current
    if (!painter || !c) return
    return painter(c, { scheme, animate: perf === 'full' && !reduced && visible && !covered })
  }, [painter, scheme, perf, reduced, visible, covered])

  useEffect(() => {
    if (chosen !== 'custom') return
    let url: string | null = null
    let dead = false
    kv.get<Blob>(`wallpaper:${theme.id}`, 'blobs').then(b => {
      if (!b || dead) return
      url = URL.createObjectURL(b)
      setCustomUrl(url)
    })
    return () => {
      dead = true
      if (url) URL.revokeObjectURL(url)
      setCustomUrl(null)
    }
  }, [chosen, theme.id])

  useEffect(() => {
    if (!wantLive || !visible || covered || !canvas.current || !wp?.live) return
    let stop: (() => void) | undefined
    let dead = false
    import('@os/gpu/live').then(m =>
      m.startLive(canvas.current!, wp.live!, scheme).then(s => {
        if (dead) s()
        else stop = s
      }),
    )
    return () => {
      dead = true
      stop?.()
    }
  }, [wantLive, visible, covered, wp?.live, scheme])

  const style: CSSProperties =
    chosen === 'custom' && customUrl
      ? { background: `center / cover no-repeat url(${customUrl})`, imageRendering: theme.id === 'retro' ? 'pixelated' : undefined }
      : perf === 'lite' && wp?.lite
        ? { background: wp.lite }
        : { background: wp?.css }

  return (
    <div className="os-wallpaper" style={style} data-wallpaper={chosen === 'custom' ? 'custom' : wp?.id}>
      {wantLive && <canvas ref={canvas} className="os-wallpaper-live" aria-hidden />}
      {painter && <canvas ref={paintCanvas} className="os-wallpaper-live" aria-hidden />}
    </div>
  )
})
