import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react'
import { saveWindowArgs, useWindowMenus, useWindowTitle } from '@os/core/appkit'
import { useEnv } from '@os/core/env'
import { Icon } from '@os/core/themes'
import type { AppProps, MenuItem, MenuSpec } from '@os/core/types'
import { Button, Range, Select, StatusBar, StatusCell, Toolbar, ToolbarButton, ToolbarGroup } from '@os/ui'
import { caption, loadLibrary, source, type Photo } from './library'
import './gallery.css'

/**
 * Gallery: the photo library as a wall of justified rows, and one photo at a
 * time over it (arrows, swipe, zoom).
 *
 * Rows are plain flexbox: every tile grows in proportion to its aspect ratio,
 * so a row's tiles share one height and nothing is measured or re-laid out.
 * Tiles show a tiny blurred preview; the browser fetches a copy of the right
 * size only as a tile nears the view (loading="lazy").
 */

const ALL = ''
const ROW = { min: 110, max: 340, start: 190, phone: 112 }

export default function Gallery({ winId, args }: AppProps) {
  const phone = useEnv('form') === 'phone'
  const [photos, setPhotos] = useState<Photo[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [album, setAlbum] = useState(ALL)
  const [row, setRow] = useState(ROW.start)
  const [openId, setOpenId] = useState<string | null>(typeof args?.photo === 'string' ? args.photo : null)
  const [zoomed, setZoomed] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const wall = useRef<HTMLDivElement>(null)
  const leaving = useRef<string | null>(null)

  const load = useCallback(() => {
    setFailed(false)
    loadLibrary().then(setPhotos, () => setFailed(true))
  }, [])
  useEffect(load, [load])

  const albums = useMemo(() => [...new Set((photos ?? []).flatMap(p => p.album ?? []))].sort(), [photos])
  const shown = useMemo(() => (photos ?? []).filter(p => album === ALL || p.album === album), [photos, album])
  const at = shown.findIndex(p => p.id === openId)
  const photo = at >= 0 ? shown[at] : null
  const prev = at > 0 ? shown[at - 1] : null
  const next = at >= 0 && at < shown.length - 1 ? shown[at + 1] : null

  const show = useCallback(
    (id: string | null) => {
      setOpenId(id)
      setZoomed(false)
      saveWindowArgs(winId, { photo: id ?? undefined })
    },
    [winId],
  )
  /** Back to the wall, at the photo that was open. */
  const back = useCallback(() => {
    leaving.current = openId
    show(null)
  }, [openId, show])
  // The wall is inert while a photo is open: the keys are caught at the root, and focus goes back to the tile after.
  useEffect(() => {
    if (photo) root.current?.focus({ preventScroll: true })
    else if (leaving.current) {
      const tile = wall.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(leaving.current)}"]`)
      leaving.current = null
      tile?.scrollIntoView({ block: 'nearest' })
      tile?.focus({ preventScroll: true })
    }
  }, [photo])

  // hardware.charan.dev: the address bar follows the window, like the site's other apps.
  useEffect(() => {
    if (location.pathname !== '/gallery') history.replaceState(null, '', `/gallery${location.search}`)
    return () => {
      if (location.pathname === '/gallery') history.replaceState(null, '', `/${location.search}`)
    }
  }, [])

  useWindowTitle(winId, photo?.title ?? (album || 'Gallery'))
  useWindowMenus(
    winId,
    useMemo<MenuSpec[]>(() => {
      const pick: MenuItem[] = [ALL, ...albums].map(a => ({
        label: a || 'All Photos',
        checked: a === album,
        onSelect: () => {
          setAlbum(a)
          show(null)
        },
      }))
      return [
        {
          label: 'View',
          items: [
            ...pick,
            { type: 'separator' },
            { label: 'Larger Thumbnails', disabled: row >= ROW.max, onSelect: () => setRow(r => Math.min(ROW.max, r + 50)) },
            { label: 'Smaller Thumbnails', disabled: row <= ROW.min, onSelect: () => setRow(r => Math.max(ROW.min, r - 50)) },
          ],
        },
        {
          label: 'Photo',
          items: [
            { label: 'Next', shortcut: '→', disabled: !next, onSelect: () => next && show(next.id) },
            { label: 'Previous', shortcut: '←', disabled: !prev, onSelect: () => prev && show(prev.id) },
            { label: zoomed ? 'Fit in Window' : 'Zoom In', shortcut: 'Z', disabled: !photo, onSelect: () => setZoomed(z => !z) },
            { type: 'separator' },
            { label: 'Back to Gallery', shortcut: 'Esc', disabled: !photo, onSelect: back },
          ],
        },
      ]
    }, [albums, album, row, photo, prev, next, zoomed, show, back]),
  )

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (photo) {
      const run: Record<string, (() => void) | undefined> = {
        // Zoomed in, the arrows scroll the photo.
        ArrowRight: zoomed ? undefined : () => next && show(next.id),
        ArrowLeft: zoomed ? undefined : () => prev && show(prev.id),
        Home: () => show(shown[0].id),
        End: () => show(shown[shown.length - 1].id),
        Escape: () => (zoomed ? setZoomed(false) : back()),
        z: () => setZoomed(z => !z),
      }
      const f = run[e.key]
      if (!f) return
      e.preventDefault()
      f()
    } else if (e.key.startsWith('Arrow')) {
      const to = neighbour(wall.current, e.key)
      if (!to) return
      e.preventDefault()
      to.focus()
    }
  }

  const height = phone ? ROW.phone : row
  return (
    <div className="gal-root" ref={root} tabIndex={-1} onKeyDown={onKeyDown} aria-busy={!photos && !failed}>
      {photo ? (
        <Toolbar label="Photo">
          <ToolbarButton sym="chevron-left" onClick={back}>
            Gallery
          </ToolbarButton>
          <ToolbarGroup label="Browse">
            <ToolbarButton sym="chevron-left" aria-label="Previous photo" disabled={!prev} onClick={() => prev && show(prev.id)} />
            <ToolbarButton sym="chevron-right" aria-label="Next photo" disabled={!next} onClick={() => next && show(next.id)} />
          </ToolbarGroup>
          <span className="gal-gap" />
          <span className="gal-count">
            {at + 1} of {shown.length}
          </span>
          <ToolbarButton sym={zoomed ? 'collapse' : 'expand'} aria-label={zoomed ? 'Fit in window' : 'Zoom in'} aria-pressed={zoomed} onClick={() => setZoomed(z => !z)} />
        </Toolbar>
      ) : (
        shown.length > 0 &&
        (albums.length > 0 || !phone) && (
          <Toolbar label="Gallery">
            {albums.length > 0 && (
              <Select value={album} onChange={e => setAlbum(e.target.value)} aria-label="Album">
                <option value={ALL}>All Photos</option>
                {albums.map(a => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </Select>
            )}
            <span className="gal-gap" />
            {!phone && <Range className="os-range gal-size" min={ROW.min} max={ROW.max} value={row} onChange={e => setRow(Number(e.target.value))} aria-label="Thumbnail size" />}
          </Toolbar>
        )
      )}

      <div className="gal-body">
        <div className="gal-wall os-scroll" ref={wall} style={{ '--row': `${height}px` } as CSSProperties} inert={!!photo}>
          {shown.map(p => (
            <button key={p.id} type="button" className="gal-tile" data-id={p.id} style={look(p)} aria-label={p.alt} onClick={() => show(p.id)}>
              <img {...source(p, (p.w / p.h) * height * 1.2)} alt="" loading="lazy" decoding="async" draggable={false} ref={settle} onLoad={e => settle(e.currentTarget)} />
            </button>
          ))}
        </div>
        {photo && <Stage key={photo.id} photo={photo} near={[next, prev]} zoomed={zoomed} onZoom={setZoomed} onStep={d => (d > 0 ? next && show(next.id) : prev && show(prev.id))} />}
        {(failed || photos?.length === 0) && (
          <div className="gal-note">
            <Icon name="gallery" size={48} />
            <p>{failed ? 'The photos didn’t load. Check your connection and try again.' : 'No photos yet.'}</p>
            {failed && <Button onClick={load}>Try Again</Button>}
          </div>
        )}
      </div>

      {photo ? (
        (photo.title || caption(photo)) && (
          <div className="gal-caption">
            {photo.title && <strong>{photo.title}</strong>}
            <span>{caption(photo)}</span>
          </div>
        )
      ) : (
        !!photos?.length && (
          <StatusBar>
            <StatusCell>{shown.length === 1 ? '1 photo' : `${shown.length} photos`}</StatusCell>
          </StatusBar>
        )
      )}
    </div>
  )
}

/** A photo's shape, colour and blurred preview. */
const look = (p: Photo) => ({ '--r': p.w / p.h, backgroundColor: p.color, backgroundImage: `url("${p.blur}")` }) as CSSProperties

/** Fade a photo in once it has arrived (at once when it came from the cache, before React could listen). */
const settle = (img: HTMLImageElement | null) => {
  if (img?.complete && img.naturalWidth) img.dataset.ready = ''
}

/** The tile an arrow key leads to: the next one along, or the closest one in the row above or below. */
function neighbour(wall: HTMLElement | null, key: string): HTMLElement | null {
  const tiles = [...(wall?.children ?? [])] as HTMLElement[]
  const i = tiles.indexOf(document.activeElement as HTMLElement)
  if (i < 0) return tiles[0] ?? null
  if (key === 'ArrowRight') return tiles[i + 1] ?? null
  if (key === 'ArrowLeft') return tiles[i - 1] ?? null
  const mid = (t: HTMLElement) => t.offsetLeft + t.offsetWidth / 2
  const from = tiles[i].offsetTop
  const rest = key === 'ArrowDown' ? tiles.slice(i).filter(t => t.offsetTop > from) : tiles.slice(0, i).filter(t => t.offsetTop < from).reverse()
  const line = rest.filter(t => t.offsetTop === rest[0].offsetTop)
  return line.sort((a, b) => Math.abs(mid(a) - mid(tiles[i])) - Math.abs(mid(b) - mid(tiles[i])))[0] ?? null
}

/* ============================================================= one photo */

const ZOOM = 2.5

function Stage({ photo, near, zoomed, onZoom, onStep }: { photo: Photo; near: (Photo | null)[]; zoomed: boolean; onZoom(v: boolean): void; onStep(dir: 1 | -1): void }) {
  const stage = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const focus = useRef({ x: 0.5, y: 0.5 })
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null)
  const [box, setBox] = useState<{ w: number; h: number } | null>(null)
  const r = photo.w / photo.h
  const fit = box ? Math.min(box.w, box.h * r) : 0

  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return
    const ro = new ResizeObserver(() => setBox({ w: el.offsetWidth, h: el.offsetHeight }))
    setBox({ w: el.offsetWidth, h: el.offsetHeight })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Zooming keeps the point that was double-clicked in the middle; panning is the browser's own scrolling.
  useLayoutEffect(() => {
    const el = stage.current
    if (!el || !zoomed) return
    el.scrollTo(el.scrollWidth * focus.current.x - el.clientWidth / 2, el.scrollHeight * focus.current.y - el.clientHeight / 2)
    focus.current = { x: 0.5, y: 0.5 }
  }, [zoomed])

  /** The neighbours, at the size they will be shown, so stepping is instant. */
  const preload = () => {
    if (!box) return
    for (const p of near) if (p) Object.assign(new Image(), source(p, Math.min(box.w, (box.h * p.w) / p.h)))
  }

  const onPointerDown = (e: RPointerEvent) => {
    if (e.pointerType === 'mouse' || zoomed || !e.isPrimary) return
    swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
  }
  const onPointerMove = (e: RPointerEvent) => {
    const s = swipe.current
    if (s?.id !== e.pointerId || !frame.current) return
    const dx = e.clientX - s.x
    const end = !near[dx < 0 ? 0 : 1]
    frame.current.style.translate = `${end ? dx / 3 : dx}px`
  }
  const onPointerEnd = (e: RPointerEvent) => {
    const s = swipe.current
    if (s?.id !== e.pointerId) return
    swipe.current = null
    if (frame.current) frame.current.style.translate = ''
    const dx = e.clientX - s.x
    if (e.type === 'pointerup' && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - s.y)) onStep(dx < 0 ? 1 : -1)
  }

  return (
    <div
      className="gal-stage"
      ref={stage}
      data-zoomed={zoomed || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onDoubleClick={e => {
        const b = frame.current?.getBoundingClientRect()
        if (b) focus.current = { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height }
        onZoom(!zoomed)
      }}
    >
      <div className="gal-frame" ref={frame} style={{ ...look(photo), width: zoomed ? fit * ZOOM : fit }}>
        {fit > 0 && (
          <img
            {...source(photo, zoomed ? fit * ZOOM : fit)}
            alt={photo.alt}
            decoding="async"
            draggable={false}
            ref={settle}
            onLoad={e => {
              settle(e.currentTarget)
              preload()
            }}
          />
        )}
      </div>
    </div>
  )
}
