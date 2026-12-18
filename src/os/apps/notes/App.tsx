import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as RKeyboardEvent, type MouseEvent as RMouseEvent, type RefObject } from 'react'
import { saveWindowArgs, useShortcutStyle, useWindowMenus, useWindowTitle } from '@os/core/appkit'
import { formatTime } from '@os/core/clock'
import { useEnv } from '@os/core/env'
import { createFile, DOCS, getNode, readText, rename, resolvePath, trash, useFolder, useFsReady, useNode, writeFile, type FsNode } from '@os/core/fs'
import { contextMenuHandlers } from '@os/core/gestures'
import { shortcutLabel } from '@os/core/popups'
import { useSetting } from '@os/core/settings'
import { useStore } from '@os/core/store'
import { useTheme } from '@os/core/themes'
import type { AppProps, MenuItem, MenuSpec } from '@os/core/types'
import { openApp } from '@os/core/wm'
import { appStyle } from '@os/core/styles'
import { Button, Input, StatusBar, StatusCell, Toolbar, ToolbarButton } from '@os/ui'
import { countText, getPreview, isNote, NOTE_EXT, prefs, previewVersion, rememberPreview, setPrefs, SIZES, wantPreviews } from './store'
import css from './notes.css?inline'

appStyle('notes', css)

type Status = 'idle' | 'loading' | 'saved' | 'editing' | 'error'
/** Find results: match `i` of `n`; `a`–`b` is the current match in the text (-1 once the text changed). */
type Hits = { i: number; n: number; a: number; b: number } | null

const SAVE_DELAY = 600

/**
 * `{ new: true }` must create exactly one file per window, even when effects run
 * twice (StrictMode) — the pending creation is shared by window id.
 */
const creating = new Map<string, Promise<FsNode>>()

/**
 * Plain-text editor on the virtual file system. The textarea is uncontrolled:
 * typing never re-renders React (only the "Editing" status flips once, and the
 * counts refresh at most every 200 ms). Text lives only in the DOM; it is
 * written back 600 ms after typing stops, on blur, on switching notes, when the
 * page is hidden and when the window closes.
 */
export default function Notes({ winId, args }: AppProps) {
  const ready = useFsReady()
  const phone = useEnv('form') === 'phone'
  const theme = useTheme()
  const style = useShortcutStyle()
  const h24 = useSetting('clock24')
  const p = useStore(prefs, s => s)
  const pv = useStore(previewVersion, v => v)
  const docs = useFolder(DOCS)
  const notes = useMemo(() => docs.filter(isNote).sort((a, b) => b.modified - a.modified), [docs])

  const argFile = typeof args?.file === 'string' ? args.file : null
  const argNew = args?.new === true

  const [fileId, setFileId] = useState<string | null>(null)
  const node = useNode(fileId)
  const [screen, setScreen] = useState<'list' | 'editor'>(() => (argFile || argNew ? 'editor' : 'list'))
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [counts, setCounts] = useState({ words: 0, chars: 0 })
  const [find, setFind] = useState({ open: false, q: '', cs: false })
  const [hits, setHits] = useState<Hits>(null)
  const [renaming, setRenaming] = useState(false)

  const taRef = useRef<HTMLTextAreaElement | null>(null)
  // A callback ref that never clears: the element (and its value) is still
  // reachable in the unmount cleanup, which is when closing the window saves.
  const setTa = useCallback((el: HTMLTextAreaElement | null) => {
    if (el) taRef.current = el
  }, [])
  const findInput = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  /** Text we already hold for a note about to open (new, duplicate): skips the read. */
  const known = useRef<{ id: string; text: string } | null>(null)
  /** File whose text is currently in the textarea (null while loading). */
  const loaded = useRef<string | null>(null)
  const dirty = useRef(false)
  const saving = useRef(0)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const countTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const cur = useRef(fileId)
  cur.current = fileId
  const findRef = useRef(find)
  findRef.current = find

  /* --------------------------------------------------------- saving */

  const flush = useCallback((): Promise<void> => {
    clearTimeout(saveTimer.current)
    const id = loaded.current
    const el = taRef.current
    if (!id || !el || !dirty.current) return Promise.resolve()
    dirty.current = false
    const text = el.value
    saving.current++
    rememberPreview(id, text, true)
    return writeFile(id, text).then(
      () => {
        saving.current--
        rememberPreview(id, text)
        if (!dirty.current && loaded.current === id) setStatus('saved')
      },
      () => {
        saving.current--
        if (loaded.current === id) {
          dirty.current = true
          setStatus('error')
        }
      },
    )
  }, [])

  const onInput = useCallback(() => {
    if (!loaded.current) return
    dirty.current = true
    setStatus('editing') // no-op render after the first keystroke
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => void flush(), SAVE_DELAY)
    if (countTimer.current === undefined)
      countTimer.current = setTimeout(() => {
        countTimer.current = undefined
        const el = taRef.current
        if (!el) return
        const c = countText(el.value)
        setCounts(o => (o.words === c.words && o.chars === c.chars ? o : c))
      }, 200)
  }, [flush])

  // Save when the page is hidden or unloaded, and when the window closes.
  useEffect(() => {
    const onVis = () => document.visibilityState === 'hidden' && void flush()
    const onHide = () => void flush()
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('pagehide', onHide)
      clearTimeout(countTimer.current)
      countTimer.current = undefined
      void flush()
    }
  }, [flush])

  /* -------------------------------------------------------- opening */

  const open = useCallback(
    (id: string, opts: { edit?: boolean } = {}) => {
      if (cur.current !== id) {
        void flush()
        setFileId(id)
        saveWindowArgs(winId, { file: id, new: false })
      }
      if (opts.edit) setScreen('editor')
    },
    [flush, winId],
  )

  const close = useCallback(() => {
    void flush()
    setFileId(null)
    setScreen('list')
    saveWindowArgs(winId, { file: undefined, new: false })
  }, [flush, winId])

  const focusEditor = () => requestAnimationFrame(() => taRef.current?.focus())

  // Load the note into the textarea (imperatively: no copy of the text in React state).
  useEffect(() => {
    loaded.current = null
    dirty.current = false
    setHits(null)
    if (!fileId) {
      setStatus('idle')
      setCounts({ words: 0, chars: 0 })
      return
    }
    let live = true
    const apply = (text: string) => {
      const el = taRef.current
      if (el) {
        el.value = text // also resets the textarea's undo history for the new note
        el.setSelectionRange(0, 0)
        el.scrollTop = 0
        el.scrollLeft = 0
      }
      loaded.current = fileId
      setCounts(countText(text))
      setStatus('saved')
      rememberPreview(fileId, text)
    }
    if (known.current?.id === fileId) {
      apply(known.current.text)
      known.current = null
      return
    }
    setStatus('loading')
    readText(fileId).then(
      text => live && apply(text),
      () => live && setStatus('error'),
    )
    return () => {
      live = false
    }
  }, [fileId])

  // Another window (or app) changed this note while we had no unsaved edits: reload, keeping the caret.
  const modified = node?.modified
  useEffect(() => {
    const id = loaded.current
    if (!id || id !== fileId || saving.current || dirty.current) return
    let live = true
    readText(id).then(text => {
      const el = taRef.current
      if (!live || !el || dirty.current || saving.current || loaded.current !== id || text === el.value) return
      const a = Math.min(el.selectionStart, text.length)
      const b = Math.min(el.selectionEnd, text.length)
      el.value = text
      el.setSelectionRange(a, b)
      setCounts(countText(text))
      rememberPreview(id, text)
    }, () => undefined)
    return () => {
      live = false
    }
  }, [modified, fileId])

  // The open note was moved to the trash or deleted elsewhere.
  useEffect(() => {
    if (ready && fileId && (!node || node.trashed)) close()
  }, [ready, fileId, node, close])

  // Window arguments: { file } opens a note, { new: true } creates "Untitled.txt" in Documents.
  useEffect(() => {
    if (!ready) return
    if (argNew) {
      let job = creating.get(winId)
      if (!job) {
        job = createFile(DOCS, 'Untitled.txt', '')
        creating.set(winId, job)
      }
      void job.then(n => {
        creating.delete(winId)
        if (cur.current !== n.id) known.current = { id: n.id, text: '' }
        open(n.id, { edit: true })
        focusEditor()
      })
      return
    }
    if (argFile && argFile !== cur.current) {
      const n = getNode(argFile) ?? (argFile.startsWith('/') ? resolvePath(argFile) : undefined)
      if (n && n.kind === 'file' && !n.trashed) open(n.id, { edit: true })
    }
  }, [ready, argNew, argFile, winId, open])

  // Desktop: with nothing requested, show the most recent note (like every notes app).
  useEffect(() => {
    if (ready && !phone && !fileId && !argNew && !argFile && notes[0]) open(notes[0].id)
  }, [ready, phone, fileId, argNew, argFile, notes, open])

  useEffect(() => wantPreviews(notes), [notes])

  /* -------------------------------------------------------- actions */

  const newNote = async () => {
    await flush()
    const n = await createFile(DOCS, 'Untitled.txt', '')
    known.current = { id: n.id, text: '' }
    setQuery('')
    open(n.id, { edit: true })
    focusEditor()
  }

  const toTrash = async () => {
    const id = cur.current
    if (!id) return
    await flush()
    const i = notes.findIndex(n => n.id === id)
    const next = notes[i + 1] ?? notes[i - 1]
    // Switch away first, then trash: the store updates synchronously, so the list never shows a stale row.
    if (next && !phone) open(next.id)
    else close()
    await trash(id)
  }

  const duplicate = async () => {
    const n = node
    const el = taRef.current
    if (!n || !el || !loaded.current) return
    await flush()
    const dot = n.name.lastIndexOf('.')
    const copyName = dot > 0 ? `${n.name.slice(0, dot)} copy${n.name.slice(dot)}` : `${n.name} copy`
    const text = el.value
    const copy = await createFile(n.parent ?? DOCS, copyName, text)
    known.current = { id: copy.id, text }
    open(copy.id, { edit: true })
  }

  const download = () => {
    const n = node
    const el = taRef.current
    if (!n || !el) return
    const url = URL.createObjectURL(new Blob([el.value], { type: n.mime || 'text/plain' }))
    const a = document.createElement('a')
    a.href = url
    a.download = n.name
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }

  const finishRename = async (name: string | null) => {
    setRenaming(false)
    const n = node
    if (n && name !== null) {
      let next = name.trim().replace(/[/\\]/g, '-')
      // Keep the note a note: unless a note extension was typed, keep the old one ("Plan v2.0" → "Plan v2.0.txt").
      if (next && !NOTE_EXT.test(next)) next += n.name.match(NOTE_EXT)?.[0] ?? '.txt'
      if (next && next !== n.name) await rename(n.id, next)
    }
    if (!phone || screen === 'editor') focusEditor()
  }

  const selectAll = () => {
    const el = taRef.current
    if (!el || !fileId) return
    if (phone) setScreen('editor')
    el.focus()
    el.select()
  }

  /* ----------------------------------------------------------- find */

  /** Find from the caret. dir 0 = as you type (match at the caret counts), 1 = next, -1 = previous. */
  const runFind = useCallback((dir: 0 | 1 | -1, over?: { q: string; cs: boolean }) => {
    const el = taRef.current
    const { q, cs } = over ?? findRef.current
    if (!el || !q) {
      setHits(null)
      return
    }
    const text = el.value
    const from = dir === 0 ? el.selectionStart : dir === 1 ? el.selectionStart + 1 : el.selectionStart - 1
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), cs ? 'g' : 'gi')
    // One pass: count every match and pick the one after (or before) the caret, wrapping around.
    let n = 0
    let pick = -1
    let pickLen = 0
    let pickN = 0
    let first = -1
    let firstLen = 0
    let last = -1
    let lastLen = 0
    for (let m = re.exec(text); m; m = re.exec(text)) {
      n++
      const at = m.index
      const len = m[0].length
      if (first < 0) [first, firstLen] = [at, len]
      ;[last, lastLen] = [at, len]
      if (dir >= 0 ? pick < 0 && at >= from : at <= from) [pick, pickLen, pickN] = [at, len, n]
    }
    if (!n) {
      setHits({ i: 0, n: 0, a: -1, b: -1 })
      return
    }
    if (pick < 0) [pick, pickLen, pickN] = dir >= 0 ? [first, firstLen, 1] : [last, lastLen, n]
    setHits({ i: pickN, n, a: pick, b: pick + pickLen })
    // Selected for when the find bar closes; the overlay shows it meanwhile (an unfocused textarea paints no selection).
    el.setSelectionRange(pick, pick + pickLen)
  }, [])

  const openFind = () => {
    if (!fileId) return
    if (phone) setScreen('editor')
    const el = taRef.current
    const sel = el && el.selectionStart !== el.selectionEnd ? el.value.slice(el.selectionStart, el.selectionEnd) : ''
    const q = sel && sel.length < 200 && !sel.includes('\n') ? sel : find.q
    setFind(f => ({ ...f, open: true, q }))
    requestAnimationFrame(() => {
      findInput.current?.focus()
      findInput.current?.select()
      if (q) runFind(0, { q, cs: findRef.current.cs })
    })
  }

  const closeFind = () => {
    setFind(f => ({ ...f, open: false }))
    setHits(null)
    taRef.current?.focus()
  }

  /* ---------------------------------------------------------- menus */

  const curSize = () => p.size || Math.round(parseFloat(getComputedStyle(taRef.current ?? document.body).fontSize)) || 13
  const act = useRef({ newNote, toTrash, duplicate, download, selectAll, openFind, open, curSize, startRename: () => setRenaming(true) })
  act.current = { newNote, toTrash, duplicate, download, selectAll, openFind, open, curSize, startRename: () => setRenaming(true) }

  const has = !!fileId
  const trashLabel = theme.labels.trash
  useWindowMenus(
    winId,
    useMemo<MenuSpec[]>(
      () => [
        {
          label: 'File',
          items: [
            { label: 'New', onSelect: () => void act.current.newNote() },
            { type: 'separator' },
            { label: 'Open in Files', disabled: !has, onSelect: () => openInFiles(cur.current) },
            { label: 'Rename…', disabled: !has, onSelect: () => act.current.startRename() },
            { label: 'Duplicate', disabled: !has, onSelect: () => void act.current.duplicate() },
            { label: 'Download', disabled: !has, onSelect: () => act.current.download() },
            { type: 'separator' },
            { label: `Move to ${trashLabel}`, disabled: !has, onSelect: () => void act.current.toTrash() },
          ],
        },
        {
          label: 'Edit',
          items: [
            { label: 'Select All', shortcut: shortcutLabel('a', style), disabled: !has, onSelect: () => act.current.selectAll() },
            { label: 'Find…', shortcut: shortcutLabel('f', style), disabled: !has, onSelect: () => act.current.openFind() },
          ],
        },
        {
          label: 'View',
          items: [
            { label: 'Monospace', checked: p.mono, onSelect: () => setPrefs({ mono: !prefs.get().mono }) },
            { label: 'Wrap lines', checked: p.wrap, onSelect: () => setPrefs({ wrap: !prefs.get().wrap }) },
            { type: 'separator' },
            { label: 'Larger text', onSelect: () => setPrefs({ size: SIZES.find(s => s > act.current.curSize()) ?? SIZES[SIZES.length - 1] }) },
            { label: 'Smaller text', onSelect: () => setPrefs({ size: SIZES.findLast(s => s < act.current.curSize()) ?? SIZES[0] }) },
            { label: 'Actual size', disabled: !p.size, onSelect: () => setPrefs({ size: 0 }) },
          ],
        },
      ],
      [has, p.mono, p.wrap, p.size, style, trashLabel],
    ),
  )
  useWindowTitle(winId, node?.name ?? 'Notes')

  /* ----------------------------------------------------------- list */

  const q = query.trim().toLowerCase()
  const rows = useMemo(() => {
    void pv // previews changed
    const out: Row[] = []
    for (const n of notes) {
      const preview = getPreview(n.id) ?? ''
      if (!q || n.name.toLowerCase().includes(q) || preview.toLowerCase().includes(q)) out.push({ node: n, preview })
    }
    return out
  }, [notes, q, pv])

  const onPick = useCallback(
    (id: string, how: 'click' | 'key' | 'enter') => {
      if (how === 'enter') {
        open(id, { edit: true })
        focusEditor()
      } else open(id, { edit: phone && how === 'click' })
    },
    [open, phone],
  )

  const ctx = useMemo(
    () =>
      contextMenuHandlers(({ target }) => {
        const id = target.closest<HTMLElement>('[data-id]')?.dataset.id
        if (!id) return [{ label: 'New', onSelect: () => void act.current.newNote() }]
        act.current.open(id) // right-click selects, like every file list
        const items: MenuItem[] = [
          { label: 'Rename…', onSelect: () => act.current.startRename() },
          { label: 'Duplicate', onSelect: () => void act.current.duplicate() },
          { label: 'Download', onSelect: () => act.current.download() },
          { label: 'Open in Files', onSelect: () => openInFiles(id) },
          { type: 'separator' },
          { label: `Move to ${trashLabel}`, onSelect: () => void act.current.toTrash() },
        ]
        return phone ? [{ label: 'Open', onSelect: () => act.current.open(id, { edit: true }) }, ...items] : items
      }, { title: 'Note' }),
    [phone, trashLabel],
  )

  /* -------------------------------------------------------- keyboard */

  const onKeyDown = (e: RKeyboardEvent) => {
    const mod = e.metaKey || e.ctrlKey
    const k = e.key.toLowerCase()
    if (mod && !e.altKey && k === 'f') {
      e.preventDefault()
      openFind()
    } else if (mod && !e.altKey && k === 's') {
      e.preventDefault() // no browser "Save page"; notes save themselves
      void flush()
    } else if ((mod && k === 'g') || e.key === 'F3') {
      if (!find.q || !fileId) return
      e.preventDefault()
      if (!find.open) setFind(f => ({ ...f, open: true }))
      runFind(e.shiftKey ? -1 : 1)
    }
  }

  /* ---------------------------------------------------------- render */

  const statusText = { idle: '', loading: 'Opening…', saved: 'Saved', editing: 'Editing', error: 'Not saved' }[status]
  const fs = p.size ? ({ '--notes-fs': `${p.size}px` } as CSSProperties) : undefined

  return (
    <div className="notes-root" data-form={phone ? 'phone' : undefined} data-screen={screen} data-find={find.open || undefined} onKeyDown={onKeyDown}>
      <div className="notes-side" data-os-side>
        <div className="notes-search">
          <Input
            type="search"
            placeholder="Search"
            aria-label="Search notes"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                listRef.current?.focus()
              } else if (e.key === 'Enter' && rows[0]) onPick(rows[0].node.id, 'enter')
            }}
          />
          <Button variant="ghost" iconOnly aria-label="New note" title="New note" onClick={() => void newNote()}>
            <Glyph d="M8 3v10M3 8h10" />
          </Button>
        </div>
        {rows.length ? (
          <NoteList listRef={listRef} rows={rows} selected={fileId} h24={h24} onPick={onPick} ctx={ctx} />
        ) : (
          <div className="notes-none">
            <p className="os-hint">{!ready ? 'Loading…' : q ? 'No matching notes' : 'No notes in Documents yet'}</p>
            {!q && ready && <Button onClick={() => void newNote()}>New note</Button>}
          </div>
        )}
      </div>

      <div className="notes-pane">
        {phone && (
          <div className="notes-bar">
            <Button
              variant="ghost"
              onClick={() => {
                void flush()
                taRef.current?.blur()
                setScreen('list')
              }}
            >
              <Glyph d="M10 3.5 5.5 8l4.5 4.5" />
              Notes
            </Button>
            <Button variant="ghost" iconOnly icon="search" aria-label="Find in note" disabled={!fileId} onClick={openFind} />
          </div>
        )}
        {find.open && fileId && (
          <FindBar
            inputRef={findInput}
            q={find.q}
            cs={find.cs}
            hits={hits}
            onQuery={v => {
              setFind(f => ({ ...f, q: v }))
              runFind(0, { q: v, cs: find.cs })
            }}
            onCase={() => {
              setFind(f => ({ ...f, cs: !f.cs }))
              runFind(0, { q: find.q, cs: !find.cs })
            }}
            onStep={dir => runFind(dir)}
            onClose={closeFind}
          />
        )}
        <textarea
          ref={setTa}
          className="os-textarea notes-editor"
          hidden={!fileId}
          aria-label={node ? `Contents of ${node.name}` : 'Note'}
          placeholder="Start typing…"
          spellCheck={!p.mono}
          wrap={p.wrap ? 'soft' : 'off'}
          data-mono={p.mono || undefined}
          readOnly={status === 'loading'}
          style={fs}
          onInput={onInput}
          onBlur={() => void flush()}
        />
        {find.open && hits && hits.a >= 0 && <FindMark taRef={taRef} a={hits.a} b={hits.b} onStale={() => setHits(h => h && { ...h, a: -1, b: -1 })} />}
        {!fileId && (
          <div className="notes-none">
            <p className="os-hint">{notes.length ? 'Select a note, or start a new one.' : 'Write something down.'}</p>
            <Button onClick={() => void newNote()}>New note</Button>
          </div>
        )}
      </div>

      <StatusBar>
        {fileId ? (
          <>
            <StatusCell>{statusText}</StatusCell>
            <StatusCell>{plural(counts.words, 'word')}</StatusCell>
            <StatusCell>{plural(counts.chars, 'character')}</StatusCell>
          </>
        ) : (
          <StatusCell>{plural(notes.length, 'note')}</StatusCell>
        )}
      </StatusBar>

      {renaming && node && <RenameDialog name={node.name} onDone={v => void finishRename(v)} />}
    </div>
  )
}

const plural = (n: number, w: string) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`

function openInFiles(id: string | null) {
  const n = id ? getNode(id) : undefined
  openApp('files', { folder: n?.parent ?? DOCS, select: id ?? undefined })
}

/* -------------------------------------------------------------- list */

interface Row { node: FsNode; preview: string }

const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const dateFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
const dateFmtY = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' })

function when(ms: number, h24: boolean): string {
  const d = new Date(ms)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) return formatTime(ms, { h24 })
  const days = (now.getTime() - ms) / 86_400_000
  if (days > 0 && days < 6) return dayFmt.format(d)
  return d.getFullYear() === now.getFullYear() ? dateFmt.format(d) : dateFmtY.format(d)
}

type Ctx = ReturnType<typeof contextMenuHandlers>

/** Memoized: typing in the editor re-renders the app shell, never the list rows. */
const NoteList = memo(function NoteList({
  listRef,
  rows,
  selected,
  h24,
  onPick,
  ctx,
}: {
  listRef: RefObject<HTMLUListElement | null>
  rows: Row[]
  selected: string | null
  h24: boolean
  onPick(id: string, how: 'click' | 'key' | 'enter'): void
  ctx: Ctx
}) {
  const base = useId()
  const onClick = (e: RMouseEvent) => {
    if (ctx.consumedClick()) return
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-id]')?.dataset.id
    if (id) onPick(id, 'click')
  }
  const onKeyDown = (e: RKeyboardEvent) => {
    const i = rows.findIndex(r => r.node.id === selected)
    let j = -1
    if (e.key === 'ArrowDown') j = Math.min(rows.length - 1, i + 1)
    else if (e.key === 'ArrowUp') j = Math.max(0, i - 1)
    else if (e.key === 'Home') j = 0
    else if (e.key === 'End') j = rows.length - 1
    else if (e.key === 'Enter' && selected) {
      e.preventDefault()
      onPick(selected, 'enter')
      return
    }
    if (j < 0 || !rows[j]) return
    e.preventDefault()
    onPick(rows[j].node.id, 'key')
    document.getElementById(`${base}-${rows[j].node.id}`)?.scrollIntoView({ block: 'nearest' })
  }
  return (
    <ul
      ref={listRef}
      className="os-list notes-list"
      role="listbox"
      aria-label="Notes"
      tabIndex={0}
      aria-activedescendant={selected && rows.some(r => r.node.id === selected) ? `${base}-${selected}` : undefined}
      onClick={onClick}
      onKeyDown={onKeyDown}
      onContextMenu={ctx.onContextMenu}
      onPointerDown={ctx.onPointerDown}
      onPointerMove={ctx.onPointerMove}
      onPointerUp={ctx.onPointerUp}
      onPointerCancel={ctx.onPointerCancel}
    >
      {rows.map(r => (
        <NoteRow key={r.node.id} id={`${base}-${r.node.id}`} node={r.node} preview={r.preview} selected={r.node.id === selected} h24={h24} />
      ))}
    </ul>
  )
})

const NoteRow = memo(function NoteRow({ id, node, preview, selected, h24 }: { id: string; node: FsNode; preview: string; selected: boolean; h24: boolean }) {
  return (
    <li id={id} className="os-list-item notes-item" role="option" aria-selected={selected} data-id={node.id}>
      <span className="os-list-label notes-item-name">{node.name}</span>
      <span className="os-list-detail notes-item-date">{when(node.modified, h24)}</span>
      <span className="notes-item-preview">{preview || 'No additional text'}</span>
    </li>
  )
})

/* -------------------------------------------------------------- find */

function FindBar({
  inputRef,
  q,
  cs,
  hits,
  onQuery,
  onCase,
  onStep,
  onClose,
}: {
  inputRef: RefObject<HTMLInputElement | null>
  q: string
  cs: boolean
  hits: Hits
  onQuery(v: string): void
  onCase(): void
  onStep(dir: 1 | -1): void
  onClose(): void
}) {
  return (
    <div className="notes-find">
      <Toolbar label="Find in note">
        <Input
          ref={inputRef}
          type="search"
          placeholder="Find"
          aria-label="Find in note"
          value={q}
          onChange={e => onQuery(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault()
              onStep(e.shiftKey ? -1 : 1)
            } else if (e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              onClose()
            }
          }}
        />
        <span className="notes-find-count" aria-live="polite">
          {hits ? (hits.n ? `${hits.i} of ${hits.n}` : 'Not found') : ''}
        </span>
        <ToolbarButton aria-label="Previous match" title="Previous match" disabled={!hits?.n} onClick={() => onStep(-1)}>
          <Glyph d="M3.5 10 8 5.5l4.5 4.5" />
        </ToolbarButton>
        <ToolbarButton aria-label="Next match" title="Next match" disabled={!hits?.n} onClick={() => onStep(1)}>
          <Glyph d="M3.5 6 8 10.5 12.5 6" />
        </ToolbarButton>
        <ToolbarButton aria-pressed={cs} aria-label="Match case" title="Match case" onClick={onCase}>
          Aa
        </ToolbarButton>
        <ToolbarButton aria-label="Close find bar" title="Close" onClick={onClose}>
          <Glyph d="M4 4l8 8M12 4l-8 8" />
        </ToolbarButton>
      </Toolbar>
    </div>
  )
}

/**
 * Marks the current match over the textarea while the find field has focus
 * (browsers do not paint the selection of an unfocused textarea). A mirror
 * layer with the textarea's exact text metrics holds the text up to the end of
 * the match (nothing after it), with the match in a <mark>; its position also
 * scrolls the match into view. Built imperatively, only while find is open, and
 * dropped as soon as the text changes.
 */
const MIRROR_PROPS = [
  'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing', 'wordSpacing', 'tabSize',
  'textIndent', 'textTransform', 'whiteSpace', 'overflowWrap', 'wordBreak',
  'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
] as const

function FindMark({ taRef, a, b, onStale }: { taRef: RefObject<HTMLTextAreaElement | null>; a: number; b: number; onStale(): void }) {
  const box = useRef<HTMLDivElement>(null)
  const stale = useRef(onStale)
  stale.current = onStale
  useLayoutEffect(() => {
    const ta = taRef.current
    const outer = box.current
    if (!ta || !outer) return
    const inner = outer.firstElementChild as HTMLDivElement
    const cs = getComputedStyle(ta)
    for (const k of MIRROR_PROPS) inner.style[k] = cs[k]
    const place = () => {
      outer.style.left = `${ta.offsetLeft + ta.clientLeft}px`
      outer.style.top = `${ta.offsetTop + ta.clientTop}px`
      outer.style.width = `${ta.clientWidth}px` // excludes the scrollbar, so lines wrap identically
      outer.style.height = `${ta.clientHeight}px`
      inner.style.width = `${ta.clientWidth}px`
    }
    const sync = () => (inner.style.transform = `translate(${-ta.scrollLeft}px, ${-ta.scrollTop}px)`)
    const text = ta.value
    const mark = document.createElement('mark')
    mark.className = 'notes-mark'
    mark.textContent = text.slice(a, b)
    inner.replaceChildren(text.slice(0, a), mark)
    place()
    // Scroll the match into view (roughly a third down when it was off-screen).
    const top = mark.offsetTop
    if (top < ta.scrollTop || top + mark.offsetHeight > ta.scrollTop + ta.clientHeight) ta.scrollTop = Math.max(0, top - ta.clientHeight / 3)
    const left = mark.offsetLeft
    if (left < ta.scrollLeft || left + mark.offsetWidth > ta.scrollLeft + ta.clientWidth) ta.scrollLeft = Math.max(0, left - ta.clientWidth / 3)
    sync()
    const onInput = () => stale.current()
    const ro = new ResizeObserver(place)
    ro.observe(ta)
    ta.addEventListener('scroll', sync, { passive: true })
    ta.addEventListener('input', onInput)
    return () => {
      ro.disconnect()
      ta.removeEventListener('scroll', sync)
      ta.removeEventListener('input', onInput)
      inner.replaceChildren()
    }
  }, [taRef, a, b])
  return (
    <div ref={box} className="notes-markbox" aria-hidden>
      <div />
    </div>
  )
}

/** Tiny stroke icons in the text colour (theme-neutral). */
function Glyph({ d }: { d: string }) {
  return (
    <svg className="notes-glyph" width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/* ------------------------------------------------------------ rename */

function RenameDialog({ name, onDone }: { name: string; onDone(next: string | null): void }) {
  const [v, setV] = useState(name)
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    const el = input.current
    if (!el) return
    el.focus()
    const dot = name.lastIndexOf('.')
    el.setSelectionRange(0, dot > 0 ? dot : name.length) // select the name, not the extension
  }, [name])
  return (
    <div className="notes-modal" onPointerDown={e => e.target === e.currentTarget && onDone(null)}>
      <form
        className="os-dialog notes-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        onSubmit={e => {
          e.preventDefault()
          onDone(v)
        }}
        onKeyDown={e => {
          if (e.key === 'Escape') {
            e.stopPropagation()
            onDone(null)
          }
        }}
      >
        <div className="os-dialog-message">
          <label className="os-field">
            <span className="os-label" id={`${id}-t`}>
              Rename note
            </span>
            <Input ref={input} value={v} onChange={e => setV(e.target.value)} spellCheck={false} autoComplete="off" />
          </label>
        </div>
        <div className="os-dialog-actions">
          <Button onClick={() => onDone(null)}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!v.trim()}>
            Rename
          </Button>
        </div>
      </form>
    </div>
  )
}
