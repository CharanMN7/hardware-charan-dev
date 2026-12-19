import { newosIcon } from '@os/themes/newos/icon-kit'

/** hardware.charan.dev's own icons in new os: the Parts Cabinet, a cabinet of drawers on a paper tile; Projects (redrawn for hardware builds), a chip. */
export default {
  icons: {
    parts: newosIcon({
      glyph: 'M4.5 3h15A1.5 1.5 0 0 1 21 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5v-15A1.5 1.5 0 0 1 4.5 3zM3 9h18M3 15h18M10 6h4M10 12h4M10 18h4',
      light: '#475569',
      dark: '#94a3b8',
    }),
    projects: newosIcon({
      glyph: 'M7 6h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM10 10h4v4h-4zM9.5 3v3M14.5 3v3M9.5 18v3M14.5 18v3M3 9.5h3M3 14.5h3M18 9.5h3M18 14.5h3',
      light: '#15803d',
      dark: '#4ade80',
    }),
  },
}
