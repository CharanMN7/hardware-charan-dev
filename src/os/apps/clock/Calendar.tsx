import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent as RKeyboardEvent } from 'react'
import { useClock } from '@os/core/clock'
import { Button } from '@os/ui'
import { dayNumber, firstDayOfWeek, isoWeek, longDate, monthTitle, relDays, weekdayLong, weekdayShort } from './time'

interface Ymd { y: number; m: number; d: number }

const toYmd = (t: Date): Ymd => ({ y: t.getFullYear(), m: t.getMonth(), d: t.getDate() })
/** Date arithmetic through the Date constructor, which normalises overflow (Jan 32 → Feb 1). */
const addDays = (v: Ymd, n: number) => toYmd(new Date(v.y, v.m, v.d + n))
const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate()
function addMonths(v: Ymd, n: number): Ymd {
  const first = new Date(v.y, v.m + n, 1)
  const y = first.getFullYear()
  const m = first.getMonth()
  return { y, m, d: Math.min(v.d, daysIn(y, m)) }
}
const same = (a: Ymd, b: Ymd) => a.y === b.y && a.m === b.m && a.d === b.d

const WEEK_START = firstDayOfWeek()
// Weekday headers in locale order: 2023-01-01 was a Sunday.
const HEADERS = Array.from({ length: 7 }, (_, i) => {
  const date = new Date(2023, 0, 1 + ((WEEK_START + i) % 7))
  return { short: weekdayShort.format(date), long: weekdayLong.format(date) }
})

/**
 * Month grid (ARIA grid pattern): one roving tab stop on the selected day;
 * arrows move by day/week, Home/End to the week's ends, PageUp/PageDown by
 * month (Shift: by year), T jumps to today.
 */
export const Calendar = memo(function Calendar() {
  const now = useClock('minute')
  const today = useMemo(() => toYmd(new Date(now)), [now])
  const [sel, setSel] = useState<Ymd>(today)
  const grid = useRef<HTMLTableElement>(null)
  const wantFocus = useRef(false)

  // 6 × 7 cells starting on the locale's first weekday on/before the 1st.
  const cells = useMemo(() => {
    const offset = (new Date(sel.y, sel.m, 1).getDay() - WEEK_START + 7) % 7
    return Array.from({ length: 42 }, (_, i) => toYmd(new Date(sel.y, sel.m, 1 - offset + i)))
  }, [sel.y, sel.m])

  useEffect(() => {
    if (!wantFocus.current) return
    wantFocus.current = false
    grid.current?.querySelector<HTMLElement>('td[tabindex="0"]')?.focus()
  }, [sel])

  const move = (next: Ymd) => {
    wantFocus.current = true
    setSel(next)
  }

  const onKeyDown = (e: RKeyboardEvent) => {
    const col = (new Date(sel.y, sel.m, sel.d).getDay() - WEEK_START + 7) % 7
    let next: Ymd | null = null
    switch (e.key) {
      case 'ArrowLeft': next = addDays(sel, -1); break
      case 'ArrowRight': next = addDays(sel, 1); break
      case 'ArrowUp': next = addDays(sel, -7); break
      case 'ArrowDown': next = addDays(sel, 7); break
      case 'Home': next = addDays(sel, -col); break
      case 'End': next = addDays(sel, 6 - col); break
      case 'PageUp': next = addMonths(sel, e.shiftKey ? -12 : -1); break
      case 'PageDown': next = addMonths(sel, e.shiftKey ? 12 : 1); break
      case 't': case 'T': next = today; break
    }
    if (!next) return
    e.preventDefault()
    move(next)
  }

  const selNum = dayNumber(sel.y, sel.m, sel.d)
  const diff = selNum - dayNumber(today.y, today.m, today.d)
  const dayOfYear = selNum - dayNumber(sel.y, 0, 1) + 1
  const yearDays = dayNumber(sel.y + 1, 0, 1) - dayNumber(sel.y, 0, 1)
  const title = monthTitle.format(new Date(sel.y, sel.m, 1))

  return (
    <div className="clock-cal">
      <div className="clock-cal-head">
        <Button variant="ghost" iconOnly aria-label="Previous month" onClick={() => setSel(addMonths(sel, -1))}>
          <Chevron dir="left" />
        </Button>
        <h3 className="clock-cal-title" aria-live="polite">{title}</h3>
        <Button variant="ghost" iconOnly aria-label="Next month" onClick={() => setSel(addMonths(sel, 1))}>
          <Chevron dir="right" />
        </Button>
        <Button size="sm" onClick={() => move(today)} disabled={diff === 0}>
          Today
        </Button>
      </div>
      <table ref={grid} className="clock-cal-grid" role="grid" aria-label={title} onKeyDown={onKeyDown}>
        <thead>
          <tr>
            {HEADERS.map(h => (
              <th key={h.long} scope="col" abbr={h.long}>
                {h.short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[0, 1, 2, 3, 4, 5].map(r => (
            <tr key={r}>
              {cells.slice(r * 7, r * 7 + 7).map(c => {
                const isSel = same(c, sel)
                return (
                  <td
                    key={`${c.m}-${c.d}`}
                    role="gridcell"
                    tabIndex={isSel ? 0 : -1}
                    aria-selected={isSel}
                    aria-current={same(c, today) ? 'date' : undefined}
                    aria-label={longDate.format(new Date(c.y, c.m, c.d))}
                    data-out={c.m !== sel.m || undefined}
                    onClick={() => move(c)}
                  >
                    <span>{c.d}</span>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="clock-cal-info">
        <strong>{longDate.format(new Date(sel.y, sel.m, sel.d))}</strong>
        <span className="os-hint">
          {cap(relDays.format(diff, 'day'))} · Week {isoWeek(sel.y, sel.m, sel.d)} · Day {dayOfYear} of {yearDays}
        </span>
      </p>
    </div>
  )
})

const cap = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1)

export function Chevron({ dir }: { dir: 'left' | 'right' | 'up' | 'down' }) {
  const rot = { right: 0, down: 90, left: 180, up: 270 }[dir]
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden style={{ transform: `rotate(${rot}deg)` }}>
      <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
