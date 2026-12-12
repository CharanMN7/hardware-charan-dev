/**
 * Image helpers that never hold a full-resolution photo in memory.
 * `imageSize` reads dimensions from the file header: an <img> that is not in
 * the document parses the header on load but only decodes pixels when painted.
 */
export function imageSize(blob: Blob): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve({ w: img.naturalWidth, h: img.naturalHeight })
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('This picture could not be read.'))
    }
    img.src = url
  })
}

/** Decode a picture straight to at most `max` px on its long side (no upscaling). */
export async function decodeFitted(blob: Blob, max: number): Promise<ImageBitmap> {
  const { w, h } = await imageSize(blob)
  const k = Math.min(1, max / Math.max(w, h))
  return createImageBitmap(blob, { resizeWidth: Math.max(1, Math.round(w * k)), resizeHeight: Math.max(1, Math.round(h * k)), resizeQuality: 'high' })
}
