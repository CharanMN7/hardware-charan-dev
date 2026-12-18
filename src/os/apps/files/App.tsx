import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { saveWindowArgs, useShortcutStyle, useWindowMenus, useWindowTitle } from '@os/core/appkit'
import { useEnv } from '@os/core/env'
import { DESKTOP, DOCS, PICS, ROOT, createFile, fsStore, getNode, mkdir, move, rename, trash, useFolder, useFsReady, useNode, type FsNode } from '@os/core/fs'
import { contextMenuHandlers } from '@os/core/gestures'
import { openNode } from '@os/core/open'
import { openMenu, shortcutLabel } from '@os/core/popups'
import { useSetting } from '@os/core/settings'
import { useStore } from '@os/core/store'
import { Icon, useTheme } from '@os/core/themes'
import type { AppProps, MenuItem, MenuSpec } from '@os/core/types'
import { openApp, wm } from '@os/core/wm'
import { appStyle } from '@os/core/styles'
import { Button, Sidebar, SidebarItem, StatusBar, StatusCell, Toolbar, ToolbarButton, ToolbarSep } from '@os/ui'
import { NODE_MIME, PROTECTED, ancestry, canMoveInto, downloadNode, importFiles, isInTrash, kindOf, plural, useSelection } from './shared'
import { GridView, PhoneList, TableView, type Sort, type SortKey } from './views'
import css from './files.css?inline'

appStyle('files', css)

/**
 * Files: a file manager over the virtual file system (@os/core/fs).
 * Sidebar of places, toolbar, breadcrumb path, icon grid or sortable details
 * list, inline rename, drag to move (mouse), drop files from the computer to
 * import, context menus (right click / long press), full keyboard support.
 * Phones get a places strip, a list with big rows and a bottom toolbar.
 */

type View = 'icons' | 'list'
interface Hist { stack: string[]; i: number }

const PLACES = [ROOT, DOCS, PICS, DESKTOP]
const PLACE_ICON: Record<string, 'drive' | 'folder' | 'image' | 'computer'> = { [ROOT]: 'drive', [DOCS]: 'folder', [PICS]: 'image', [DESKTOP]: 'computer' }
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/** Ids of nodes being dragged from any Files window (same document), for drop-target checks during dragover. */
let dragIds: string[] | null = null

function validFolder(id: unknown): string | null {
  if (typeof id !== 'string') return null
  const n = getNode(id)
  return n && n.kind === 'folder' && !isInTrash(id) ? id : null
}

function sortNodes(list: FsNode[], s: Sort): FsNode[] {
  const out = list.slice()
  out.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1
    let d = 0
    if (s.key === 'size') d = a.size - b.size
    else if (s.key === 'kind') d = collator.compare(kindOf(a), kindOf(b))
    else if (s.key === 'modified') d = a.modified - b.modified
    if (!d) d = collator.compare(a.name, b.name)
    return d * s.dir
  })
  return out
}

export default function FilesApp(props: AppProps) {
  const ready = useFsReady()
  if (!ready) return <div className="files-root" aria-busy="true" />
  return <Browser {...props} />
}

function Browser({ winId, args }: AppProps) {
  const theme = useTheme()
  const form = useEnv('form')
  const input = useEnv('input')
  const perf = useEnv('perf')
  const h24 = useSetting('clock24')
  const style = useShortcutStyle()
  const phone = form === 'phone'
  const touch = input === 'touch'
  const mac = style === 'mac'

  /* ---------------------------------------------------------- state */
  const [hist, setHist] = useState<Hist>(() => ({ stack: [validFolder(args?.folder) ?? ROOT], i: 0 }))
  const folder = hist.stack[hist.i]
  const [view, setView] = useState<View>(() => (args?.view === 'list' || args?.view === 'icons' ? args.view : phone ? 'list' : 'icons'))
  const [sort, setSort] = useState<Sort>(() => (args?.sort as Sort | undefined) ?? { key: 'name', dir: 1 })
  const [renaming, setRenaming] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [selectMode, setSelectMode] = useState(false)

  const node = useNode(folder)
  const items = useFolder(folder)
  const sorted = useMemo(() => sortNodes(items, sort), [items, sort])
  const order = useMemo(() => sorted.map(n => n.id), [sorted])
  const sel = useSelection(order)
  const trashFull = useStore(fsStore, s => Object.values(s.nodes).some(n => n.trashed))
  const path = useMemo(() => ancestry(folder), [folder, node])

  const rootRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<HTMLDivElement>(null)
  const focusRef = useRef<HTMLElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const crumbsRef = useRef<HTMLElement>(null)
  const prefix = `${winId}-f-`
  const trashLabel = mac ? `Move to ${theme.labels.trash}` : 'Delete'
  const viewLabel = node?.name ?? 'Folder'

  useWindowTitle(winId, node?.name ?? 'Files')

  /* ------------------------------------------------------ navigation */
  const go = useCallback((id: string, select?: string) => {
    setHist(h => {
      if (h.stack[h.i] === id) return h
      const stack = [...h.stack.slice(0, h.i + 1), id].slice(-50)
      return { stack, i: stack.length - 1 }
    })
    setRenaming(null)
    setNotice(null)
    if (select) sel.only(select)
    else sel.clear()
  }, [sel.only, sel.clear])

  const step = useCallback((dir: -1 | 1) => {
    setHist(h => {
      for (let j = h.i + dir; j >= 0 && j < h.stack.length; j += dir) if (validFolder(h.stack[j])) return { ...h, i: j }
      return h
    })
    setRenaming(null)
    setNotice(null)
  }, [])

  const canBack = hist.stack.slice(0, hist.i).some(id => validFolder(id))
  const canForward = hist.stack.slice(hist.i + 1).some(id => validFolder(id))
  const parentId = node?.parent ?? null

  // Follow `args.folder` when something (desktop, Terminal, openNode) points this window elsewhere,
  // and reveal `args.select` (Notes' "Open in Files") once: the lead effect scrolls it into view.
  useEffect(() => {
    const target = validFolder(args?.folder)
    const pick = typeof args?.select === 'string' ? args.select : undefined
    if (target && target !== folder) go(target, pick && getNode(pick)?.parent === target ? pick : undefined)
    else if (pick && getNode(pick)?.parent === folder) sel.only(pick)
    if (pick) saveWindowArgs(winId, { select: undefined }) // don't re-select on Back or session restore
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [args?.folder, args?.select])

  // Persist folder/view/sort so a restored session reopens the same place.
  useEffect(() => {
    const a = args ?? {}
    const s = a.sort as Sort | undefined
    if (a.folder !== folder || a.view !== view || s?.key !== sort.key || s?.dir !== sort.dir) saveWindowArgs(winId, { folder, view, sort })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [winId, folder, view, sort])

  // The folder vanished (deleted, or it or an ancestor was trashed from another window):
  // go to the nearest live ancestor.
  const gone = useStore(fsStore, () => !getNode(folder) || isInTrash(folder))
  useEffect(() => {
    if (!gone) return
    let up = node?.parent ?? null
    while (up && !validFolder(up)) up = getNode(up)?.parent ?? null
    setHist({ stack: [up ?? ROOT], i: 0 })
  }, [gone, node])

  // New folder: start at the top (or at the item we came from, see `go(…, select)`).
  useEffect(() => {
    const v = viewRef.current
    if (v) v.scrollTop = 0
  }, [folder])

  // Long paths: keep the current folder (the end of the breadcrumb) in view.
  useEffect(() => {
    const c = crumbsRef.current
    if (c) c.scrollLeft = c.scrollWidth
  }, [path])

  // Keep the keyboard lead visible.
  useEffect(() => {
    if (sel.lead) document.getElementById(prefix + sel.lead)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [sel.lead, prefix, view])

  // Focus the item area when the window opens (if it is the active one), so arrows/Enter work immediately.
  useEffect(() => {
    if (!touch && wm.get().focused === winId) focusRef.current?.focus({ preventScroll: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const focusView = () => {
    const f = focusRef.current
    if (f && document.activeElement !== f) f.focus({ preventScroll: true })
  }

  /* --------------------------------------------------------- actions */
  /** Never rejects: a failure (storage full, …) is reported in the status bar with what made it in. */
  const doImport = async (files: Iterable<File>, target = folder) => {
    try {
      const { added, skipped, total, error } = await importFiles(target, files)
      if (target === folder && added.length) sel.set(added.map(n => n.id), added[0].id)
      if (error) {
        const why = error instanceof DOMException && error.name === 'QuotaExceededError' ? 'storage is full' : error instanceof Error ? error.message : String(error)
        setNotice(`Imported ${added.length} of ${plural(total, 'item')}; ${why}`)
        return
      }
      const msg = added.length ? `Imported ${plural(added.length, 'item')}` : 'Nothing imported'
      setNotice(skipped ? `${msg}; skipped ${skipped} (only pictures and text files)` : msg)
    } catch (e) {
      setNotice(`Import failed: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  const selectedIds = () => order.filter(id => sel.ids.has(id))

  const actions = {
    open(ids = selectedIds()) {
      const nodes = ids.map(getNode).filter((n): n is FsNode => !!n)
      const folders = nodes.filter(n => n.kind === 'folder')
      // One folder navigates in place; several open new windows (like Finder's ⌘-double-click).
      if (folders.length === 1 && nodes.length === 1) return go(folders[0].id)
      for (const n of nodes) {
        if (n.kind === 'folder') openApp('files', { folder: n.id })
        else openNode(n)
      }
    },
    async newFolder() {
      const n = await mkdir(folder, 'New Folder')
      sel.only(n.id)
      setRenaming(n.id)
    },
    async newTextFile() {
      const n = await createFile(folder, 'Untitled.txt', '')
      sel.only(n.id)
      setRenaming(n.id)
    },
    importDialog() {
      fileInput.current?.click()
    },
    rename(id: string | undefined = sel.ids.size === 1 ? [...sel.ids][0] : undefined) {
      if (id && !PROTECTED.has(id)) {
        sel.only(id)
        setRenaming(id)
      }
    },
    trash(ids = selectedIds()) {
      const ok = ids.filter(id => !PROTECTED.has(id))
      if (!ok.length) return
      // Keep a sensible lead: the item after the last trashed one.
      const last = order.indexOf(ok[ok.length - 1])
      const next = order.slice(last + 1).find(id => !ok.includes(id)) ?? order.slice(0, last).reverse().find(id => !ok.includes(id))
      for (const id of ok) void trash(id)
      if (next && !touch) sel.only(next)
      else sel.clear()
      setNotice(`Moved ${plural(ok.length, 'item')} to ${theme.labels.trash}`)
    },
    download(ids = selectedIds()) {
      void (async () => {
        for (const id of ids) {
          const n = getNode(id)
          if (n?.kind === 'file') await downloadNode(n)
        }
      })()
    },
    moveTo(ids: string[], target: string) {
      if (!canMoveInto(ids, target)) return
      const ok = ids.filter(id => !PROTECTED.has(id) && getNode(id)?.parent !== target)
      for (const id of ok) void move(id, target)
      setNotice(`Moved ${plural(ok.length, 'item')} to ${getNode(target)?.name ?? 'folder'}`)
    },
    up() {
      if (parentId && validFolder(parentId)) go(parentId, folder)
    },
    back: () => step(-1),
    forward: () => step(1),
    go,
    setView,
    sortBy(key: SortKey) {
      setSort(s => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 }))
    },
  }
  const act = useRef(actions)
  act.current = actions

  const onRenameDone = useCallback((id: string, name: string | null) => {
    setRenaming(null)
    const clean = name?.replace(/\//g, '-').trim()
    if (clean) void rename(id, clean)
    // Give keyboard focus back to the items unless the user clicked somewhere else on purpose.
    requestAnimationFrame(() => {
      const a = document.activeElement
      if (!a || a === document.body || (rootRef.current?.contains(a) && a.tagName !== 'BUTTON')) focusRef.current?.focus({ preventScroll: true })
    })
  }, [])

  /* ----------------------------------------------------- move targets */
  const moveTargets = (ids: string[]): MenuItem[] => {
    const seen = new Set<string>()
    const out: MenuItem[] = []
    const add = (id: string | null | undefined, label?: string) => {
      if (!id || seen.has(id) || !canMoveInto(ids, id)) return
      seen.add(id)
      const n = getNode(id)
      if (n) out.push({ label: label ?? n.name, icon: id === ROOT ? 'drive' : 'folder', onSelect: () => act.current.moveTo(ids, id) })
    }
    for (const p of PLACES) add(p)
    if (parentId) add(parentId, `${getNode(parentId)?.name ?? 'Enclosing folder'} (enclosing)`)
    for (const n of sorted) if (n.kind === 'folder') add(n.id)
    return out.length ? out : [{ label: 'No other folders', disabled: true }]
  }

  /* ---------------------------------------------------- context menus */
  const sortMenu = (): MenuItem[] => [
    ...(['name', 'size', 'kind', 'modified'] as const).map(k => ({
      label: { name: 'Name', size: 'Size', kind: 'Kind', modified: 'Date Modified' }[k],
      checked: sort.key === k,
      onSelect: () => setSort(s => ({ key: k, dir: s.key === k ? s.dir : 1 })),
    })),
    { type: 'separator' as const },
    { label: 'Ascending', checked: sort.dir === 1, onSelect: () => setSort(s => ({ ...s, dir: 1 })) },
    { label: 'Descending', checked: sort.dir === -1, onSelect: () => setSort(s => ({ ...s, dir: -1 })) },
  ]

  const itemMenu = (ids: string[]): MenuItem[] => {
    const nodes = ids.map(getNode).filter((n): n is FsNode => !!n)
    const one = nodes.length === 1 ? nodes[0] : null
    const prot = nodes.some(n => PROTECTED.has(n.id))
    const files = nodes.some(n => n.kind === 'file')
    return [
      { label: 'Open', onSelect: () => act.current.open(ids) },
      ...(one?.kind === 'folder' ? [{ label: 'Open in New Window', onSelect: () => openApp('files', { folder: one.id }) }] : []),
      { type: 'separator' },
      { label: 'Rename', disabled: !one || prot, onSelect: () => one && act.current.rename(one.id) },
      { label: nodes.length > 1 ? `Download ${nodes.length} Items` : 'Download', disabled: !files, onSelect: () => act.current.download(ids) },
      { label: 'Move To', disabled: prot, submenu: prot ? undefined : moveTargets(ids) },
      { type: 'separator' },
      { label: trashLabel, disabled: prot, onSelect: () => act.current.trash(ids) },
    ]
  }

  const backgroundMenu = (): MenuItem[] => [
    { label: 'New Folder', onSelect: () => void act.current.newFolder() },
    { label: 'New Text File', onSelect: () => void act.current.newTextFile() },
    { label: 'Import…', onSelect: () => act.current.importDialog() },
    { type: 'separator' },
    {
      label: 'View',
      submenu: [
        { label: 'Icons', checked: view === 'icons', onSelect: () => setView('icons') },
        { label: 'List', checked: view === 'list', onSelect: () => setView('list') },
      ],
    },
    { label: 'Sort By', submenu: sortMenu() },
    { type: 'separator' },
    { label: 'Select All', disabled: !order.length, onSelect: () => sel.all() },
  ]

  const menuFor = (target: HTMLElement): MenuItem[] | null => {
    if (target.closest('input, thead')) return null
    const el = target.closest<HTMLElement>('[data-id]')
    if (!el) return backgroundMenu()
    const id = el.dataset.id!
    const ids = sel.ids.has(id) ? selectedIds() : [id]
    if (!sel.ids.has(id)) sel.only(id)
    return itemMenu(ids)
  }
  const menuRef = useRef(menuFor)
  menuRef.current = menuFor
  const ctx = useMemo(() => contextMenuHandlers(({ target }) => menuRef.current(target), { source: 'files' }), [])

  /* ------------------------------------------------------ window menus */
  const has = sel.ids.size > 0
  const single = sel.ids.size === 1
  const anyProtected = [...sel.ids].some(id => PROTECTED.has(id))
  const anyFile = [...sel.ids].some(id => getNode(id)?.kind === 'file')
  const atRoot = !parentId

  const menus = useMemo<MenuSpec[]>(() => {
    const a = () => act.current
    return [
      {
        label: 'File',
        items: [
          { label: 'New Folder', onSelect: () => void a().newFolder() },
          { label: 'New Text File', onSelect: () => void a().newTextFile() },
          { label: 'Import…', onSelect: () => a().importDialog() },
          { type: 'separator' },
          { label: 'Open', shortcut: shortcutLabel('o', style), disabled: !has, onSelect: () => a().open() },
          { label: 'Rename', shortcut: 'F2', disabled: !single || anyProtected, onSelect: () => a().rename() },
          { label: 'Download', disabled: !anyFile, onSelect: () => a().download() },
          { type: 'separator' },
          { label: trashLabel, shortcut: style === 'mac' ? '⌘⌫' : 'Del', disabled: !has || anyProtected, onSelect: () => a().trash() },
        ],
      },
      {
        label: 'View',
        items: [
          { label: 'Icons', shortcut: shortcutLabel('1', style), checked: view === 'icons', onSelect: () => a().setView('icons') },
          { label: 'List', shortcut: shortcutLabel('2', style), checked: view === 'list', onSelect: () => a().setView('list') },
          { type: 'separator' },
          {
            label: 'Sort By',
            submenu: (['name', 'size', 'kind', 'modified'] as const).map(k => ({
              label: { name: 'Name', size: 'Size', kind: 'Kind', modified: 'Date Modified' }[k],
              checked: sort.key === k,
              onSelect: () => a().sortBy(k),
            })),
          },
        ],
      },
      {
        label: 'Go',
        items: [
          { label: 'Back', shortcut: style === 'mac' ? '⌘[' : 'Alt+Left', disabled: !canBack, onSelect: () => a().back() },
          { label: 'Forward', shortcut: style === 'mac' ? '⌘]' : 'Alt+Right', disabled: !canForward, onSelect: () => a().forward() },
          { label: 'Enclosing Folder', shortcut: style === 'mac' ? '⌘↑' : 'Alt+Up', disabled: atRoot, onSelect: () => a().up() },
          { type: 'separator' },
          ...PLACES.map(id => ({ label: getNode(id)?.name ?? id, icon: PLACE_ICON[id], onSelect: () => a().go(id) })),
          { label: theme.labels.trash, icon: 'trash-empty' as const, onSelect: () => openApp('trash') },
        ],
      },
    ]
  }, [style, has, single, anyProtected, anyFile, trashLabel, view, sort.key, canBack, canForward, atRoot, theme.labels.trash])
  useWindowMenus(winId, menus)

  /* -------------------------------------------------- pointer + mouse */
  const lastPointer = useRef('mouse')
  const collapseTo = useRef<string | null>(null)

  /** Rubber-band selection (mouse, empty area). DOM-only while moving; selection state changes only when the hit set does. */
  const startBand = (e: RPointerEvent<HTMLDivElement>) => {
    const v = viewRef.current
    if (!v) return
    const r0 = v.getBoundingClientRect()
    if (e.clientX - r0.left > v.clientWidth || e.clientY - r0.top > v.clientHeight) return // on a scrollbar
    const additive = e.shiftKey || e.metaKey || e.ctrlKey
    const base = additive ? new Set(sel.ids) : new Set<string>()
    if (!additive) sel.clear()
    const ox = e.clientX - r0.left + v.scrollLeft
    const oy = e.clientY - r0.top + v.scrollTop
    let px = e.clientX
    let py = e.clientY
    let raf = 0
    let band: HTMLDivElement | null = null
    let rects: { id: string; l: number; t: number; r: number; b: number }[] = []
    let last = ''
    const update = () => {
      raf = 0
      const r = v.getBoundingClientRect()
      const cx = px - r.left + v.scrollLeft
      const cy = py - r.top + v.scrollTop
      const l = Math.min(ox, cx)
      const t = Math.min(oy, cy)
      const w = Math.abs(cx - ox)
      const h = Math.abs(cy - oy)
      if (!band) {
        if (w + h < 5) return
        band = document.createElement('div')
        band.className = 'files-band'
        v.appendChild(band)
        rects = Array.from(v.querySelectorAll<HTMLElement>('[data-id]'), el => {
          const b = el.getBoundingClientRect()
          return { id: el.dataset.id!, l: b.left - r.left + v.scrollLeft, t: b.top - r.top + v.scrollTop, r: b.right - r.left + v.scrollLeft, b: b.bottom - r.top + v.scrollTop }
        })
      }
      band.style.transform = `translate(${l}px, ${t}px)`
      band.style.width = `${w}px`
      band.style.height = `${h}px`
      const hits = rects.filter(x => x.r > l && x.l < l + w && x.b > t && x.t < t + h).map(x => x.id)
      const key = hits.join('|')
      if (key === last) return
      last = key
      const ids = new Set(base)
      for (const id of hits) ids.add(id)
      sel.set(ids, hits[hits.length - 1] ?? null)
    }
    const onMove = (ev: PointerEvent) => {
      px = ev.clientX
      py = ev.clientY
      if (!raf) raf = requestAnimationFrame(update)
    }
    const onUp = () => {
      cancelAnimationFrame(raf)
      band?.remove()
      v.removeEventListener('pointermove', onMove)
      v.removeEventListener('pointerup', onUp)
      v.removeEventListener('pointercancel', onUp)
    }
    v.setPointerCapture(e.pointerId)
    v.addEventListener('pointermove', onMove)
    v.addEventListener('pointerup', onUp)
    v.addEventListener('pointercancel', onUp)
  }

  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    ctx.onPointerDown(e)
    lastPointer.current = e.pointerType
    const t = e.target as HTMLElement
    if (t.closest('input, thead')) return
    focusView()
    if (e.pointerType !== 'mouse') return
    const el = t.closest<HTMLElement>('[data-id]')
    if (e.button === 2) {
      if (el && !sel.ids.has(el.dataset.id!)) sel.only(el.dataset.id!)
      return
    }
    if (e.button !== 0) return
    if (!el) return startBand(e)
    const id = el.dataset.id!
    const toggle = e.metaKey || e.ctrlKey
    collapseTo.current = null
    if (e.shiftKey) sel.pick(id, { shift: true, toggle })
    else if (toggle) sel.pick(id, { toggle: true })
    else if (!sel.ids.has(id)) sel.only(id)
    else collapseTo.current = id // keep a multi-selection for dragging; collapse on a plain click
  }

  const onClick = (e: RMouseEvent<HTMLDivElement>) => {
    if (ctx.consumedClick()) return
    const t = e.target as HTMLElement
    if (t.closest('input, thead')) return
    const el = t.closest<HTMLElement>('[data-id]')
    if (lastPointer.current === 'mouse') {
      if (el && collapseTo.current === el.dataset.id && !e.shiftKey && !e.metaKey && !e.ctrlKey) sel.only(el.dataset.id!)
      collapseTo.current = null
      return
    }
    // Touch and pen: a tap opens; in Select mode it toggles.
    if (!el) {
      if (!selectMode) sel.clear()
      return
    }
    const id = el.dataset.id!
    if (selectMode) sel.pick(id, { toggle: true })
    else if (!renaming) {
      sel.only(id)
      act.current.open([id])
    }
  }

  const onDoubleClick = (e: RMouseEvent<HTMLDivElement>) => {
    if (lastPointer.current !== 'mouse') return
    const t = e.target as HTMLElement
    if (t.closest('input, thead')) return
    const el = t.closest<HTMLElement>('[data-id]')
    if (!el) return
    const id = el.dataset.id!
    act.current.open(sel.ids.has(id) ? selectedIds() : [id])
  }

  /* ---------------------------------------------------- drag and drop */
  const hl = useRef<HTMLElement | null>(null)
  const highlight = (el: HTMLElement | null) => {
    if (hl.current === el) return
    if (hl.current) delete hl.current.dataset.drop
    hl.current = el
    if (el) el.dataset.drop = 'true'
  }

  /** Accept a drag over `target` ('trash' = the Trash shortcut). Returns false to refuse. */
  const accept = (e: DragEvent, target: string, el: HTMLElement | null): boolean => {
    const types = e.dataTransfer.types
    const internal = types.includes(NODE_MIME)
    if (internal) {
      const ok = target === 'trash' ? !!dragIds?.some(id => !PROTECTED.has(id)) : !!dragIds && canMoveInto(dragIds, target)
      if (!ok) {
        highlight(null)
        return false
      }
    } else if (!types.includes('Files') || target === 'trash') return false
    e.preventDefault()
    e.dataTransfer.dropEffect = internal ? 'move' : 'copy'
    highlight(el)
    return true
  }

  const drop = (e: DragEvent, target: string) => {
    e.preventDefault()
    highlight(null)
    const raw = e.dataTransfer.getData(NODE_MIME)
    if (raw) {
      let ids: string[] = []
      try {
        ids = JSON.parse(raw) as string[]
      } catch {
        return
      }
      if (target === 'trash') act.current.trash(ids)
      else act.current.moveTo(ids, target)
      return
    }
    if (target !== 'trash' && e.dataTransfer.files.length) void doImport(Array.from(e.dataTransfer.files), target)
  }

  /** Drop handlers for a fixed target (sidebar place, breadcrumb, Trash shortcut). */
  const dropProps = (target: string) => ({
    onDragOver: (e: DragEvent<HTMLElement>) => void accept(e, target, e.currentTarget),
    onDragLeave: (e: DragEvent<HTMLElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null) && hl.current === e.currentTarget) highlight(null)
    },
    onDrop: (e: DragEvent<HTMLElement>) => drop(e, target),
  })

  /** In the item area the target is the folder under the pointer, else the open folder. */
  const viewTarget = (e: DragEvent): { id: string; el: HTMLElement | null } => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-id][data-kind="folder"]')
    if (el && !dragIds?.includes(el.dataset.id!)) return { id: el.dataset.id!, el }
    return { id: folder, el: viewRef.current }
  }

  const viewDrag = {
    onDragStart: (e: DragEvent<HTMLDivElement>) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-id]')
      if (!el) return
      const id = el.dataset.id!
      const ids = (sel.ids.has(id) ? selectedIds() : [id]).filter(x => !PROTECTED.has(x))
      if (!sel.ids.has(id)) sel.only(id)
      if (!ids.length) return e.preventDefault()
      dragIds = ids
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData(NODE_MIME, JSON.stringify(ids))
      e.dataTransfer.setData('text/plain', ids.map(x => getNode(x)?.name ?? '').join('\n'))
    },
    onDragEnd: () => {
      dragIds = null
      highlight(null)
    },
    onDragOver: (e: DragEvent<HTMLDivElement>) => {
      const t = viewTarget(e)
      // Moving within the same folder is a no-op: no highlight, no drop.
      if (!accept(e, t.id, t.el) && t.el !== viewRef.current) accept(e, folder, viewRef.current)
    },
    onDragLeave: (e: DragEvent<HTMLDivElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) highlight(null)
    },
    onDrop: (e: DragEvent<HTMLDivElement>) => drop(e, viewTarget(e).id),
  }

  /* -------------------------------------------------------- keyboard */
  const typeAhead = useRef({ s: '', t: 0 })
  const columns = () => {
    if (view !== 'icons') return 1
    const els = focusRef.current?.querySelectorAll<HTMLElement>('[data-id]')
    if (!els || els.length < 2) return 1
    const top = els[0].offsetTop
    let c = 1
    while (c < els.length && els[c].offsetTop === top) c++
    return c
  }

  /** Keys for the item area (focus on the grid/list). */
  const onViewKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('input, textarea, select, button')) return
    const k = e.key
    const mod = e.metaKey || e.ctrlKey
    const a = act.current
    let handled = true
    if (mod && k.toLowerCase() === 'a') sel.all()
    else if ((k === 'Enter' && !mod) || (mod && (k.toLowerCase() === 'o' || k === 'ArrowDown'))) a.open()
    else if (k === 'F2') a.rename()
    else if (k === 'Delete' || (mod && k === 'Backspace')) a.trash() // a bare Backspace never trashes (type-ahead typos)
    else if (k === 'Escape') {
      if (selectMode) setSelectMode(false)
      else sel.clear()
    } else if (!mod && !e.altKey && (k === 'Home' || k === 'End' || k.startsWith('Arrow'))) {
      const cols = columns()
      const by: Record<string, (i: number, n: number) => number> = {
        Home: () => 0,
        End: (_, n) => n - 1,
        ArrowDown: i => i + cols,
        ArrowUp: i => i - cols,
        ...(view === 'icons' ? { ArrowRight: (i: number) => i + 1, ArrowLeft: (i: number) => i - 1 } : {}),
      }
      const f = by[k]
      if (f) sel.moveLead(f, e.shiftKey)
      else handled = false
    } else if (k.length === 1 && !mod && !e.altKey && /\S/.test(k)) {
      // Type-ahead: jump to the first name starting with what was typed recently.
      const ta = typeAhead.current
      ta.s = e.timeStamp - ta.t > 800 ? k : ta.s + k
      ta.t = e.timeStamp
      const q = ta.s.toLowerCase()
      const hit = sorted.find(n => n.name.toLowerCase().startsWith(q))
      if (hit) sel.only(hit.id)
    } else handled = false
    if (handled) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  /** Window-wide shortcuts (work from the toolbar and sidebar too). */
  const onRootKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('input, textarea, select')) return
    const k = e.key
    const mod = e.metaKey || e.ctrlKey
    const a = act.current
    let handled = true
    if ((mod && k === 'ArrowUp') || (e.altKey && !mod && k === 'ArrowUp')) a.up()
    else if ((mod && k === '[') || (e.altKey && !mod && k === 'ArrowLeft')) a.back()
    else if ((mod && k === ']') || (e.altKey && !mod && k === 'ArrowRight')) a.forward()
    else if (mod && e.shiftKey && k.toLowerCase() === 'n') void a.newFolder()
    else if (mod && !e.shiftKey && k === '1') a.setView('icons')
    else if (mod && !e.shiftKey && k === '2') a.setView('list')
    else handled = false
    if (handled) {
      e.preventDefault()
      e.stopPropagation() // Alt+Up would otherwise also maximize the window
    }
  }

  /* --------------------------------------------------------- render */
  const thumbs = perf === 'full'
  const draggable = !touch && !phone
  const viewProps = {
    nodes: sorted,
    selected: sel.ids,
    lead: sel.lead,
    renaming,
    prefix,
    draggable,
    thumbs,
    label: viewLabel,
    h24,
    focusRef,
    onRenameDone,
  }

  const places = () =>
    PLACES.map(id => (
      <SidebarItem
        key={id}
        icon={PLACE_ICON[id]}
        label={getNode(id)?.name ?? id}
        current={folder === id}
        onClick={() => go(id)}
        {...dropProps(id)}
      />
    ))
  const trashItem = () => (
    <SidebarItem
      icon={trashFull ? 'trash-full' : 'trash-empty'}
      label={theme.labels.trash}
      onClick={() => openApp('trash')}
      {...dropProps('trash')}
    />
  )

  const selCount = sel.ids.size
  const status = selCount ? `${selCount} of ${plural(order.length, 'item')} selected` : plural(order.length, 'item')

  return (
    <div ref={rootRef} className="files-root" data-form={form} data-view={view} onKeyDown={onRootKeyDown}>
      <div className="files-layout">
        {!phone && (
          <Sidebar label="Places">
            <div className="os-sidebar-section">Places</div>
            {places()}
            <div className="os-sidebar-section">System</div>
            {trashItem()}
          </Sidebar>
        )}

        <div className="files-main">
          {/* Shown on phones and in narrow windows (CSS container query) instead of the sidebar. */}
          <div className="files-places" role="group" aria-label="Places">
            {places()}
            {trashItem()}
          </div>

          <Toolbar label="Folder actions">
            <ToolbarButton aria-label="Back" title="Back" disabled={!canBack} onClick={() => act.current.back()}>
              <Glyph d="M10 3 5 8l5 5" />
            </ToolbarButton>
            {!phone && (
              <ToolbarButton aria-label="Forward" title="Forward" disabled={!canForward} onClick={() => act.current.forward()}>
                <Glyph d="m6 3 5 5-5 5" />
              </ToolbarButton>
            )}
            <ToolbarButton aria-label="Enclosing folder" title="Enclosing folder" disabled={atRoot} onClick={() => act.current.up()}>
              <Glyph d="M8 13V3M3.5 7.5 8 3l4.5 4.5" />
            </ToolbarButton>
            <ToolbarSep />
            {selectMode ? (
              <>
                <ToolbarButton disabled={!has || anyProtected} onClick={() => act.current.trash()}>
                  {trashLabel}
                </ToolbarButton>
                <ToolbarButton
                  disabled={!has || anyProtected}
                  data-menu-source="files-move"
                  onClick={e => {
                    const r = e.currentTarget.getBoundingClientRect()
                    openMenu({ items: moveTargets(selectedIds()), x: r.left, y: r.bottom, anchor: r, sheet: phone, title: 'Move to', source: 'files-move' })
                  }}
                >
                  Move
                </ToolbarButton>
              </>
            ) : (
              <>
                <ToolbarButton icon="folder" title="New Folder" aria-label="New Folder" onClick={() => void act.current.newFolder()}>
                  {!phone && <span className="files-tb-text">New Folder</span>}
                </ToolbarButton>
                <ToolbarButton title="Import pictures or text files from this computer" aria-label="Import" onClick={() => act.current.importDialog()}>
                  <Glyph d="M8 2.5v7.5M4.5 6.5 8 10l3.5-3.5M3 12.5h10" />
                  {!phone && <span className="files-tb-text">Import</span>}
                </ToolbarButton>
              </>
            )}
            <span className="files-spacer" />
            {!selectMode && (
              <span className="files-viewtoggle" role="group" aria-label="View">
                <ToolbarButton aria-label="Icons" title="Icons" aria-pressed={view === 'icons'} onClick={() => setView('icons')}>
                  <Glyph d="M2.5 2.5h4v4h-4zM9.5 2.5h4v4h-4zM2.5 9.5h4v4h-4zM9.5 9.5h4v4h-4z" />
                </ToolbarButton>
                <ToolbarButton aria-label="List" title="List" aria-pressed={view === 'list'} onClick={() => setView('list')}>
                  <Glyph d="M2.5 4h11M2.5 8h11M2.5 12h11" />
                </ToolbarButton>
              </span>
            )}
            {touch && (
              <ToolbarButton
                aria-pressed={selectMode}
                onClick={() => {
                  setSelectMode(m => !m)
                  sel.clear()
                }}
              >
                {selectMode ? 'Done' : 'Select'}
              </ToolbarButton>
            )}
          </Toolbar>

          <nav ref={crumbsRef} className="files-crumbs" aria-label="Path">
            <ol>
              {path.map((n, i) => (
                <li key={n.id}>
                  {i > 0 && <span className="files-crumb-sep" aria-hidden>›</span>}
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={i === 0 ? 'drive' : 'folder'}
                    aria-current={i === path.length - 1 ? 'location' : undefined}
                    onClick={() => go(n.id)}
                    {...dropProps(n.id)}
                  >
                    {n.name}
                  </Button>
                </li>
              ))}
            </ol>
          </nav>

          <div
            ref={viewRef}
            className="files-view os-scroll"
            data-select-mode={selectMode || undefined}
            onPointerDown={onPointerDown}
            onPointerMove={ctx.onPointerMove}
            onPointerUp={ctx.onPointerUp}
            onPointerCancel={ctx.onPointerCancel}
            onContextMenu={ctx.onContextMenu}
            onClick={onClick}
            onDoubleClick={onDoubleClick}
            onKeyDown={onViewKeyDown}
            {...viewDrag}
          >
            {view === 'icons' ? <GridView {...viewProps} /> : phone ? <PhoneList {...viewProps} /> : <TableView {...viewProps} sort={sort} onSort={k => act.current.sortBy(k)} />}
            {!order.length && (
              <div className="files-empty">
                <Icon name="folder-open" size={48} />
                <p>This folder is empty</p>
                <p className="os-hint">{touch ? 'Tap Import to add pictures or text files.' : 'Drop pictures or text files here, or choose Import.'}</p>
              </div>
            )}
          </div>
        </div>

        <StatusBar>
          <StatusCell>{status}</StatusCell>
          <StatusCell>
            <span role="status" aria-live="polite">
              {notice ?? ''}
            </span>
          </StatusCell>
        </StatusBar>
      </div>

      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        accept="image/*,text/*,.txt,.md,.markdown,.json,.csv,.log"
        onChange={e => {
          const list = e.currentTarget.files
          if (list?.length) void doImport(Array.from(list))
          e.currentTarget.value = ''
        }}
      />
    </div>
  )
}

/** 16 px stroke glyph in the current text colour (toolbar arrows, view toggles). */
function Glyph({ d }: { d: string }): ReactNode {
  return (
    <svg className="files-glyph" width="16" height="16" viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  )
}
