/**
 * What the lazy parts (start.tsx: Start menu and superbar flyouts; phone.tsx: phone
 * chrome) need from the theme's main chunk. They receive it as an argument and import it
 * as a type only, so they stay small chunks of their own and the main chunk stays whole.
 */
export { AppStyle, GlassStyle } from './glass'
export { BackArrow, Battery, Glyph, Os7Defs } from './icons'
export { frequentApps, isTrashFull, places, powerItems, searchFiles, TOP, topApps } from './places'
export { useBattery, useOnline } from './status'
