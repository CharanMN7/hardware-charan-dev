/**
 * Picture thumbnails for the icon view, built to stay cheap:
 * - only for items that scroll into view (one shared IntersectionObserver),
 * - at most two decodes at a time, off the main thread (createImageBitmap),
 * - decoded straight to icon size and cached as small ImageBitmaps in a
 *   bounded LRU (evicted bitmaps are closed), so a folder of 12 MP photos
 *   costs a few hundred KB, not hundreds of MB,
 * - never in lite mode (the caller renders a plain icon instead).
 */
import { memo, useEffect, useRef, useState } from 'react'
import { readBlob, type FsNode } from '@os/core/fs'
import { Icon } from '@os/core/themes'

const MAX_ENTRIES = 72
const MAX_BYTES = 40 * 1024 * 1024
const cache = new Map<string, ImageBitmap>()
const inflight = new Map<string, Promise<ImageBitmap | null>>()

function remember(key: string, bmp: ImageBitmap) {
  cache.set(key, bmp)
  while (cache.size > MAX_ENTRIES) {
    const [k, old] = cache.entries().next().value as [string, ImageBitmap]
    cache.delete(k)
    old.close()
  }
}

/** Shrink a bitmap that came back too big (portrait images, or engines that ignore resize options). */
async function fit(bmp: ImageBitmap, px: number): Promise<ImageBitmap> {
  const k = px / Math.max(bmp.width, bmp.height)
  if (k >= 0.75) return bmp
  const w = Math.max(1, Math.round(bmp.width * k))
  const h = Math.max(1, Math.round(bmp.height * k))
  try {
    const small = await createImageBitmap(bmp, { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' })
    if (Math.max(small.width, small.height) <= px * 1.5) {
      bmp.close()
      return small
    }
    small.close()
  } catch {
    /* fall through to a canvas */
  }
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  return createImageBitmap(c)
}

async function build(node: FsNode, px: number): Promise<ImageBitmap | null> {
  // SVG blobs can't go through createImageBitmap in every engine; huge files aren't worth it.
  if (node.mime === 'image/svg+xml' || node.size > MAX_BYTES) return null
  const blob = await readBlob(node.id)
  if (!blob) return null
  // Tiny files (icons, pixel art) decode at their own size so they are never upscaled;
  // everything else decodes straight to thumbnail width.
  const first = blob.size < 96 * 1024 ? await createImageBitmap(blob) : await createImageBitmap(blob, { resizeWidth: px, resizeQuality: 'medium' })
  return fit(first, px)
}

function thumbnail(node: FsNode, px: number, key: string): Promise<ImageBitmap | null> {
  const hit = cache.get(key)
  if (hit) return Promise.resolve(hit)
  let p = inflight.get(key)
  if (!p) {
    p = build(node, px)
      .then(b => (b && remember(key, b), b))
      .catch(() => null)
      .finally(() => inflight.delete(key))
    inflight.set(key, p)
  }
  return p
}

/* ------------------------------------------------------------ queue */

interface Job { node: FsNode; px: number; key: string; done(b: ImageBitmap | null): void; cancelled: boolean }
const queue: Job[] = []
let running = 0

function pump() {
  while (running < 2 && queue.length) {
    const job = queue.shift()!
    if (job.cancelled) continue
    running++
    void thumbnail(job.node, job.px, job.key)
      .then(b => !job.cancelled && job.done(b))
      .finally(() => {
        running--
        pump()
      })
  }
}

/* ---------------------------------------------------------- visibility */

const watchers = new WeakMap<Element, () => void>()
let io: IntersectionObserver | null = null
function whenVisible(el: Element, cb: () => void) {
  io ??= new IntersectionObserver(
    entries => {
      for (const e of entries) {
        if (!e.isIntersecting) continue
        io!.unobserve(e.target)
        watchers.get(e.target)?.()
        watchers.delete(e.target)
      }
    },
    { rootMargin: '160px' },
  )
  watchers.set(el, cb)
  io.observe(el)
  return () => {
    watchers.delete(el)
    io?.unobserve(el)
  }
}

/* ---------------------------------------------------------- component */

/** A thumbnail drawn into a canvas; the plain icon shows until (or unless) one exists. */
export const Thumb = memo(function Thumb({ node, size }: { node: FsNode; size: number }) {
  const wrap = useRef<HTMLSpanElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const px = Math.round(size * Math.min(2, window.devicePixelRatio || 1))
  const key = `${node.id}:${node.modified}:${px}`
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const el = wrap.current
    const c = canvas.current
    if (!el || !c) return
    const draw = (b: ImageBitmap | null) => {
      if (!b) return setReady(false)
      c.width = b.width
      c.height = b.height
      c.getContext('2d')?.drawImage(b, 0, 0)
      setReady(true)
    }
    const cached = cache.get(key)
    if (cached) {
      cache.delete(key) // refresh LRU position
      cache.set(key, cached)
      draw(cached)
      return
    }
    const job: Job = { node, px, key, done: draw, cancelled: false }
    const stop = whenVisible(el, () => {
      queue.push(job)
      pump()
    })
    return () => {
      job.cancelled = true
      stop()
    }
  }, [key, node, px])

  return (
    <span ref={wrap} className="files-thumb" style={{ width: size, height: size }}>
      <canvas ref={canvas} hidden={!ready} style={{ maxWidth: size, maxHeight: size }} aria-hidden />
      {!ready && <Icon name="image" size={size} />}
    </span>
  )
})
