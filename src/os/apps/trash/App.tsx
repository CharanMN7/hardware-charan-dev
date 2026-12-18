import { memo, useEffect, useMemo, useRef, useState, type DragEvent, type RefObject, type KeyboardEvent, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent } from 'react'
import { appName } from '@os/core/apps'
import { useShortcutStyle, useWindowMenus, useWindowTitle } from '@os/core/appkit'
import { useEnv } from '@os/core/env'
import { destroy, DOCS, formatSize, fsStore, getNode, move, pathOf, restore, trash, useFsReady, useTrash, type FsNode } from '@os/core/fs'
import { contextMenuHandlers } from '@os/core/gestures'
import { useSetting } from '@os/core/settings'
import { Icon, useTheme } from '@os/core/themes'
import type { AppProps, MenuItem, MenuSpec } from '@os/core/types'
import { openApp, wm } from '@os/core/wm'
import { appStyle } from '@os/core/styles'
import { Button, StatusBar, StatusCell, Toolbar, ToolbarButton } from '@os/ui'
import { NODE_MIME, PROTECTED, formatDate, iconFor, isInTrash, plural, useSelection } from '../files/shared'
import manifest from './manifest'
import css from './trash.css?inline'

appStyle('trash', css)

/**
 * Trash / Recycle Bin: everything moved to the trash (top-level items only;
 * a trashed folder keeps its contents). Put back, delete forever, empty, with
 * an inline confirmation instead of a blocking browser dialog. Files can be
 * dragged here from any Files window.
 */

type SortKey = 'name' | 'from' | 'at' | 'size'
interface Sort { key: SortKey; dir: 1 | -1 }
type Confirm = { ids: string[] } | { all: true }

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const fromOf = (n: FsNode) => (n.trashed ? pathOf(n.trashed.from) : '')

/**
 * Where Put Back sends an item: its old folder, or — when that folder is gone or is
 * itself in the Trash (so Empty Trash would delete the item with it) — the nearest
 * folder above it that is not, else Documents.
 */
function putBackTarget(from: string): string {
  for (let n = getNode(from); n; n = n.parent ? getNode(n.parent) : undefined) if (n.kind === 'folder' && !isInTrash(n.id)) return n.id
  return DOCS
}

/** Restore one item to `to`. fs.restore only knows the old folder, so a redirected item is moved after. */
async function putBack(id: string, to: string) {
  await restore(id)
  const n = getNode(id)
  if (n && !n.trashed && n.parent !== to) await move(id, to)
}

/** Bytes of a node and, for folders, everything inside it. */
function deepSize(id: string, kids: Map<string, FsNode[]>): number {
  let total = 0
  const stack = [id]
  while (stack.length) {
    const x = stack.pop()!
    total += getNode(x)?.kind === 'file' ? getNode(x)!.size : 0
    for (const c of kids.get(x) ?? []) stack.push(c.id)
  }
  return total
}

export default function TrashApp(props: AppProps) {
  const ready = useFsReady()
  if (!ready) return <div className="trash-root" aria-busy="true" />
  return <TrashView {...props} />
}

function TrashView({ winId }: AppProps) {
  const theme = useTheme()
  const form = useEnv('form')
  const input = useEnv('input')
  const h24 = useSetting('clock24')
  const style = useShortcutStyle()
  const phone = form === 'phone'
  const touch = input === 'touch'
  const label = appName(manifest, theme.id)
  const restoreLabel = style === 'mac' ? 'Put Back' : 'Restore'

  const items = useTrash()
  const [sort, setSort] = useState<Sort>({ key: 'at', dir: -1 })
  const sorted = useMemo(() => {
    const out = items.slice()
    out.sort((a, b) => {
      let d = 0
      if (sort.key === 'name') d = collator.compare(a.name, b.name)
      else if (sort.key === 'from') d = collator.compare(fromOf(a), fromOf(b))
      else if (sort.key === 'size') d = a.size - b.size
      else d = (a.trashed?.at ?? 0) - (b.trashed?.at ?? 0)
      return (d || collator.compare(a.name, b.name)) * sort.dir
    })
    return out
  }, [items, sort])
  const order = useMemo(() => sorted.map(n => n.id), [sorted])
  const sel = useSelection(order)
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const prefix = `${winId}-t-`

  useWindowTitle(winId, label)

  const total = useMemo(() => {
    const kids = new Map<string, FsNode[]>()
    for (const n of Object.values(fsStore.get().nodes)) if (n.parent) (kids.get(n.parent) ?? kids.set(n.parent, []).get(n.parent)!).push(n)
    return items.reduce((s, n) => s + deepSize(n.id, kids), 0)
  }, [items])

  /* --------------------------------------------------------- actions */
  const selectedIds = () => order.filter(id => sel.ids.has(id))
  const focusList = () => requestAnimationFrame(() => listRef.current?.focus({ preventScroll: true }))

  const actions = {
    restore(ids = selectedIds()) {
      if (!ids.length) return
      // Shallow first: putting back a folder together with items trashed from inside it
      // returns those items into it (restore updates the store synchronously).
      const depth = (id: string) => pathOf(getNode(id)?.trashed?.from ?? '').split('/').length
      let moved = 0
      let where = DOCS
      for (const id of [...ids].sort((a, b) => depth(a) - depth(b))) {
        const from = getNode(id)?.trashed?.from
        if (!from) continue
        const to = putBackTarget(from)
        if (to !== from) {
          moved++
          where = to
        }
        void putBack(id, to)
      }
      sel.clear()
      const done = `${style === 'mac' ? 'Put back' : 'Restored'} ${plural(ids.length, 'item')}`
      // Say where an item went when its original folder could not take it.
      setNotice(moved ? `${done}; ${moved === ids.length && moved === 1 ? 'it' : plural(moved, 'item')} went to ${pathOf(where)} (original folder gone or in the ${label})` : done)
    },
    askDelete(ids = selectedIds()) {
      if (ids.length) setConfirm({ ids })
    },
    askEmpty() {
      if (items.length) setConfirm({ all: true })
    },
    preview(id: string) {
      if (getNode(id)?.kind === 'file') openApp('viewer', { file: id })
    },
    showOriginal(id: string) {
      const from = getNode(id)?.trashed?.from
      if (from && getNode(from)) openApp('files', { folder: from })
    },
  }
  const act = useRef(actions)
  act.current = actions

  const runConfirm = async () => {
    const c = confirm
    if (!c) return
    setBusy(true)
    try {
      const ids = 'all' in c ? items.map(n => n.id) : c.ids
      for (const id of ids) await destroy(id)
      setNotice('all' in c ? `${label} emptied` : `Deleted ${plural(ids.length, 'item')} forever`)
    } finally {
      setBusy(false)
      setConfirm(null)
      sel.clear()
      focusList()
    }
  }
  const cancelConfirm = () => {
    setConfirm(null)
    focusList()
  }

  // The confirmation takes focus on its safe button.
  useEffect(() => {
    if (confirm) cancelRef.current?.focus()
  }, [confirm])

  useEffect(() => {
    if (wm.get().focused === winId && !touch) listRef.current?.focus({ preventScroll: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (sel.lead) document.getElementById(prefix + sel.lead)?.scrollIntoView({ block: 'nearest' })
  }, [sel.lead, prefix])

  /* ----------------------------------------------------------- menus */
  const has = sel.ids.size > 0
  const any = items.length > 0
  const menus = useMemo<MenuSpec[]>(
    () => [
      {
        label: 'File',
        items: [
          { label: restoreLabel, shortcut: style === 'mac' ? '⌘⌫' : undefined, disabled: !has, onSelect: () => act.current.restore() },
          { label: 'Delete Forever…', shortcut: style === 'mac' ? '⌫' : 'Del', disabled: !has, onSelect: () => act.current.askDelete() },
          { type: 'separator' },
          { label: `Empty ${label}…`, disabled: !any, onSelect: () => act.current.askEmpty() },
        ],
      },
      {
        label: 'Edit',
        items: [{ label: 'Select All', shortcut: style === 'mac' ? '⌘A' : 'Ctrl+A', disabled: !any, onSelect: () => sel.all() }],
      },
    ],
    [restoreLabel, style, has, any, label, sel.all],
  )
  useWindowMenus(winId, menus)

  const itemMenu = (ids: string[]): MenuItem[] => {
    const one = ids.length === 1 ? getNode(ids[0]) : undefined
    const from = one?.trashed?.from
    return [
      { label: restoreLabel, onSelect: () => act.current.restore(ids) },
      { label: 'Delete Forever…', onSelect: () => act.current.askDelete(ids) },
      { type: 'separator' },
      { label: 'Preview', disabled: one?.kind !== 'file', onSelect: () => one && act.current.preview(one.id) },
      { label: 'Show Original Location', disabled: !from || !getNode(from), onSelect: () => one && act.current.showOriginal(one.id) },
    ]
  }
  const menuFor = (target: HTMLElement): MenuItem[] | null => {
    if (target.closest('thead, .os-dialog')) return null
    const el = target.closest<HTMLElement>('[data-id]')
    if (!el) return [
      { label: `Empty ${label}…`, disabled: !items.length, onSelect: () => act.current.askEmpty() },
      { label: 'Select All', disabled: !items.length, onSelect: () => sel.all() },
    ]
    const id = el.dataset.id!
    if (!sel.ids.has(id)) sel.only(id)
    return itemMenu(sel.ids.has(id) ? selectedIds() : [id])
  }
  const menuRef = useRef(menuFor)
  menuRef.current = menuFor
  const ctx = useMemo(() => contextMenuHandlers(({ target }) => menuRef.current(target), { source: 'trash' }), [])

  /* --------------------------------------------------- pointer + keys */
  const lastPointer = useRef('mouse')
  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    ctx.onPointerDown(e)
    lastPointer.current = e.pointerType
    const t = e.target as HTMLElement
    if (t.closest('thead')) return
    listRef.current?.focus({ preventScroll: true })
    if (e.pointerType !== 'mouse') return
    const el = t.closest<HTMLElement>('[data-id]')
    if (!el) {
      if (e.button === 0) sel.clear()
      return
    }
    const id = el.dataset.id!
    if (e.button === 2) {
      if (!sel.ids.has(id)) sel.only(id)
      return
    }
    sel.pick(id, { shift: e.shiftKey, toggle: e.metaKey || e.ctrlKey })
  }
  const onClick = (e: RMouseEvent<HTMLDivElement>) => {
    if (ctx.consumedClick() || lastPointer.current === 'mouse') return
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-id]')
    // Touch: taps toggle, so several items can be picked without modifier keys.
    if (el) sel.pick(el.dataset.id!, { toggle: true })
  }
  const onDoubleClick = (e: RMouseEvent<HTMLDivElement>) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-id]')
    if (el && lastPointer.current === 'mouse') act.current.preview(el.dataset.id!)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement
    if (t.closest('input, textarea, select')) return
    const k = e.key
    const mod = e.metaKey || e.ctrlKey
    if (confirm) {
      if (k === 'Escape') {
        e.preventDefault()
        cancelConfirm()
      }
      return
    }
    if (t.closest('button')) return
    let handled = true
    if (mod && k.toLowerCase() === 'a') sel.all()
    else if (mod && k === 'Backspace') act.current.restore()
    else if (k === 'Delete' || k === 'Backspace') act.current.askDelete()
    else if (k === 'Enter' && sel.lead) act.current.preview(sel.lead)
    else if (k === 'ArrowDown') sel.moveLead(i => i + 1, e.shiftKey)
    else if (k === 'ArrowUp') sel.moveLead(i => i - 1, e.shiftKey)
    else if (k === 'Home') sel.moveLead(() => 0, e.shiftKey)
    else if (k === 'End') sel.moveLead((_, n) => n - 1, e.shiftKey)
    else if (k === 'Escape') sel.clear()
    else handled = false
    if (handled) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  /* ------------------------------------------- drop from Files = trash */
  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes(NODE_MIME)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (!e.currentTarget.dataset.drop) e.currentTarget.dataset.drop = 'true'
  }
  const onDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) delete e.currentTarget.dataset.drop
  }
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    delete e.currentTarget.dataset.drop
    const raw = e.dataTransfer.getData(NODE_MIME)
    if (!raw) return
    e.preventDefault()
    try {
      const ids = (JSON.parse(raw) as string[]).filter(id => !PROTECTED.has(id))
      for (const id of ids) void trash(id)
      if (ids.length) setNotice(`Moved ${plural(ids.length, 'item')} to the ${label}`)
    } catch {
      /* not ours */
    }
  }

  /* ---------------------------------------------------------- render */
  const count = items.length
  const confirmText = confirm
    ? 'all' in confirm
      ? { title: `Empty the ${label}?`, body: `${plural(count, 'item')} will be erased forever. This can’t be undone.`, ok: `Empty ${label}` }
      : {
          title: confirm.ids.length === 1 ? `Delete “${getNode(confirm.ids[0])?.name ?? 'item'}” forever?` : `Delete ${confirm.ids.length} items forever?`,
          body: 'This can’t be undone.',
          ok: 'Delete Forever',
        }
    : null

  const listProps = { nodes: sorted, selected: sel.ids, lead: sel.lead, prefix, h24, label }

  return (
    <div
      ref={rootRef}
      className="trash-root"
      data-form={form}
      onKeyDown={onKeyDown}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <Toolbar label={`${label} actions`}>
        <ToolbarButton disabled={!has || !!confirm} onClick={() => act.current.restore()}>
          <Glyph d="M6 3.5 2.5 7 6 10.5M3 7h7a3.5 3.5 0 0 1 0 7H8" />
          <span>{restoreLabel}</span>
        </ToolbarButton>
        <ToolbarButton disabled={!has || !!confirm} onClick={() => act.current.askDelete()}>
          <Glyph d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 9h5.6l.7-9" />
          <span>Delete</span>
        </ToolbarButton>
        <span className="trash-spacer" />
        <ToolbarButton disabled={!any || !!confirm} onClick={() => act.current.askEmpty()}>
          <span>Empty…</span>
        </ToolbarButton>
      </Toolbar>

      {confirmText && (
        <div className="os-dialog trash-confirm" role="alertdialog" aria-labelledby={`${prefix}cq`} aria-describedby={`${prefix}cd`}>
          <div className="os-dialog-icon">
            <Icon name="trash-full" size={32} />
          </div>
          <div className="os-dialog-message">
            <strong id={`${prefix}cq`}>{confirmText.title}</strong>
            <p id={`${prefix}cd`} className="os-hint">
              {confirmText.body}
            </p>
          </div>
          <div className="os-dialog-actions">
            <Button ref={cancelRef} disabled={busy} onClick={cancelConfirm}>
              Cancel
            </Button>
            <Button variant="danger" disabled={busy} onClick={() => void runConfirm()}>
              {busy ? 'Deleting…' : confirmText.ok}
            </Button>
          </div>
        </div>
      )}

      <div
        className="trash-view os-scroll"
        onPointerDown={onPointerDown}
        onPointerMove={ctx.onPointerMove}
        onPointerUp={ctx.onPointerUp}
        onPointerCancel={ctx.onPointerCancel}
        onContextMenu={ctx.onContextMenu}
        onClick={onClick}
        onDoubleClick={onDoubleClick}
        inert={confirm ? true : undefined}
      >
        {count === 0 ? (
          <div className="trash-empty">
            <Icon name="trash-empty" size={64} />
            <p className="trash-empty-title">{label} is empty</p>
            <p className="os-hint">Things you delete in Files wait here until you empty the {label}.</p>
          </div>
        ) : phone ? (
          <PhoneList {...listProps} focusRef={listRef} />
        ) : (
          <Table {...listProps} focusRef={listRef} sort={sort} onSort={k => setSort(s => (s.key === k ? { key: k, dir: s.dir === 1 ? -1 : 1 } : { key: k, dir: k === 'at' ? -1 : 1 }))} />
        )}
      </div>

      <StatusBar>
        <StatusCell>{count ? `${plural(count, 'item')} · ${formatSize(total)}` : 'Empty'}</StatusCell>
        {sel.ids.size > 0 && <StatusCell>{sel.ids.size} selected</StatusCell>}
        <StatusCell>
          <span role="status" aria-live="polite">
            {notice ?? ''}
          </span>
        </StatusCell>
      </StatusBar>
    </div>
  )
}

/* ------------------------------------------------------------- views */

interface ListProps {
  nodes: FsNode[]
  selected: ReadonlySet<string>
  lead: string | null
  prefix: string
  h24: boolean
  label: string
  focusRef: RefObject<HTMLElement | null>
}

const COLS: { key: SortKey; label: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'from', label: 'Original Location' },
  { key: 'at', label: 'Date Deleted' },
  { key: 'size', label: 'Size' },
]

const Row = memo(function Row({ node, id, selected, lead, h24 }: { node: FsNode; id: string; selected: boolean; lead: boolean; h24: boolean }) {
  return (
    <tr id={id} className="trash-row" data-id={node.id} aria-selected={selected} data-lead={lead || undefined}>
      <td className="trash-cell-name">
        <span className="trash-name">
          <Icon name={iconFor(node)} size={16} />
          <span className="trash-name-text">{node.name}</span>
        </span>
      </td>
      <td>{fromOf(node)}</td>
      <td>{node.trashed ? formatDate(node.trashed.at, h24) : ''}</td>
      <td className="trash-cell-num">{node.kind === 'folder' ? '--' : formatSize(node.size)}</td>
    </tr>
  )
})

function Table({ nodes, selected, lead, prefix, h24, label, focusRef, sort, onSort }: ListProps & { sort: Sort; onSort(k: SortKey): void }) {
  return (
    <table
      ref={focusRef as RefObject<HTMLTableElement>}
      className="os-table trash-table"
      role="grid"
      aria-label={label}
      aria-multiselectable
      aria-activedescendant={lead ? prefix + lead : undefined}
      tabIndex={0}
    >
      <colgroup>
        <col />
        <col className="trash-col-from" />
        <col className="trash-col-at" />
        <col className="trash-col-size" />
      </colgroup>
      <thead>
        <tr>
          {COLS.map(c => (
            <th key={c.key} scope="col" aria-sort={sort.key === c.key ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
              <button type="button" className="trash-th" tabIndex={-1} onClick={() => onSort(c.key)}>
                <span>{c.label}</span>
                {sort.key === c.key && <span className="trash-sort-arrow" aria-hidden>{sort.dir > 0 ? '▲' : '▼'}</span>}
              </button>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {nodes.map(n => (
          <Row key={n.id} node={n} id={prefix + n.id} selected={selected.has(n.id)} lead={lead === n.id} h24={h24} />
        ))}
      </tbody>
    </table>
  )
}

const PhoneRow = memo(function PhoneRow({ node, id, selected, lead, h24 }: { node: FsNode; id: string; selected: boolean; lead: boolean; h24: boolean }) {
  const from = fromOf(node).split('/').filter(Boolean).pop() ?? 'Disk'
  return (
    <li id={id} className="os-list-item trash-li" role="option" data-id={node.id} aria-selected={selected} data-lead={lead || undefined}>
      <span className="os-list-icon trash-li-icon">
        <Icon name={iconFor(node)} size={32} />
      </span>
      <span className="trash-li-text">
        <span className="os-list-label trash-li-name">{node.name}</span>
        <span className="os-hint trash-li-detail">
          From {from}
          {node.trashed ? ` · ${formatDate(node.trashed.at, h24)}` : ''}
        </span>
      </span>
      <span className="trash-li-check" aria-hidden>
        {selected ? '✓' : ''}
      </span>
    </li>
  )
})

function PhoneList({ nodes, selected, lead, prefix, h24, label, focusRef }: ListProps) {
  return (
    <ul
      ref={focusRef as RefObject<HTMLUListElement>}
      className="os-list trash-list"
      role="listbox"
      aria-label={label}
      aria-multiselectable
      aria-activedescendant={lead ? prefix + lead : undefined}
      tabIndex={0}
    >
      {nodes.map(n => (
        <PhoneRow key={n.id} node={n} id={prefix + n.id} selected={selected.has(n.id)} lead={lead === n.id} h24={h24} />
      ))}
    </ul>
  )
}

function Glyph({ d }: { d: string }) {
  return (
    <svg className="trash-glyph" width="16" height="16" viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  )
}
