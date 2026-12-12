/**
 * Whole-desktop backup: settings + every file and folder, as one JSON file.
 * Binary files are base64-encoded. Restoring replaces the file system and
 * settings (the user confirms first in Settings).
 */
import { ensureFs, fsStore, type FsNode } from './fs'
import { atomic, kv } from './kv'
import { settings, type Settings } from './settings'

interface Backup {
  format: 'os-backup'
  version: 1
  exportedAt: string
  settings: Settings
  nodes: FsNode[]
  contents: Record<string, { text: string } | { mime: string; base64: string }>
}

async function blobToBase64(b: Blob): Promise<string> {
  const buf = new Uint8Array(await b.arrayBuffer())
  let s = ''
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  return btoa(s)
}

export async function exportDesktop(): Promise<Blob> {
  await ensureFs()
  const nodes = Object.values(fsStore.get().nodes)
  const contents: Backup['contents'] = {}
  for (const n of nodes) {
    if (n.kind !== 'file') continue
    const v = await kv.get<string | Blob>(`file:${n.id}`, 'blobs')
    if (v === undefined) continue
    contents[n.id] = typeof v === 'string' ? { text: v } : { mime: v.type || n.mime, base64: await blobToBase64(v) }
  }
  const data: Backup = { format: 'os-backup', version: 1, exportedAt: new Date().toISOString(), settings: settings.get(), nodes, contents }
  return new Blob([JSON.stringify(data)], { type: 'application/json' })
}

/**
 * Restore. Everything is validated and decoded in memory first; only then is
 * the file system replaced, in ONE IndexedDB transaction (old entries deleted
 * and new ones written together), so a bad file or a quota error leaves the
 * current desktop untouched.
 */
export async function importDesktop(file: Blob): Promise<{ files: number }> {
  let data: Backup
  try {
    data = JSON.parse(await file.text()) as Backup
  } catch {
    throw new Error('This file is not valid JSON.')
  }
  if (data?.format !== 'os-backup' || data.version !== 1 || !Array.isArray(data.nodes) || typeof data.contents !== 'object' || !data.contents)
    throw new Error('This is not an os backup file.')
  const ids = new Set(data.nodes.map(n => n?.id))
  const nodes: Record<string, FsNode> = {}
  const blobs: [string, string | Blob][] = []
  for (const n of data.nodes) {
    if (!n || typeof n.id !== 'string' || typeof n.name !== 'string' || (n.kind !== 'file' && n.kind !== 'folder')) throw new Error('The backup has a damaged entry.')
    if (n.parent !== null && !ids.has(n.parent)) throw new Error(`“${n.name}” refers to a missing folder.`)
    nodes[n.id] = n
    const c = data.contents[n.id]
    if (!c) continue
    if ('text' in c && typeof c.text === 'string') blobs.push([`file:${n.id}`, c.text])
    else if ('base64' in c && typeof c.base64 === 'string') {
      let bin: Uint8Array
      try {
        bin = Uint8Array.from(atob(c.base64), ch => ch.charCodeAt(0))
      } catch {
        throw new Error(`“${n.name}” is damaged in the backup.`)
      }
      blobs.push([`file:${n.id}`, new Blob([bin as BlobPart], { type: c.mime })])
    }
  }
  if (!Object.values(nodes).some(n => n.parent === null)) throw new Error('The backup has no root folder.')

  await ensureFs()
  const oldNodeKeys = await kv.keys('files')
  const oldBlobKeys = (await kv.keys('blobs')).filter(k => k.startsWith('file:'))
  await atomic(['files', 'blobs'], store => {
    const f = store('files')
    const b = store('blobs')
    for (const k of oldNodeKeys) f.delete(k)
    for (const k of oldBlobKeys) b.delete(k)
    for (const n of Object.values(nodes)) f.put(n, n.id)
    for (const [k, v] of blobs) b.put(v, k)
  })
  fsStore.set({ ready: true, nodes })
  if (data.settings && typeof data.settings === 'object') settings.set({ ...settings.get(), ...data.settings })
  return { files: blobs.length }
}
