/**
 * Tool glyphs: 16×16 line drawings in currentColor, so every theme colours
 * them through its own toolbar-button styles (no theme icons exist for tools).
 */
import type { ReactNode } from 'react'
import type { FillMode, Tool } from './engine'

function G({ children, size = 16 }: { children: ReactNode; size?: number }) {
  return (
    <svg className="paint-glyph" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

export const TOOL_GLYPHS: Record<Tool, ReactNode> = {
  pencil: (
    <G>
      <path d="M2.5 13.5l.8-3.1 7.9-7.9a1.6 1.6 0 0 1 2.3 2.3L5.6 12.7z" />
      <path d="M9.8 3.9l2.3 2.3" />
    </G>
  ),
  brush: (
    <G>
      <path d="M13.8 2.2 8 8" />
      <path d="M8.9 7.1 7 9" strokeWidth={2.6} />
      <path d="M6.3 9.4c-1.6-.2-3 .9-3 2.6 0 1-.6 1.6-1.3 1.8 1.7.9 4 .8 5.1-.4.9-.9.9-2.6-.8-4z" fill="currentColor" />
    </G>
  ),
  eraser: (
    <G>
      <path d="M6.2 13.5 2.3 9.6a1 1 0 0 1 0-1.4l6-6a1 1 0 0 1 1.4 0l3.9 3.9a1 1 0 0 1 0 1.4l-6 6" />
      <path d="M5.3 5.2l5.5 5.5" />
      <path d="M6.2 13.5H14" />
    </G>
  ),
  line: (
    <G>
      <path d="M2.5 13.5 13.5 2.5" />
    </G>
  ),
  rect: (
    <G>
      <rect x="2.2" y="3.5" width="11.6" height="9" rx=".6" />
    </G>
  ),
  ellipse: (
    <G>
      <ellipse cx="8" cy="8" rx="5.8" ry="4.6" />
    </G>
  ),
  bucket: (
    <G>
      <path d="M2.6 8.3 8 2.9l5 5-4.7 4.7a1.4 1.4 0 0 1-2 0z" />
      <path d="M2.6 8.3h10.4" />
      <path d="M14.2 10.8c.5.8.8 1.4.8 1.9a.9.9 0 0 1-1.8 0c0-.5.4-1.1 1-1.9z" fill="currentColor" />
    </G>
  ),
  picker: (
    <G>
      <path d="M10.2 5.8 3.6 12.4l-.3 2 2-.3 6.6-6.6" />
      <path d="M8.9 4.5l2.6 2.6" />
      <path d="M10.2 3.2 11.6 1.8a1.6 1.6 0 0 1 2.3 2.3l-1.4 1.4" />
    </G>
  ),
  text: (
    <G>
      <path d="M3 4.5V3h10v1.5" />
      <path d="M8 3v10" />
      <path d="M6 13h4" />
    </G>
  ),
}

export const UndoGlyph = () => (
  <G>
    <path d="M5.5 2.8 2.5 5.8l3 3" />
    <path d="M2.8 5.8h6.7a4 4 0 0 1 0 8H7" />
  </G>
)

export const RedoGlyph = () => (
  <G>
    <path d="M10.5 2.8l3 3-3 3" />
    <path d="M13.2 5.8H6.5a4 4 0 0 0 0 8H9" />
  </G>
)

export const FILL_GLYPHS: Record<FillMode, ReactNode> = {
  outline: (
    <G>
      <rect x="2.5" y="3.5" width="11" height="9" />
    </G>
  ),
  both: (
    <G>
      <rect x="2.5" y="3.5" width="11" height="9" fill="currentColor" fillOpacity={0.3} />
    </G>
  ),
  fill: (
    <G>
      <rect x="2.5" y="3.5" width="11" height="9" fill="currentColor" stroke="none" />
    </G>
  ),
}

/** Size swatch: a dot (brush/eraser) or a bar (line width), drawn at its real size up to 14 px. */
export function SizeGlyph({ size, kind }: { size: number; kind: 'dot' | 'square' | 'bar' }) {
  const s = Math.min(14, Math.max(1, size))
  return (
    <svg className="paint-glyph" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      {kind === 'bar' ? (
        <rect x="1.5" y={8 - s / 2} width="13" height={s} fill="currentColor" />
      ) : kind === 'square' ? (
        <rect x={8 - s / 2} y={8 - s / 2} width={s} height={s} fill="currentColor" />
      ) : (
        <circle cx="8" cy="8" r={s / 2} fill="currentColor" />
      )}
    </svg>
  )
}
