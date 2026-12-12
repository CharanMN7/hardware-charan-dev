/**
 * Minimal promise wrapper around IndexedDB. Used for things too big for
 * localStorage: the virtual file system, custom wallpapers.
 *
 * Correctness notes (from review):
 * - Writes resolve on the transaction's `complete`, not the request's
 *   `success`: quota errors surface as a transaction abort *after* the request
 *   succeeded, and must not be reported as saved.
 * - iOS Safari drops IndexedDB connections after the tab is backgrounded; a
 *   closed or broken connection is forgotten and the operation retried once.
 */
const DB = 'os'
const VERSION = 1
export type StoreName = 'kv' | 'files' | 'blobs'

let dbp: Promise<IDBDatabase> | null = null

function db(): Promise<IDBDatabase> {
  if (dbp) return dbp
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, VERSION)
    req.onupgradeneeded = () => {
      const d = req.result
      for (const s of ['kv', 'files', 'blobs'] as const) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s)
    }
    req.onsuccess = () => {
      const d = req.result
      d.onclose = () => {
        dbp = null
      }
      d.onversionchange = () => {
        d.close()
        dbp = null
      }
      resolve(d)
    }
    req.onerror = () => {
      dbp = null
      reject(req.error)
    }
    req.onblocked = () => {
      dbp = null
      reject(new Error('IndexedDB open blocked by another tab'))
    }
  })
  return dbp
}

async function open(stores: StoreName | StoreName[], mode: IDBTransactionMode): Promise<IDBTransaction> {
  try {
    return (await db()).transaction(stores, mode)
  } catch {
    // Stale connection (InvalidStateError after iOS dropped it): reconnect once.
    dbp = null
    return (await db()).transaction(stores, mode)
  }
}

function run<T>(t: IDBTransaction, req: IDBRequest<T>, mode: IDBTransactionMode): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let result: T
    req.onsuccess = () => {
      result = req.result
      if (mode === 'readonly') resolve(result)
    }
    req.onerror = () => reject(req.error)
    t.oncomplete = () => resolve(result)
    t.onabort = () => reject(t.error ?? req.error ?? new Error('IndexedDB transaction aborted'))
    t.onerror = () => reject(t.error ?? req.error ?? new Error('IndexedDB transaction failed'))
  })
}

async function tx<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const t = await open(store, mode)
  return run(t, fn(t.objectStore(store)), mode)
}

export const kv = {
  get: <T>(key: string, store: StoreName = 'kv') => tx<T | undefined>(store, 'readonly', s => s.get(key) as IDBRequest<T | undefined>),
  set: (key: string, value: unknown, store: StoreName = 'kv') => tx(store, 'readwrite', s => s.put(value, key)).then(() => undefined),
  del: (key: string, store: StoreName = 'kv') => tx(store, 'readwrite', s => s.delete(key)).then(() => undefined),
  keys: (store: StoreName = 'kv') => tx<IDBValidKey[]>(store, 'readonly', s => s.getAllKeys()).then(k => k.map(String)),
  all: <T>(store: StoreName = 'kv') => tx<T[]>(store, 'readonly', s => s.getAll() as IDBRequest<T[]>),
}

/**
 * Several writes across stores in ONE transaction: all commit or none do.
 * `fn` must queue its requests synchronously (no awaits inside).
 */
export async function atomic(stores: StoreName[], fn: (get: (s: StoreName) => IDBObjectStore) => void): Promise<void> {
  const t = await open(stores, 'readwrite')
  await new Promise<void>((resolve, reject) => {
    t.oncomplete = () => resolve()
    t.onabort = () => reject(t.error ?? new Error('IndexedDB transaction aborted'))
    t.onerror = () => reject(t.error ?? new Error('IndexedDB transaction failed'))
    try {
      fn(s => t.objectStore(s))
    } catch (e) {
      t.abort()
      reject(e)
    }
  })
}

let persistAsked = false
/** Ask once for durable storage. Call only after an explicit user action. */
export async function requestPersistence(): Promise<boolean> {
  if (persistAsked || !navigator.storage?.persist) return false
  persistAsked = true
  try {
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}
