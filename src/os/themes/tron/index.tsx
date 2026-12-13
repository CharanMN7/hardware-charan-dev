import { lazy } from 'react'
import { addThemeFont } from '@os/core/themes'
import type { Form, ThemeModule, WindowMotion } from '@os/core/types'
import chakra400 from '@fontsource/chakra-petch/files/chakra-petch-latin-400-normal.woff2?url'
import chakra500 from '@fontsource/chakra-petch/files/chakra-petch-latin-500-normal.woff2?url'
import chakra600 from '@fontsource/chakra-petch/files/chakra-petch-latin-600-normal.woff2?url'
import mono from '@fontsource/share-tech-mono/files/share-tech-mono-latin-400-normal.woff2?url'
import { AppBar, glassCss, glassInsets, StatusBar, WindowFrame } from '../glass/index'
import { Shell } from '../glass/shell'
import { paintGrid } from './grid'
import { icons } from './icons'
import './state'
import own from './theme.css?inline'

/**
 * Tron: the same desktop as Glass (menu bar, Dock, panels, window frame,
 * phone chrome), drawn as a lit grid world: black glass, one grid colour,
 * chamfered frames, corner brackets, Chakra Petch and Share Tech Mono, and a
 * perspective grid floor with light trails for wallpaper. The look comes
 * from the "parts cabinet (grid)" artifact.
 *
 * Its stylesheet is Glass's, re-scoped to [data-theme=tron] at load (so
 * Glass's layout fixes reach Tron too), with Glass's own preference hooks
 * (data-glass-*) switched off, then Tron's tokens and rules on top.
 */
const base = glassCss.replaceAll('[data-theme=glass]', '[data-theme=tron]').replaceAll('[data-glass-', '[data-tron-off-')

/** Windows "rez" in from a bright line and "derez" back into one. */
const REZ: WindowMotion = {
  ms: 380,
  easing: 'cubic-bezier(.2, .7, .2, 1)',
  keyframes: [
    { clipPath: 'inset(49.6% 0 49.6% 0)', filter: 'brightness(2.4)', opacity: 0.5 },
    { offset: 0.42, clipPath: 'inset(0% 0 0% 0)', filter: 'brightness(1.7)', opacity: 1 },
    { offset: 0.62, filter: 'brightness(.75)' },
    { offset: 0.78, filter: 'brightness(1.25)' },
    { clipPath: 'inset(0% 0 0% 0)', filter: 'brightness(1)', opacity: 1 },
  ],
}
const DEREZ: WindowMotion = {
  ms: 240,
  easing: 'ease-in',
  keyframes: [
    { clipPath: 'inset(0% 0 0% 0)', filter: 'brightness(1)', opacity: 1 },
    { offset: 0.35, clipPath: 'inset(0% 0 0% 0)', filter: 'brightness(1.9)', opacity: 1 },
    { clipPath: 'inset(49.6% 0 49.6% 0)', filter: 'brightness(2.6)', opacity: 0.4 },
  ],
}

/** Glass's insets, with Tron's taller menu bar. */
const insets = (form: Form) => {
  const i = glassInsets(form)
  return form === 'phone' ? i : { ...i, top: form === 'tablet' ? 32 : 28 }
}

const theme: ThemeModule = {
  id: 'tron',
  name: 'Tron',
  css: base + own,
  features: {
    globalMenuBar: true,
    snap: true,
    outlineDrag: false,
    controlsSide: 'left',
    iconsSide: 'right',
    openAnimation: 'fade',
    dark: true,
    windowShade: false,
    motion: { open: REZ, close: DEREZ, restore: REZ },
  },
  insets,
  labels: { trash: 'Trash', computer: 'Disk', documents: 'Documents', settings: 'Settings', launcher: 'Search' },
  icons,
  desktopIconSize: 60,
  wallpapers: [
    { id: 'grid', name: 'Grid', css: '#000', lite: '#000', scheme: undefined, paint: paintGrid },
    { id: 'void', name: 'Void', css: 'radial-gradient(120% 80% at 50% 100%, #031a1f, #000 60%)', lite: '#000' },
  ],
  Shell,
  WindowFrame,
  phone: { StatusBar, AppBar, columns: 4 },
  fonts: () =>
    Promise.all([
      addThemeFont('tron', 'Chakra Petch', `url(${chakra400}) format("woff2")`, { weight: '400' }),
      addThemeFont('tron', 'Chakra Petch', `url(${chakra500}) format("woff2")`, { weight: '500' }),
      addThemeFont('tron', 'Chakra Petch', `url(${chakra600}) format("woff2")`, { weight: '600' }),
      addThemeFont('tron', 'Share Tech Mono', `url(${mono}) format("woff2")`, { weight: '400' }),
    ]),
  SettingsPanel: lazy(() => import('./settings')),
  settingsLabel: 'Grid',
}

export default theme
