import { createElement as h } from 'react'
import { glassIcon, M, Mk, P, S, Sk, W } from '@os/themes/glass/icon-kit'

/**
 * hardware.charan.dev's own icons in Glass: the Parts Cabinet, three drawers with coloured tags; and
 * Projects (the shared name, redrawn here for hardware builds), a circuit board with a chip.
 */
const DRAWERS = [16, 28.5, 41]
const TAGS = ['#ff5a52', '#2bc85a', '#1d8cff']

export default {
  icons: {
    parts: glassIcon({
      b1: '#8d97a8', b2: '#4a5262', hue: '#a8b3c6',
      small: { d: 'M3 1.8h10a1.2 1.2 0 0 1 1.2 1.2v10a1.2 1.2 0 0 1-1.2 1.2H3A1.2 1.2 0 0 1 1.8 13V3A1.2 1.2 0 0 1 3 1.8zM1.8 6.1h12.4M1.8 10.1h12.4M6.6 4h2.8M6.6 8.1h2.8M6.6 12.1h2.8' },
      art: () =>
        h(
          'g',
          null,
          h('rect', { x: 14, y: 12.5, width: 36, height: 39, rx: 4, style: S('rgb(255 255 255 / .22)') }),
          ...DRAWERS.map((y, i) =>
            h(
              'g',
              { key: y },
              h('rect', { x: 17, y, width: 30, height: 9, rx: 2.2, style: P(W) }),
              h('rect', { x: 28, y: y + 3.4, width: 8, height: 2.2, rx: 1.1, style: M('#4a5262') }),
              h('circle', { cx: 21, cy: y + 4.5, r: 1.6, style: M(TAGS[i]) }),
            ),
          ),
        ),
    }),
    projects: glassIcon({
      b1: '#45d483', b2: '#118449', hue: '#4fd08a',
      small: { d: 'M5 4.5h6a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-.5.5H5a.5.5 0 0 1-.5-.5V5a.5.5 0 0 1 .5-.5zM2.5 6.5h2M2.5 9.5h2M11.5 6.5h2M11.5 9.5h2M6.5 2.5v2M9.5 2.5v2M6.5 11.5v2M9.5 11.5v2' },
      art: () =>
        h(
          'g',
          null,
          h('rect', { x: 13.5, y: 16.5, width: 37, height: 31, rx: 4.5, style: P(W) }),
          ...[
            [18, 21],
            [46, 21],
            [18, 43],
            [46, 43],
          ].map(([cx, cy]) => h('circle', { key: `${cx}-${cy}`, cx, cy, r: 1.7, style: S('rgb(17 132 73 / .3)') })),
          h('path', { d: 'M19.5 27.5h5M17 32h7.5M19.5 36.5h5M39.5 27.5h5M39.5 32h7.5M39.5 36.5h5', style: Sk('rgb(17 132 73 / .5)', 1.6) }),
          ...[
            [19, 27.5],
            [16.5, 32],
            [19, 36.5],
            [45, 27.5],
            [47.5, 32],
            [45, 36.5],
          ].map(([cx, cy]) => h('circle', { key: `p${cx}-${cy}`, cx, cy, r: 1.5, style: M('#e9b43c') })),
          h('rect', { x: 25, y: 24, width: 14, height: 16, rx: 2, style: M('#173b2a') }),
          h('path', { d: 'M27.5 27h.01', style: Mk('rgb(255 255 255 / .45)', 1.8) }),
        ),
    }),
  },
}
