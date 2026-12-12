import { lazy, type ComponentType } from 'react'
import { getApp } from '@os/core/apps'
import type { AppProps } from '@os/core/types'

// One lazy component per app id, created once and shared by every window of that app.
const cache = new Map<string, ComponentType<AppProps>>()

export function appComponent(appId: string): ComponentType<AppProps> | null {
  let C = cache.get(appId)
  if (!C) {
    const app = getApp(appId)
    if (!app) return null
    C = lazy(app.load)
    cache.set(appId, C)
  }
  return C
}

/** Warm an app's chunk (e.g. on hover/press of its icon) so opening feels instant. */
export function preloadApp(appId: string) {
  void getApp(appId)?.load()
}
