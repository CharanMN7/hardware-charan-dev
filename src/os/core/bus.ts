/** Tiny typed event bus for shell-wide commands (no React state involved). */
type Events = {
  'launcher:toggle': void
  'launcher:close': void
  'settings:open': { tab?: string }
}
type Handler<T> = (payload: T) => void
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const handlers: Partial<Record<keyof Events, Set<Handler<any>>>> = {}

export function on<K extends keyof Events>(type: K, h: Handler<Events[K]>): () => void {
  const set = (handlers[type] ??= new Set())
  set.add(h)
  return () => set.delete(h)
}

export function emit<K extends keyof Events>(type: K, ...payload: Events[K] extends void ? [] : [Events[K]]) {
  const set = handlers[type] as Set<Handler<Events[K]>> | undefined
  set?.forEach(h => h(payload[0] as Events[K]))
}
