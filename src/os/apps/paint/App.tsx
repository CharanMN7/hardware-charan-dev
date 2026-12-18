import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as RKeyboardEvent, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent, type ReactNode, type RefObject } from 'react'
import { saveWindowArgs, useCloseGuard, useShortcutStyle, useWindowMenus, useWindowTitle } from '@os/core/appkit'
import { dither } from '@os/core/dither'
import { useEnv } from '@os/core/env'
import { children, createFile, formatSize, getNode, isImage, PICS, readBlob, useFolder, useFsReady, writeFile } from '@os/core/fs'
import { contextMenuHandlers } from '@os/core/gestures'
import { notify } from '@os/core/notify'
import { shortcutLabel } from '@os/core/popups'
import { useTheme } from '@os/core/themes'
import type { AppProps, MenuSpec } from '@os/core/types'
import { focus, wm } from '@os/core/wm'
import { appStyle } from '@os/core/styles'
import { Button, Input, List, ListItem, StatusBar, StatusCell } from '@os/ui'
import { PaintEngine, type FillMode, type History, type Pt, type Tool } from './engine'
import { FILL_GLYPHS, RedoGlyph, SizeGlyph, TOOL_GLYPHS, UndoGlyph } from './glyphs'
import { CLASSIC, colorName, kindFor, MODERN, PATTERNS, patternUrl, RETRO_INK, type PaletteKind } from './palettes'
import css from './paint.css?inline'

appStyle('paint', css)

/**
 * Paint: a bitmap painter. React renders the chrome (tools, palette, dialogs)
 * and holds the settings; the picture lives in two canvases driven by
 * PaintEngine. Pointer input is wired with native listeners that call the
 * engine directly, so a stroke never re-renders React — state changes once per
 * finished action (undo availability, "edited").
 *
 * Touch: one finger draws; a second finger turns the gesture into pan + pinch
 * zoom (the half-drawn stroke is dropped). Zoom is applied to the DOM directly
 * and committed to React state when the gesture ends.
 */

const DOC_W = 800
const DOC_H = 560
const ZOOMS = [0.125, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8, 12, 16]
const clampZoom = (z: number) => Math.min(16, Math.max(0.1, z))

const TOOLS: readonly { id: Tool; label: string; key: string }[] = [
  { id: 'pencil', label: 'Pencil', key: 'p' },
  { id: 'brush', label: 'Brush', key: 'b' },
  { id: 'eraser', label: 'Eraser', key: 'e' },
  { id: 'line', label: 'Line', key: 'l' },
  { id: 'rect', label: 'Rectangle', key: 'r' },
  { id: 'ellipse', label: 'Ellipse', key: 'o' },
  { id: 'bucket', label: 'Fill', key: 'g' },
  { id: 'picker', label: 'Pick Color', key: 'i' },
  { id: 'text', label: 'Text', key: 't' },
]

/** Tools that act once where you press; on touch they wait for the tap to end (see the input effect). */
const TAP_TOOLS: ReadonlySet<Tool> = new Set(['bucket', 'picker', 'text'])

const SIZES = { brush: [1, 2, 4, 8, 14, 24], eraser: [4, 8, 16, 32], line: [1, 2, 3, 5, 8, 12], text: [12, 18, 24, 36, 48, 72] } as const
type SizeKey = keyof typeof SIZES
type Sizes = Record<SizeKey, number>
const sizeKeyFor = (t: Tool): SizeKey | null =>
  t === 'brush' ? 'brush' : t === 'eraser' ? 'eraser' : t === 'line' || t === 'rect' || t === 'ellipse' ? 'line' : t === 'text' ? 'text' : null

/** One-line help for the status bar (desktop) or the empty options row (phone). Touch gets touch wording. */
function hintFor(t: Tool, kind: PaletteKind, touch: boolean): string {
  const second = kind === 'retro' ? 'white' : 'the second color'
  const click = touch ? 'Tap' : 'Click'
  switch (t) {
    case 'pencil':
      if (kind === 'retro') return 'Draws one-pixel lines. Starting on black draws white.'
      return touch ? 'Draws one-pixel lines. Two fingers pan and zoom.' : `Draws one-pixel lines. Right button draws with ${second}.`
    case 'brush': return kind === 'retro' ? 'Paints with the selected pattern.' : 'Paints freehand strokes.'
    case 'eraser': return `Erases to ${second}.`
    case 'line': return touch ? 'Drag to draw a line.' : 'Drag to draw a line. Shift snaps to 45°.'
    case 'rect': return touch ? 'Drag to draw a rectangle.' : 'Drag to draw a rectangle. Shift makes a square.'
    case 'ellipse': return touch ? 'Drag to draw an ellipse.' : 'Drag to draw an ellipse. Shift makes a circle.'
    case 'bucket': return kind === 'retro' ? `${click} an area to fill it with the selected pattern.` : `${click} an area of one color to fill it.`
    case 'picker': return `${click} the picture to pick a color.`
    case 'text': return touch ? 'Tap to place text, then Return.' : 'Click to place text. Enter finishes, Esc cancels.'
  }
}

interface Doc { fileId: string | null; name: string | null; w: number; h: number }
type Ask = { title: string; body?: string; buttons: { label: string; variant?: 'primary' | 'danger'; run?: () => void }[] }
type Dialog = { kind: 'open' } | { kind: 'save'; then?: () => void } | ({ kind: 'ask' } & Ask)
type TextAt = Pt & { family: string }

/** "Sunset.paint.png" → "Sunset"; other names are shown as they are. */
const displayName = (name: string | null) => (name ? name.replace(/\.paint\.png$/i, '') : 'Untitled')

/** Names Paint saves under end in .paint.png, so opening them from Files comes back to Paint. */
function normalizeName(raw: string): string {
  const n = raw.trim().replace(/[\\/]/g, '-') || 'Untitled'
  if (/\.png$/i.test(n)) return n
  return `${n.replace(/\.(jpe?g|webp|gif|bmp|avif|svg)$/i, '')}.paint.png`
}

/** "Untitled", "Untitled 2", … — the first base name with no picture in Pictures. */
function freeBase(base: string): string {
  const taken = new Set(children(PICS).map(n => n.name.toLowerCase()))
  if (!taken.has(`${base}.paint.png`.toLowerCase())) return base
  for (let i = 2; ; i++) if (!taken.has(`${base} ${i}.paint.png`.toLowerCase())) return `${base} ${i}`
}

/**
 * Decode an image at most `max` px on its long side (a 12 MP photo never sits
 * in memory at full size for long). SVGs, which createImageBitmap rejects,
 * go through an <img>.
 */
async function decode(blob: Blob, max: number): Promise<{ src: CanvasImageSource; w: number; h: number; scaled: boolean; release(): void }> {
  const fit = (w: number, h: number) => {
    const k = Math.min(1, max / Math.max(w, h))
    return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)), scaled: k < 1 }
  }
  try {
    const bmp = await createImageBitmap(blob)
    const f = fit(bmp.width, bmp.height)
    if (!f.scaled) return { src: bmp, ...f, release: () => bmp.close() }
    const small = await createImageBitmap(bmp, { resizeWidth: f.w, resizeHeight: f.h, resizeQuality: 'high' })
    bmp.close()
    return { src: small, ...f, release: () => small.close() }
  } catch {
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.src = url
    try {
      await img.decode()
    } catch (e) {
      URL.revokeObjectURL(url)
      throw e
    }
    return { src: img, ...fit(img.naturalWidth || DOC_W, img.naturalHeight || DOC_H), release: () => URL.revokeObjectURL(url) }
  }
}

export default function PaintApp(props: AppProps) {
  const ready = useFsReady()
  if (!ready) return <div className="paint-root" aria-busy="true" />
  return <Paint {...props} />
}

function Paint({ winId, args }: AppProps) {
  const theme = useTheme()
  const kind = kindFor(theme.id)
  const form = useEnv('form')
  const input = useEnv('input')
  const perf = useEnv('perf')
  const style = useShortcutStyle()
  const phone = form === 'phone'
  const touch = input === 'touch'

  const rootRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const mainRef = useRef<HTMLCanvasElement>(null)
  const overRef = useRef<HTMLCanvasElement>(null)
  const posRef = useRef<HTMLSpanElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const colorRef = useRef<HTMLInputElement>(null)
  const textRef = useRef<HTMLInputElement>(null)
  const engine = useRef<PaintEngine | null>(null)
  const zoomRef = useRef(1)
  /**
   * While the zoom is an automatic fit it follows the view's size: the largest zoom allowed
   * (1 after opening on touch layouts: never enlarged; none after "Fit in Window"), or null
   * once the user zooms by hand.
   */
  const autoFit = useRef<number | null>(null)

  const [tool, setTool] = useState<Tool>('pencil')
  const prevTool = useRef<Tool>('pencil')
  const [sizes, setSizes] = useState<Sizes>({ brush: 4, eraser: 16, line: 2, text: 24 })
  const [fill, setFill] = useState<FillMode>('outline')
  const [primary, setPrimary] = useState(() => (kind === 'modern' ? MODERN[0].hex : '#000000'))
  const [secondary, setSecondary] = useState('#ffffff')
  const [pattern, setPattern] = useState(0)
  const [doc, setDoc] = useState<Doc>({ fileId: null, name: null, w: DOC_W, h: DOC_H })
  const [dirty, setDirty] = useState(false)
  const [hist, setHist] = useState<History>({ canUndo: false, canRedo: false })
  const [zoom, setZoomState] = useState(1)
  const [textAt, setTextAt] = useState<TextAt | null>(null)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  // Mirrors for native listeners and menu callbacks (which must not re-bind every render).
  const docRef = useRef(doc)
  docRef.current = doc
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty
  const busyRef = useRef(busy)
  busyRef.current = busy
  const textAtRef = useRef(textAt)
  textAtRef.current = textAt

  /* --------------------------------------------------------------- zoom */

  /** Write the zoom straight to the stage (no React render): size, pixel look, text scale. */
  const applyZoom = useCallback((z: number) => {
    const st = stageRef.current
    const e = engine.current
    if (!st || !e) return
    zoomRef.current = z
    st.style.width = `${Math.round(e.w * z)}px`
    st.style.height = `${Math.round(e.h * z)}px`
    st.style.setProperty('--paint-zoom', String(z))
    if (z >= 1) st.dataset.pixelated = ''
    else delete st.dataset.pixelated
  }, [])

  /** Zoom to `z` keeping document point (dx, dy) under client point (cx, cy). */
  const placeAt = useCallback(
    (z: number, dx: number, dy: number, cx: number, cy: number) => {
      const vp = viewRef.current
      const st = stageRef.current
      if (!vp || !st) return
      autoFit.current = null // every manual zoom (buttons, keys, wheel, pinch) lands here
      applyZoom(z)
      const r = st.getBoundingClientRect()
      vp.scrollLeft += r.left + dx * z - cx
      vp.scrollTop += r.top + dy * z - cy
    },
    [applyZoom],
  )

  /** Zoom around a client point (default: the middle of the view) and commit it to React. */
  const zoomTo = useCallback(
    (z: number, at?: { x: number; y: number }) => {
      const vp = viewRef.current
      const st = stageRef.current
      if (!vp || !st) return
      z = clampZoom(z)
      const v = vp.getBoundingClientRect()
      const cx = at?.x ?? v.left + vp.clientWidth / 2
      const cy = at?.y ?? v.top + vp.clientHeight / 2
      const r = st.getBoundingClientRect()
      const z0 = zoomRef.current
      placeAt(z, (cx - r.left) / z0, (cy - r.top) / z0, cx, cy)
      setZoomState(z)
    },
    [placeAt],
  )

  const fitZoom = useCallback(() => {
    const vp = viewRef.current
    const e = engine.current
    if (!vp || !e || vp.clientWidth < 64 || vp.clientHeight < 64) return 1
    const pad = phone ? 16 : 32
    return clampZoom(Math.min((vp.clientWidth - pad) / e.w, (vp.clientHeight - pad) / e.h))
  }, [phone])

  /** After a new or opened picture: 100% on desktops, fit (never enlarged) on touch layouts. */
  const resetView = useCallback(() => {
    const z = form === 'desktop' ? 1 : Math.min(1, fitZoom())
    autoFit.current = form === 'desktop' ? null : 1
    applyZoom(z)
    setZoomState(z)
    viewRef.current?.scrollTo(0, 0)
  }, [form, fitZoom, applyZoom])

  // Keep a fitted picture fitted when the view changes size (rotation, split view, the window
  // opening at size 0 during its animation). Not mid-stroke and not while typing text, where the
  // on-screen keyboard resizes the view.
  useEffect(() => {
    const vp = viewRef.current
    if (!vp || typeof ResizeObserver === 'undefined') return
    let w = -1
    let h = -1
    const ro = new ResizeObserver(() => {
      if (vp.clientWidth === w && vp.clientHeight === h) return
      w = vp.clientWidth
      h = vp.clientHeight
      const cap = autoFit.current
      if (cap === null || engine.current?.drawing || textAtRef.current) return
      const z = Math.min(cap, fitZoom())
      if (Math.abs(z - zoomRef.current) < 0.001) return
      applyZoom(z)
      setZoomState(z)
    })
    ro.observe(vp)
    return () => ro.disconnect()
  }, [fitZoom, applyZoom])

  /* ------------------------------------------------------------- engine */

  // One engine per canvas, created once: effects can run again (StrictMode, a remount) and a
  // fresh engine would blank the picture while the document still says "Edited". It is
  // disposed only when the window is really closed (closeWin removes it before the unmount).
  useLayoutEffect(() => {
    const fresh = !engine.current || engine.current.main !== mainRef.current
    const e = fresh ? new PaintEngine(mainRef.current!, overRef.current!) : engine.current!
    engine.current = e
    e.onChange = (h, edited) => {
      setHist(h)
      if (edited) setDirty(true)
    }
    e.onPick = (hex, slot) => {
      if (slot === 'primary') setPrimary(hex)
      else setSecondary(hex)
      setTool(prevTool.current) // like the classic painters: back to the tool you came from
    }
    e.onText = p => {
      if (!rootRef.current) return
      setTextAt({ ...p, family: getComputedStyle(rootRef.current).fontFamily })
    }
    if (fresh) e.reset(DOC_W, DOC_H)
    return () => {
      if (wm.get().wins[winId]) return
      e.dispose()
      if (engine.current === e) engine.current = null
    }
  }, [winId])

  // Initial view, once the engine exists and the window body has its size (once: not on effect re-runs).
  const viewed = useRef(false)
  useLayoutEffect(() => {
    if (viewed.current) return
    viewed.current = true
    resetView()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useLayoutEffect(() => {
    const e = engine.current
    if (!e) return
    const k = sizeKeyFor(tool)
    e.style = {
      tool,
      size: k ? sizes[k] : 1,
      fill,
      primary,
      secondary,
      // Pattern 0 is solid: plain colour is the same pixels, minus the per-pixel pattern work.
      pattern: kind === 'retro' && pattern > 0 ? pattern : -1,
      aliased: theme.id === 'retro' || theme.id === 'exp',
      pencilFlip: kind === 'retro',
    }
  }, [tool, sizes, fill, primary, secondary, pattern, kind, theme.id])

  // Bounded memory: 12 undo steps (5 in lite mode) and a pixel budget.
  useEffect(() => {
    engine.current?.setLimits(perf === 'lite' ? 5 : 12, perf === 'lite' ? 12 << 20 : 40 << 20)
  }, [perf])

  // The 1-bit look starts from black ink on white paper.
  const lastKind = useRef(kind)
  useEffect(() => {
    if (lastKind.current === kind) return
    lastKind.current = kind
    if (kind === 'retro') {
      setPrimary('#000000')
      setSecondary('#ffffff')
    } else setPrimary(p => (kind === 'modern' && p === '#000000' ? MODERN[0].hex : kind === 'classic' && p === MODERN[0].hex ? '#000000' : p))
  }, [kind])

  /* -------------------------------------------------------------- input */

  useEffect(() => {
    const st = stageRef.current!
    const vp = viewRef.current!
    const fingers = new Map<number, { x: number; y: number }>()
    let drawId: number | null = null
    let rect = st.getBoundingClientRect()
    let pinch: { d0: number; z0: number; dx: number; dy: number } | null = null
    // Fill, pick and text act on a finger's *tap* (lift without moving), not on touch-down,
    // because the touch may turn out to be the first finger of a pinch.
    let tap: { id: number; x: number; y: number } | null = null
    let wheelTimer: ReturnType<typeof setTimeout> | undefined
    const capture = (id: number) => {
      try {
        st.setPointerCapture(id)
      } catch {
        /* the pointer is already gone */
      }
    }

    const toDoc = (x: number, y: number): Pt => {
      const e = engine.current!
      return { x: ((x - rect.left) * e.w) / rect.width, y: ((y - rect.top) * e.h) / rect.height }
    }
    const showPos = (p: Pt | null) => {
      const el = posRef.current
      if (el) el.textContent = p ? `${Math.floor(p.x)}, ${Math.floor(p.y)}` : ''
    }
    const middle = () => {
      const [a, b] = [...fingers.values()]
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }
    }

    const down = (ev: PointerEvent) => {
      const e = engine.current
      if (!e || busyRef.current || (ev.target as HTMLElement).closest('.paint-text')) return
      if (ev.pointerType === 'touch') {
        fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY })
        if (fingers.size === 2) {
          // The first finger's stroke (or tap) was really the start of a pan/pinch: drop it.
          tap = null
          if (drawId !== null) {
            e.cancel()
            drawId = null
          }
          const m = middle()
          rect = st.getBoundingClientRect()
          const z0 = zoomRef.current
          pinch = { d0: m.d, z0, dx: (m.x - rect.left) / z0, dy: (m.y - rect.top) / z0 }
          capture(ev.pointerId)
          return
        }
        if (fingers.size > 2) return
      } else if (ev.button !== 0 && ev.button !== 2) return
      if (drawId !== null) return
      ev.preventDefault()
      // A click outside an open text box finishes it (and starts nothing else).
      if (textAtRef.current) {
        commitText.current()
        vp.focus({ preventScroll: true })
        return
      }
      vp.focus({ preventScroll: true })
      if (ev.pointerType === 'touch' && TAP_TOOLS.has(e.style.tool)) {
        tap = { id: ev.pointerId, x: ev.clientX, y: ev.clientY }
        return
      }
      rect = st.getBoundingClientRect()
      if (e.begin(toDoc(ev.clientX, ev.clientY), ev.button, ev.shiftKey)) {
        drawId = ev.pointerId
        capture(ev.pointerId)
      }
    }

    const move = (ev: PointerEvent) => {
      const e = engine.current
      if (!e) return
      if (tap?.id === ev.pointerId && Math.abs(ev.clientX - tap.x) + Math.abs(ev.clientY - tap.y) > 12) tap = null
      if (ev.pointerType === 'touch' && fingers.has(ev.pointerId)) {
        fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY })
        if (pinch && fingers.size >= 2) {
          const m = middle()
          placeAt(clampZoom((pinch.z0 * m.d) / pinch.d0), pinch.dx, pinch.dy, m.x, m.y)
          return
        }
      }
      if (ev.pointerId === drawId) {
        const list = ev.getCoalescedEvents?.()
        const src = list && list.length ? list : [ev]
        const pts = src.map(c => toDoc(c.clientX, c.clientY))
        e.move(pts, ev.shiftKey)
        showPos(pts[pts.length - 1])
      } else if (drawId === null && !pinch && ev.pointerType !== 'touch' && posRef.current) {
        rect = st.getBoundingClientRect()
        showPos(toDoc(ev.clientX, ev.clientY))
      }
    }

    const up = (ev: PointerEvent) => {
      if (ev.pointerType === 'touch') {
        fingers.delete(ev.pointerId)
        if (pinch && fingers.size < 2) {
          pinch = null
          setZoomState(zoomRef.current)
        }
      }
      if (tap?.id === ev.pointerId) {
        const t = tap
        tap = null
        rect = st.getBoundingClientRect()
        engine.current?.begin(toDoc(t.x, t.y), 0)
      }
      if (ev.pointerId === drawId) {
        drawId = null
        engine.current?.end()
      }
    }

    const cancel = (ev: PointerEvent) => {
      fingers.delete(ev.pointerId)
      if (tap?.id === ev.pointerId) tap = null
      if (pinch && fingers.size < 2) {
        pinch = null
        setZoomState(zoomRef.current)
      }
      if (ev.pointerId === drawId) {
        drawId = null
        engine.current?.cancel()
      }
    }

    // Ctrl/⌘ + wheel (and trackpad pinch, which arrives as ctrl+wheel) zooms around the pointer.
    const wheel = (ev: WheelEvent) => {
      if (!ev.ctrlKey && !ev.metaKey) return
      ev.preventDefault()
      const r = st.getBoundingClientRect()
      const z0 = zoomRef.current
      placeAt(clampZoom(z0 * Math.exp(-ev.deltaY * 0.01)), (ev.clientX - r.left) / z0, (ev.clientY - r.top) / z0, ev.clientX, ev.clientY)
      clearTimeout(wheelTimer)
      wheelTimer = setTimeout(() => setZoomState(zoomRef.current), 150)
    }

    // The right button draws with the second colour, so no context menus over the picture.
    const noMenu = (ev: Event) => ev.preventDefault()
    const leave = () => showPos(null)

    st.addEventListener('pointerdown', down)
    st.addEventListener('pointermove', move)
    st.addEventListener('pointerup', up)
    st.addEventListener('pointercancel', cancel)
    st.addEventListener('pointerleave', leave)
    vp.addEventListener('contextmenu', noMenu)
    vp.addEventListener('wheel', wheel, { passive: false })
    return () => {
      clearTimeout(wheelTimer)
      st.removeEventListener('pointerdown', down)
      st.removeEventListener('pointermove', move)
      st.removeEventListener('pointerup', up)
      st.removeEventListener('pointercancel', cancel)
      st.removeEventListener('pointerleave', leave)
      vp.removeEventListener('contextmenu', noMenu)
      vp.removeEventListener('wheel', wheel)
    }
  }, [placeAt])

  /* --------------------------------------------------------------- text */

  const commitText = useRef(() => {})
  commitText.current = () => {
    const at = textAtRef.current
    if (!at) return
    textAtRef.current = null // idempotent: Enter and the blur that follows both land here
    const value = textRef.current?.value ?? ''
    engine.current?.text(at, value, `${sizes.text}px ${at.family}`, primary)
    setTextAt(null)
  }

  /* -------------------------------------------------------- file actions */

  const maxSide = perf === 'lite' ? 1600 : 2560
  const loadedArg = useRef<string | null>(null)

  const newDoc = () => {
    const e = engine.current
    if (!e) return
    setTextAt(null)
    e.reset(DOC_W, DOC_H)
    setDoc({ fileId: null, name: null, w: DOC_W, h: DOC_H })
    setDirty(false)
    resetView()
    loadedArg.current = null
    saveWindowArgs(winId, { file: undefined })
  }

  /** Put a decoded picture in the window. `fileId` is null when it is not (yet) a Paint-writable file. */
  const show = (d: Awaited<ReturnType<typeof decode>>, fileId: string | null, name: string | null, edited: boolean) => {
    const e = engine.current
    if (!e) return d.release()
    setTextAt(null)
    e.load(d.src, d.w, d.h)
    d.release()
    setDoc({ fileId, name, w: d.w, h: d.h })
    setDirty(edited)
    resetView()
  }

  const openFile = async (id: string) => {
    const node = getNode(id)
    if (!node || !isImage(node)) {
      notify({ title: 'Can’t open this file', body: 'It is not a picture, or it is no longer there.', icon: 'paint' })
      return
    }
    setBusy('Opening…')
    try {
      const blob = await readBlob(id)
      if (!blob) throw new Error('empty')
      const d = await decode(blob, maxSide)
      if (d.scaled) {
        // Saving would overwrite the original with a smaller copy: make it a new picture instead.
        show(d, null, normalizeName(node.name), true)
        notify({ title: 'Picture scaled down', body: `Opened at ${d.w} × ${d.h} to save memory. Saving makes a new picture.`, icon: 'paint' })
        loadedArg.current = null
        saveWindowArgs(winId, { file: undefined })
      } else {
        show(d, id, node.name, false)
        loadedArg.current = id
        saveWindowArgs(winId, { file: id })
      }
    } catch {
      notify({ title: 'Can’t open this picture', body: node.name, icon: 'paint' })
    } finally {
      setBusy(null)
    }
  }

  const importFile = async (f: File) => {
    setBusy('Opening…')
    try {
      show(await decode(f, maxSide), null, normalizeName(f.name), true)
      loadedArg.current = null
      saveWindowArgs(winId, { file: undefined })
    } catch {
      notify({ title: 'Can’t open this picture', body: f.name, icon: 'paint' })
    } finally {
      setBusy(null)
    }
  }

  /** Write the picture as PNG to an existing file (`id`) or a new one in Pictures. */
  const writeTo = async (id: string | undefined, name: string): Promise<boolean> => {
    const e = engine.current
    if (!e) return false
    setBusy('Saving…')
    try {
      const blob = await e.toBlob()
      const target = id ?? (await createFile(PICS, name, blob)).id
      if (id) await writeFile(id, blob)
      const node = getNode(target)
      setDoc(d => ({ ...d, fileId: target, name: node?.name ?? name }))
      setDirty(false)
      loadedArg.current = target // our own save must not reload the picture
      saveWindowArgs(winId, { file: target })
      return true
    } catch (err) {
      notify({ title: 'Couldn’t save the picture', body: err instanceof Error ? err.message : String(err), icon: 'paint' })
      return false
    } finally {
      setBusy(null)
    }
  }

  const save = async (then?: () => void) => {
    const d = docRef.current
    const node = d.fileId ? getNode(d.fileId) : undefined
    if (node && !node.trashed && node.mime === 'image/png') {
      if (await writeTo(node.id, node.name)) then?.()
    } else setDialog({ kind: 'save', then })
  }

  const saveAs = (raw: string, then?: () => void) => {
    const name = normalizeName(raw)
    const existing = children(PICS).find(n => n.kind === 'file' && n.name.toLowerCase() === name.toLowerCase())
    const go = async (id?: string) => {
      setDialog(null)
      if (await writeTo(id, existing?.name ?? name)) then?.()
    }
    if (existing && existing.id !== docRef.current.fileId)
      setDialog({
        kind: 'ask',
        title: `“${existing.name}” already exists. Replace it?`,
        body: 'A picture with this name is already in Pictures. Replacing it overwrites it.',
        buttons: [{ label: 'Cancel' }, { label: 'Replace', variant: 'danger', run: () => void go(existing.id) }],
      })
    else void go(existing?.id)
  }

  /** Run `action` now, or after asking about unsaved changes. */
  const guard = (action: () => void) => {
    if (!dirtyRef.current) return action()
    const dont = { label: 'Don’t Save', run: action }
    const cancel = { label: 'Cancel' }
    const yes = { label: 'Save', variant: 'primary' as const, run: () => void save(action) }
    setDialog({
      kind: 'ask',
      title: `Save changes to “${displayName(docRef.current.name)}”?`,
      body: 'Your changes will be lost if you don’t save them.',
      buttons: style === 'mac' ? [dont, cancel, yes] : [yes, dont, cancel],
    })
  }

  const download = async () => {
    const e = engine.current
    if (!e) return
    const url = URL.createObjectURL(await e.toBlob())
    const a = document.createElement('a')
    a.href = url
    a.download = `${displayName(docRef.current.name).replace(/\.\w+$/, '')}.png`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const ditherPicture = async () => {
    const e = engine.current
    if (!e || busyRef.current) return
    setBusy('Dithering…')
    try {
      const src = await createImageBitmap(e.main)
      const r = await dither(src, { w: e.w, h: e.h })
      src.close()
      const out = await createImageBitmap(r.blob)
      engine.current?.apply(out)
      out.close()
      notify({ title: 'Dithered to 1-bit', body: `${e.w} × ${e.h} in ${Math.round(r.ms)} ms (${r.engine === 'wasm' ? 'WebAssembly' : 'JavaScript'}).`, icon: 'paint' })
    } catch {
      notify({ title: 'Couldn’t dither the picture', icon: 'paint' })
    } finally {
      setBusy(null)
    }
  }

  /* ------------------------------------------------------------ actions */

  const pickTool = useCallback((t: Tool) => {
    setTool(cur => {
      if (t === 'picker' && cur !== 'picker') prevTool.current = cur
      return t
    })
  }, [])
  const onSize = useCallback((k: SizeKey, v: number) => setSizes(s => ({ ...s, [k]: v })), [])
  const onColor = useCallback((hex: string, slot: 'primary' | 'secondary') => (slot === 'primary' ? setPrimary(hex) : setSecondary(hex)), [])
  const swap = useCallback(() => {
    setPrimary(secondary)
    setSecondary(primary)
  }, [primary, secondary])

  const stepZoom = (dir: 1 | -1) => {
    const z = zoomRef.current
    const next = dir > 0 ? ZOOMS.find(v => v > z * 1.001) : ZOOMS.findLast(v => v < z * 0.999)
    if (next) zoomTo(next)
  }
  const bumpSize = (dir: 1 | -1) => {
    const k = sizeKeyFor(tool)
    if (!k) return
    const list: readonly number[] = SIZES[k]
    const i = list.indexOf(sizes[k])
    onSize(k, list[Math.min(list.length - 1, Math.max(0, (i < 0 ? 0 : i) + dir))])
  }

  const undo = useCallback(() => engine.current?.undo(), [])
  const redo = useCallback(() => engine.current?.redo(), [])

  /** Everything menus and shortcuts can do, refreshed every render so callbacks never go stale. */
  const actions = {
    guard,
    newDoc: () => guard(newDoc),
    open: () => guard(() => setDialog({ kind: 'open' })),
    importPick: () => guard(() => fileRef.current?.click()),
    openFile,
    save: (then?: () => void) => void save(then),
    saveAs: () => setDialog({ kind: 'save' }),
    download: () => void download(),
    undo,
    redo,
    clear: () => engine.current?.clear(),
    flip: (horizontal: boolean) => engine.current?.flip(horizontal),
    invert: () => engine.current?.invert(),
    dither: () => void ditherPicture(),
    zoomIn: () => stepZoom(1),
    zoomOut: () => stepZoom(-1),
    actual: () => zoomTo(1),
    fit: () => {
      zoomTo(fitZoom())
      autoFit.current = Infinity
      viewRef.current?.scrollTo(0, 0)
    },
    tool: pickTool,
    swap,
    bumpSize,
    editColors: () => {
      const el = colorRef.current
      if (!el) return
      try {
        el.showPicker()
      } catch {
        el.click()
      }
    },
  }
  const act = useRef(actions)
  act.current = actions

  /* -------------------------------------------------------- close guard */

  // Closing the window (title bar, shortcut, taskbar, Quit, Close All) with unsaved changes asks
  // first, with the same Save / Don't Save / Cancel question as New and Open. `closeAsk` is the
  // pending answer: "Don't Save" and a finished save allow the close, anything else keeps it open.
  const closeAsk = useRef<((ok: boolean) => void) | null>(null)
  const closeGuard = useCallback((): boolean | Promise<boolean> => {
    if (!dirtyRef.current) return true
    focus(winId) // a minimized window comes back so the question can be seen
    closeAsk.current?.(false)
    return new Promise<boolean>(resolve => {
      const done = (ok: boolean) => {
        if (closeAsk.current === done) closeAsk.current = null
        resolve(ok)
      }
      closeAsk.current = done
      act.current.guard(() => done(true))
    })
  }, [winId])
  useCloseGuard(winId, closeGuard)
  // The question (or the Save dialog it led to) went away without an answer that closes: Cancel,
  // Escape, a cancelled or failed save. Close only if the picture did get saved meanwhile.
  useEffect(() => {
    if (!dialog && !busy) closeAsk.current?.(!dirtyRef.current)
  }, [dialog, busy])

  // Follow `args.file`: session restore, "open with", or another app re-targeting this window.
  const argFile = typeof args?.file === 'string' ? args.file : null
  useEffect(() => {
    if (!argFile || argFile === loadedArg.current || argFile === docRef.current.fileId) return
    loadedArg.current = argFile
    void act.current.openFile(argFile)
  }, [argFile])

  /* -------------------------------------------------------------- menus */

  useWindowMenus(
    winId,
    useMemo<MenuSpec[]>(() => {
      const a = () => act.current
      const menus: MenuSpec[] = [
        {
          label: 'File',
          items: [
            { label: 'New', onSelect: () => a().newDoc() },
            { label: 'Open…', shortcut: shortcutLabel('o', style), onSelect: () => a().open() },
            { label: 'Import from Computer…', onSelect: () => a().importPick() },
            { type: 'separator' },
            { label: 'Save', shortcut: shortcutLabel('s', style), onSelect: () => a().save() },
            { label: 'Save As…', shortcut: shortcutLabel('s', style, { shift: true }), onSelect: () => a().saveAs() },
            { label: 'Download', onSelect: () => a().download() },
          ],
        },
        {
          label: 'Edit',
          items: [
            { label: 'Undo', shortcut: shortcutLabel('z', style), disabled: !hist.canUndo, onSelect: () => a().undo() },
            { label: 'Redo', shortcut: style === 'mac' ? shortcutLabel('z', style, { shift: true }) : shortcutLabel('y', style), disabled: !hist.canRedo, onSelect: () => a().redo() },
            { type: 'separator' },
            { label: 'Clear Picture', onSelect: () => a().clear() },
          ],
        },
        {
          label: 'View',
          items: [
            { label: 'Zoom In', shortcut: '+', onSelect: () => a().zoomIn() },
            { label: 'Zoom Out', shortcut: '−', onSelect: () => a().zoomOut() },
            { label: 'Actual Size', shortcut: '0', checked: zoom === 1, onSelect: () => a().actual() },
            { label: 'Fit in Window', onSelect: () => a().fit() },
          ],
        },
        {
          label: 'Image',
          items: [
            { label: 'Flip Horizontal', onSelect: () => a().flip(true) },
            { label: 'Flip Vertical', onSelect: () => a().flip(false) },
            { label: 'Invert Colors', onSelect: () => a().invert() },
            { type: 'separator' },
            { label: 'Dither to 1-Bit', onSelect: () => a().dither() },
          ],
        },
        {
          label: 'Tools',
          items: TOOLS.map(t => ({ label: t.label, shortcut: t.key.toUpperCase(), checked: t.id === tool, onSelect: () => a().tool(t.id) })),
        },
      ]
      if (kind !== 'retro')
        menus.push({
          label: 'Colors',
          items: [
            { label: 'Edit Colors…', onSelect: () => a().editColors() },
            { label: 'Swap Colors', shortcut: 'X', onSelect: () => a().swap() },
          ],
        })
      return menus
    }, [style, hist.canUndo, hist.canRedo, zoom, tool, kind]),
  )

  const title = displayName(doc.name)
  useWindowTitle(winId, title)

  /* ----------------------------------------------------------- keyboard */

  const onKeyDown = (ev: RKeyboardEvent) => {
    const t = ev.target as HTMLElement
    if (t.closest('input, textarea, select, .paint-modal')) return
    const a = act.current
    const k = ev.key.toLowerCase()
    if (ev.metaKey || ev.ctrlKey) {
      if (ev.altKey) return
      const run = k === 'z' ? (ev.shiftKey ? a.redo : a.undo) : k === 'y' ? a.redo : k === 's' ? (ev.shiftKey ? a.saveAs : () => a.save()) : k === 'o' ? a.open : null
      if (run) {
        ev.preventDefault()
        run()
      }
      return
    }
    if (ev.altKey) return
    const toolKey = TOOLS.find(x => x.key === k)
    if (toolKey) a.tool(toolKey.id)
    else if (k === '+' || k === '=') a.zoomIn()
    else if (k === '-' || k === '_') a.zoomOut()
    else if (k === '0') a.actual()
    else if (k === 'x') a.swap()
    else if (k === '[') a.bumpSize(-1)
    else if (k === ']') a.bumpSize(1)
    else if (k === 'escape') engine.current?.cancel()
    else return
    ev.preventDefault()
  }

  /** While a text box is open, choosing its colour or size must not blur (and so commit) it. */
  const keepTextOpen = (ev: RMouseEvent) => {
    const t = ev.target as HTMLElement
    if (textAtRef.current && t.closest('.paint-opts, .paint-palette') && !t.closest('input')) ev.preventDefault()
  }

  /* ------------------------------------------------------------- render */

  const sizeKey = sizeKeyFor(tool)
  return (
    <div ref={rootRef} className="paint-root" data-kind={kind} data-form={phone ? 'phone' : undefined} onKeyDown={onKeyDown} onMouseDownCapture={keepTextOpen}>
      <aside className="paint-side" aria-label="Tools and options">
        <Tools tool={tool} onTool={pickTool} vertical={!phone} undo={touch || phone ? hist : null} onUndo={undo} onRedo={redo} />
        <Options tool={tool} sizeKey={sizeKey} value={sizeKey ? sizes[sizeKey] : 0} fill={fill} onSize={onSize} onFill={setFill} hint={phone ? hintFor(tool, kind, touch) : undefined} />
      </aside>

      <div ref={viewRef} className="paint-view" tabIndex={0} aria-label="Drawing area">
        <div ref={stageRef} className="paint-stage" data-tool={tool}>
          <canvas ref={mainRef} className="paint-canvas" role="img" aria-label={`Picture, ${doc.w} by ${doc.h} pixels`} />
          <canvas ref={overRef} className="paint-over" aria-hidden="true" />
          {textAt && (
            <input
              ref={textRef}
              className="paint-text"
              aria-label="Text to add"
              autoFocus
              spellCheck={false}
              autoComplete="off"
              style={
                {
                  left: `${(textAt.x / doc.w) * 100}%`,
                  top: `${(textAt.y / doc.h) * 100}%`,
                  fontFamily: textAt.family,
                  // Unitless size: paint.css derives the font size (kept at 16px or more on touch, see there).
                  '--paint-ts': sizes.text,
                  color: primary,
                } as CSSProperties
              }
              onInput={e => (e.currentTarget.style.width = `${Math.max(4, e.currentTarget.value.length + 2)}ch`)}
              onKeyDown={e => {
                e.stopPropagation()
                if (e.key === 'Enter') {
                  e.preventDefault()
                  commitText.current()
                } else if (e.key === 'Escape') {
                  e.preventDefault()
                  textAtRef.current = null
                  setTextAt(null)
                }
              }}
              onBlur={() => commitText.current()}
            />
          )}
        </div>
      </div>

      <Palette kind={kind} primary={primary} secondary={secondary} pattern={pattern} onColor={onColor} onPattern={setPattern} onSwap={swap} colorRef={colorRef} />

      {!phone && (
        <StatusBar>
          <StatusCell>{hintFor(tool, kind, touch)}</StatusCell>
          <StatusCell>
            <span ref={posRef} className="paint-pos" aria-hidden="true" />
          </StatusCell>
          <StatusCell>
            {doc.w} × {doc.h}
          </StatusCell>
          <StatusCell>{Math.round(zoom * 100)}%</StatusCell>
          {dirty && <StatusCell>Edited</StatusCell>}
        </StatusBar>
      )}

      {busy && (
        <div className="paint-busy" role="status">
          {busy}
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={e => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void importFile(f)
        }}
      />

      {dialog?.kind === 'open' && (
        <OpenDialog
          touch={touch}
          onCancel={() => setDialog(null)}
          onOpen={id => {
            setDialog(null)
            void openFile(id)
          }}
          onImport={() => {
            setDialog(null)
            fileRef.current?.click()
          }}
        />
      )}
      {dialog?.kind === 'save' && (
        <SaveDialog
          initial={doc.name ? displayName(doc.name) : freeBase('Untitled')}
          onCancel={() => setDialog(null)}
          onSave={name => saveAs(name, dialog.then)}
        />
      )}
      {dialog?.kind === 'ask' && <AskDialog {...dialog} onClose={() => setDialog(null)} />}
    </div>
  )
}

/* ================================================================ tools */

const Tools = memo(function Tools({ tool, onTool, vertical, undo, onUndo, onRedo }: { tool: Tool; onTool(t: Tool): void; vertical: boolean; undo: History | null; onUndo(): void; onRedo(): void }) {
  return (
    <div className="os-toolbar paint-tools" role="toolbar" aria-label="Tools" aria-orientation={vertical ? 'vertical' : 'horizontal'}>
      {TOOLS.map(t => (
        <button
          key={t.id}
          type="button"
          className="os-toolbar-btn paint-tool"
          aria-pressed={t.id === tool}
          aria-label={t.label}
          title={`${t.label} (${t.key.toUpperCase()})`}
          onClick={() => onTool(t.id)}
        >
          {TOOL_GLYPHS[t.id]}
        </button>
      ))}
      {undo && (
        <>
          <span className="os-toolbar-sep paint-tools-sep" aria-hidden="true" />
          <button type="button" className="os-toolbar-btn paint-tool" aria-label="Undo" title="Undo" disabled={!undo.canUndo} onClick={onUndo}>
            <UndoGlyph />
          </button>
          <button type="button" className="os-toolbar-btn paint-tool" aria-label="Redo" title="Redo" disabled={!undo.canRedo} onClick={onRedo}>
            <RedoGlyph />
          </button>
        </>
      )}
    </div>
  )
})

const FILLS: readonly { id: FillMode; label: string }[] = [
  { id: 'outline', label: 'Outline' },
  { id: 'both', label: 'Outline and fill' },
  { id: 'fill', label: 'Filled' },
]

const Options = memo(function Options({ tool, sizeKey, value, fill, onSize, onFill, hint }: { tool: Tool; sizeKey: SizeKey | null; value: number; fill: FillMode; onSize(k: SizeKey, v: number): void; onFill(f: FillMode): void; hint?: string }) {
  const shape = tool === 'rect' || tool === 'ellipse'
  const list: readonly number[] = sizeKey ? SIZES[sizeKey] : []
  return (
    <div className="paint-opts" data-empty={!sizeKey || undefined}>
      {!sizeKey && hint && <p className="os-hint paint-opts-hint">{hint}</p>}
      {sizeKey && (
        <div className="os-toolbar paint-opt-group" role="toolbar" aria-label={sizeKey === 'text' ? 'Text size' : sizeKey === 'line' ? 'Line width' : 'Size'}>
          {list.map((s, i) => (
            <button key={s} type="button" className="os-toolbar-btn paint-opt" aria-pressed={s === value} aria-label={`${s} pixels`} title={`${s} px`} onClick={() => onSize(sizeKey, s)}>
              {sizeKey === 'text' ? (
                <span className="paint-opt-num">{s}</span>
              ) : (
                <SizeGlyph kind={sizeKey === 'line' ? 'bar' : sizeKey === 'eraser' ? 'square' : 'dot'} size={sizeKey === 'line' ? s : Math.round(2 + (i / (list.length - 1)) * 12)} />
              )}
            </button>
          ))}
        </div>
      )}
      {shape && (
        <div className="os-toolbar paint-opt-group" data-fill role="toolbar" aria-label="Fill style">
          {FILLS.map(f => (
            <button key={f.id} type="button" className="os-toolbar-btn paint-opt" aria-pressed={f.id === fill} aria-label={f.label} title={f.label} onClick={() => onFill(f.id)}>
              {FILL_GLYPHS[f.id]}
            </button>
          ))}
        </div>
      )}
    </div>
  )
})

/* ============================================================== palette */

const Palette = memo(function Palette({
  kind,
  primary,
  secondary,
  pattern,
  onColor,
  onPattern,
  onSwap,
  colorRef,
}: {
  kind: PaletteKind
  primary: string
  secondary: string
  pattern: number
  onColor(hex: string, slot: 'primary' | 'secondary'): void
  onPattern(i: number): void
  onSwap(): void
  colorRef: RefObject<HTMLInputElement | null>
}) {
  // Touch: long-press a swatch for a menu. Mouse: right-click sets the second colour directly.
  const ctx = useMemo(
    () =>
      contextMenuHandlers(
        ({ target }) => {
          const hex = target.closest<HTMLElement>('[data-hex]')?.dataset.hex
          if (!hex) return null
          return [
            { label: 'Use as First Color', onSelect: () => onColor(hex, 'primary') },
            { label: 'Use as Second Color', onSelect: () => onColor(hex, 'secondary') },
          ]
        },
        { title: 'Color' },
      ),
    [onColor],
  )
  const pointer = useRef('mouse')
  const hexOf = (el: EventTarget) => (el as HTMLElement).closest<HTMLElement>('[data-hex]')?.dataset.hex
  const swatchEvents = {
    onPointerDown: (e: RPointerEvent) => {
      pointer.current = e.pointerType
      ctx.onPointerDown(e)
    },
    onPointerMove: ctx.onPointerMove,
    onPointerUp: ctx.onPointerUp,
    onPointerCancel: ctx.onPointerCancel,
    onContextMenu: (e: RMouseEvent) => {
      const hex = hexOf(e.target)
      if (pointer.current === 'mouse' && hex) {
        e.preventDefault()
        onColor(hex, 'secondary')
      } else ctx.onContextMenu(e)
    },
    onClick: (e: RMouseEvent) => {
      if (ctx.consumedClick()) return
      const hex = hexOf(e.target)
      if (hex) onColor(hex, 'primary')
    },
  }
  const swatches = kind === 'retro' ? RETRO_INK : kind === 'classic' ? CLASSIC : MODERN
  return (
    <div className="paint-palette" role="group" aria-label="Colors">
      <button
        type="button"
        className="paint-current"
        aria-label={`First color ${colorName(primary)}, second color ${colorName(secondary)}. Swap colors`}
        title="Swap colors (X)"
        onClick={onSwap}
      >
        <span className="paint-cur paint-cur-2" style={{ background: secondary }} />
        <span className="paint-cur paint-cur-1" style={{ background: primary }} />
      </button>
      <div className="paint-swatches" data-set={kind} {...swatchEvents}>
        {swatches.map(sw => (
          <button
            key={sw.hex}
            type="button"
            className="paint-swatch"
            data-hex={sw.hex}
            aria-pressed={sw.hex === primary.toLowerCase()}
            aria-label={sw.name}
            title={sw.name}
            style={{ '--sw': sw.hex } as CSSProperties}
          />
        ))}
      </div>
      {kind === 'retro' ? (
        <div className="paint-patterns" role="radiogroup" aria-label="Pattern">
          {PATTERNS.map((p, i) => (
            <button
              key={p.name}
              type="button"
              role="radio"
              className="paint-pattern"
              aria-checked={i === pattern}
              aria-label={p.name}
              title={p.name}
              style={{ '--pat': `url(${patternUrl(i)})` } as CSSProperties}
              onClick={() => onPattern(i)}
            />
          ))}
        </div>
      ) : (
        <label className="paint-well" title="Custom color">
          <input ref={colorRef} type="color" value={primary} aria-label="Custom color" onChange={e => onColor(e.target.value, 'primary')} />
          {kind === 'modern' && <span className="paint-well-ring" aria-hidden="true" />}
        </label>
      )}
    </div>
  )
})

/* ============================================================== dialogs */

function Modal({ label, alert, onCancel, onSubmit, children: body }: { label: string; alert?: boolean; onCancel(): void; onSubmit?(): void; children: ReactNode }) {
  return (
    <div className="paint-modal" onPointerDown={e => e.target === e.currentTarget && onCancel()}>
      <form
        className="os-dialog paint-dialog"
        role={alert ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={label}
        onSubmit={e => {
          e.preventDefault()
          onSubmit?.()
        }}
        onKeyDown={e => {
          if (e.key === 'Escape') {
            e.stopPropagation()
            onCancel()
          }
        }}
      >
        {body}
      </form>
    </div>
  )
}

function OpenDialog({ touch, onOpen, onImport, onCancel }: { touch: boolean; onOpen(id: string): void; onImport(): void; onCancel(): void }) {
  const all = useFolder(PICS)
  const pics = useMemo(() => all.filter(n => n.kind === 'file' && isImage(n)), [all])
  const [sel, setSel] = useState<string | null>(pics[0]?.id ?? null)
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    box.current?.querySelector<HTMLElement>('.os-list, .os-btn[data-variant="primary"]')?.focus()
  }, [])
  const i = pics.findIndex(n => n.id === sel)
  return (
    <Modal label={`${id}-t`} onCancel={onCancel} onSubmit={() => sel && onOpen(sel)}>
      <div ref={box} className="os-dialog-message paint-open">
        <h3 className="paint-dialog-title" id={`${id}-t`}>
          Open a picture
        </h3>
        {pics.length ? (
          <List
            label="Pictures"
            className="os-list paint-open-list"
            aria-activedescendant={sel ? `${id}-${sel}` : undefined}
            onKeyDown={e => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                const n = pics[Math.min(pics.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))]
                if (n) {
                  setSel(n.id)
                  document.getElementById(`${id}-${n.id}`)?.scrollIntoView({ block: 'nearest' })
                }
              } else if (e.key === 'Enter' && sel) {
                e.preventDefault()
                onOpen(sel)
              }
            }}
          >
            {pics.map(n => (
              <ListItem
                key={n.id}
                id={`${id}-${n.id}`}
                icon="image"
                label={n.name}
                detail={formatSize(n.size)}
                selected={n.id === sel}
                onClick={() => (touch ? onOpen(n.id) : setSel(n.id))}
                onDoubleClick={() => onOpen(n.id)}
              />
            ))}
          </List>
        ) : (
          <p className="os-hint">No pictures in Pictures yet. Save one from Paint, or open one from your computer.</p>
        )}
      </div>
      <div className="os-dialog-actions paint-dialog-actions">
        <Button onClick={onImport}>From Computer…</Button>
        <span className="paint-spacer" />
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!sel}>
          Open
        </Button>
      </div>
    </Modal>
  )
}

function SaveDialog({ initial, onSave, onCancel }: { initial: string; onSave(name: string): void; onCancel(): void }) {
  const [v, setV] = useState(initial)
  const ref = useRef<HTMLInputElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])
  return (
    <Modal label={`${id}-t`} onCancel={onCancel} onSubmit={() => v.trim() && onSave(v)}>
      <div className="os-dialog-message">
        <label className="os-field">
          <span className="os-label" id={`${id}-t`}>
            Save picture as
          </span>
          <Input ref={ref} value={v} onChange={e => setV(e.target.value)} spellCheck={false} autoComplete="off" />
          <span className="os-hint">Saved as a PNG in Pictures.</span>
        </label>
      </div>
      <div className="os-dialog-actions paint-dialog-actions">
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!v.trim()}>
          Save
        </Button>
      </div>
    </Modal>
  )
}

function AskDialog({ title, body, buttons, onClose }: Ask & { onClose(): void }) {
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    box.current?.querySelector<HTMLElement>('.os-btn[data-variant="primary"], .os-btn[data-variant="danger"]')?.focus()
  }, [])
  return (
    <Modal label={`${id}-t`} alert onCancel={onClose}>
      <div className="os-dialog-message">
        <h3 className="paint-dialog-title" id={`${id}-t`}>
          {title}
        </h3>
        {body && <p className="os-hint">{body}</p>}
      </div>
      <div ref={box} className="os-dialog-actions paint-dialog-actions">
        {buttons.map(b => (
          <Button
            key={b.label}
            variant={b.variant ?? 'default'}
            onClick={() => {
              onClose()
              b.run?.()
            }}
          >
            {b.label}
          </Button>
        ))}
      </div>
    </Modal>
  )
}
