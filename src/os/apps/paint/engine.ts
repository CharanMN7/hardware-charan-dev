/**
 * Paint's drawing engine: plain canvas code, no React. The App feeds it pointer
 * points straight from native events; nothing here touches React state while
 * a stroke is in progress.
 *
 * Two canvases, both the size of the document:
 * - `main` holds the picture. Its context is CPU-backed (`willReadFrequently`)
 *   because the picture is read back often: undo regions, flood fill, picker.
 * - `over` is a transparent layer on top. Strokes and shape previews are drawn
 *   there and composited into `main` once, on pointer-up. That gives the exact
 *   dirty rectangle of each action before `main` changes (so undo stores only
 *   that region), makes cancelling a stroke free (a second finger turning the
 *   stroke into a pinch just clears the layer), and keeps shape previews off
 *   the picture.
 *
 * Undo keeps at most `limits.steps` regions (12, or 5 in lite mode) and at
 * most `limits.bytes` of pixels. Each step holds one ImageData: the "before"
 * pixels while it is undoable, swapped for the "after" pixels when undone.
 *
 * Retro and exp draw aliased (whole pixels only, like the painters they copy):
 * strokes are rasterised to row spans and filled with fillRect, so 1-bit
 * patterns stay crisp and the flood fill never meets anti-aliased fringes.
 * OS 7 and new os stroke anti-aliased paths with midpoint smoothing.
 */
import { hexToRgb, packColor, patternBit, PATTERNS, rgbToHex } from './palettes'

export type Tool = 'pencil' | 'brush' | 'eraser' | 'line' | 'rect' | 'ellipse' | 'bucket' | 'picker' | 'text'
export type FillMode = 'outline' | 'fill' | 'both'
export interface Pt { x: number; y: number }
export interface History { canUndo: boolean; canRedo: boolean }

export interface Style {
  tool: Tool
  /** Brush/eraser diameter or line width, in document pixels. */
  size: number
  fill: FillMode
  primary: string
  secondary: string
  /** Index into PATTERNS used by brush, bucket and filled shapes (retro); -1 = plain colour. */
  pattern: number
  /** Whole-pixel drawing (retro, exp). */
  aliased: boolean
  /** Classic Mac pencil: a stroke that starts on the ink colour draws in the paper colour. */
  pencilFlip: boolean
}

/** Document-pixel bounds; x1/y1 are exclusive. */
interface Box { x0: number; y0: number; x1: number; y1: number }
interface Step { x: number; y: number; data: ImageData }
type Paint = string | CanvasPattern

interface Stroke {
  tool: Tool
  aa: boolean
  size: number
  stamp: Stamp
  ink: Paint
  /** Fill for "filled" shapes and the brush. */
  paint: Paint
  /** Fill under an outline ("both"). */
  under: Paint
  sx: number; sy: number
  /** Last point and last midpoint (anti-aliased smoothing). */
  lx: number; ly: number
  mx: number; my: number
  box: Box
  /** Bounds of the shape preview currently on the overlay. */
  prev: Box | null
}

const box0 = (): Box => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity })
function grow(b: Box, x0: number, y0: number, x1: number, y1: number) {
  if (x0 < b.x0) b.x0 = x0
  if (y0 < b.y0) b.y0 = y0
  if (x1 > b.x1) b.x1 = x1
  if (y1 > b.y1) b.y1 = y1
}
const union = (b: Box, o: Box | null) => o && grow(b, o.x0, o.y0, o.x1, o.y1)

/* ===================================================== aliased raster */

/** A brush footprint as row spans: rows[2v]..rows[2v+1] (exclusive) are covered in row v. */
interface Stamp { size: number; off: number; rows: Int16Array }
const stampCache = new Map<string, Stamp>()

function stamp(kind: 'disc' | 'square', size: number): Stamp {
  const key = kind + size
  let s = stampCache.get(key)
  if (s) return s
  const rows = new Int16Array(size * 2)
  const r = size / 2
  for (let v = 0; v < size; v++) {
    if (kind === 'square') {
      rows[2 * v] = 0
      rows[2 * v + 1] = size
      continue
    }
    const dy = v + 0.5 - r
    let u0 = size
    let u1 = 0
    for (let u = 0; u < size; u++) {
      const dx = u + 0.5 - r
      if (dx * dx + dy * dy <= r * r) {
        if (u < u0) u0 = u
        u1 = u + 1
      }
    }
    rows[2 * v] = u0
    rows[2 * v + 1] = Math.max(u0, u1)
  }
  s = { size, off: size >> 1, rows }
  stampCache.set(key, s)
  return s
}

// Row-span scratch buffers, grown on demand and shared by every Paint window.
let spanL = new Int32Array(512)
let spanR = new Int32Array(512)

/**
 * Sweep `st` along the Bresenham line (x0,y0)→(x1,y1) and fill the union with
 * one fillRect per row. The sweep of a convex footprint along a line is convex,
 * so each row is a single span: a 300 px fast stroke with a 24 px brush is
 * ~320 fillRects instead of 7 000 stamps.
 */
function stampLine(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, st: Stamp): Box {
  const top = Math.min(y0, y1) - st.off
  const n = Math.abs(y1 - y0) + st.size
  if (spanL.length < n) {
    spanL = new Int32Array(n * 2)
    spanR = new Int32Array(n * 2)
  }
  spanL.fill(0x7fffffff, 0, n)
  spanR.fill(-0x7fffffff, 0, n)
  const dx = Math.abs(x1 - x0)
  const dy = -Math.abs(y1 - y0)
  const sx = x0 < x1 ? 1 : -1
  const sy = y0 < y1 ? 1 : -1
  let err = dx + dy
  let x = x0
  let y = y0
  for (;;) {
    const bx = x - st.off
    const by = y - st.off - top
    for (let v = 0; v < st.size; v++) {
      const l = bx + st.rows[2 * v]
      const r = bx + st.rows[2 * v + 1]
      if (l < spanL[by + v]) spanL[by + v] = l
      if (r > spanR[by + v]) spanR[by + v] = r
    }
    if (x === x1 && y === y1) break
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      x += sx
    }
    if (e2 <= dx) {
      err += dx
      y += sy
    }
  }
  let minX = Infinity
  let maxX = -Infinity
  for (let i = 0; i < n; i++) {
    const l = spanL[i]
    const r = spanR[i]
    if (r <= l) continue
    ctx.fillRect(l, top + i, r - l, 1)
    if (l < minX) minX = l
    if (r > maxX) maxX = r
  }
  return { x0: minX, y0: top, x1: maxX, y1: top + n }
}

/** Per-row [left, right) spans of the ellipse inscribed in a W×H pixel box whose left edge is x0 (row 0 = top row). */
function ellipseRows(x0: number, W: number, H: number): Int32Array {
  const a = W / 2
  const b = H / 2
  const cx = x0 + a
  const out = new Int32Array(H * 2)
  for (let r = 0; r < H; r++) {
    const t = (r + 0.5 - b) / b
    const k = 1 - t * t
    const half = k > 0 ? a * Math.sqrt(k) : 0
    let L = Math.round(cx - half)
    let R = Math.round(cx + half)
    if (R <= L) {
      L = Math.floor(cx - 0.5)
      R = L + 1
    }
    out[2 * r] = L
    out[2 * r + 1] = R
  }
  return out
}

/* ============================================================ engine */

export class PaintEngine {
  readonly main: HTMLCanvasElement
  readonly over: HTMLCanvasElement
  private mc: CanvasRenderingContext2D
  private oc: CanvasRenderingContext2D
  style: Style = { tool: 'pencil', size: 4, fill: 'outline', primary: '#000000', secondary: '#ffffff', pattern: -1, aliased: false, pencilFlip: false }
  private undos: Step[] = []
  private redos: Step[] = []
  private limits = { steps: 12, bytes: 40 << 20 }
  private s: Stroke | null = null
  private pat: { key: string; p: CanvasPattern } | null = null

  /** Every change to the picture (`edited`) or to what undo/redo can do. */
  onChange: (h: History, edited: boolean) => void = () => {}
  onPick: (hex: string, slot: 'primary' | 'secondary') => void = () => {}
  onText: (p: Pt) => void = () => {}

  constructor(main: HTMLCanvasElement, over: HTMLCanvasElement) {
    this.main = main
    this.over = over
    this.mc = main.getContext('2d', { alpha: false, willReadFrequently: true })!
    this.oc = over.getContext('2d')!
  }

  get w() { return this.main.width }
  get h() { return this.main.height }
  get drawing() { return this.s !== null }
  get history(): History { return { canUndo: this.undos.length > 0, canRedo: this.redos.length > 0 } }

  /* ---------------------------------------------------------- document */

  /** A blank document. Resizing a canvas also frees its old backing store. */
  reset(w: number, h: number, paper = '#ffffff') {
    this.s = null
    this.main.width = this.over.width = w
    this.main.height = this.over.height = h
    this.mc.fillStyle = paper
    this.mc.fillRect(0, 0, w, h)
    this.undos = []
    this.redos = []
    this.pat = null
    this.emit(false)
  }

  /** Replace the document with a picture (already decoded at its final size). */
  load(src: CanvasImageSource, w: number, h: number) {
    this.reset(w, h)
    this.mc.drawImage(src, 0, 0, w, h)
  }

  setLimits(steps: number, bytes: number) {
    this.limits = { steps, bytes }
    if (this.trim()) this.emit(false)
  }

  toBlob(type = 'image/png'): Promise<Blob> {
    return new Promise((res, rej) => this.main.toBlob(b => (b ? res(b) : rej(new Error('Could not encode the picture'))), type))
  }

  /** Release pixel memory now (the window is closing). */
  dispose() {
    this.s = null
    this.undos = []
    this.redos = []
    this.pat = null
    this.main.width = this.main.height = this.over.width = this.over.height = 0
  }

  /* ----------------------------------------------------------- strokes */

  /** Start an action at `p` (document px). Returns true if a drag follows (stroke or shape). */
  begin(p: Pt, button: number, shift = false): boolean {
    if (this.s) this.cancel()
    const st = this.style
    const second = button === 2
    const fg = second ? st.secondary : st.primary
    const bg = second ? st.primary : st.secondary
    const ix = Math.floor(p.x)
    const iy = Math.floor(p.y)
    const inside = ix >= 0 && iy >= 0 && ix < this.w && iy < this.h
    switch (st.tool) {
      case 'picker':
        if (inside) this.onPick(this.pixel(ix, iy), second ? 'secondary' : 'primary')
        return false
      case 'bucket':
        if (inside) this.fill(ix, iy, fg, bg)
        return false
      case 'text':
        if (inside) this.onText({ x: ix, y: iy })
        return false
    }
    const pat = st.pattern >= 0 ? this.pattern(st.pattern, fg, bg) : null
    let ink: Paint = fg
    if (st.tool === 'pencil' && st.pencilFlip && inside && this.pixel(ix, iy) === fg.toLowerCase()) ink = bg
    if (st.tool === 'eraser') ink = st.secondary
    if (st.tool === 'brush') ink = pat ?? fg
    const size = st.tool === 'pencil' ? 1 : Math.max(1, Math.round(st.size))
    const s: Stroke = {
      tool: st.tool,
      aa: !st.aliased && st.tool !== 'pencil',
      size,
      stamp: st.tool === 'eraser' ? stamp('square', size) : stamp('disc', size),
      ink,
      paint: pat ?? fg,
      under: pat ?? bg,
      sx: p.x, sy: p.y, lx: p.x, ly: p.y, mx: p.x, my: p.y,
      box: box0(),
      prev: null,
    }
    this.s = s
    if (st.tool === 'line' || st.tool === 'rect' || st.tool === 'ellipse') this.shape(p, shift)
    else this.dab(p)
    return true
  }

  /** Pointer moved; `pts` are the coalesced points since the last event. */
  move(pts: Pt[], shift = false) {
    const s = this.s
    if (!s || !pts.length) return
    if (s.tool === 'line' || s.tool === 'rect' || s.tool === 'ellipse') return this.shape(pts[pts.length - 1], shift)
    if (!s.aa) {
      this.oc.fillStyle = s.ink
      for (const p of pts) {
        const x = Math.floor(p.x)
        const y = Math.floor(p.y)
        const lx = Math.floor(s.lx)
        const ly = Math.floor(s.ly)
        if (x === lx && y === ly) continue
        union(s.box, stampLine(this.oc, lx, ly, x, y, s.stamp))
        s.lx = p.x
        s.ly = p.y
      }
      return
    }
    // Anti-aliased: quadratic curves through the midpoints, all points of this event in one path.
    const oc = this.oc
    this.strokeStyle(s)
    const pad = s.size / 2 + 2
    oc.beginPath()
    oc.moveTo(s.mx, s.my)
    let any = false
    for (const p of pts) {
      if (Math.abs(p.x - s.lx) + Math.abs(p.y - s.ly) < 0.75) continue
      const nx = (s.lx + p.x) / 2
      const ny = (s.ly + p.y) / 2
      oc.quadraticCurveTo(s.lx, s.ly, nx, ny)
      grow(s.box, Math.min(s.mx, s.lx, nx) - pad, Math.min(s.my, s.ly, ny) - pad, Math.max(s.mx, s.lx, nx) + pad, Math.max(s.my, s.ly, ny) + pad)
      s.mx = nx
      s.my = ny
      s.lx = p.x
      s.ly = p.y
      any = true
    }
    if (any) oc.stroke()
  }

  /** Pointer released: composite the overlay into the picture as one undo step. */
  end() {
    const s = this.s
    if (!s) return
    if (s.aa && (s.tool === 'brush' || s.tool === 'eraser') && (s.mx !== s.lx || s.my !== s.ly)) {
      this.strokeStyle(s)
      this.oc.beginPath()
      this.oc.moveTo(s.mx, s.my)
      this.oc.lineTo(s.lx, s.ly)
      this.oc.stroke()
      const pad = s.size / 2 + 2
      grow(s.box, Math.min(s.mx, s.lx) - pad, Math.min(s.my, s.ly) - pad, Math.max(s.mx, s.lx) + pad, Math.max(s.my, s.ly) + pad)
    }
    this.s = null
    this.commit(s.box)
  }

  /** Drop the stroke in progress (e.g. a second finger started a pinch). */
  cancel() {
    const s = this.s
    if (!s) return
    this.s = null
    const b = this.clamp(s.box)
    if (b) this.oc.clearRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0)
  }

  private strokeStyle(s: Stroke) {
    const oc = this.oc
    oc.lineWidth = s.size
    oc.lineCap = s.tool === 'eraser' ? 'square' : 'round'
    oc.lineJoin = 'round'
    oc.strokeStyle = s.ink
    oc.fillStyle = s.ink
  }

  /** First touch of a freehand stroke. */
  private dab(p: Pt) {
    const s = this.s!
    const oc = this.oc
    if (!s.aa) {
      oc.fillStyle = s.ink
      const x = Math.floor(p.x)
      const y = Math.floor(p.y)
      union(s.box, stampLine(oc, x, y, x, y, s.stamp))
      return
    }
    this.strokeStyle(s)
    const r = s.size / 2
    if (s.tool === 'eraser') oc.fillRect(p.x - r, p.y - r, s.size, s.size)
    else {
      oc.beginPath()
      oc.arc(p.x, p.y, r, 0, Math.PI * 2)
      oc.fill()
    }
    grow(s.box, p.x - r - 2, p.y - r - 2, p.x + r + 2, p.y + r + 2)
  }

  /* ------------------------------------------------------------ shapes */

  private shape(p: Pt, shift: boolean) {
    const s = this.s!
    const oc = this.oc
    if (s.prev) {
      const b = this.clamp(s.prev)
      if (b) oc.clearRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0)
    }
    let dx = p.x - s.sx
    let dy = p.y - s.sy
    if (shift) {
      // Line: snap to 45°. Rectangle/ellipse: square/circle.
      const ax = Math.abs(dx)
      const ay = Math.abs(dy)
      if (s.tool === 'line' && ax > 2 * ay) dy = 0
      else if (s.tool === 'line' && ay > 2 * ax) dx = 0
      else {
        const d = Math.max(ax, ay)
        dx = Math.sign(dx || 1) * d
        dy = Math.sign(dy || 1) * d
      }
    }
    const x0 = Math.floor(s.sx)
    const y0 = Math.floor(s.sy)
    const x1 = Math.floor(s.sx + dx)
    const y1 = Math.floor(s.sy + dy)
    const t = s.size
    let b: Box
    if (s.tool === 'line') {
      if (!s.aa) {
        oc.fillStyle = s.ink
        b = stampLine(oc, x0, y0, x1, y1, s.stamp)
      } else {
        // Odd widths sit on pixel centres, even widths on pixel edges: crisp horizontal/vertical lines.
        const o = t % 2 ? 0.5 : 0
        this.strokeStyle(s)
        oc.beginPath()
        oc.moveTo(x0 + o, y0 + o)
        oc.lineTo(x1 + o, y1 + o)
        oc.stroke()
        b = { x0: Math.min(x0, x1) - t - 2, y0: Math.min(y0, y1) - t - 2, x1: Math.max(x0, x1) + t + 3, y1: Math.max(y0, y1) + t + 3 }
      }
    } else {
      const L = Math.min(x0, x1)
      const T = Math.min(y0, y1)
      const W = Math.abs(x1 - x0) + 1
      const H = Math.abs(y1 - y0) + 1
      b = s.tool === 'rect' ? this.rect(L, T, W, H, s) : this.ellipse(L, T, W, H, s)
    }
    s.prev = b
    s.box = { ...b }
  }

  /** Rectangles are axis-aligned whole pixels in every mode: fillRect only, always crisp. */
  private rect(x: number, y: number, W: number, H: number, s: Stroke): Box {
    const oc = this.oc
    const mode = this.style.fill
    const t = s.size
    if (mode !== 'outline') {
      oc.fillStyle = mode === 'fill' ? s.paint : s.under
      oc.fillRect(x, y, W, H)
    }
    if (mode !== 'fill') {
      oc.fillStyle = s.ink
      if (W <= 2 * t || H <= 2 * t) oc.fillRect(x, y, W, H)
      else {
        oc.fillRect(x, y, W, t)
        oc.fillRect(x, y + H - t, W, t)
        oc.fillRect(x, y + t, t, H - 2 * t)
        oc.fillRect(x + W - t, y + t, t, H - 2 * t)
      }
    }
    return { x0: x, y0: y, x1: x + W, y1: y + H }
  }

  private ellipse(x: number, y: number, W: number, H: number, s: Stroke): Box {
    const oc = this.oc
    const mode = this.style.fill
    const t = s.size
    if (s.aa) {
      const cx = x + W / 2
      const cy = y + H / 2
      if (mode !== 'outline') {
        oc.fillStyle = mode === 'fill' ? s.paint : s.under
        oc.beginPath()
        oc.ellipse(cx, cy, W / 2, H / 2, 0, 0, Math.PI * 2)
        oc.fill()
      }
      if (mode !== 'fill') {
        this.strokeStyle(s)
        oc.beginPath()
        oc.ellipse(cx, cy, Math.max(0.5, (W - t) / 2), Math.max(0.5, (H - t) / 2), 0, 0, Math.PI * 2)
        oc.stroke()
      }
      return { x0: x - 2, y0: y - 2, x1: x + W + 2, y1: y + H + 2 }
    }
    const outer = ellipseRows(x, W, H)
    if (mode !== 'outline') {
      oc.fillStyle = mode === 'fill' ? s.paint : s.under
      for (let r = 0; r < H; r++) oc.fillRect(outer[2 * r], y + r, outer[2 * r + 1] - outer[2 * r], 1)
    }
    if (mode !== 'fill') {
      oc.fillStyle = s.ink
      const iw = W - 2 * t
      const ih = H - 2 * t
      const inner = iw > 0 && ih > 0 ? ellipseRows(x + t, iw, ih) : null
      for (let r = 0; r < H; r++) {
        const L = outer[2 * r]
        const R = outer[2 * r + 1]
        const ir = r - t
        const hasInner = inner && ir >= 0 && ir < ih
        const iL = hasInner ? inner[2 * ir] : R
        const iR = hasInner ? inner[2 * ir + 1] : L
        if (iR <= iL) {
          oc.fillRect(L, y + r, R - L, 1)
          continue
        }
        // Reach each neighbouring row's edge so thin outlines stay connected near the poles.
        let le = Math.max(iL, L + 1)
        let rs = Math.min(iR, R - 1)
        if (r > 0) {
          le = Math.max(le, outer[2 * r - 2])
          rs = Math.min(rs, outer[2 * r - 1])
        }
        if (r < H - 1) {
          le = Math.max(le, outer[2 * r + 2])
          rs = Math.min(rs, outer[2 * r + 3])
        }
        if (le >= rs) oc.fillRect(L, y + r, R - L, 1)
        else {
          oc.fillRect(L, y + r, le - L, 1)
          oc.fillRect(rs, y + r, R - rs, 1)
        }
      }
    }
    return { x0: x, y0: y, x1: x + W, y1: y + H }
  }

  /* -------------------------------------------------------- fill, pick */

  pixel(x: number, y: number): string {
    const d = this.mc.getImageData(x, y, 1, 1).data
    return rgbToHex(d[0], d[1], d[2])
  }

  /**
   * Scanline flood fill, tolerance 0, on a Uint32Array view of the picture.
   * A visited mask keeps it finite even when the fill equals the target, and
   * only the filled bounds are written back and kept for undo.
   */
  private fill(sx: number, sy: number, fg: string, bg: string) {
    const { w, h } = this
    const img = this.mc.getImageData(0, 0, w, h)
    const px = new Uint32Array(img.data.buffer)
    const target = px[sy * w + sx]
    const pat = this.style.pattern >= 0 ? PATTERNS[this.style.pattern].bits : null
    const ink = packColor(fg)
    const paper = packColor(bg)
    if (!pat && ink === target) return
    const seen = new Uint8Array(w * h)
    const stack: number[] = [sx, sy]
    let minX = sx
    let maxX = sx
    let minY = sy
    let maxY = sy
    while (stack.length) {
      const y = stack.pop()!
      const x = stack.pop()!
      const row = y * w
      if (seen[row + x] || px[row + x] !== target) continue
      let l = x
      let r = x
      while (l > 0 && !seen[row + l - 1] && px[row + l - 1] === target) l--
      while (r < w - 1 && !seen[row + r + 1] && px[row + r + 1] === target) r++
      seen.fill(1, row + l, row + r + 1)
      if (l < minX) minX = l
      if (r > maxX) maxX = r
      if (y < minY) minY = y
      if (y > maxY) maxY = y
      for (let ny = y - 1; ny <= y + 1; ny += 2) {
        if (ny < 0 || ny >= h) continue
        const nrow = ny * w
        let open = false
        for (let i = l; i <= r; i++) {
          const ok = !seen[nrow + i] && px[nrow + i] === target
          if (ok && !open) stack.push(i, ny)
          open = ok
        }
      }
    }
    const bw = maxX - minX + 1
    const bh = maxY - minY + 1
    const before = new ImageData(bw, bh)
    const bpx = new Uint32Array(before.data.buffer)
    for (let y = 0; y < bh; y++) {
      const src = (minY + y) * w + minX
      bpx.set(px.subarray(src, src + bw), y * bw)
      for (let x = 0; x < bw; x++) {
        const i = src + x
        if (seen[i]) px[i] = pat ? (patternBit(pat, minX + x, minY + y) ? ink : paper) : ink
      }
    }
    this.mc.putImageData(img, 0, 0, minX, minY, bw, bh)
    this.push({ x: minX, y: minY, data: before })
  }

  /** An 8×8 CanvasPattern for pattern `i` in fg/bg, reused while the colours stay the same. */
  private pattern(i: number, fg: string, bg: string): CanvasPattern {
    const key = `${i}${fg}${bg}`
    if (this.pat?.key === key) return this.pat.p
    const c = document.createElement('canvas')
    c.width = c.height = 8
    const ctx = c.getContext('2d')!
    const img = ctx.createImageData(8, 8)
    const px = new Uint32Array(img.data.buffer)
    const ink = packColor(fg)
    const paper = packColor(bg)
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) px[y * 8 + x] = patternBit(PATTERNS[i].bits, x, y) ? ink : paper
    ctx.putImageData(img, 0, 0)
    const p = this.oc.createPattern(c, 'repeat')!
    this.pat = { key, p }
    return p
  }

  /* -------------------------------------------------------------- text */

  /** Draw one line of text with its top-left at `p`. Aliased themes get hard 1-bit edges. */
  text(p: Pt, str: string, font: string, color: string) {
    if (!str.trim()) return
    const oc = this.oc
    oc.save()
    oc.font = font
    oc.textBaseline = 'top'
    oc.fillStyle = color
    const m = oc.measureText(str)
    const b: Box = {
      x0: Math.floor(p.x - m.actualBoundingBoxLeft) - 2,
      y0: Math.floor(p.y - m.actualBoundingBoxAscent) - 2,
      x1: Math.ceil(p.x + m.actualBoundingBoxRight) + 2,
      y1: Math.ceil(p.y + m.actualBoundingBoxDescent) + 2,
    }
    oc.fillText(str, p.x, p.y)
    oc.restore()
    if (this.style.aliased) this.harden(b, color)
    this.commit(b)
  }

  /** Threshold the overlay's alpha in `box` to 0/255 (crisp text for the 1-bit look). */
  private harden(box: Box, color: string) {
    const b = this.clamp(box)
    if (!b) return
    const img = this.oc.getImageData(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0)
    const d = img.data
    const [r, g, bl] = hexToRgb(color)
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] >= 110) {
        d[i] = r
        d[i + 1] = g
        d[i + 2] = bl
        d[i + 3] = 255
      } else d[i + 3] = 0
    }
    this.oc.putImageData(img, b.x0, b.y0)
  }

  /* ---------------------------------------------------- whole-picture ops */

  clear() {
    this.whole(() => {
      this.mc.fillStyle = this.style.secondary
      this.mc.fillRect(0, 0, this.w, this.h)
    })
  }

  flip(horizontal: boolean) {
    this.whole(() => {
      const { w, h, oc } = this
      oc.save()
      oc.setTransform(horizontal ? -1 : 1, 0, 0, horizontal ? 1 : -1, horizontal ? w : 0, horizontal ? 0 : h)
      oc.drawImage(this.main, 0, 0)
      oc.restore()
      this.mc.drawImage(this.over, 0, 0)
      oc.clearRect(0, 0, w, h)
    })
  }

  invert() {
    this.whole(() => {
      const img = this.mc.getImageData(0, 0, this.w, this.h)
      const px = new Uint32Array(img.data.buffer)
      // XOR the colour channels, keep alpha: one op per pixel on either byte order.
      const mask = packColor('#ffffff') ^ packColor('#000000')
      for (let i = 0; i < px.length; i++) px[i] ^= mask
      this.mc.putImageData(img, 0, 0)
    })
  }

  /** Replace the picture with `src` (e.g. the dithered copy) as one undo step. */
  apply(src: CanvasImageSource) {
    this.whole(() => this.mc.drawImage(src, 0, 0, this.w, this.h))
  }

  private whole(op: () => void) {
    if (this.s) this.cancel()
    const before = this.mc.getImageData(0, 0, this.w, this.h)
    op()
    this.push({ x: 0, y: 0, data: before })
  }

  /* -------------------------------------------------------------- undo */

  undo() {
    this.swap(this.undos, this.redos)
  }

  redo() {
    this.swap(this.redos, this.undos)
  }

  /** Pop a step from `from`, put its pixels back, and keep the pixels it replaced on `to`. */
  private swap(from: Step[], to: Step[]) {
    if (this.s) this.cancel()
    const step = from.pop()
    if (!step) return
    const { x, y, data } = step
    const now = this.mc.getImageData(x, y, data.width, data.height)
    this.mc.putImageData(data, x, y)
    to.push({ x, y, data: now })
    this.emit(true)
  }

  private clamp(b: Box): Box | null {
    const x0 = Math.max(0, Math.floor(b.x0))
    const y0 = Math.max(0, Math.floor(b.y0))
    const x1 = Math.min(this.w, Math.ceil(b.x1))
    const y1 = Math.min(this.h, Math.ceil(b.y1))
    return x1 > x0 && y1 > y0 ? { x0, y0, x1, y1 } : null
  }

  private commit(box: Box) {
    const b = this.clamp(box)
    if (!b) return
    const w = b.x1 - b.x0
    const h = b.y1 - b.y0
    const before = this.mc.getImageData(b.x0, b.y0, w, h)
    this.mc.drawImage(this.over, b.x0, b.y0, w, h, b.x0, b.y0, w, h)
    this.oc.clearRect(b.x0, b.y0, w, h)
    this.push({ x: b.x0, y: b.y0, data: before })
  }

  private push(step: Step) {
    this.redos = []
    this.undos.push(step)
    this.trim()
    this.emit(true)
  }

  /** Enforce the step and byte caps, oldest first; the newest step always survives. */
  private trim(): boolean {
    let dropped = false
    const size = (list: Step[]) => list.reduce((n, s) => n + s.data.data.byteLength, 0)
    while (this.undos.length > this.limits.steps) {
      this.undos.shift()
      dropped = true
    }
    while (this.redos.length > this.limits.steps) {
      this.redos.shift()
      dropped = true
    }
    let bytes = size(this.undos) + size(this.redos)
    while (bytes > this.limits.bytes && this.undos.length + this.redos.length > 1) {
      const gone = (this.undos.length ? this.undos : this.redos).shift()!
      bytes -= gone.data.data.byteLength
      dropped = true
    }
    return dropped
  }

  private emit(edited: boolean) {
    this.onChange(this.history, edited)
  }
}
