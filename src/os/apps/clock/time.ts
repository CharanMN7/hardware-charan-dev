/** Formatting helpers shared by the Clock tabs. All formatters are created once. */

const pad = (n: number) => String(n).padStart(2, '0')

/** Countdown display: whole seconds, rounded up (a 5:00 timer shows 5:00 until a full second passed). */
export function fmtCountdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`
}

/** Stopwatch display: mm:ss.cc (or tenths in lite mode), h:mm:ss.cc after an hour. */
export function fmtStopwatch(ms: number, tenths = false): string {
  const t = Math.max(0, Math.floor(ms))
  const h = Math.floor(t / 3_600_000)
  const m = Math.floor((t % 3_600_000) / 60_000)
  const s = Math.floor((t % 60_000) / 1000)
  const frac = tenths ? String(Math.floor((t % 1000) / 100)) : pad(Math.floor((t % 1000) / 10))
  return `${h ? `${h}:${pad(m)}` : pad(m)}:${pad(s)}.${frac}`
}

/** Human length for labels: "45 sec", "5 min", "1 hr 30 min". */
export function fmtLength(ms: number): string {
  const s = Math.round(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const out: string[] = []
  if (h) out.push(`${h} hr`)
  if (m) out.push(`${m} min`)
  if (sec || !out.length) out.push(`${sec} sec`)
  return out.join(' ')
}

export const longDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
export const monthTitle = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })
export const weekdayShort = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
export const weekdayLong = new Intl.DateTimeFormat(undefined, { weekday: 'long' })
export const relDays = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
export const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone

/** First day of the week for the user's locale (0 = Sunday), from Intl week info when available. */
export function firstDayOfWeek(): number {
  try {
    const loc = new Intl.Locale(navigator.language) as Intl.Locale & { getWeekInfo?(): { firstDay: number }; weekInfo?: { firstDay: number } }
    const info = loc.getWeekInfo?.() ?? loc.weekInfo
    if (info) return info.firstDay % 7
  } catch {
    /* older engines: fall through */
  }
  return 0
}

/** Days since epoch for a local calendar date (DST-proof day arithmetic). */
export const dayNumber = (y: number, m: number, d: number) => Math.round(Date.UTC(y, m, d) / 86_400_000)

export function isoWeek(y: number, m: number, d: number): number {
  const t = new Date(Date.UTC(y, m, d))
  const day = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const jan1 = Date.UTC(t.getUTCFullYear(), 0, 1)
  return Math.ceil(((t.getTime() - jan1) / 86_400_000 + 1) / 7)
}
