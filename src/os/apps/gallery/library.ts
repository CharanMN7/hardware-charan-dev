/**
 * The photo library: one public index plus resized WebP copies in a Cloudflare
 * R2 bucket, shared by os.devsforfun.com and hardware.charan.dev. Adding a
 * photo (`npm run photos` in the hardware repo) needs no deploy of either site.
 */
export const PHOTOS_URL = 'https://photos.charan.dev'

/** This site's name in the index. */
const SITE = 'hardware'

export interface Photo {
  /** Content hash, so a photo's addresses never change meaning and can be cached for good. */
  id: string
  /** Pixel size of the largest copy. */
  w: number
  h: number
  /** Widths of the copies, ascending: <id>/<width>.webp */
  ws: number[]
  /** Average colour and a tiny blurred preview (data URI), shown until the photo arrives. */
  color: string
  blur: string
  alt: string
  title?: string
  album?: string
  /** YYYY-MM-DD */
  taken?: string
  /** The only site that shows it; without one, both do. */
  site?: string
}

const url = (p: Photo, w: number) => `${PHOTOS_URL}/${p.id}/${w}.webp`

/** `src`, `srcSet` and `sizes` for a photo drawn `width` CSS pixels wide: the browser takes the smallest copy that is sharp. */
export const source = (p: Photo, width: number) => ({
  sizes: `${Math.ceil(width)}px`,
  srcSet: p.ws.map(w => `${url(p, w)} ${w}w`).join(', '),
  src: url(p, p.ws.find(w => w >= width) ?? p.ws[p.ws.length - 1]),
})

let library: Promise<Photo[]> | null = null

/** The photos, newest first. Fetched once per visit; a failed try is not kept. */
export function loadLibrary(): Promise<Photo[]> {
  library ??= fetch(`${PHOTOS_URL}/index.json`)
    .then(r => {
      if (!r.ok) throw new Error(`photo index: ${r.status}`)
      return r.json() as Promise<{ photos: Photo[] }>
    })
    .then(d => d.photos.filter(p => !p.site || p.site === SITE))
    .catch(e => {
      library = null
      throw e
    })
  return library
}

const month = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** "Workbench · October 2026" */
export const caption = (p: Photo) => [p.album, p.taken && month.format(new Date(p.taken))].filter(Boolean).join(' · ')
