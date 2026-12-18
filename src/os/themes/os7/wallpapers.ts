import type { Wallpaper } from '@os/core/types'

/**
 * Wallpapers: our own procedural "Aurora" (docs/research/os7.md §5.2; samples/os7/wallpaper.svg):
 * an azure field, an off-centre cyan bloom, a darker lower left, soft light ribbons sweeping
 * from the lower left to the upper right, a few bokeh dots. No logo, no photo. A ~2 KB SVG the
 * browser rasterises once. "Twilight" and "Sea" are the same picture in two more of the
 * glass colour presets, and each recolours the glass to match (TINTS).
 */
interface Palette { base: [string, string, string, string]; bloom: string; deep: string; cyan: string }

const PAL: Record<string, Palette> = {
  aurora: { base: ['#0b4f9c', '#1477c9', '#1a9be0', '#0d5fae'], bloom: '#8ce1ff', deep: '#00286e', cyan: '#8ce1ff' },
  twilight: { base: ['#24124f', '#45298f', '#6b4fc4', '#2a1768'], bloom: '#d6c2ff', deep: '#0f0532', cyan: '#e3c9ff' },
  sea: { base: ['#05505a', '#0b7f8c', '#17b3b5', '#0a5d68'], bloom: '#9ff6ee', deep: '#002f38', cyan: '#a6fff4' },
}

/** Glass colour (the "colorization" preset) and the average wallpaper colour per wallpaper. */
export const TINTS: Record<string, { sky: string; fill: string }> = {
  aurora: { sky: '116 184 252', fill: '#1670c0' },
  twilight: { sky: '138 120 230', fill: '#3d2a82' },
  sea: { sky: '60 200 205', fill: '#0d7a86' },
}

const DOTS = [
  [941, 212, 18, 6], [1220, 185, 14, 7], [1044, 158, 11, 10], [895, 405, 4, 13], [829, 247, 18, 11], [795, 421, 4, 15],
  [786, 552, 8, 10], [1063, 414, 14, 13], [861, 419, 18, 8], [815, 482, 14, 7], [875, 467, 11, 13], [1021, 583, 8, 9],
]

/** The wallpaper as SVG markup; `soft` > 1 widens every blur (the glass copy). */
export function auroraSvg(id: string, soft = 1): string {
  const p = PAL[id] ?? PAL.aurora
  const [a, b, c, d] = p.base
  const blur = (x: number) => `<feGaussianBlur stdDeviation='${x * soft}'/>`
  return (
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1600 1000' preserveAspectRatio='xMidYMid slice'><defs>` +
    `<linearGradient id='b' gradientUnits='userSpaceOnUse' x1='546' y1='-198' x2='1054' y2='1198'><stop stop-color='${a}'/><stop offset='.38' stop-color='${b}'/><stop offset='.58' stop-color='${c}'/><stop offset='1' stop-color='${d}'/></linearGradient>` +
    `<radialGradient id='l' gradientUnits='userSpaceOnUse' cx='992' cy='380' r='1100' gradientTransform='translate(992 380) scale(1 .66) translate(-992 -380)'><stop stop-color='${p.bloom}' stop-opacity='.55'/><stop offset='.55' stop-color='${p.bloom}' stop-opacity='0'/></radialGradient>` +
    `<radialGradient id='p' gradientUnits='userSpaceOnUse' cx='288' cy='880' r='700' gradientTransform='translate(288 880) scale(1 .7) translate(-288 -880)'><stop stop-color='${p.deep}' stop-opacity='.55'/><stop offset='.7' stop-color='${p.deep}' stop-opacity='0'/></radialGradient>` +
    `<linearGradient id='r' gradientUnits='userSpaceOnUse' x1='-100' x2='1700'><stop stop-color='#fff' stop-opacity='0'/><stop offset='.35' stop-color='#fff' stop-opacity='.55'/><stop offset='.7' stop-color='#fff' stop-opacity='.3'/><stop offset='1' stop-color='#fff' stop-opacity='0'/></linearGradient>` +
    `<linearGradient id='c' gradientUnits='userSpaceOnUse' x1='-100' x2='1700'><stop stop-color='${p.cyan}' stop-opacity='0'/><stop offset='.45' stop-color='${p.cyan}' stop-opacity='.7'/><stop offset='1' stop-color='${p.cyan}' stop-opacity='0'/></linearGradient>` +
    `<filter id='f' x='-10%' y='-20%' width='120%' height='140%'>${blur(8)}</filter><filter id='t' x='-10%' y='-20%' width='120%' height='140%'>${blur(2)}</filter><filter id='o' x='-50%' y='-50%' width='200%' height='200%'>${blur(3)}</filter></defs>` +
    `<rect x='-50' y='-50' width='1700' height='1100' fill='url(%23b)'/><rect x='-50' y='-50' width='1700' height='1100' fill='url(%23l)'/><rect x='-50' y='-50' width='1700' height='1100' fill='url(%23p)'/>` +
    `<g fill='none' filter='url(%23f)'><path d='M-100 980C400 760 800 420 1700 160' stroke='url(%23r)' stroke-width='220' opacity='.3'/><path d='M0 700C500 640 1000 300 1700-40' stroke='url(%23c)' stroke-width='160' opacity='.28'/><path d='M-100 860C500 700 900 360 1700 300' stroke='url(%23r)' stroke-width='120' opacity='.34'/><path d='M200 1050C600 760 1000 520 1700 420' stroke='url(%23r)' stroke-width='60' opacity='.4'/></g>` +
    `<g fill='none' filter='url(%23t)'><path d='M-100 880C420 660 820 330 1700 70' stroke='url(%23r)' stroke-width='6' opacity='.7'/><path d='M-100 1000C520 820 900 520 1700 360' stroke='url(%23r)' stroke-width='4' opacity='.6'/><path d='M-100 770C520 690 960 400 1700 190' stroke='url(%23c)' stroke-width='3' opacity='.6'/></g>` +
    `<g filter='url(%23o)' fill='#fff'>${DOTS.map(([x, y, r, o]) => `<circle cx='${x}' cy='${y}' r='${r}' fill-opacity='.${String(o).padStart(2, '0')}'/>`).join('')}</g></svg>`
  )
}

/** Data URL of the SVG markup ('%23' for '#' is already in the template; escape the rest). */
export const svgUrl = (svg: string) => `data:image/svg+xml,${svg.replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}`

const wp = (id: string, name: string, lite: string): Wallpaper => ({
  id,
  name,
  css: `url("${svgUrl(auroraSvg(id))}") center / cover no-repeat, ${TINTS[id].fill}`,
  lite,
})

export const wallpapers: Wallpaper[] = [wp('aurora', 'Aurora', '#1670c0'), wp('twilight', 'Twilight', '#3d2a82'), wp('sea', 'Sea', '#0d7a86')]
