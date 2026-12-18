/**
 * Paint's colour palettes and 1-bit fill patterns, per theme family, plus the
 * tiny colour helpers the engine needs. These are *content* colours (what ends
 * up in the picture), so they are the one place hard-coded colours are right.
 */
import type { ThemeId } from '@os/core/types'

/** retro: 1-bit + patterns; classic: the two-row 28-colour box; modern: 12 refined colours + a colour well. */
export type PaletteKind = 'retro' | 'classic' | 'modern'

/** retro is Mac OS 9 now: colour, the classic box. The 1-bit set stays for a theme that wants it. */
export const kindFor = (theme: ThemeId): PaletteKind => (theme === 'newos' || theme === 'glass' ? 'modern' : 'classic')

export interface Swatch { hex: string; name: string }

/** The classic two-row painter palette: dark/darker shades on top, their bright partners below. */
export const CLASSIC: readonly Swatch[] = [
  { hex: '#000000', name: 'Black' },
  { hex: '#808080', name: 'Gray' },
  { hex: '#800000', name: 'Maroon' },
  { hex: '#808000', name: 'Olive' },
  { hex: '#008000', name: 'Green' },
  { hex: '#008080', name: 'Teal' },
  { hex: '#000080', name: 'Navy' },
  { hex: '#800080', name: 'Purple' },
  { hex: '#808040', name: 'Khaki' },
  { hex: '#004040', name: 'Dark slate' },
  { hex: '#0080ff', name: 'Azure' },
  { hex: '#004080', name: 'Dark blue' },
  { hex: '#8000ff', name: 'Violet' },
  { hex: '#804000', name: 'Brown' },
  { hex: '#ffffff', name: 'White' },
  { hex: '#c0c0c0', name: 'Silver' },
  { hex: '#ff0000', name: 'Red' },
  { hex: '#ffff00', name: 'Yellow' },
  { hex: '#00ff00', name: 'Lime' },
  { hex: '#00ffff', name: 'Cyan' },
  { hex: '#0000ff', name: 'Blue' },
  { hex: '#ff00ff', name: 'Magenta' },
  { hex: '#ffff80', name: 'Light yellow' },
  { hex: '#00ff80', name: 'Spring green' },
  { hex: '#80ffff', name: 'Light cyan' },
  { hex: '#8080ff', name: 'Periwinkle' },
  { hex: '#ff0080', name: 'Rose' },
  { hex: '#ff8040', name: 'Orange' },
]

/** new os: a calm, evenly spaced set (neutral ink + paper, then the hue wheel). */
export const MODERN: readonly Swatch[] = [
  { hex: '#0a0a0a', name: 'Ink' },
  { hex: '#737373', name: 'Graphite' },
  { hex: '#ffffff', name: 'Paper' },
  { hex: '#ef4444', name: 'Red' },
  { hex: '#f97316', name: 'Orange' },
  { hex: '#facc15', name: 'Yellow' },
  { hex: '#22c55e', name: 'Green' },
  { hex: '#14b8a6', name: 'Teal' },
  { hex: '#0ea5e9', name: 'Sky' },
  { hex: '#6366f1', name: 'Indigo' },
  { hex: '#a855f7', name: 'Violet' },
  { hex: '#ec4899', name: 'Pink' },
]

export const RETRO_INK: readonly Swatch[] = [
  { hex: '#000000', name: 'Black' },
  { hex: '#ffffff', name: 'White' },
]

/**
 * 8×8 1-bit fill patterns in the classic painter manner (original set). One
 * byte per row, most significant bit = leftmost pixel; 1 = ink, 0 = paper.
 */
export const PATTERNS: readonly { name: string; bits: readonly number[] }[] = [
  { name: 'Solid', bits: [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff] },
  { name: 'Dark gray', bits: [0x77, 0xdd, 0x77, 0xdd, 0x77, 0xdd, 0x77, 0xdd] },
  { name: 'Gray', bits: [0xaa, 0x55, 0xaa, 0x55, 0xaa, 0x55, 0xaa, 0x55] },
  { name: 'Light gray', bits: [0x88, 0x22, 0x88, 0x22, 0x88, 0x22, 0x88, 0x22] },
  { name: 'Faint gray', bits: [0x88, 0x00, 0x22, 0x00, 0x88, 0x00, 0x22, 0x00] },
  { name: 'Specks', bits: [0x80, 0x00, 0x00, 0x00, 0x08, 0x00, 0x00, 0x00] },
  { name: 'Horizontal lines', bits: [0xff, 0x00, 0x00, 0x00, 0xff, 0x00, 0x00, 0x00] },
  { name: 'Vertical lines', bits: [0x88, 0x88, 0x88, 0x88, 0x88, 0x88, 0x88, 0x88] },
  { name: 'Fine horizontal lines', bits: [0xff, 0x00, 0xff, 0x00, 0xff, 0x00, 0xff, 0x00] },
  { name: 'Fine vertical lines', bits: [0xaa, 0xaa, 0xaa, 0xaa, 0xaa, 0xaa, 0xaa, 0xaa] },
  { name: 'Diagonal down', bits: [0x80, 0x40, 0x20, 0x10, 0x08, 0x04, 0x02, 0x01] },
  { name: 'Diagonal up', bits: [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80] },
  { name: 'Bold diagonal down', bits: [0xc0, 0x60, 0x30, 0x18, 0x0c, 0x06, 0x03, 0x81] },
  { name: 'Bold diagonal up', bits: [0x03, 0x06, 0x0c, 0x18, 0x30, 0x60, 0xc0, 0x81] },
  { name: 'Grid', bits: [0xff, 0x88, 0x88, 0x88, 0xff, 0x88, 0x88, 0x88] },
  { name: 'Lattice', bits: [0x81, 0x42, 0x24, 0x18, 0x18, 0x24, 0x42, 0x81] },
  { name: 'Bricks', bits: [0xff, 0x80, 0x80, 0x80, 0xff, 0x08, 0x08, 0x08] },
  { name: 'Large checks', bits: [0xf0, 0xf0, 0xf0, 0xf0, 0x0f, 0x0f, 0x0f, 0x0f] },
  { name: 'Small checks', bits: [0xcc, 0xcc, 0x33, 0x33, 0xcc, 0xcc, 0x33, 0x33] },
  { name: 'Diamonds', bits: [0x10, 0x28, 0x44, 0x82, 0x44, 0x28, 0x10, 0x00] },
  { name: 'Chevrons', bits: [0x18, 0x24, 0x42, 0x81, 0x00, 0x00, 0x00, 0x00] },
  { name: 'Waves', bits: [0x00, 0x60, 0x90, 0x09, 0x06, 0x00, 0x00, 0x00] },
  { name: 'Polka dots', bits: [0x00, 0x60, 0x60, 0x00, 0x00, 0x06, 0x06, 0x00] },
  { name: 'Crosses', bits: [0x00, 0x10, 0x10, 0x7c, 0x10, 0x10, 0x00, 0x00] },
]

/** True when the pattern bit at document pixel (x, y) is ink. Patterns are anchored to the canvas origin. */
export const patternBit = (bits: readonly number[], x: number, y: number) => (bits[y & 7] >> (7 - (x & 7))) & 1

/* ------------------------------------------------------------ colours */

export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '')
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]
  const n = parseInt(h.slice(0, 6), 16) || 0
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export const rgbToHex = (r: number, g: number, b: number) => '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)

const LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1

/** An opaque colour as one pixel of a Uint32Array view over ImageData. */
export function packColor(hex: string): number {
  const [r, g, b] = hexToRgb(hex)
  return (LITTLE_ENDIAN ? (255 << 24) | (b << 16) | (g << 8) | r : (r << 24) | (g << 16) | (b << 8) | 255) >>> 0
}

/** Readable name for a hex colour (palette name when it is one). */
export function colorName(hex: string): string {
  const h = hex.toLowerCase()
  return [...CLASSIC, ...MODERN].find(s => s.hex === h)?.name ?? h.toUpperCase()
}

/* --------------------------------------------------- pattern swatches */

const swatchUrls = new Map<number, string>()

/**
 * A data URL showing pattern `i` (black on white) for the palette buttons.
 * 24 tiny PNGs are made once per session and shared by every Paint window.
 */
export function patternUrl(i: number): string {
  let url = swatchUrls.get(i)
  if (url) return url
  const c = document.createElement('canvas')
  c.width = c.height = 8
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(8, 8)
  const px = new Uint32Array(img.data.buffer)
  const ink = packColor('#000000')
  const paper = packColor('#ffffff')
  const { bits } = PATTERNS[i]
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) px[y * 8 + x] = patternBit(bits, x, y) ? ink : paper
  ctx.putImageData(img, 0, 0)
  url = c.toDataURL()
  swatchUrls.set(i, url)
  c.width = c.height = 0
  return url
}
