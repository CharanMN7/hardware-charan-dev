/**
 * Helpers shared by Files, Viewer and Trash: node kinds/icons, date and size
 * labels, download/import, drag payloads and a small multi-selection model.
 * Tiny and framework-light so Viewer and Trash can import it without pulling
 * the whole Files chunk.
 */
import { useCallback, useMemo, useRef, useState } from 'react'
import { DESKTOP, DOCS, PICS, ROOT, createFile, getNode, isImage, isText, readBlob, type FsNode } from '@os/core/fs'
import type { IconName } from '@os/core/types'

/** dataTransfer type for nodes dragged between Files windows and Trash. */
export const NODE_MIME = 'application/x-os-nodes'

/** System folders: never renamed, moved or trashed (other apps keep their ids). */
export const PROTECTED: ReadonlySet<string> = new Set([ROOT, DOCS, PICS, DESKTOP])

export function iconFor(n: FsNode): IconName {
  if (n.kind === 'folder') return n.id === ROOT ? 'drive' : 'folder'
  if (isImage(n)) return 'image'
  if (isText(n)) return 'text'
  return 'document'
}

const KINDS: Record<string, string> = {
  'text/plain': 'Plain Text',
  'text/markdown': 'Markdown Document',
  'text/html': 'HTML Document',
  'text/css': 'CSS Stylesheet',
  'text/javascript': 'JavaScript',
  'text/csv': 'CSV Document',
  'application/json': 'JSON Document',
  'image/png': 'PNG Image',
  'image/jpeg': 'JPEG Image',
  'image/webp': 'WebP Image',
  'image/gif': 'GIF Image',
  'image/svg+xml': 'SVG Image',
  'image/avif': 'AVIF Image',
}

export function kindOf(n: FsNode): string {
  if (n.kind === 'folder') return 'Folder'
  const known = KINDS[n.mime]
  if (known) return known
  if (n.mime.startsWith('image/')) return `${n.mime.slice(6).toUpperCase()} Image`
  if (n.mime.startsWith('text/')) return 'Text Document'
  const dot = n.name.lastIndexOf('.')
  return dot > 0 ? `${n.name.slice(dot + 1).toUpperCase()} File` : 'Document'
}

/* ------------------------------------------------------------- dates */

let fmt: { h24: boolean; time: Intl.DateTimeFormat; date: Intl.DateTimeFormat } | null = null
const DAY = 86_400_000

/** "Today, 9:41 AM", "Yesterday, 18:02", "3 Dec 2026, 9:41 AM". Formatters are built once. */
export function formatDate(t: number, h24 = false): string {
  if (!fmt || fmt.h24 !== h24) {
    fmt = {
      h24,
      time: new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', hourCycle: h24 ? 'h23' : 'h12' }),
      date: new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }),
    }
  }
  const d = new Date(t)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const time = fmt.time.format(d)
  if (t >= today.getTime()) return `Today, ${time}`
  if (t >= today.getTime() - DAY) return `Yesterday, ${time}`
  return `${fmt.date.format(d)}, ${time}`
}

/* ------------------------------------------------------------ helpers */

/** True if the node or any ancestor sits in the trash. */
export function isInTrash(id: string): boolean {
  for (let n = getNode(id); n; n = n.parent ? getNode(n.parent) : undefined) if (n.trashed) return true
  return false
}

/** Root → … → id, for breadcrumbs. */
export function ancestry(id: string): FsNode[] {
  const out: FsNode[] = []
  for (let n = getNode(id); n; n = n.parent ? getNode(n.parent) : undefined) out.unshift(n)
  return out
}

/** Can these nodes be moved into `target`? (not into themselves, a descendant, or where they already are) */
export function canMoveInto(ids: readonly string[], target: string): boolean {
  const t = getNode(target)
  if (!t || t.kind !== 'folder' || isInTrash(target)) return false
  let useful = false
  for (const id of ids) {
    if (PROTECTED.has(id)) return false
    for (let p: string | null = target; p; p = getNode(p)?.parent ?? null) if (p === id) return false
    if (getNode(id)?.parent !== target) useful = true
  }
  return useful
}

/** Save a file to the real computer. The object URL is revoked shortly after. */
export async function downloadNode(n: FsNode): Promise<void> {
  if (n.kind !== 'file') return
  const blob = await readBlob(n.id)
  if (!blob) return
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = n.name
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Revoking synchronously can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

const TEXT_EXT = /\.(txt|text|md|markdown|json|csv|tsv|log|html?|css|js|mjs|ts|tsx|jsx|xml|ya?ml|ini|toml|conf|sh)$/i
const MAX_IMPORT = 100 * 1024 * 1024

/**
 * Images and text only; text with an unknown MIME type gets text/plain so Notes can open it.
 * Stops at the first write that fails (e.g. storage full) and reports it with what was added so far.
 */
export async function importFiles(parent: string, files: Iterable<File>): Promise<{ added: FsNode[]; skipped: number; total: number; error?: unknown }> {
  const list = Array.from(files)
  const added: FsNode[] = []
  let skipped = 0
  for (const f of list) {
    const image = f.type.startsWith('image/')
    const text = f.type.startsWith('text/') || f.type === 'application/json' || TEXT_EXT.test(f.name)
    if ((!image && !text) || f.size > MAX_IMPORT) {
      skipped++
      continue
    }
    const content = text && !f.type.startsWith('text/') && f.type !== 'application/json' ? new Blob([f], { type: 'text/plain' }) : f
    try {
      added.push(await createFile(parent, f.name.replace(/\//g, '-'), content))
    } catch (error) {
      return { added, skipped, total: list.length, error }
    }
  }
  return { added, skipped, total: list.length }
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/* ---------------------------------------------------------- selection */

export interface Selection {
  ids: ReadonlySet<string>
  /** Keyboard focus ("lead") item. */
  lead: string | null
  /** Start of a Shift range. */
  anchor: string | null
}

const NONE: Selection = { ids: new Set(), lead: null, anchor: null }

/**
 * Finder/Explorer style multi-selection over an ordered list of ids:
 * click, Cmd/Ctrl toggle, Shift ranges, keyboard lead movement. Stale ids
 * (deleted or moved away) are filtered out of what callers see.
 */
export function useSelection(order: readonly string[]) {
  const [raw, setRaw] = useState<Selection>(NONE)
  const orderRef = useRef(order)
  orderRef.current = order

  const sel = useMemo<Selection>(() => {
    if (!raw.ids.size && !raw.lead) return raw
    const present = new Set(order)
    let stale = false
    for (const id of raw.ids) if (!present.has(id)) stale = true
    if (!stale && (!raw.lead || present.has(raw.lead))) return raw
    return {
      ids: new Set([...raw.ids].filter(id => present.has(id))),
      lead: raw.lead && present.has(raw.lead) ? raw.lead : null,
      anchor: raw.anchor && present.has(raw.anchor) ? raw.anchor : null,
    }
  }, [raw, order])

  const range = (from: string | null, to: string) => {
    const o = orderRef.current
    const a = from ? o.indexOf(from) : -1
    const b = o.indexOf(to)
    if (a < 0 || b < 0) return [to]
    return o.slice(Math.min(a, b), Math.max(a, b) + 1)
  }

  const only = useCallback((id: string | null) => setRaw(id ? { ids: new Set([id]), lead: id, anchor: id } : NONE), [])
  const clear = useCallback(() => setRaw(NONE), [])
  const all = useCallback(() => {
    const o = orderRef.current
    setRaw(s => ({ ids: new Set(o), lead: s.lead ?? o[0] ?? null, anchor: s.anchor ?? o[0] ?? null }))
  }, [])
  const set = useCallback((ids: Iterable<string>, lead?: string | null) => {
    const next = new Set(ids)
    setRaw(s => ({ ids: next, lead: lead === undefined ? s.lead : lead, anchor: lead === undefined ? s.anchor : lead }))
  }, [])

  /** Mouse/tap selection with modifiers. */
  const pick = useCallback((id: string, mods: { shift?: boolean; toggle?: boolean }) => {
    setRaw(s => {
      if (mods.shift) {
        const ids = new Set(mods.toggle ? s.ids : [])
        for (const x of range(s.anchor, id)) ids.add(x)
        return { ids, lead: id, anchor: s.anchor ?? id }
      }
      if (mods.toggle) {
        const ids = new Set(s.ids)
        if (ids.has(id)) ids.delete(id)
        else ids.add(id)
        return { ids, lead: id, anchor: id }
      }
      return { ids: new Set([id]), lead: id, anchor: id }
    })
  }, [])

  /** Keyboard: move the lead to index `to(current)` and select it (Shift extends). */
  const moveLead = useCallback((to: (cur: number, len: number) => number, extend: boolean) => {
    setRaw(s => {
      const o = orderRef.current
      if (!o.length) return s
      const cur = s.lead ? o.indexOf(s.lead) : -1
      const i = Math.max(0, Math.min(o.length - 1, cur < 0 ? 0 : to(cur, o.length)))
      const id = o[i]
      if (extend) {
        const anchor = s.anchor ?? id
        return { ids: new Set(range(anchor, id)), lead: id, anchor }
      }
      return { ids: new Set([id]), lead: id, anchor: id }
    })
  }, [])

  return { ...sel, only, clear, all, set, pick, moveLead }
}

export type SelectionApi = ReturnType<typeof useSelection>
