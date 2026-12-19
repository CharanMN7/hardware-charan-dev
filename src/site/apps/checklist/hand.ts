import reenie from '@fontsource/reenie-beanie/files/reenie-beanie-latin-400-normal.woff2?url'

/**
 * Charan's handwriting, or close to it: Reenie Beanie (OFL, self-hosted) plus
 * the wobble a font can't have on its own. Everything is seeded, so the same
 * list is always written the same way.
 */

let ready: Promise<void> | null = null

/** Measuring strike-throughs needs the real font, but never hold the page up for longer than 2.5 s. */
export function loadHand(): Promise<void> {
  ready ??= Promise.race([
    (() => {
      const face = new FontFace('Reenie Beanie', `url(${reenie}) format("woff2")`, { display: 'swap' })
      document.fonts.add(face)
      return face.load().then(
        () => undefined,
        () => undefined,
      )
    })(),
    new Promise<void>(r => setTimeout(r, 2500)),
  ])
  return ready
}

/** A small seeded random number generator (mulberry32): 0 ≤ n < 1. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

const f = (n: number) => n.toFixed(1)

/** A line drawn by hand from (x0, y0) to (x1, y1): it drifts, and never quite straight. */
export function stroke(x0: number, y0: number, x1: number, y1: number, r: () => number, wobble = 1.3): string {
  const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 46))
  const at = (t: number) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t] as const
  let d = `M${f(x0)} ${f(y0)}`
  for (let i = 1; i <= n; i++) {
    const [cx, cy] = at((i - 0.5) / n)
    const [x, y] = at(i / n)
    const end = i === n ? 0 : wobble
    d += ` Q${f(cx + (r() - 0.5) * wobble)} ${f(cy + (r() - 0.5) * 2 * wobble)} ${f(x)} ${f(y + (r() - 0.5) * end)}`
  }
  return d
}

/** A checkbox in four strokes that don't quite meet. On a 20 × 20 box. */
export function box(r: () => number): string {
  const j = (n: number) => n + (r() - 0.5) * 1.8
  const p = [[j(3), j(4)], [j(16.5), j(3.5)], [j(16), j(16.5)], [j(3.2), j(16)]] as const
  return [
    stroke(p[0][0] - 0.6, p[0][1], p[1][0] + 0.8, p[1][1], r, 0.8),
    stroke(p[1][0], p[1][1] - 0.7, p[2][0], p[2][1] + 0.6, r, 0.8),
    stroke(p[2][0] + 0.7, p[2][1], p[3][0], p[3][1], r, 0.8),
    stroke(p[3][0], p[3][1] + 0.5, p[0][0] + 0.4, p[0][1] - 0.8, r, 0.8),
  ].join(' ')
}

/** A tick that overshoots its box. */
export function tick(r: () => number): string {
  const j = (n: number) => n + (r() - 0.5) * 2
  return `M${f(j(5))} ${f(j(9.5))} Q${f(j(7.5))} ${f(j(12))} ${f(j(8.6))} ${f(j(15))} Q${f(j(13))} ${f(j(5.5))} ${f(j(21))} ${f(j(-0.5))}`
}

/** "Open its page": a box with its corner left open and an arrow out of it, drawn in five strokes. On a 20 × 20 box. */
export function linkOut(r: () => number): string {
  const j = (n: number) => n + (r() - 0.5) * 1.2
  return [
    stroke(j(9), j(4.6), j(4.4), j(4.9), r, 0.6),
    stroke(j(4.5), j(4.6), j(4.8), j(15.6), r, 0.6),
    stroke(j(4.6), j(15.4), j(15.5), j(15.2), r, 0.6),
    stroke(j(15.3), j(15.5), j(15.6), j(10.6), r, 0.6),
    stroke(j(9.2), j(11), j(16.4), j(3.6), r, 0.5),
    stroke(j(11.4), j(3.3), j(16.6), j(3.4), r, 0.4),
    stroke(j(16.5), j(3.2), j(16.3), j(8.6), r, 0.4),
  ].join(' ')
}
