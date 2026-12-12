/// <reference lib="webworker" />
// Dithers an image to 1-bit off the main thread. WASM (AssemblyScript, 693 bytes)
// by default; a typed-array JS version exists for comparison and as a fallback.
// The worker is created per job and terminated afterwards, so WebAssembly
// memory (which can grow but never shrink) is always returned to the system.
import wasmUrl from '../wasm/dither.wasm?url'

type Req = { bitmap: ImageBitmap; threshold?: number; engine?: 'wasm' | 'js' }

let compileMs = 0
async function wasmAtkinson(data: Uint8ClampedArray, w: number, h: number, threshold: number) {
  const c0 = performance.now()
  const { instance } = await WebAssembly.instantiateStreaming(fetch(wasmUrl), {})
  compileMs = performance.now() - c0
  const mem = instance.exports.memory as WebAssembly.Memory
  const need = w * h * 6
  const have = mem.buffer.byteLength
  if (need > have) mem.grow(Math.ceil((need - have) / 65536))
  new Uint8Array(mem.buffer, 0, w * h * 4).set(data)
  ;(instance.exports.atkinson as (w: number, h: number, t: number) => void)(w, h, threshold)
  data.set(new Uint8Array(mem.buffer, 0, w * h * 4))
}

function jsAtkinson(data: Uint8ClampedArray, w: number, h: number, threshold: number) {
  const n = w * h
  const lum = new Int16Array(n)
  for (let i = 0, p = 0; i < n; i++, p += 4) lum[i] = ((data[p] * 299 + data[p + 1] * 587 + data[p + 2] * 114) / 1000) | 0
  const add = (i: number, e: number) => {
    const v = lum[i] + e
    lum[i] = v < -512 ? -512 : v > 767 ? 767 : v
  }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const old = lum[i]
      const nv = old < threshold ? 0 : 255
      const err = (old - nv) >> 3
      lum[i] = nv
      if (err) {
        if (x + 1 < w) add(i + 1, err)
        if (x + 2 < w) add(i + 2, err)
        if (y + 1 < h) {
          if (x > 0) add(i + w - 1, err)
          add(i + w, err)
          if (x + 1 < w) add(i + w + 1, err)
        }
        if (y + 2 < h) add(i + w + w, err)
      }
    }
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const v = lum[i]
    data[p] = data[p + 1] = data[p + 2] = v
    data[p + 3] = 255
  }
}

self.onmessage = async (e: MessageEvent<Req>) => {
  const { bitmap, threshold = 128, engine = 'wasm' } = e.data
  const w = bitmap.width
  const h = bitmap.height
  const canvas = new OffscreenCanvas(w, h)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  const img = ctx.getImageData(0, 0, w, h)
  const t0 = performance.now()
  let used = engine
  try {
    if (engine === 'wasm') await wasmAtkinson(img.data, w, h, threshold)
    else jsAtkinson(img.data, w, h, threshold)
  } catch {
    used = 'js'
    jsAtkinson(img.data, w, h, threshold)
  }
  const ms = performance.now() - t0
  ctx.putImageData(img, 0, 0)
  const blob = await canvas.convertToBlob({ type: 'image/png' })
  // ms = whole dither step; computeMs excludes fetching/compiling the WASM module.
  ;(self as unknown as Worker).postMessage({ blob, ms, computeMs: ms - (used === 'wasm' ? compileMs : 0), engine: used })
}
