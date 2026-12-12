import { useRef, useSyncExternalStore } from 'react'

/**
 * A tiny external store (no dependency). Components subscribe to *slices*
 * through `useStore(store, selector)`, so a change only re-renders the
 * components whose selected value actually changed. This is what keeps window
 * drags, focus changes and clock ticks from re-rendering the whole desktop.
 */
export type Listener = () => void

export interface Store<T> {
  get(): T
  set(next: T | ((prev: T) => T)): void
  subscribe(listener: Listener): () => void
}

export function createStore<T>(initial: T): Store<T> {
  let state = initial
  const listeners = new Set<Listener>()
  return {
    get: () => state,
    set(next) {
      const value = typeof next === 'function' ? (next as (p: T) => T)(state) : next
      if (Object.is(value, state)) return
      state = value
      for (const l of listeners) l()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

/**
 * Dev-only: keep one instance of a module-level value across Vite hot
 * reloads. Without this, an edited core module re-executes with fresh, empty
 * stores while already-loaded chunks still hold the old ones. In production
 * it is a plain factory call.
 */
export function keep<T>(key: string, factory: () => T): T {
  if (!import.meta.env.DEV) return factory()
  const g = globalThis as typeof globalThis & { __osKeep?: Record<string, unknown> }
  const bag = (g.__osKeep ??= {})
  return (bag[key] ??= factory()) as T
}

type Cache<T, S> = { state: T; selector: (s: T) => S; value: S }

export function useStore<T, S>(
  store: Store<T>,
  selector: (s: T) => S,
  isEqual: (a: S, b: S) => boolean = Object.is,
): S {
  const cache = useRef<Cache<T, S> | null>(null)
  const getSnapshot = (): S => {
    const state = store.get()
    const prev = cache.current
    if (prev && prev.state === state && prev.selector === selector) return prev.value
    const value = selector(state)
    if (prev && isEqual(prev.value, value)) {
      cache.current = { state, selector, value: prev.value }
      return prev.value
    }
    cache.current = { state, selector, value }
    return value
  }
  return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot)
}

export function shallowArray<A>(a: readonly A[], b: readonly A[]): boolean {
  if (a === b) return true
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return false
  return true
}

export function shallowObject<O extends object>(a: O, b: O): boolean {
  if (a === b) return true
  const ka = Object.keys(a) as (keyof O)[]
  if (ka.length !== Object.keys(b).length) return false
  for (const k of ka) if (!Object.is(a[k], b[k])) return false
  return true
}

/** Debounce for persistence writes (never on the hot path). */
export function debounce<A extends unknown[]>(fn: (...a: A) => void, ms: number) {
  let t: ReturnType<typeof setTimeout> | undefined
  return (...a: A) => {
    if (t) clearTimeout(t)
    t = setTimeout(() => fn(...a), ms)
  }
}

export const log = (scope: string, ...args: unknown[]) => {
  if (import.meta.env.DEV) console.debug(`[os:${scope}]`, ...args)
}
