import { decodeFitted } from './image'
/**
 * 1-bit Atkinson dithering for the retro theme (custom photo wallpapers).
 * Runs in a short-lived worker with a 693-byte WASM module; see
 * src/workers/dither.worker.ts and docs/research/performance.md for numbers.
 */
export interface DitherResult { blob: Blob; ms: number; computeMs: number; engine: 'wasm' | 'js' }

export async function dither(source: Blob | ImageBitmap, size: { w: number; h: number }, opts: { threshold?: number; engine?: 'wasm' | 'js' } = {}): Promise<DitherResult> {
  // Cover-crop to the target size while decoding, so the worker never sees a full-size photo.
  // Never decode the full photo: fit it to ~2x the target first (cheap downscale on decode).
  const probe = source instanceof ImageBitmap ? source : await decodeFitted(source, Math.max(size.w, size.h) * 2)
  const k = Math.max(size.w / probe.width, size.h / probe.height)
  const sw = Math.round(size.w / k)
  const sh = Math.round(size.h / k)
  const sx = Math.round((probe.width - sw) / 2)
  const sy = Math.round((probe.height - sh) / 2)
  const bitmap = await createImageBitmap(probe, sx, sy, sw, sh, { resizeWidth: size.w, resizeHeight: size.h, resizeQuality: 'high' })
  if (!(source instanceof ImageBitmap)) probe.close()
  const worker = new Worker(new URL('../workers/dither.worker.ts', import.meta.url), { type: 'module' })
  try {
    return await new Promise<DitherResult>((resolve, reject) => {
      worker.onmessage = e => resolve(e.data as DitherResult)
      worker.onerror = e => reject(e)
      worker.postMessage({ bitmap, threshold: opts.threshold ?? 128, engine: opts.engine ?? 'wasm' }, [bitmap])
    })
  } finally {
    worker.terminate()
  }
}
