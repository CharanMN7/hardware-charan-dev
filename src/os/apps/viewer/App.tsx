import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react'
import { closeWindow, saveWindowArgs, useShortcutStyle, useWindowMenus, useWindowTitle } from '@os/core/appkit'
import { useEnv } from '@os/core/env'
import { formatSize, isImage, isText, pathOf, readBlob, trash, useFolder, useFsReady, useNode, type FsNode } from '@os/core/fs'
import { shortcutLabel } from '@os/core/popups'
import { useSetting } from '@os/core/settings'
import { Icon, useTheme } from '@os/core/themes'
import type { AppProps, MenuSpec } from '@os/core/types'
import { openApp, wm } from '@os/core/wm'
import { appStyle } from '@os/core/styles'
import { Button, Toolbar, ToolbarButton, ToolbarSep } from '@os/ui'
import { downloadNode, formatDate, iconFor, kindOf } from '../files/shared'
import css from './viewer.css?inline'

appStyle('viewer', css)

/**
 * Viewer: pictures (fit, zoom, pan, previous/next in the folder) and a simple
 * info card with Download for anything else.
 *
 * Performance: the picture is one <img decoding="async"> from an object URL
 * (revoked when the picture changes or the window closes). Zoom and pan never
 * go through React state: gestures update a plain object and one rAF writes
 * `transform` (and the zoom label) to the DOM.
 */

const MAX_ZOOM = 32

export default function ViewerApp(props: AppProps) {
  const ready = useFsReady()
  if (!ready) return <div className="viewer-root" aria-busy="true" />
  return <Viewer {...props} />
}

function Viewer({ winId, args }: AppProps) {
  const [fileId, setFileId] = useState<string | null>(typeof args?.file === 'string' ? args.file : null)
  const node = useNode(fileId)
  const siblings = useFolder(node?.parent ?? null)
  const images = useMemo(() => siblings.filter(isImage), [siblings])
  const index = node ? images.findIndex(n => n.id === node.id) : -1

  // Follow args when something opens another file in this window; persist the current one for session restore.
  useEffect(() => {
    if (typeof args?.file === 'string' && args.file !== fileId) setFileId(args.file)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [args?.file])
  useEffect(() => {
    if (fileId && args?.file !== fileId) saveWindowArgs(winId, { file: fileId })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [winId, fileId])

  useWindowTitle(winId, node?.name ?? 'Viewer')

  if (!node)
    return (
      <div className="viewer-root viewer-center">
        <Icon name="document" size={48} />
        <p>This file is no longer available.</p>
        <Button onClick={() => openApp('files')}>Open Files</Button>
      </div>
    )
  if (!isImage(node) || node.kind !== 'file') return <FileInfo node={node} winId={winId} />
  return <Picture winId={winId} node={node} images={images} index={index} onShow={setFileId} />
}

/* ================================================================ picture */

interface ViewState {
  s: number; x: number; y: number
  iw: number; ih: number; cw: number; ch: number
  fit: boolean; raf: number
}

function Picture({ winId, node, images, index, onShow }: { winId: string; node: FsNode; images: FsNode[]; index: number; onShow(id: string): void }) {
  const form = useEnv('form')
  const style = useShortcutStyle()
  const theme = useTheme()
  const phone = form === 'phone'
  const rootRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const pctRef = useRef<HTMLSpanElement>(null)
  const v = useRef<ViewState>({ s: 1, x: 0, y: 0, iw: 0, ih: 0, cw: 0, ch: 0, fit: true, raf: 0 })
  // The object URL is kept with the picture it belongs to, so a stale (revoked) URL of the
  // previous picture is never rendered for the next one (that would fail and mark it broken).
  const [pic, setPic] = useState<{ id: string; url: string } | null>(null)
  const url = pic?.id === node.id ? pic.url : null
  const [failed, setFailed] = useState(false)
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null)

  const prev = index > 0 ? images[index - 1] : null
  const next = index >= 0 && index < images.length - 1 ? images[index + 1] : null

  /* ------------------------------------------------ load the picture */
  /** Can't decode (e.g. HEIC) or read it: show a note in the stage; browsing keeps working. */
  const markFailed = () => {
    const st = v.current
    st.iw = st.ih = 0 // nothing to pan: a one-finger drag swipes to the next picture
    st.s = 1
    st.x = st.y = 0
    if (stageRef.current) stageRef.current.dataset.loading = 'false'
    setFailed(true)
  }
  useEffect(() => {
    let alive = true
    let made: string | null = null
    setFailed(false)
    setDims(null)
    if (stageRef.current) stageRef.current.dataset.loading = 'true'
    const id = node.id
    readBlob(id).then(
      b => {
        if (!alive) return
        if (!b) return markFailed()
        made = URL.createObjectURL(b)
        setPic({ id, url: made })
      },
      () => alive && markFailed(),
    )
    return () => {
      alive = false
      // The <img> keeps its decoded pixels; the URL itself is no longer needed.
      if (made) URL.revokeObjectURL(made)
    }
  }, [node.id, node.modified])

  /* --------------------------------------------------- view transform */
  const paint = useCallback(() => {
    const st = v.current
    if (st.raf) return
    st.raf = requestAnimationFrame(() => {
      st.raf = 0
      const img = imgRef.current
      const stage = stageRef.current
      if (!img || !stage) return
      img.style.transform = `translate3d(${st.x}px, ${st.y}px, 0) scale(${st.s})`
      if (pctRef.current) pctRef.current.textContent = `${Math.round(st.s * 100)}%`
      const pannable = st.iw * st.s > st.cw + 1 || st.ih * st.s > st.ch + 1
      if (stage.dataset.pannable !== String(pannable)) stage.dataset.pannable = String(pannable)
      // Show real pixels (no smoothing) when zoomed well past 100%: pixel art and screenshots stay crisp.
      const pixels = st.s >= 3
      if (stage.dataset.pixels !== String(pixels)) stage.dataset.pixels = String(pixels)
    })
  }, [])

  const fitScale = () => {
    const st = v.current
    if (!st.iw || !st.ih || !st.cw || !st.ch) return 1
    const pad = phone ? 0 : 16
    return Math.min(1, Math.max(1, st.cw - pad * 2) / st.iw, Math.max(1, st.ch - pad * 2) / st.ih)
  }
  const clampPos = () => {
    const st = v.current
    const w = st.iw * st.s
    const h = st.ih * st.s
    st.x = w <= st.cw ? (st.cw - w) / 2 : Math.min(0, Math.max(st.cw - w, st.x))
    st.y = h <= st.ch ? (st.ch - h) / 2 : Math.min(0, Math.max(st.ch - h, st.y))
  }
  const fit = () => {
    const st = v.current
    st.s = fitScale()
    st.fit = true
    clampPos()
    paint()
  }
  /** Zoom to scale `s` keeping the stage point (px, py) still. */
  const zoomAt = (s: number, px?: number, py?: number) => {
    const st = v.current
    const f = fitScale()
    const ns = Math.min(MAX_ZOOM, Math.max(Math.min(f, 1) / 4, s))
    const ax = px ?? st.cw / 2
    const ay = py ?? st.ch / 2
    st.x = ax - ((ax - st.x) * ns) / st.s
    st.y = ay - ((ay - st.y) * ns) / st.s
    st.s = ns
    st.fit = Math.abs(ns - f) < 0.002
    clampPos()
    paint()
  }
  const zoomStep = (dir: 1 | -1) => {
    // Step through friendly stops (25%, 33%, 50%, 67%, 100%, 150%, 200%, …) like real viewers.
    const stops = [0.05, 0.1, 0.25, 1 / 3, 0.5, 2 / 3, 1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32]
    const s = v.current.s
    const target = dir > 0 ? stops.find(x => x > s * 1.01) : [...stops].reverse().find(x => x < s / 1.01)
    zoomAt(target ?? s)
  }
  const toggleZoom = (px?: number, py?: number) => {
    const st = v.current
    if (st.fit || st.s <= fitScale() + 0.002) zoomAt(fitScale() < 0.999 ? 1 : 2, px, py)
    else fit()
  }
  const z = useRef({ fit, zoomAt, zoomStep, toggleZoom })
  z.current = { fit, zoomAt, zoomStep, toggleZoom }

  const onImgLoad = () => {
    const img = imgRef.current
    const stage = stageRef.current
    if (!img || !stage) return
    const st = v.current
    // SVGs without intrinsic size report 0: give them a sensible canvas.
    st.iw = img.naturalWidth || 512
    st.ih = img.naturalHeight || 512
    img.style.width = `${st.iw}px`
    img.style.height = `${st.ih}px`
    st.x = 0
    st.y = 0
    fit()
    stage.dataset.loading = 'false'
    setDims({ w: img.naturalWidth, h: img.naturalHeight })
  }

  // Track the stage size; refit when the window resizes (unless the user zoomed).
  useLayoutEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const ro = new ResizeObserver(([e]) => {
      const st = v.current
      st.cw = e.contentRect.width
      st.ch = e.contentRect.height
      if (st.fit) z.current.fit()
      else {
        clampPos()
        paint()
      }
    })
    ro.observe(stage)
    return () => {
      ro.disconnect()
      cancelAnimationFrame(v.current.raf)
      v.current.raf = 0
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failed])

  /* ------------------------------------------------- wheel (non-passive) */
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = stage.getBoundingClientRect()
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY
      // ctrl+wheel is a trackpad pinch: finer and proportional.
      const k = Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0022))
      z.current.zoomAt(v.current.s * k, e.clientX - r.left, e.clientY - r.top)
    }
    stage.addEventListener('wheel', onWheel, { passive: false })
    return () => stage.removeEventListener('wheel', onWheel)
  }, [failed])

  /* ---------------------------------- pointer: pan, pinch, swipe, double tap */
  const gesture = useRef<{
    pts: Map<number, { x: number; y: number }>
    kind: 'pan' | 'pinch' | 'swipe' | null
    sx: number; sy: number; x0: number; y0: number; s0: number; d0: number; mx: number; my: number
    moved: boolean; t: number
    lastTap: { t: number; x: number; y: number } | null
  }>({ pts: new Map(), kind: null, sx: 0, sy: 0, x0: 0, y0: 0, s0: 1, d0: 1, mx: 0, my: 0, moved: false, t: 0, lastTap: null })

  const local = (e: { clientX: number; clientY: number }) => {
    const r = stageRef.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const startPinch = () => {
    const g = gesture.current
    const [a, b] = [...g.pts.values()]
    const st = v.current
    g.kind = 'pinch'
    g.d0 = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
    g.s0 = st.s
    g.mx = (a.x + b.x) / 2
    g.my = (a.y + b.y) / 2
    g.x0 = st.x
    g.y0 = st.y
    g.moved = true
  }
  const startOne = (p: { x: number; y: number }, t: number) => {
    const g = gesture.current
    const st = v.current
    const pannable = st.iw * st.s > st.cw + 1 || st.ih * st.s > st.ch + 1
    g.kind = pannable ? 'pan' : 'swipe'
    g.sx = p.x
    g.sy = p.y
    g.x0 = st.x
    g.y0 = st.y
    g.t = t
  }

  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const g = gesture.current
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* pointer already gone (or synthetic): keep tracking without capture */
    }
    const p = local(e)
    g.pts.set(e.pointerId, p)
    if (g.pts.size === 1) {
      g.moved = false
      startOne(p, e.timeStamp)
    } else if (g.pts.size === 2) startPinch()
    if (g.kind === 'pan') stageRef.current!.dataset.grabbing = 'true'
  }

  const onPointerMove = (e: RPointerEvent<HTMLDivElement>) => {
    const g = gesture.current
    if (!g.pts.has(e.pointerId)) return
    const p = local(e)
    g.pts.set(e.pointerId, p)
    const st = v.current
    if (g.kind === 'pinch' && g.pts.size >= 2) {
      const [a, b] = [...g.pts.values()]
      const ns = Math.min(MAX_ZOOM, Math.max(0.02, (g.s0 * Math.hypot(a.x - b.x, a.y - b.y)) / g.d0))
      const mx = (a.x + b.x) / 2
      const my = (a.y + b.y) / 2
      st.x = mx - ((g.mx - g.x0) * ns) / g.s0
      st.y = my - ((g.my - g.y0) * ns) / g.s0
      st.s = ns
      st.fit = false
      paint()
      return
    }
    const dx = p.x - g.sx
    const dy = p.y - g.sy
    if (!g.moved && Math.abs(dx) + Math.abs(dy) > 6) g.moved = true
    if (!g.moved) return
    if (g.kind === 'pan') {
      st.x = g.x0 + dx
      st.y = g.y0 + dy
      clampPos()
      paint()
    } else if (g.kind === 'swipe' && e.pointerType !== 'mouse' && Math.abs(dx) > Math.abs(dy)) {
      // Rubber-band the picture sideways as feedback; resistance at the ends of the folder.
      const edge = (dx > 0 && !prev) || (dx < 0 && !next)
      st.x = g.x0 + (edge ? dx / 3 : dx)
      paint()
    }
  }

  const onPointerUp = (e: RPointerEvent<HTMLDivElement>) => {
    const g = gesture.current
    if (!g.pts.has(e.pointerId)) return
    const p = local(e)
    g.pts.delete(e.pointerId)
    delete stageRef.current!.dataset.grabbing
    const st = v.current
    if (g.kind === 'pinch') {
      if (g.pts.size === 1) {
        const [rest] = [...g.pts.values()]
        startOne(rest, e.timeStamp)
        g.moved = true
        return
      }
      g.kind = null
      if (st.s <= fitScale() * 1.02) z.current.fit()
      else {
        clampPos()
        paint()
      }
      return
    }
    const dx = p.x - g.sx
    const dy = p.y - g.sy
    if (g.kind === 'swipe' && g.moved && e.pointerType !== 'mouse') {
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        const to = dx < 0 ? next : prev
        if (to) {
          onShow(to.id)
          g.kind = null
          return
        }
      }
      clampPos()
      paint()
    }
    // Taps: two quick taps (or clicks) toggle fit ↔ 100%.
    if (!g.moved && e.timeStamp - g.t < 350) {
      const last = g.lastTap
      if (last && e.timeStamp - last.t < 350 && Math.hypot(p.x - last.x, p.y - last.y) < 30) {
        g.lastTap = null
        z.current.toggleZoom(p.x, p.y)
      } else g.lastTap = { t: e.timeStamp, x: p.x, y: p.y }
    }
    g.kind = null
  }

  const onPointerCancel = (e: RPointerEvent<HTMLDivElement>) => {
    const g = gesture.current
    g.pts.delete(e.pointerId)
    g.kind = null
    delete stageRef.current?.dataset.grabbing
    clampPos()
    paint()
  }

  /* ---------------------------------------------------------- actions */
  const actions = {
    prev: () => prev && onShow(prev.id),
    next: () => next && onShow(next.id),
    first: () => images[0] && onShow(images[0].id),
    last: () => images.length && onShow(images[images.length - 1].id),
    download: () => void downloadNode(node),
    showInFiles: () => node.parent && openApp('files', { folder: node.parent }),
    trash: () => {
      const after = next ?? prev
      void trash(node.id)
      if (after) onShow(after.id)
      else closeWindow(winId)
    },
  }
  const act = useRef(actions)
  act.current = actions

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('input, textarea, select')) return
    const mod = e.metaKey || e.ctrlKey
    const k = e.key
    const a = act.current
    let handled = true
    if (k === 'ArrowLeft' || k === 'PageUp') a.prev()
    else if (k === 'ArrowRight' || k === 'PageDown') a.next()
    else if (k === 'Home') a.first()
    else if (k === 'End') a.last()
    else if (k === '+' || k === '=') z.current.zoomStep(1)
    else if (k === '-' || k === '_') z.current.zoomStep(-1)
    else if (k === '0') z.current.zoomAt(1)
    else if (k === '9' || (k === 'Escape' && !v.current.fit)) z.current.fit()
    else if ((k === 'Delete' || (mod && k === 'Backspace')) && index >= 0) a.trash()
    else handled = false
    if (handled) {
      e.preventDefault() // also stops the browser's own Ctrl/Cmd +/-/0 page zoom here
      e.stopPropagation()
    }
  }

  useEffect(() => {
    if (wm.get().focused === winId) rootRef.current?.focus({ preventScroll: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* ------------------------------------------------------------- menus */
  const hasPrev = !!prev
  const hasNext = !!next
  const inFolder = index >= 0
  const menus = useMemo<MenuSpec[]>(
    () => [
      {
        label: 'File',
        items: [
          { label: 'Download', shortcut: shortcutLabel('s', style), onSelect: () => act.current.download() },
          { label: 'Show in Files', onSelect: () => act.current.showInFiles() },
          { type: 'separator' },
          { label: style === 'mac' ? `Move to ${theme.labels.trash}` : 'Delete', shortcut: style === 'mac' ? '⌘⌫' : 'Del', disabled: !inFolder, onSelect: () => act.current.trash() },
        ],
      },
      {
        label: 'View',
        items: [
          { label: 'Zoom In', shortcut: style === 'mac' ? '⌘+' : 'Ctrl++', onSelect: () => z.current.zoomStep(1) },
          { label: 'Zoom Out', shortcut: style === 'mac' ? '⌘−' : 'Ctrl+−', onSelect: () => z.current.zoomStep(-1) },
          { label: 'Actual Size', shortcut: shortcutLabel('0', style), onSelect: () => z.current.zoomAt(1) },
          { label: 'Zoom to Fit', shortcut: shortcutLabel('9', style), onSelect: () => z.current.fit() },
        ],
      },
      {
        label: 'Go',
        items: [
          { label: 'Previous', shortcut: '←', disabled: !hasPrev, onSelect: () => act.current.prev() },
          { label: 'Next', shortcut: '→', disabled: !hasNext, onSelect: () => act.current.next() },
          { type: 'separator' },
          { label: 'First', disabled: !hasPrev, onSelect: () => act.current.first() },
          { label: 'Last', disabled: !hasNext, onSelect: () => act.current.last() },
        ],
      },
    ],
    [style, theme.labels.trash, inFolder, hasPrev, hasNext],
  )
  useWindowMenus(winId, menus)

  // Ctrl/Cmd+S → Download (keydown in the window only).
  const onKeyDownCapture = (e: KeyboardEvent<HTMLDivElement>) => {
    const mod = e.metaKey || e.ctrlKey
    if (!mod || e.altKey) return
    const k = e.key.toLowerCase()
    if (k === 's') act.current.download()
    else if (k === '=' || k === '+') z.current.zoomStep(1)
    else if (k === '-') z.current.zoomStep(-1)
    else if (k === '0') z.current.zoomAt(1)
    else if (k === '9') z.current.fit()
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  const count = index >= 0 ? `${index + 1} of ${images.length}` : ''

  return (
    <div ref={rootRef} className="viewer-root" data-form={form} tabIndex={-1} onKeyDown={onKeyDown} onKeyDownCapture={onKeyDownCapture}>
      <Toolbar label="Picture">
        <ToolbarButton aria-label="Previous picture" title="Previous" disabled={!prev} onClick={() => act.current.prev()}>
          <Glyph d="M10 3 5 8l5 5" />
        </ToolbarButton>
        <ToolbarButton aria-label="Next picture" title="Next" disabled={!next} onClick={() => act.current.next()}>
          <Glyph d="m6 3 5 5-5 5" />
        </ToolbarButton>
        <ToolbarSep />
        <ToolbarButton aria-label="Zoom out" title="Zoom out" disabled={failed} onClick={() => z.current.zoomStep(-1)}>
          <Glyph d="M3.5 8h9" />
        </ToolbarButton>
        <ToolbarButton aria-label="Toggle actual size" title="Actual size / fit" disabled={failed} onClick={() => z.current.toggleZoom()}>
          <span ref={pctRef} className="viewer-pct">100%</span>
        </ToolbarButton>
        <ToolbarButton aria-label="Zoom in" title="Zoom in" disabled={failed} onClick={() => z.current.zoomStep(1)}>
          <Glyph d="M3.5 8h9M8 3.5v9" />
        </ToolbarButton>
        {!phone && (
          <ToolbarButton title="Zoom to fit" aria-label="Zoom to fit" disabled={failed} onClick={() => z.current.fit()}>
            <Glyph d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" />
          </ToolbarButton>
        )}
        <span className="viewer-spacer" />
        {!phone && (
          <span className="viewer-meta os-hint">
            {[count, dims ? `${dims.w} × ${dims.h}` : '', formatSize(node.size)].filter(Boolean).join('  ·  ')}
          </span>
        )}
        <ToolbarButton aria-label="Download" title="Download" onClick={() => act.current.download()}>
          <Glyph d="M8 2.5v7.5M4.5 6.5 8 10l3.5-3.5M3 12.5h10" />
        </ToolbarButton>
      </Toolbar>
      <div
        ref={stageRef}
        className="viewer-stage"
        data-loading="true"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        // No browser image menu on long-press: it would interrupt pinch and pan.
        onContextMenu={e => (e.nativeEvent as PointerEvent).pointerType !== 'mouse' && e.preventDefault()}
      >
        {url && !failed && <img ref={imgRef} className="viewer-img" src={url} alt={node.name} decoding="async" draggable={false} onLoad={onImgLoad} onError={markFailed} />}
        {failed && (
          <div className="viewer-failed viewer-center" role="status">
            <Icon name={iconFor(node)} size={48} />
            <p className="os-hint">This picture can’t be shown{node.mime === 'image/heic' || node.mime === 'image/heif' || node.mime === 'image/tiff' ? ` (${kindOf(node)})` : ''}.</p>
            {/* Its own pointerdown: the stage captures the pointer, which would swallow this click. */}
            <Button onPointerDown={e => e.stopPropagation()} onClick={() => act.current.download()}>
              Download
            </Button>
          </div>
        )}
      </div>
      {phone && count && <div className="viewer-count os-hint">{count}</div>}
    </div>
  )
}

/* ================================================================== info */

function FileInfo({ node, winId, note }: { node: FsNode; winId: string; note?: string }) {
  const h24 = useSetting('clock24')
  const style = useShortcutStyle()
  const menus = useMemo<MenuSpec[]>(
    () => [
      {
        label: 'File',
        items: [
          { label: 'Download', shortcut: shortcutLabel('s', style), disabled: node.kind !== 'file', onSelect: () => void downloadNode(node) },
          { label: 'Show in Files', onSelect: () => node.parent && openApp('files', { folder: node.parent }) },
        ],
      },
    ],
    [node, style],
  )
  useWindowMenus(winId, menus)
  return (
    <div className="viewer-root viewer-center viewer-info os-scroll">
      <Icon name={iconFor(node)} size={64} />
      <h2 className="viewer-info-name">{node.name}</h2>
      {note && <p className="os-hint">{note}</p>}
      <dl className="viewer-info-meta">
        <dt>Kind</dt>
        <dd>{kindOf(node)}</dd>
        {node.kind === 'file' && (
          <>
            <dt>Size</dt>
            <dd>{formatSize(node.size)}</dd>
          </>
        )}
        <dt>Modified</dt>
        <dd>{formatDate(node.modified, h24)}</dd>
        <dt>Where</dt>
        <dd>{node.parent ? pathOf(node.parent) : '/'}</dd>
      </dl>
      <div className="viewer-info-actions">
        {node.kind === 'file' && (
          <Button variant="primary" onClick={() => void downloadNode(node)}>
            Download
          </Button>
        )}
        {isText(node) && <Button onClick={() => openApp('notes', { file: node.id })}>Open in Notes</Button>}
        {node.parent && <Button onClick={() => openApp('files', { folder: node.parent })}>Show in Files</Button>}
      </div>
    </div>
  )
}

function Glyph({ d }: { d: string }) {
  return (
    <svg className="viewer-glyph" width="16" height="16" viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  )
}
