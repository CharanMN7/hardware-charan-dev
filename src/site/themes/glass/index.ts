import { createElement as h } from 'react'
import { glassIcon, M, P, S, W } from '@os/themes/glass/icon-kit'

/** hardware.charan.dev's own icons in Glass: the Parts Cabinet, three drawers with coloured tags. */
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
  },
}
