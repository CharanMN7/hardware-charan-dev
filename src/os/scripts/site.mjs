// Reads the repo's src/site/config.ts from Node scripts (sync, photos). The
// config imports only types, so Node's type stripping can load it (Node 22.18+);
// if that fails, the plain `id: '…'` is read from the text.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export async function readSite(root = process.cwd()) {
  const file = join(root, 'src/site/config.ts')
  try {
    const mod = await import(pathToFileURL(file).href)
    if (mod.default?.id) return mod.default
  } catch {
    /* fall back to the text */
  }
  const text = readFileSync(file, 'utf8')
  const id = /^\s*id:\s*['"]([^'"]+)['"]/m.exec(text)?.[1]
  if (!id) throw new Error(`No site id in ${file}`)
  // Enough for photos.mjs: whether this site shows shared photos.
  const shared = /gallery:\s*\{[^}]*shared:\s*false/s.test(text) ? false : undefined
  return { id, gallery: shared === false ? { shared } : undefined }
}
