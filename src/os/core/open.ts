import { getNode, isImage, isText, type FsNode } from './fs'
import { openApp } from './wm'

/** Open a file or folder with the right app (double-click in Files, Terminal `open`, desktop). */
export function openNode(n: FsNode | string) {
  const node = typeof n === 'string' ? getNode(n) : n
  if (!node) return
  if (node.kind === 'folder') return openApp('files', { folder: node.id })
  if (isImage(node)) return openApp(node.mime === 'image/png' && node.name.endsWith('.paint.png') ? 'paint' : 'viewer', { file: node.id })
  if (isText(node)) return openApp('notes', { file: node.id })
  return openApp('viewer', { file: node.id })
}
