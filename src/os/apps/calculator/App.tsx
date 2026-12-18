import { memo, useCallback, useEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type MouseEvent as RMouseEvent, type RefObject } from 'react'
import { useShortcutStyle, useWindowMenus } from '@os/core/appkit'
import { useEnv } from '@os/core/env'
import { popups, shortcutLabel } from '@os/core/popups'
import type { AppProps, MenuSpec } from '@os/core/types'
import { useIsFocused } from '@os/core/wm'
import { appStyle } from '@os/core/styles'
import { displayString, initialState, press, setValue, shown, type CalcState, type Key } from './engine'
import css from './calculator.css?inline'

appStyle('calculator', css)

type Action = { type: 'key'; key: Key } | { type: 'paste'; text: string }

function reducer(s: CalcState, a: Action): CalcState {
  if (a.type === 'key') return press(s, a.key)
  return setValue(s, a.text) ?? s
}

/** Keyboard → key. Includes the classic Windows calculator extras (R, @, Q, F9). */
function keyFor(e: KeyboardEvent): Key | null {
  const k = e.key
  if (k.length === 1 && k >= '0' && k <= '9') return k as Key
  switch (k) {
    case '.': case ',': case 'Decimal': return '.'
    case '+': return '+'
    case '-': case '−': return '-'
    case '*': case 'x': case 'X': case '×': return '*'
    case '/': case '÷': return '/'
    case '=': case 'Enter': return '='
    case '%': return '%'
    case 'Escape': return 'c'
    case 'Delete': return 'ce'
    case 'Backspace': return 'back'
    case 'r': case 'R': return 'inv'
    case '@': return 'sqrt'
    case 'q': case 'Q': return 'sq'
    case 'F9': return 'neg'
  }
  return null
}

const editable = (el: Element) => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el as HTMLElement).isContentEditable

export default function Calculator({ winId }: AppProps) {
  const [s, dispatch] = useReducer(reducer, initialState)
  const focused = useIsFocused(winId)
  const form = useEnv('form')
  const style = useShortcutStyle()
  const root = useRef<HTMLDivElement>(null)
  const [copied, setCopied] = useState(false)
  const latest = useRef(s)
  latest.current = s

  const copy = useCallback(() => {
    const cur = latest.current
    if (cur.error) return
    void navigator.clipboard?.writeText(shown(cur)).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1200)
    }, () => undefined)
  }, [])
  const pasteFromClipboard = useCallback(() => {
    void navigator.clipboard?.readText().then(text => dispatch({ type: 'paste', text }), () => undefined)
  }, [])

  /** Brief pressed look on the on-screen key that matches a keyboard press (DOM only, no React render). */
  const flash = useCallback((key: Key) => {
    const btn = root.current?.querySelector<HTMLElement>(`[data-k="${CSS.escape(key)}"]`)
    if (!btn) return
    btn.dataset.flash = ''
    setTimeout(() => delete btn.dataset.flash, 110)
  }, [])

  // Activating the window (title bar, taskbar) while a field in another window still has
  // DOM focus: take focus, so typed digits reach the calculator and not that field.
  useEffect(() => {
    const el = root.current
    const active = document.activeElement
    if (focused && el && active instanceof Element && !el.contains(active) && active.closest('.os-window')) el.focus({ preventScroll: true })
  }, [focused])

  // Keyboard: only while this window is the focused one, and never when the user is
  // typing into a field somewhere else (another window, the launcher, a menu).
  useEffect(() => {
    if (!focused) return
    const ours = (t: EventTarget | null) => {
      const el = t instanceof Element ? t : null
      if (!el || el === document.body || el === document.documentElement) return true
      if (root.current?.contains(el)) return true
      if (editable(el)) return false
      const win = el.closest('.os-window')
      return !win || win.contains(root.current)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || popups.get().menu || !ours(e.target)) return
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() === 'c' && !getSelection()?.toString()) {
          e.preventDefault()
          copy()
        }
        return // Ctrl/Cmd+V falls through to the paste event below
      }
      const key = keyFor(e)
      if (!key) return
      e.preventDefault() // also stops Enter from "clicking" a focused key
      dispatch({ type: 'key', key })
      flash(key)
    }
    const onPaste = (e: ClipboardEvent) => {
      if (!ours(e.target)) return
      const text = e.clipboardData?.getData('text/plain')
      if (!text) return
      e.preventDefault()
      dispatch({ type: 'paste', text })
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('paste', onPaste)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('paste', onPaste)
    }
  }, [focused, copy, flash])

  useWindowMenus(
    winId,
    useMemo<MenuSpec[]>(
      () => [
        {
          label: 'Edit',
          items: [
            { label: 'Copy', shortcut: shortcutLabel('c', style), onSelect: copy },
            { label: 'Paste', shortcut: shortcutLabel('v', style), onSelect: pasteFromClipboard },
          ],
        },
      ],
      [style, copy, pasteFromClipboard],
    ),
  )

  const onKey = useCallback((key: Key) => dispatch({ type: 'key', key }), [])
  const text = s.error ?? displayString(shown(s))
  // Shrink long numbers instead of clipping them.
  const k = Math.max(0.42, Math.min(1, 11 / Math.max(1, text.length)))

  return (
    <div ref={root} className="calc-root" data-form={form} tabIndex={-1}>
      <div className="calc-display">
        <div className="calc-meta">
          <span className="calc-mem" aria-label={s.memory ? 'Memory in use' : undefined}>{s.memory ? 'M' : ''}</span>
          <span className="calc-expr" aria-hidden>{copied ? 'Copied' : s.expr}</span>
        </div>
        <output className="calc-value" aria-live="polite" aria-atomic="true" data-error={s.error ? '' : undefined} style={{ '--calc-k': k } as CSSProperties}>
          {text}
        </output>
      </div>
      <Keypad onKey={onKey} memory={s.memory !== 0} root={root} />
    </div>
  )
}

type KeyDef = { k: Key; label: string; aria?: string; variant?: 'primary' | 'ghost' }
const KEYS: KeyDef[] = [
  { k: 'mc', label: 'MC', aria: 'Memory clear', variant: 'ghost' },
  { k: 'mr', label: 'MR', aria: 'Memory recall', variant: 'ghost' },
  { k: 'm+', label: 'M+', aria: 'Memory add', variant: 'ghost' },
  { k: 'm-', label: 'M−', aria: 'Memory subtract', variant: 'ghost' },
  { k: 'back', label: '⌫', aria: 'Backspace' },
  { k: 'ce', label: 'CE', aria: 'Clear entry' },
  { k: 'c', label: 'C', aria: 'Clear' },
  { k: 'neg', label: '±', aria: 'Change sign' },
  { k: 'sqrt', label: '√', aria: 'Square root' },
  { k: '%', label: '%', aria: 'Percent' },
  { k: '7', label: '7' },
  { k: '8', label: '8' },
  { k: '9', label: '9' },
  { k: '/', label: '÷', aria: 'Divide' },
  { k: 'inv', label: '1/x', aria: 'Reciprocal' },
  { k: '4', label: '4' },
  { k: '5', label: '5' },
  { k: '6', label: '6' },
  { k: '*', label: '×', aria: 'Multiply' },
  { k: 'sq', label: 'x²', aria: 'Square' },
  { k: '1', label: '1' },
  { k: '2', label: '2' },
  { k: '3', label: '3' },
  { k: '-', label: '−', aria: 'Minus' },
  { k: '=', label: '=', aria: 'Equals', variant: 'primary' },
  { k: '0', label: '0' },
  { k: '.', label: '.', aria: 'Decimal point' },
  { k: '+', label: '+', aria: 'Plus' },
]

/** The keys never depend on the display, so they skip re-rendering on every press. */
const Keypad = memo(function Keypad({ onKey, memory, root }: { onKey(k: Key): void; memory: boolean; root: RefObject<HTMLDivElement | null> }) {
  // Clicking a key keeps keyboard focus on the calculator itself (not on the
  // key), so a later Space never re-presses the last key and typing still works.
  const keepFocus = (e: RMouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) {
      e.preventDefault()
      root.current?.focus({ preventScroll: true })
    }
  }
  return (
    <div className="calc-keys" role="group" aria-label="Keypad" onMouseDown={keepFocus}>
      {KEYS.map(d => (
        <button
          key={d.k}
          type="button"
          className="os-btn calc-key"
          data-variant={d.variant ?? 'default'}
          data-k={d.k}
          data-kind={/^[0-9.]$/.test(d.k) ? 'digit' : undefined}
          aria-label={d.aria}
          disabled={!memory && (d.k === 'mc' || d.k === 'mr')}
          onClick={() => onKey(d.k)}
        >
          {d.label}
        </button>
      ))}
    </div>
  )
})
