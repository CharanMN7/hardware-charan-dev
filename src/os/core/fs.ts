/**
 * Virtual file system on IndexedDB. Metadata for every node lives in one small
 * in-memory index (loaded lazily on first use, a few KB); file contents are
 * stored separately and only read when opened, so listing folders never pulls
 * file bodies into memory. All apps (Files, Notes, Paint, Viewer, Terminal,
 * Trash) share it. Subscribe with `useFolder` / `useNode`.
 */
import { useCallback } from 'react'
import { kv, requestPersistence } from './kv'
import { site } from './site'
import { createStore, keep, log, shallowArray, useStore } from './store'

export interface FsNode {
  id: string
  parent: string | null
  name: string
  kind: 'folder' | 'file'
  mime: string
  size: number
  created: number
  modified: number
  /** Set while in the trash. */
  trashed?: { from: string; at: number }
}

export const ROOT = 'root'
export const DOCS = 'docs'
export const PICS = 'pics'
export const DESKTOP = 'desktop'

interface FsState { ready: boolean; nodes: Record<string, FsNode> }
export const fsStore = keep('fs', () => createStore<FsState>({ ready: false, nodes: {} }))

let loading: Promise<void> | null = null

// One shared collator: passing options to localeCompare builds a collator per call (~30x slower).
const collator = new Intl.Collator(undefined, { numeric: true })
export const byKindName = (a: FsNode, b: FsNode) => (a.kind === b.kind ? collator.compare(a.name, b.name) : a.kind === 'folder' ? -1 : 1)
const now = () => Date.now()
const uid = () => (crypto.randomUUID?.() ?? `${now().toString(36)}${Math.random().toString(36).slice(2)}`)

/** Documents/Welcome.txt, written on first run: the site's own note, or this one. */
const WELCOME =
  site.welcome?.note ??
  `Welcome to ${site.name}.

This is a real file, saved on this device (in your browser's storage).
- Files lives in the dock, taskbar or home screen.
- Notes edits text files like this one.
${site.apps?.exclude?.includes('paint') ? '' : '- Paint saves pictures to Pictures.\n'}- Switch the whole look in Settings › Appearance.
- Slow machine? Settings › Performance › Lite.

Nothing here is uploaded anywhere.`

export function ensureFs(): Promise<void> {
  if (fsStore.get().ready) return Promise.resolve()
  if (loading) return loading
  loading = (async () => {
    let list = await kv.all<FsNode>('files').catch(() => [] as FsNode[])
    if (!list.length) {
      const t = now()
      const seed: FsNode[] = [
        { id: ROOT, parent: null, name: 'Disk', kind: 'folder', mime: 'inode/directory', size: 0, created: t, modified: t },
        { id: DOCS, parent: ROOT, name: 'Documents', kind: 'folder', mime: 'inode/directory', size: 0, created: t, modified: t },
        { id: PICS, parent: ROOT, name: 'Pictures', kind: 'folder', mime: 'inode/directory', size: 0, created: t, modified: t },
        { id: DESKTOP, parent: ROOT, name: 'Desktop', kind: 'folder', mime: 'inode/directory', size: 0, created: t, modified: t },
      ]
      const welcome: FsNode = { id: uid(), parent: DOCS, name: 'Welcome.txt', kind: 'file', mime: 'text/plain', size: WELCOME.length, created: t, modified: t }
      seed.push(welcome)
      await Promise.all(seed.map(n => kv.set(n.id, n, 'files')))
      await kv.set(`file:${welcome.id}`, WELCOME, 'blobs')
      list = seed
      log('fs', 'seeded')
    }
    const nodes: Record<string, FsNode> = {}
    for (const n of list) nodes[n.id] = n
    fsStore.set({ ready: true, nodes })
  })().catch(e => {
    loading = null // allow a later retry (e.g. after iOS dropped the connection)
    throw e
  })
  return loading
}

function put(n: FsNode) {
  fsStore.set(s => ({ ...s, nodes: { ...s.nodes, [n.id]: n } }))
  return kv.set(n.id, n, 'files')
}

export const getNode = (id: string): FsNode | undefined => fsStore.get().nodes[id]

export function children(parent: string, opts: { trashed?: boolean } = {}): FsNode[] {
  return Object.values(fsStore.get().nodes)
    .filter(n => n.parent === parent && !!n.trashed === !!opts.trashed)
    .sort(byKindName)
}

export function pathOf(id: string): string {
  const parts: string[] = []
  let n = getNode(id)
  while (n && n.parent) {
    parts.unshift(n.name)
    n = getNode(n.parent)
  }
  return '/' + parts.join('/')
}

export function resolvePath(path: string, from = ROOT): FsNode | undefined {
  let cur = path.startsWith('/') ? getNode(ROOT) : getNode(from)
  for (const part of path.split('/').filter(Boolean)) {
    if (!cur) return undefined
    if (part === '.') continue
    if (part === '..') {
      cur = cur.parent ? getNode(cur.parent) : cur
      continue
    }
    const parentId: string = cur.id
    cur = Object.values(fsStore.get().nodes).find(c => c.parent === parentId && !c.trashed && c.name === part)
  }
  return cur
}

/** Pick a free name: "Untitled.txt", "Untitled 2.txt", … */
export function uniqueName(parent: string, name: string): string {
  const taken = new Set<string>()
  for (const c of Object.values(fsStore.get().nodes)) if (c.parent === parent && !c.trashed) taken.add(c.name)
  if (!taken.has(name)) return name
  const dot = name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  const ext = dot > 0 ? name.slice(dot) : ''
  for (let i = 2; ; i++) if (!taken.has(`${base} ${i}${ext}`)) return `${base} ${i}${ext}`
}

export function mimeFor(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  return (
    { txt: 'text/plain', md: 'text/markdown', json: 'application/json', html: 'text/html', css: 'text/css', js: 'text/javascript', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml' } as Record<string, string>
  )[ext] ?? 'application/octet-stream'
}

export function iconForNode(n: FsNode): import('./types').IconName {
  if (n.kind === 'folder') return 'folder'
  if (n.mime.startsWith('image/')) return 'image'
  if (n.mime.startsWith('text/')) return 'text'
  return 'document'
}

/** A string saved under an unknown or missing extension is still text. */
const textMime = (name: string) => {
  const m = mimeFor(name)
  return m === 'application/octet-stream' ? 'text/plain' : m
}

export const isText = (n: FsNode) => n.mime.startsWith('text/') || n.mime === 'application/json'
export const isImage = (n: FsNode) => n.mime.startsWith('image/')

export async function mkdir(parent: string, name = 'New Folder'): Promise<FsNode> {
  await ensureFs()
  const t = now()
  const n: FsNode = { id: uid(), parent, name: uniqueName(parent, name), kind: 'folder', mime: 'inode/directory', size: 0, created: t, modified: t }
  await put(n)
  return n
}

export async function createFile(parent: string, name: string, content: string | Blob): Promise<FsNode> {
  await ensureFs()
  const t = now()
  const nm = uniqueName(parent, name)
  const n: FsNode = {
    id: uid(),
    parent,
    name: nm,
    kind: 'file',
    mime: content instanceof Blob && content.type ? content.type : typeof content === 'string' ? textMime(nm) : mimeFor(nm),
    size: typeof content === 'string' ? content.length : content.size,
    created: t,
    modified: t,
  }
  await kv.set(`file:${n.id}`, content, 'blobs')
  await put(n)
  void requestPersistence() // the user saved something: ask once for durable storage
  return n
}

export async function writeFile(id: string, content: string | Blob) {
  if (!getNode(id)) throw new Error('No such file')
  await kv.set(`file:${id}`, content, 'blobs')
  // Re-read after the await: a rename, move or trash may have happened meanwhile.
  const n = getNode(id)
  if (!n) return
  await put({ ...n, size: typeof content === 'string' ? content.length : content.size, modified: now() })
}

export async function readText(id: string): Promise<string> {
  const v = await kv.get<string | Blob>(`file:${id}`, 'blobs')
  if (v === undefined) return ''
  return typeof v === 'string' ? v : await v.text()
}

export async function readBlob(id: string): Promise<Blob | null> {
  const v = await kv.get<string | Blob>(`file:${id}`, 'blobs')
  if (v === undefined) return null
  const n = getNode(id)
  return typeof v === 'string' ? new Blob([v], { type: n?.mime ?? 'text/plain' }) : v
}

export async function rename(id: string, name: string) {
  const n = getNode(id)
  if (!n || !n.parent || !name.trim() || name === n.name) return
  // Keep the type unless the new extension names a known one (imported files keep working).
  const m = n.kind === 'file' ? mimeFor(name) : n.mime
  await put({ ...n, name: uniqueName(n.parent, name.trim()), mime: m === 'application/octet-stream' ? n.mime : m, modified: now() })
}

export async function move(id: string, parent: string) {
  const n = getNode(id)
  if (!n || n.parent === parent || id === parent) return
  // Refuse to move a folder into itself.
  for (let p: string | null = parent; p; p = getNode(p)?.parent ?? null) if (p === id) return
  await put({ ...n, parent, name: uniqueName(parent, n.name), modified: now() })
}

export async function trash(id: string) {
  const n = getNode(id)
  if (!n || !n.parent || [ROOT, DOCS, PICS, DESKTOP].includes(id)) return
  await put({ ...n, trashed: { from: n.parent, at: now() } })
}

/** Put Back: to the original folder, or the nearest folder above it that is not in the Trash (else Documents). */
export async function restore(id: string): Promise<string | undefined> {
  const n = getNode(id)
  if (!n?.trashed) return
  const inTrash = (fid: string) => {
    for (let p: FsNode | undefined = getNode(fid); p; p = p.parent ? getNode(p.parent) : undefined) if (p.trashed) return true
    return false
  }
  let to: string | null = n.trashed.from
  while (to && (!getNode(to) || inTrash(to))) to = getNode(to)?.parent ?? null
  const dest = to ?? DOCS
  const { trashed: _t, ...rest } = n
  void _t
  await put({ ...rest, parent: dest, name: uniqueName(dest, n.name) })
  return dest
}

/** Permanently delete a node and everything under it. */
export async function destroy(id: string) {
  const all = fsStore.get().nodes
  const doomed: string[] = []
  const walk = (x: string) => {
    doomed.push(x)
    for (const c of Object.values(all)) if (c.parent === x) walk(c.id)
  }
  walk(id)
  fsStore.set(s => {
    const nodes = { ...s.nodes }
    for (const d of doomed) delete nodes[d]
    return { ...s, nodes }
  })
  await Promise.all(doomed.flatMap(d => [kv.del(d, 'files'), kv.del(`file:${d}`, 'blobs')]))
}

export const trashed = () => Object.values(fsStore.get().nodes).filter(n => n.trashed).sort((a, b) => b.trashed!.at - a.trashed!.at)

export async function emptyTrash() {
  for (const n of trashed()) await destroy(n.id)
}

/* -------------------------------------------------------------- hooks */

export function useFsReady(): boolean {
  const ready = useStore(fsStore, s => s.ready)
  if (!ready) void ensureFs()
  return ready
}

export function useFolder(parent: string | null): FsNode[] {
  useFsReady()
  // Stable selector per folder so useStore's cache hits on re-render.
  const select = useCallback((s: FsState) => (parent ? Object.values(s.nodes).filter(n => n.parent === parent && !n.trashed).sort(byKindName) : EMPTY), [parent])
  return useStore(fsStore, select, shallowArray)
}
const EMPTY: FsNode[] = []

export function useNode(id: string | null | undefined): FsNode | undefined {
  useFsReady()
  return useStore(fsStore, s => (id ? s.nodes[id] : undefined))
}

export function useTrash(): FsNode[] {
  useFsReady()
  return useStore(fsStore, s => Object.values(s.nodes).filter(n => n.trashed).sort((a, b) => b.trashed!.at - a.trashed!.at), shallowArray)
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1048576).toFixed(1)} MB`
}
