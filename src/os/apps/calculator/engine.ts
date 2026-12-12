/**
 * Calculator engine: a pure reducer with classic desktop-calculator semantics
 * (immediate execution, like the System 7 / XP / 7 calculators: 2 + 3 × 4 = 20).
 *
 * Numbers are JS doubles. Every result is kept at 15 significant digits (which
 * strips binary noise: 0.1 + 0.2 → 0.3, not 0.30000000000000004) and shown at
 * 12, so 1 ÷ 3 × 3 shows 1 rather than 0.999999999999.
 */

export type Op = '+' | '-' | '*' | '/'
export type Key =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.'
  | Op | '=' | '%' | 'sqrt' | 'inv' | 'sq' | 'neg'
  | 'ce' | 'c' | 'back'
  | 'mc' | 'mr' | 'm+' | 'm-'

export interface CalcState {
  /** The current value as a plain JS number string ("-12.5", "1e+21"): typed digits, or a result at 15 digits. */
  entry: string
  /** The user is typing `entry` digit by digit (digits append). */
  typing: boolean
  /** `entry` is a fresh operand for the pending operator (typed, recalled or unary result). */
  ready: boolean
  /** Left operand of the pending operator. */
  acc: number | null
  op: Op | null
  /** Last operator + right operand, so pressing = again repeats it. */
  last: { op: Op; b: number } | null
  /** History line above the value, e.g. "12 + 7 =". */
  expr: string
  memory: number
  error: string | null
}

export const initialState: CalcState = { entry: '0', typing: false, ready: false, acc: null, op: null, last: null, expr: '', memory: 0, error: null }

const SIG = 15
const SHOW = 12
const MAX_DIGITS = 16
export const OP_SYMBOL: Record<Op, string> = { '+': '+', '-': '−', '*': '×', '/': '÷' }

/** Round to 15 significant digits (internal precision); normalises -0 to 0. */
export function round(x: number): number {
  if (!Number.isFinite(x) || x === 0) return x === 0 ? 0 : x
  return Number(x.toPrecision(SIG))
}

/** Number → stored entry string at internal precision. */
export const fmt = (x: number): string => String(round(x))

/** Number → what the user sees: 12 significant digits. JS switches to exponent form at 1e21 / 1e-7. */
export function show(x: number): string {
  if (!Number.isFinite(x) || x === 0) return x === 0 ? '0' : String(x)
  return String(Number(x.toPrecision(SHOW)))
}

/** The display value: digits exactly as typed, otherwise the result at display precision. */
export const shown = (s: CalcState): string => (s.typing ? s.entry : show(Number(s.entry)))

const isDigit = (k: Key) => k.length === 1 && k >= '0' && k <= '9'
const value = (s: CalcState) => Number(s.entry)

function apply(a: number, op: Op, b: number): number | string {
  let r: number
  switch (op) {
    case '+': r = a + b; break
    case '-': r = a - b; break
    case '*': r = a * b; break
    case '/':
      if (b === 0) return a === 0 ? 'Result is undefined' : 'Cannot divide by zero'
      r = a / b
      break
  }
  // Cancellation residue (e.g. 0.999999999999999 − 1) lies below the 15th significant digit of the
  // larger operand: round to that digit. Real differences (12345678901234 − 12345678901233) survive.
  if (op === '+' || op === '-') {
    const m = Math.max(Math.abs(a), Math.abs(b))
    const q = m > 0 ? 10 ** (Math.floor(Math.log10(m)) - (SIG - 1)) : 0
    if (q > 0 && Number.isFinite(r / q)) r = Math.round(r / q) * q
  }
  return Number.isFinite(r) ? round(r) : 'Overflow'
}

/** Prefix of the history line while an operator is pending: "12 + ". */
const pending = (s: CalcState) => (s.op && s.acc !== null ? `${show(s.acc)} ${OP_SYMBOL[s.op]} ` : '')

const fail = (s: CalcState, error: string): CalcState => ({ ...initialState, memory: s.memory, error, expr: s.expr })

/** A unary operation replaces the display with a fresh operand. */
function unary(s: CalcState, r: number | string, label: string): CalcState {
  if (typeof r === 'string') return fail(s, r)
  if (!Number.isFinite(r)) return fail(s, 'Overflow')
  return { ...s, entry: fmt(r), typing: false, ready: true, expr: pending(s) + label }
}

export function press(s: CalcState, key: Key): CalcState {
  // After an error only digits (start over) and the clear keys do anything.
  if (s.error) {
    if (isDigit(key) || key === '.') return press({ ...initialState, memory: s.memory }, key)
    if (key === 'c' || key === 'ce' || key === 'back') return { ...initialState, memory: s.memory }
    return s
  }

  if (isDigit(key) || key === '.') {
    if (!s.typing) {
      // A new number. Without a pending operator it also starts a new calculation line.
      return { ...s, entry: key === '.' ? '0.' : key, typing: true, ready: true, expr: s.op ? s.expr : '' }
    }
    if (key === '.') return s.entry.includes('.') ? s : { ...s, entry: s.entry + '.' }
    if (s.entry.replace(/\D/g, '').length >= MAX_DIGITS) return s
    if (s.entry === '0') return { ...s, entry: key }
    if (s.entry === '-0') return { ...s, entry: '-' + key }
    return { ...s, entry: s.entry + key }
  }

  const x = value(s)
  switch (key) {
    case '+': case '-': case '*': case '/': {
      let acc = x
      if (s.op && s.acc !== null) {
        if (!s.ready) return { ...s, op: key, expr: `${show(s.acc)} ${OP_SYMBOL[key]} ` } // change operator
        const r = apply(s.acc, s.op, x)
        if (typeof r === 'string') return fail(s, r)
        acc = r
      }
      return { ...s, acc, op: key, entry: fmt(acc), typing: false, ready: false, expr: `${show(acc)} ${OP_SYMBOL[key]} ` }
    }
    case '=': {
      if (s.op && s.acc !== null) {
        const b = x
        const r = apply(s.acc, s.op, b)
        if (typeof r === 'string') return fail(s, r)
        return { ...s, entry: fmt(r), acc: null, op: null, typing: false, ready: false, last: { op: s.op, b }, expr: `${show(s.acc)} ${OP_SYMBOL[s.op]} ${show(b)} =` }
      }
      if (s.last) {
        const r = apply(x, s.last.op, s.last.b)
        if (typeof r === 'string') return fail(s, r)
        return { ...s, entry: fmt(r), typing: false, ready: false, expr: `${show(x)} ${OP_SYMBOL[s.last.op]} ${show(s.last.b)} =` }
      }
      return { ...s, entry: fmt(x), typing: false, ready: false, expr: `${show(x)} =` }
    }
    case '%': {
      // "200 + 10 %" → 20 (10 % of 200); "50 × 10 %" → 0.1; alone: x / 100.
      const r = s.op && s.acc !== null && (s.op === '+' || s.op === '-') ? (s.acc * x) / 100 : x / 100
      return unary(s, round(r), show(r))
    }
    case 'sqrt':
      return x < 0 ? fail(s, 'Invalid input') : unary(s, round(Math.sqrt(x)), `√(${show(x)})`)
    case 'inv':
      return x === 0 ? fail(s, 'Cannot divide by zero') : unary(s, round(1 / x), `1/(${show(x)})`)
    case 'sq':
      return unary(s, round(x * x), `sqr(${show(x)})`)
    case 'neg':
      if (s.typing) return { ...s, entry: s.entry.startsWith('-') ? s.entry.slice(1) : '-' + s.entry }
      return x === 0 ? s : unary(s, -x, `negate(${show(x)})`)
    case 'back': {
      if (!s.typing) return s.op ? s : { ...s, expr: '' }
      const e = s.entry.slice(0, -1)
      return { ...s, entry: e === '' || e === '-' || e === '-0' ? '0' : e }
    }
    case 'ce':
      return { ...s, entry: '0', typing: true, ready: true }
    case 'c':
      return { ...initialState, memory: s.memory }
    case 'mc':
      return { ...s, memory: 0 }
    case 'mr':
      return { ...s, entry: fmt(s.memory), typing: false, ready: true }
    case 'm+':
      return { ...s, memory: round(s.memory + x), typing: false }
    case 'm-':
      return { ...s, memory: round(s.memory - x), typing: false }
  }
  return s
}

/** Put a pasted number on the display as a fresh operand. Returns null if it is not a number. */
export function setValue(s: CalcState, raw: string): CalcState | null {
  const n = parseNumber(raw)
  if (n === null) return null
  return { ...(s.error ? { ...initialState, memory: s.memory } : s), entry: fmt(n), typing: false, ready: true, error: null }
}

/** Lenient number parser for pasted text: "1,234.5", "1 234,5", " -42 ", "3e5". */
export function parseNumber(raw: string): number | null {
  let t = raw.trim().replace(/[\s  ']/g, '').replace(/^−/, '-')
  if (!t) return null
  // "1.234,5" or "1234,5": comma is the decimal separator when it comes last.
  const lastComma = t.lastIndexOf(',')
  const lastDot = t.lastIndexOf('.')
  if (lastComma > lastDot) t = t.replace(/\./g, '').replace(',', '.')
  else t = t.replace(/,/g, '')
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/* ---------------------------------------------------------- display */

const parts = new Intl.NumberFormat().formatToParts(1234567.5)
const GROUP = parts.find(p => p.type === 'group')?.value ?? ','
const DECIMAL = parts.find(p => p.type === 'decimal')?.value ?? '.'

/** Group digits with the user's locale separators, keeping typed trailing zeros ("1,234.50"). */
export function displayString(entry: string): string {
  if (/e/i.test(entry)) return entry.replace('.', DECIMAL)
  const neg = entry.startsWith('-')
  const body = neg ? entry.slice(1) : entry
  const dot = body.indexOf('.')
  const int = dot < 0 ? body : body.slice(0, dot)
  const frac = dot < 0 ? '' : DECIMAL + body.slice(dot + 1)
  let grouped = ''
  for (let i = 0; i < int.length; i++) {
    if (i > 0 && (int.length - i) % 3 === 0) grouped += GROUP
    grouped += int[i]
  }
  return (neg ? '-' : '') + grouped + frac
}
