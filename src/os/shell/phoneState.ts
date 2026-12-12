import { createStore, keep } from '@os/core/store'

/** Phone shell UI state shared with the app host (switcher shows background apps live). */
export const phone = keep('phone', () => createStore<{ switcher: boolean }>({ switcher: false }))
export const setSwitcher = (switcher: boolean) => phone.set({ switcher })
