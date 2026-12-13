import type { Part } from '@/data/parts'
import { drawPart, withoutShadows } from './drawings'

/**
 * Holograms for the Tron theme (from the parts cabinet artifact): a part's
 * drawing traced to its outlines with a Sobel edge filter over a softened
 * luminance map, plus a little of its bright fill, as a white alpha mask.
 * The theme lights it in the grid colour (CSS mask, or a canvas fill in 3D).
 */
export function trace(src: HTMLCanvasElement): HTMLCanvasElement {
  const w = src.width
  const h = src.height
  const n = w * h
  const d = src.getContext('2d')!.getImageData(0, 0, w, h).data
  const v = new Float32Array(n)
  const f = new Float32Array(n)
  const b = new Float32Array(n)
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const a = d[p + 3] / 255
    const l = (0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]) / 255
    v[i] = a * (0.45 + 0.55 * l)
    f[i] = a * (0.08 + 0.6 * Math.max(0, l - 0.6))
  }
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      b[i] = (v[i - w - 1] + v[i - w] + v[i - w + 1] + v[i - 1] + v[i] + v[i + 1] + v[i + w - 1] + v[i + w] + v[i + w + 1]) / 9
    }
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const cx = c.getContext('2d')!
  const img = cx.createImageData(w, h)
  const o = img.data
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const gx = b[i - w + 1] + 2 * b[i + 1] + b[i + w + 1] - b[i - w - 1] - 2 * b[i - 1] - b[i + w - 1]
      const gy = b[i + w - 1] + 2 * b[i + w] + b[i + w + 1] - b[i - w - 1] - 2 * b[i - w] - b[i - w + 1]
      const e = Math.min(1, Math.sqrt(gx * gx + gy * gy) * 1.6)
      const p = i * 4
      o[p] = o[p + 1] = o[p + 2] = 255
      o[p + 3] = Math.min(1, e + f[i]) * 255
    }
  cx.putImageData(img, 0, 0)
  return c
}

/** A part's hologram mask on its board: `k` × size; `fit` puts wide drawings on the square board. */
const canvases = new Map<string, HTMLCanvasElement>()
export function holoCanvas(p: Part, k: number, fit: boolean) {
  const key = `${p.id}|${k}|${fit}`
  let c = canvases.get(key)
  if (!c) canvases.set(key, (c = trace(withoutShadows(() => drawPart(p, k, fit)))))
  return c
}

const urls = new Map<string, { url: string; w: number; h: number }>()
export function holoUrl(p: Part, k: number, fit: boolean) {
  const key = `${p.id}|${k}|${fit}`
  let m = urls.get(key)
  if (!m) {
    const c = holoCanvas(p, k, fit)
    m = { url: c.toDataURL('image/png'), w: c.width, h: c.height }
    urls.set(key, m)
  }
  return m
}
