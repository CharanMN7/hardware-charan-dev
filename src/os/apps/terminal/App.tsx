import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as RKeyboardEvent, type MouseEvent as RMouseEvent } from 'react'
import { closeWindow, saveWindowArgs, useShortcutStyle, useWindowMenus, useWindowTitle } from '@os/core/appkit'
import { useEnv } from '@os/core/env'
import { getNode, ROOT, useFsReady, useNode } from '@os/core/fs'
import { contextMenuHandlers } from '@os/core/gestures'
import { shortcutLabel } from '@os/core/popups'
import { useTheme } from '@os/core/themes'
import type { AppProps, MenuSpec } from '@os/core/types'
import { openApp, useIsFocused } from '@os/core/wm'
import { appStyle } from '@os/core/styles'
import { Button } from '@os/ui'
import { alive, banner, CAP, complete, history, promptFor, pushHistory, resolve, run, terminalName, USER, type Line, type LineData, type Prompt, type Session, type Style } from './shell'
import css from './terminal.css?inline'

appStyle('terminal', css)

/** Terminal surface per theme: a black console (exp, OS 7), a dark ink panel (new os, glass), paper (retro and any future theme). */
type Look = 'console' | 'dark' | 'paper'

const lookFor = (id: string): Look => (id === 'exp' || id === 'os7' ? 'console' : id === 'newos' || id === 'glass' ? 'dark' : 'paper')
const styleFor = (id: string): Style => (id === 'exp' || id === 'os7' ? 'win' : 'unix')
const baseSize = (id: string) => (id === 'retro' ? 16 : 13)

/**
 * A shell over the virtual file system. The input line is uncontrolled:
 * typing never re-renders React. Output is an append-only list of at most
 * CAP lines (oldest dropped); each line is a memoized element, so a new
 * command renders only its own lines.
 */
export default function Terminal({ winId, args }: AppProps) {
  const theme = useTheme()
  const style = styleFor(theme.id)
  const look = lookFor(theme.id)
  const ready = useFsReady()
  const touch = useEnv('input') === 'touch'
  const focused = useIsFocused(winId)
  const sc = useShortcutStyle()
  const inputId = useId()

  const [cwd, setCwd] = useState<string>(() => (typeof args?.cwd === 'string' ? args.cwd : ROOT))
  const node = useNode(cwd)
  const [fs, setFs] = useState<number | null>(() => (typeof args?.fs === 'number' ? args.fs : null))
  const seq = useRef(0)
  // No parking across remounts: theme and layout switches keep this subtree mounted (AppHosts
  // portals), and a module-level map leaked the scrollback of windows closed while parked.
  const [lines, setLines] = useState<Line[]>(() => banner(style, theme.id, theme.name).map((l, i) => ({ ...l, id: -1000 + i })))

  const sess = useRef<Session>({ style, cwd, prev: null, themeName: theme.name, winId })
  sess.current.style = style
  sess.current.themeName = theme.name
  const inputRef = useRef<HTMLInputElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const busy = useRef(false)
  const hIdx = useRef(-1)
  const draft = useRef('')
  const savedCwd = useRef(cwd)

  // `args.cwd` may be a folder id or a path; once the disk is loaded, make sure it is a live folder.
  useEffect(() => {
    if (!ready) return
    const want = sess.current.cwd
    const n = getNode(want) ?? resolve(want, { style: 'unix', cwd: ROOT })
    const id = n?.kind === 'folder' && alive(n.id) ? n.id : ROOT
    sess.current.cwd = id
    setCwd(id)
  }, [ready])
  // The folder we are in was trashed or deleted elsewhere (Files, Trash).
  useEffect(() => {
    if (ready && (!node || !alive(node.id))) {
      sess.current.cwd = ROOT
      setCwd(ROOT)
    }
  }, [ready, node])

  const prompt = useMemo(() => promptFor({ style, cwd }), [style, cwd, node?.name, ready])
  useWindowTitle(winId, style === 'win' ? terminalName(theme.id) : `${USER} — ${prompt.dir}`)

  const append = useCallback((add: LineData[], reset = false) => {
    setLines(prev => {
      const base = reset ? [] : prev
      if (!add.length) return base
      const next = base.concat(add.map(l => ({ ...l, id: ++seq.current })))
      return next.length > CAP ? next.slice(next.length - CAP) : next
    })
  }, [])

  // Stick to the bottom whenever output changes.
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [lines])

  const focusInput = useCallback(() => inputRef.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    if (focused && !touch) focusInput()
  }, [focused, touch, focusInput])

  const syncCwd = () => {
    const id = sess.current.cwd
    setCwd(id)
    if (id !== savedCwd.current) {
      savedCwd.current = id
      saveWindowArgs(winId, { cwd: id })
    }
  }

  const exec = async (text: string) => {
    if (busy.current) return
    hIdx.current = -1
    const echo: LineData = { kind: 'cmd', prompt: promptFor(sess.current), text }
    if (!text.trim()) return append([echo])
    if (!text.startsWith(' ')) pushHistory(text) // a leading space keeps a command out of history
    busy.current = true
    append([echo])
    try {
      const r = await run(text, sess.current)
      if (r.exit) return closeWindow(winId)
      append(r.out, r.cleared)
    } finally {
      busy.current = false
      syncCwd()
    }
  }

  const clearScreen = () => append([], true)

  const cancelLine = () => {
    const el = inputRef.current
    if (!el) return
    append([{ kind: 'cmd', prompt: promptFor(sess.current), text: el.value, cancelled: true }])
    el.value = ''
    hIdx.current = -1
  }

  const histMove = (d: -1 | 1) => {
    const el = inputRef.current
    if (!el) return
    const h = history()
    if (hIdx.current === -1) {
      if (d === 1 || !h.length) return
      draft.current = el.value
      hIdx.current = h.length
    }
    const i = hIdx.current + d
    if (i < 0) return
    if (i >= h.length) {
      hIdx.current = -1
      el.value = draft.current
    } else {
      hIdx.current = i
      el.value = h[i]
    }
    el.setSelectionRange(el.value.length, el.value.length)
  }

  const tab = () => {
    const el = inputRef.current
    if (!el) return
    const r = complete(el.value, el.selectionStart ?? el.value.length, sess.current)
    if (!r) return
    if ('options' in r) append([{ kind: 'cmd', prompt: promptFor(sess.current), text: el.value }, { kind: 'cols', items: r.options }])
    else {
      el.value = r.line
      el.setSelectionRange(r.cursor, r.cursor)
    }
  }

  const insert = (text: string) => {
    const el = inputRef.current
    if (!el) return
    el.setRangeText(text, el.selectionStart ?? el.value.length, el.selectionEnd ?? el.value.length, 'end')
  }

  const copy = () => {
    const sel = window.getSelection()?.toString()
    if (sel) void navigator.clipboard?.writeText(sel).catch(() => {})
  }
  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText()
      insert(text.replace(/\r?\n/g, ' '))
    } catch {
      /* clipboard permission denied: the native paste still works */
    }
    focusInput()
  }

  const zoom = (d: -1 | 0 | 1) => {
    const base = baseSize(theme.id)
    const next = d === 0 ? null : Math.max(9, Math.min(28, (fs ?? base) + d))
    setFs(next)
    saveWindowArgs(winId, { fs: next ?? undefined })
  }

  // Menus and the context menu call through a ref so they never rebuild on output changes.
  const act = useRef({ exec, clearScreen, copy, paste, zoom })
  act.current = { exec, clearScreen, copy, paste, zoom }

  useWindowMenus(
    winId,
    useMemo<MenuSpec[]>(
      () => [
        {
          label: style === 'win' ? 'File' : 'Shell',
          items: [
            { label: 'New Window', onSelect: () => openApp('terminal') },
            { label: 'New Window Here', onSelect: () => openApp('terminal', { cwd: sess.current.cwd }) },
            { type: 'separator' },
            { label: 'Close Window', onSelect: () => closeWindow(winId) },
          ],
        },
        {
          label: 'Edit',
          items: [
            { label: 'Copy', shortcut: shortcutLabel('c', sc), onSelect: () => act.current.copy() },
            { label: 'Paste', shortcut: shortcutLabel('v', sc), onSelect: () => void act.current.paste() },
            { type: 'separator' },
            { label: 'Clear Screen', shortcut: sc === 'mac' ? '⌘K' : 'Ctrl+L', onSelect: () => act.current.clearScreen() },
          ],
        },
        {
          label: 'View',
          items: [
            { label: 'Bigger Text', onSelect: () => act.current.zoom(1) },
            { label: 'Smaller Text', onSelect: () => act.current.zoom(-1) },
            { label: 'Default Size', onSelect: () => act.current.zoom(0) },
          ],
        },
        {
          label: 'Help',
          items: [
            { label: 'Commands', onSelect: () => void act.current.exec('help') },
            { label: 'About This System', onSelect: () => void act.current.exec('about') },
          ],
        },
      ],
      [winId, style, sc],
    ),
  )

  const cm = useMemo(
    () =>
      contextMenuHandlers(
        () => {
          const sel = window.getSelection()?.toString() ?? ''
          return [
            { label: 'Copy', disabled: !sel, onSelect: () => act.current.copy() },
            { label: 'Paste', onSelect: () => void act.current.paste() },
            { type: 'separator' },
            { label: 'Clear Screen', onSelect: () => act.current.clearScreen() },
          ]
        },
        { source: `terminal-${winId}` },
      ),
    [winId],
  )

  const onKeyDown = (e: RKeyboardEvent<HTMLInputElement>) => {
    const el = e.currentTarget
    const key = e.key.toLowerCase()
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter') {
      e.preventDefault()
      const text = el.value
      if (busy.current) return
      el.value = ''
      void exec(text)
    } else if (e.key === 'Tab') {
      e.preventDefault()
      tab()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      histMove(-1)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      histMove(1)
    } else if ((e.ctrlKey && !e.metaKey && key === 'l') || (e.metaKey && key === 'k')) {
      e.preventDefault()
      clearScreen()
    } else if (e.ctrlKey && !e.metaKey && key === 'c') {
      // With text selected (in the line or the output), Ctrl+C copies as usual.
      if (el.selectionStart !== el.selectionEnd || window.getSelection()?.toString()) return
      e.preventDefault()
      cancelLine()
    } else if (e.ctrlKey && !e.metaKey && key === 'u') {
      e.preventDefault()
      el.value = ''
    }
  }

  // Clicking anywhere focuses the line, unless the click ended a text selection.
  const onClick = (e: RMouseEvent) => {
    if (cm.consumedClick()) return
    if ((e.target as HTMLElement).closest('button, a, input')) return
    if (window.getSelection()?.toString()) return
    focusInput()
  }

  const size = fs ?? baseSize(theme.id)
  // Touch key bar: pressing a key must not move focus away from the line (that would hide the keyboard).
  const keep = (e: { preventDefault(): void }) => e.preventDefault()
  const keys: { label: string; aria: string; run(): void }[] = [
    { label: 'Tab', aria: 'Complete', run: tab },
    { label: '↑', aria: 'Previous command', run: () => histMove(-1) },
    { label: '↓', aria: 'Next command', run: () => histMove(1) },
    style === 'win' ? { label: '\\', aria: 'Backslash', run: () => insert('\\') } : { label: '/', aria: 'Slash', run: () => insert('/') },
    style === 'win' ? { label: '..', aria: 'Parent folder', run: () => insert('..') } : { label: '~', aria: 'Home', run: () => insert('~') },
    { label: '^C', aria: 'Cancel line', run: cancelLine },
    { label: 'Clear', aria: 'Clear screen', run: clearScreen },
  ]

  return (
    <div
      className="terminal-root"
      data-look={look}
      style={{ '--terminal-fs': `${size}px` } as CSSProperties}
      onClick={onClick}
      onContextMenu={cm.onContextMenu}
      onPointerDown={cm.onPointerDown}
      onPointerMove={cm.onPointerMove}
      onPointerUp={cm.onPointerUp}
      onPointerCancel={cm.onPointerCancel}
    >
      <div className="terminal-scroll" ref={scrollRef}>
        <Output lines={lines} />
        <div className="terminal-line terminal-inputline">
          <label className="terminal-prompt" htmlFor={inputId}>
            <PromptView p={prompt} />
          </label>
          <input
            id={inputId}
            ref={inputRef}
            className="terminal-input"
            type="text"
            aria-label="Command"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            onKeyDown={onKeyDown}
          />
        </div>
      </div>
      {touch && (
        <div className="terminal-keys" role="toolbar" aria-label="Terminal keys">
          {keys.map(k => (
            <Button
              key={k.aria}
              size="sm"
              variant="ghost"
              aria-label={k.aria}
              onPointerDown={keep}
              onMouseDown={keep}
              onClick={() => {
                k.run()
                focusInput()
              }}
            >
              {k.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}

const PromptView = memo(function PromptView({ p }: { p: Prompt }) {
  return (
    <>
      {p.uh && <span className="terminal-ph">{p.uh} </span>}
      <span className="terminal-pd">{p.dir}</span>
      <span className="terminal-ps">{p.sym}</span>
    </>
  )
})

const Output = memo(function Output({ lines }: { lines: Line[] }) {
  return (
    <div className="terminal-out os-selectable" role="log" aria-label="Output">
      {lines.map(l => (
        <LineView key={l.id} l={l} />
      ))}
    </div>
  )
})

const LineView = memo(function LineView({ l }: { l: Line }) {
  switch (l.kind) {
    case 'cmd':
      return (
        <div className="terminal-line">
          <PromptView p={l.prompt} />
          {l.text}
          {l.cancelled && <span className="terminal-dim">^C</span>}
        </div>
      )
    case 'cols': {
      const w = Math.min(40, Math.max(...l.items.map(i => i.name.length))) + 2
      return (
        <div className="terminal-cols" style={{ '--w': `${w}ch` } as CSSProperties}>
          {l.items.map((i, k) => (
            <span key={k} data-dir={i.dir || undefined} title={i.name.length > 40 ? i.name : undefined}>
              {i.name}
            </span>
          ))}
        </div>
      )
    }
    case 'fetch':
      return (
        <div className="terminal-fetch">
          <pre className="terminal-logo" aria-hidden>
            {l.logo}
          </pre>
          <div className="terminal-rows">
            {l.rows.map(([k, v], i) => (
              <div key={i}>
                {k ? (
                  <>
                    <span className="terminal-key">{k}</span>: {v}
                  </>
                ) : (
                  <span className="terminal-key">{v}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )
    default:
      return (
        <div className="terminal-line" data-tone={l.tone}>
          {l.text}
        </div>
      )
  }
})
