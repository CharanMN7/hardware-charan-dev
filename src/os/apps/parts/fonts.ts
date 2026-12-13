import b700 from '@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2?url'
import b800 from '@fontsource/barlow-condensed/files/barlow-condensed-latin-800-normal.woff2?url'

let ready: Promise<void> | null = null

/**
 * Barlow Condensed (OFL, self-hosted) letters the label tape and the text
 * inside part drawings. Canvases are painted once, so wait for it (but never
 * longer than 2.5 s: drawings fall back to Arial Narrow).
 */
export function loadLabelFont(): Promise<void> {
  ready ??= Promise.race([
    Promise.all(
      [
        ['700', b700],
        ['800', b800],
      ].map(([weight, url]) => {
        const face = new FontFace('Barlow Condensed', `url(${url}) format("woff2")`, { weight, display: 'swap' })
        document.fonts.add(face)
        return face.load()
      }),
    ).then(
      () => undefined,
      () => undefined,
    ),
    new Promise<void>(r => setTimeout(r, 2500)),
  ])
  return ready
}
