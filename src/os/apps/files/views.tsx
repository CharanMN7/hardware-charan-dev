/**
 * The three ways Files shows a folder. Items are dumb, memoized and carry
 * `data-id`; every pointer/keyboard/drag event is delegated to the view
 * container in App.tsx, so a selection change re-renders only the items whose
 * `selected`/`lead` flag flipped.
 */
import { memo, useLayoutEffect, useRef, type Ref } from 'react'
import { formatSize, isImage, type FsNode } from '@os/core/fs'
import { Icon } from '@os/core/themes'
import { formatDate, iconFor, kindOf } from './shared'
import { Thumb } from './thumbs'

export type SortKey = 'name' | 'size' | 'kind' | 'modified'
export interface Sort { key: SortKey; dir: 1 | -1 }

interface ViewProps {
  nodes: FsNode[]
  selected: ReadonlySet<string>
  lead: string | null
  renaming: string | null
  /** Unique per window, for aria-activedescendant ids. */
  prefix: string
  draggable: boolean
  thumbs: boolean
  label: string
  h24: boolean
  focusRef: Ref<HTMLElement>
  onRenameDone(id: string, name: string | null): void
}

/* ------------------------------------------------------------ rename */

function RenameField({ node, onDone }: { node: FsNode; onDone(id: string, name: string | null): void }) {
  const ref = useRef<HTMLInputElement>(null)
  const done = useRef(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.focus({ preventScroll: true })
    // Select the name without its extension, like every desktop OS.
    const dot = node.kind === 'file' ? node.name.lastIndexOf('.') : -1
    el.setSelectionRange(0, dot > 0 ? dot : node.name.length)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const finish = (v: string | null) => {
    if (done.current) return
    done.current = true
    onDone(node.id, v)
  }
  return (
    <input
      ref={ref}
      className="os-input files-rename"
      defaultValue={node.name}
      aria-label={`Rename ${node.name}`}
      spellCheck={false}
      autoComplete="off"
      enterKeyHint="done"
      onKeyDown={e => {
        e.stopPropagation()
        if (e.key === 'Enter') finish(e.currentTarget.value)
        else if (e.key === 'Escape') finish(null)
      }}
      onBlur={e => finish(e.currentTarget.value)}
      onDoubleClick={e => e.stopPropagation()}
      onDragStart={e => e.preventDefault()}
    />
  )
}

/* -------------------------------------------------------------- icons */

const GridItem = memo(function GridItem({ node, id, selected, lead, renaming, draggable, thumbs, onRenameDone }: {
  node: FsNode; id: string; selected: boolean; lead: boolean; renaming: boolean; draggable: boolean; thumbs: boolean
  onRenameDone: ViewProps['onRenameDone']
}) {
  return (
    <div
      id={id}
      role="option"
      className="files-item"
      data-id={node.id}
      data-kind={node.kind}
      aria-selected={selected}
      data-lead={lead || undefined}
      draggable={draggable && !renaming}
      title={renaming ? undefined : node.name}
    >
      <span className="files-item-img">
        {thumbs && isImage(node) ? <Thumb node={node} size={48} /> : <Icon name={iconFor(node)} size={48} />}
      </span>
      {renaming ? <RenameField node={node} onDone={onRenameDone} /> : <span className="files-item-label">{node.name}</span>}
    </div>
  )
})

export function GridView({ nodes, selected, lead, renaming, prefix, draggable, thumbs, label, focusRef, onRenameDone }: ViewProps) {
  return (
    <div
      ref={focusRef as Ref<HTMLDivElement>}
      className="files-grid"
      role="listbox"
      aria-label={label}
      aria-multiselectable
      aria-activedescendant={lead ? prefix + lead : undefined}
      tabIndex={0}
    >
      {nodes.map(n => (
        <GridItem
          key={n.id}
          node={n}
          id={prefix + n.id}
          selected={selected.has(n.id)}
          lead={lead === n.id}
          renaming={renaming === n.id}
          draggable={draggable}
          thumbs={thumbs}
          onRenameDone={onRenameDone}
        />
      ))}
    </div>
  )
}

/* -------------------------------------------------------------- table */

const COLS: { key: SortKey; label: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'size', label: 'Size' },
  { key: 'kind', label: 'Kind' },
  { key: 'modified', label: 'Date Modified' },
]

const Row = memo(function Row({ node, id, selected, lead, renaming, draggable, h24, onRenameDone }: {
  node: FsNode; id: string; selected: boolean; lead: boolean; renaming: boolean; draggable: boolean; h24: boolean
  onRenameDone: ViewProps['onRenameDone']
}) {
  return (
    <tr id={id} className="files-row" data-id={node.id} data-kind={node.kind} aria-selected={selected} data-lead={lead || undefined} draggable={draggable && !renaming}>
      <td className="files-cell-name">
        <span className="files-name">
          <Icon name={iconFor(node)} size={16} />
          {renaming ? <RenameField node={node} onDone={onRenameDone} /> : <span className="files-name-text">{node.name}</span>}
        </span>
      </td>
      <td className="files-cell-num">{node.kind === 'folder' ? '--' : formatSize(node.size)}</td>
      <td>{kindOf(node)}</td>
      <td>{formatDate(node.modified, h24)}</td>
    </tr>
  )
})

export function TableView({ nodes, selected, lead, renaming, prefix, draggable, label, h24, focusRef, onRenameDone, sort, onSort }: ViewProps & { sort: Sort; onSort(k: SortKey): void }) {
  return (
    <table
      ref={focusRef as Ref<HTMLTableElement>}
      className="os-table files-table"
      role="grid"
      aria-label={label}
      aria-multiselectable
      aria-activedescendant={lead ? prefix + lead : undefined}
      tabIndex={0}
    >
      <colgroup>
        <col />
        <col className="files-col-size" />
        <col className="files-col-kind" />
        <col className="files-col-date" />
      </colgroup>
      <thead>
        <tr>
          {COLS.map(c => (
            <th key={c.key} scope="col" aria-sort={sort.key === c.key ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
              <button type="button" className="files-th" tabIndex={-1} onClick={() => onSort(c.key)}>
                <span>{c.label}</span>
                {sort.key === c.key && <span className="files-sort-arrow" aria-hidden>{sort.dir > 0 ? '▲' : '▼'}</span>}
              </button>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {nodes.map(n => (
          <Row
            key={n.id}
            node={n}
            id={prefix + n.id}
            selected={selected.has(n.id)}
            lead={lead === n.id}
            renaming={renaming === n.id}
            draggable={draggable}
            h24={h24}
            onRenameDone={onRenameDone}
          />
        ))}
      </tbody>
    </table>
  )
}

/* -------------------------------------------------------- phone list */

const PhoneRow = memo(function PhoneRow({ node, id, selected, lead, renaming, thumbs, h24, onRenameDone }: {
  node: FsNode; id: string; selected: boolean; lead: boolean; renaming: boolean; thumbs: boolean; h24: boolean
  onRenameDone: ViewProps['onRenameDone']
}) {
  const detail = node.kind === 'folder' ? formatDate(node.modified, h24) : `${formatSize(node.size)} · ${formatDate(node.modified, h24)}`
  return (
    <li id={id} className="os-list-item files-li" role="option" data-id={node.id} data-kind={node.kind} aria-selected={selected} data-lead={lead || undefined}>
      <span className="os-list-icon files-li-icon">
        {thumbs && isImage(node) ? <Thumb node={node} size={36} /> : <Icon name={iconFor(node)} size={32} />}
      </span>
      <span className="files-li-text">
        {renaming ? <RenameField node={node} onDone={onRenameDone} /> : <span className="os-list-label files-li-name">{node.name}</span>}
        <span className="os-hint files-li-detail">{detail}</span>
      </span>
      {node.kind === 'folder' && <span className="files-li-chevron" aria-hidden>›</span>}
    </li>
  )
})

export function PhoneList({ nodes, selected, lead, renaming, prefix, thumbs, label, h24, focusRef, onRenameDone }: ViewProps) {
  return (
    <ul
      ref={focusRef as Ref<HTMLUListElement>}
      className="os-list files-list"
      role="listbox"
      aria-label={label}
      aria-multiselectable
      aria-activedescendant={lead ? prefix + lead : undefined}
      tabIndex={0}
    >
      {nodes.map(n => (
        <PhoneRow
          key={n.id}
          node={n}
          id={prefix + n.id}
          selected={selected.has(n.id)}
          lead={lead === n.id}
          renaming={renaming === n.id}
          thumbs={thumbs}
          h24={h24}
          onRenameDone={onRenameDone}
        />
      ))}
    </ul>
  )
}
