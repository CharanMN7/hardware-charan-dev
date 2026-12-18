import type { SiteTerminal } from '@os/core/site'

/**
 * hardware.charan.dev's own Terminal commands (SiteConfig.terminal.commands,
 * loaded when the Terminal opens): resources, and a few electronics
 * calculators (Ohm's law, resistor colour bands, LED resistor). The blog and
 * posts commands come from the engine. Pure functions return lines.
 */

const PREFIX: [number, string][] = [
  [1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'],
]

/** 4700 → "4.7 k", 0.02 → "20 m". */
export function si(v: number, unit: string): string {
  if (!Number.isFinite(v)) return `? ${unit}`
  if (v === 0) return `0 ${unit}`
  const a = Math.abs(v)
  const [f, p] = PREFIX.find(([f]) => a >= f) ?? PREFIX[PREFIX.length - 1]
  const n = v / f
  return `${Number(n.toPrecision(4))} ${p}${unit}`
}

/** "4.7k" → 4700, "20m" → 0.02, "330" → 330. Accepts u/µ for micro. */
export function parseSi(s: string): number {
  const m = /^(-?\d*\.?\d+)\s*([GMkmuµn]?)/.exec(s.trim().replace(/Ω|ohms?|v|a$/i, ''))
  if (!m) return NaN
  const f = { G: 1e9, M: 1e6, k: 1e3, '': 1, m: 1e-3, u: 1e-6, µ: 1e-6, n: 1e-9 }[m[2] as 'G'] ?? 1
  return parseFloat(m[1]) * f
}

/** `ohm V=5 R=220` → the missing one of V, I, R (and the power). */
export function ohm(args: string[]): string[] {
  const vals: Record<string, number> = {}
  for (const a of args) {
    const m = /^([vir])\s*=\s*(.+)$/i.exec(a)
    if (m) vals[m[1].toUpperCase()] = parseSi(m[2])
  }
  const { V, I, R } = vals
  const known = [V, I, R].filter(x => x !== undefined && Number.isFinite(x)).length
  if (known !== 2) return ['usage: ohm V=5 R=220   (give two of V, I, R; SI prefixes like 4.7k, 20m work)']
  const v = V ?? I * R
  const i = I ?? V / R
  const r = R ?? V / I
  return [`V = ${si(v, 'V')}`, `I = ${si(i, 'A')}`, `R = ${si(r, 'Ω')}`, `P = ${si(v * i, 'W')}`]
}

const BANDS = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white']
const MULT: Record<string, number> = { ...Object.fromEntries(BANDS.map((b, i) => [b, 10 ** i])), gold: 0.1, silver: 0.01 }
const TOL: Record<string, string> = { brown: '±1%', red: '±2%', green: '±0.5%', blue: '±0.25%', violet: '±0.1%', grey: '±0.05%', gold: '±5%', silver: '±10%' }

/** `resistor brown black red gold` → 1 kΩ ±5%. Four or five bands. */
export function resistor(args: string[]): string[] {
  const b = args.map(a => (a.toLowerCase() === 'gray' ? 'grey' : a.toLowerCase()))
  if (b.length < 3 || b.length > 5) return ['usage: resistor brown black red [gold]   (3–5 colour bands, first band first)']
  const five = b.length === 5
  const digits = b.slice(0, five ? 3 : 2)
  const mult = b[five ? 3 : 2]
  const tol = b.length >= 4 ? b[b.length - 1] : null
  if (digits.some(d => !BANDS.includes(d)) || !(mult in MULT) || (tol && !(tol in TOL)))
    return [`unknown colour: use ${BANDS.join(', ')}, gold, silver`]
  const value = Number(digits.map(d => BANDS.indexOf(d)).join('')) * MULT[mult]
  return [`${si(value, 'Ω')}${tol ? ` ${TOL[tol]}` : ' ±20%'}`]
}

/** `led 5 2 20m` → the series resistor for an LED: supply, forward voltage, current. */
export function led(args: string[]): string[] {
  const [vs, vf, i] = args.map(parseSi)
  if (![vs, vf, i].every(Number.isFinite) || i <= 0 || vs <= vf) return ['usage: led <supply V> <LED forward V> <current>   e.g. led 5 2 20m']
  const r = (vs - vf) / i
  const e12 = [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2]
  const dec = 10 ** Math.floor(Math.log10(r))
  const next = e12.map(x => x * dec).concat(10 * dec).find(x => x >= r - 1e-9) ?? r
  return [`R = ${si(r, 'Ω')} → use ${si(next, 'Ω')} (next E12 value up)`, `power in the resistor: ${si((vs - vf) * i, 'W')}`]
}

const lines = (out: string[], io: { print(t: string): void }) => (out.forEach(l => io.print(l)), 0)

export default {
  commands: {
    resources: (_a, io) => (io.open('resources'), 0),
    ohm: (args, io) => lines(ohm(args), io),
    resistor: (args, io) => lines(resistor(args), io),
    led: (args, io) => lines(led(args), io),
  },
  help: [
    ['resources', 'open the resources'],
    ['ohm V=5 R=220', "Ohm's law: give two of V, I, R"],
    ['resistor <bands…>', 'read a resistor colour code (brown black red gold)'],
    ['led <V> <Vf> <I>', 'series resistor for an LED (led 5 2 20m)'],
  ],
} satisfies SiteTerminal
