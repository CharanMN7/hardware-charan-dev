import { useEffect, useState } from 'react'

/** navigator.onLine as state (tray network icon, phone status bar). */
export function useOnline() {
  const [on, setOn] = useState(() => navigator.onLine)
  useEffect(() => {
    const f = () => setOn(navigator.onLine)
    addEventListener('online', f)
    addEventListener('offline', f)
    return () => {
      removeEventListener('online', f)
      removeEventListener('offline', f)
    }
  }, [])
  return on
}

type Bat = { level: number; charging: boolean; addEventListener(t: string, f: () => void): void; removeEventListener(t: string, f: () => void): void }

/** Battery level (0..1) where the Battery Status API exists; null elsewhere (no icon is shown). */
export function useBattery(): { level: number; charging: boolean } | null {
  const [b, setB] = useState<{ level: number; charging: boolean } | null>(null)
  useEffect(() => {
    const nav = navigator as Navigator & { getBattery?: () => Promise<Bat> }
    let bat: Bat | null = null
    const upd = () => bat && setB({ level: bat.level, charging: bat.charging })
    nav.getBattery?.().then(x => {
      bat = x
      upd()
      x.addEventListener('levelchange', upd)
      x.addEventListener('chargingchange', upd)
    }, () => undefined)
    return () => {
      bat?.removeEventListener('levelchange', upd)
      bat?.removeEventListener('chargingchange', upd)
    }
  }, [])
  return b
}
