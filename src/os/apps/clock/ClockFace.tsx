import { memo } from 'react'

/**
 * Analog clock in SVG. The dial (60 ticks + 12 numerals) is memoized and never
 * re-renders; a tick only updates three `transform` attributes. Colours come
 * from theme tokens via classes in clock.css (SVG presentation attributes
 * cannot read CSS variables).
 */
const Dial = memo(function Dial() {
  const ticks = []
  for (let i = 0; i < 60; i++) {
    const hour = i % 5 === 0
    ticks.push(<line key={i} className={hour ? 'clock-tick-h' : 'clock-tick-m'} x1="100" y1={hour ? 11 : 9} x2="100" y2={hour ? 22 : 15} transform={`rotate(${i * 6} 100 100)`} />)
  }
  const nums = []
  for (let n = 1; n <= 12; n++) {
    const a = (n * Math.PI) / 6
    nums.push(
      <text key={n} className="clock-num" x={(100 + 66 * Math.sin(a)).toFixed(2)} y={(100 - 66 * Math.cos(a)).toFixed(2)} textAnchor="middle" dominantBaseline="central">
        {n}
      </text>,
    )
  }
  return (
    <g aria-hidden>
      <circle className="clock-dial" cx="100" cy="100" r="96" />
      {ticks}
      {nums}
    </g>
  )
})

export function ClockFace({ h, m, s, label }: { h: number; m: number; s: number | null; label: string }) {
  const sec = s ?? 0
  const hourA = (h % 12) * 30 + m * 0.5 + sec / 120
  const minA = m * 6 + sec * 0.1
  return (
    <svg className="clock-face" viewBox="0 0 200 200" role="img" aria-label={label}>
      <Dial />
      <line className="clock-hand-h" x1="100" y1="112" x2="100" y2="54" transform={`rotate(${hourA} 100 100)`} />
      <line className="clock-hand-m" x1="100" y1="116" x2="100" y2="28" transform={`rotate(${minA} 100 100)`} />
      {s !== null && (
        <g className="clock-hand-s" transform={`rotate(${s * 6} 100 100)`}>
          <line x1="100" y1="124" x2="100" y2="20" />
          <circle cx="100" cy="100" r="3.5" />
        </g>
      )}
      <circle className="clock-cap" cx="100" cy="100" r={s !== null ? 1.6 : 4} />
    </svg>
  )
}
