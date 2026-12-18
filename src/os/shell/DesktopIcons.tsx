import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as RPointerEvent } from 'react'
import { apps, appName } from '@os/core/apps'
import { DESKTOP, fsStore, iconForNode, trash, useFolder } from '@os/core/fs'
import { openNode } from '@os/core/open'
import { useEnv } from '@os/core/env'
import { contextMenuHandlers } from '@os/core/gestures'
import { updateSettings, useSetting } from '@os/core/settings'
import { useStore } from '@os/core/store'
import { Icon, useTheme } from '@os/core/themes'
import type { IconName } from '@os/core/types'
import { insets, openApp } from '@os/core/wm'
import { setLaunchOrigin } from './Window'

/**
 * Desktop icons on a grid. Positions are stored per theme in grid cells
 * (so they survive resolution changes). Click selects, double-click (or a
 * single tap on touch) opens, drag moves, rubber-band selects several,
 * arrow keys move the selection, Enter opens.
 */

interface Cell { c: number; r: number }
interface Item { key: string; label: string; icon: IconName; nodeId?: string; open(): void }

function readCell(): { w: number; h: number } {
  const cs = getComputedStyle(document.documentElement)
  const w = parseFloat(cs.getPropertyValue('--os-icon-cell-w')) || 84
  const h = parseFloat(cs.getPropertyValue('--os-icon-cell-h')) || 88
  return { w, h }
}

export const DesktopIcons = memo(function DesktopIcons() {
  const theme = useTheme()
  const vw = useEnv('vw')
  const vh = useEnv('vh')
  const input = useEnv('input')
  const ins = useStore(insets, s => s)
  const saved = useSetting('iconCells')[theme.id]
  const desktopFiles = useFolder(DESKTOP)
  const trashFull = useStore(fsStore, s => Object.values(s.nodes).some(n => n.trashed))
  // Desktop items: app shortcuts first, then real files saved to the Desktop folder.
  const items = useMemo<Item[]>(
    () => [
      ...apps.filter(a => a.desktop).map(a => ({
        key: a.id,
        label: appName(a, theme.id),
        // The trash shows whether it has something in it, like every desktop OS.
        icon: a.id === 'trash' ? (trashFull ? 'trash-full' : 'trash-empty') : a.icon,
        open: () => openApp(a.id),
      })),
      ...desktopFiles.map(n => ({ key: `fs:${n.id}`, label: n.name, icon: iconForNode(n), nodeId: n.id, open: () => openNode(n) })),
    ],
    [desktopFiles, theme.id, trashFull],
  )
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [cell, setCell] = useState(readCell)
  const layer = useRef<HTMLDivElement>(null)

  useEffect(() => setCell(readCell()), [theme.id, input])

  const pad = 8
  const rows = Math.max(1, Math.floor((vh - ins.top - ins.bottom - pad * 2) / cell.h))
  const cols = Math.max(1, Math.floor((vw - ins.left - ins.right - pad * 2) / cell.w))
  const right = theme.features.iconsSide === 'right'

  // Saved cells first, then fill the rest column by column from the theme's side.
  const cells = useMemo(() => {
    const out = new Map<string, Cell>()
    const taken = new Set<string>()
    // Classic Mac: the disk at the top and the Trash in the bottom corner on the icons' side, unless moved.
    if (theme.features.diskAndTrash)
      for (const [key, r] of [['files', 0], ['trash', rows - 1]] as const)
        if (items.some(a => a.key === key) && !saved?.[key] && !taken.has(`0,${r}`)) {
          out.set(key, { c: 0, r })
          taken.add(`0,${r}`)
        }
    for (const a of items) {
      const s = saved?.[a.key]
      if (s && s.c < cols && s.r < rows && !taken.has(`${s.c},${s.r}`)) {
        out.set(a.key, s)
        taken.add(`${s.c},${s.r}`)
      }
    }
    let c = 0
    let r = 0
    for (const a of items) {
      if (out.has(a.key)) continue
      while (taken.has(`${c},${r}`)) {
        r++
        if (r >= rows) {
          r = 0
          c++
        }
      }
      out.set(a.key, { c, r })
      taken.add(`${c},${r}`)
    }
    return out
  }, [items, saved, cols, rows, theme.features.diskAndTrash])

  const toPx = useCallback(
    ({ c, r }: Cell) => ({
      x: right ? vw - ins.right - pad - (c + 1) * cell.w : ins.left + pad + c * cell.w,
      y: ins.top + pad + r * cell.h,
    }),
    [right, vw, ins.right, ins.left, ins.top, cell.w, cell.h],
  )

  const open = (a: Item, el: HTMLElement) => {
    setLaunchOrigin(el.querySelector('.os-icon-img')?.getBoundingClientRect() ?? null)
    a.open()
  }

  /* ------------------------------------------------ dragging icons */
  const drag = useRef<{ id: string; sx: number; sy: number; el: HTMLElement; moved: boolean } | null>(null)

  const onIconPointerDown = (e: RPointerEvent<HTMLButtonElement>, a: Item) => {
    if (e.button !== 0) return
    e.stopPropagation()
    if (e.metaKey || e.ctrlKey || e.shiftKey) {
      setSelected(s => {
        const n = new Set(s)
        if (n.has(a.key)) n.delete(a.key)
        else n.add(a.key)
        return n
      })
    } else if (!selected.has(a.key)) setSelected(new Set([a.key]))
    drag.current = { id: a.key, sx: e.clientX, sy: e.clientY, el: e.currentTarget, moved: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  /** Undo the visual drag state; runs on every release/cancel path. */
  const resetDrag = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    d.el.style.transform = ''
    delete d.el.dataset.dragging
  }
  const onIconPointerMove = (e: RPointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.sx
    const dy = e.clientY - d.sy
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 5) return
    // A drag that has started must never turn into a long-press menu.
    if (!d.moved) ctx.onPointerCancel()
    d.moved = true
    d.el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`
    d.el.dataset.dragging = 'true'
  }
  const onIconPointerUp = (e: RPointerEvent<HTMLButtonElement>, a: Item) => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (!d.moved) {
      if (input === 'touch') open(a, e.currentTarget)
      return
    }
    d.el.style.transform = ''
    delete d.el.dataset.dragging
    const from = cells.get(a.key)!
    const p = toPx(from)
    const nx = p.x + (e.clientX - d.sx)
    const ny = p.y + (e.clientY - d.sy)
    let c = Math.round(right ? (vw - ins.right - pad - nx) / cell.w - 1 : (nx - ins.left - pad) / cell.w)
    let r = Math.round((ny - ins.top - pad) / cell.h)
    c = Math.min(Math.max(c, 0), cols - 1)
    r = Math.min(Math.max(r, 0), rows - 1)
    const occupied = [...cells.entries()].find(([id, v]) => id !== a.key && v.c === c && v.r === r)
    const next: Record<string, Cell> = {}
    for (const [id, v] of cells) next[id] = v
    if (occupied) next[occupied[0]] = from // swap
    next[a.key] = { c, r }
    updateSettings(s => ({ iconCells: { ...s.iconCells, [theme.id]: next } }))
  }

  /* ------------------------------------------- rubber-band selection */
  const band = useRef<{ x: number; y: number; el: HTMLDivElement } | null>(null)
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement
      if (e.button !== 0 || !t.classList.contains('os-desktop-hit')) return
      setSelected(new Set())
      if (e.pointerType !== 'mouse') return
      const el = document.createElement('div')
      el.className = 'os-selection-rect'
      el.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:5'
      document.body.appendChild(el)
      band.current = { x: e.clientX, y: e.clientY, el }
      const move = (ev: PointerEvent) => {
        const b = band.current
        if (!b) return
        const x = Math.min(b.x, ev.clientX)
        const y = Math.min(b.y, ev.clientY)
        const w = Math.abs(ev.clientX - b.x)
        const h = Math.abs(ev.clientY - b.y)
        b.el.style.transform = `translate3d(${x}px,${y}px,0)`
        b.el.style.width = `${w}px`
        b.el.style.height = `${h}px`
        const hit = new Set<string>()
        layer.current?.querySelectorAll<HTMLElement>('.os-icon').forEach(icon => {
          const r = icon.getBoundingClientRect()
          if (r.right > x && r.left < x + w && r.bottom > y && r.top < y + h) hit.add(icon.dataset.appId!)
        })
        setSelected(prev => (prev.size === hit.size && [...hit].every(i => prev.has(i)) ? prev : hit))
      }
      const up = () => {
        band.current?.el.remove()
        band.current = null
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
      }
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', up)
    }
    window.addEventListener('pointerdown', onDown)
    return () => window.removeEventListener('pointerdown', onDown)
  }, [])

  const ctx = useMemo(
    () =>
      contextMenuHandlers(({ target }) => {
        const id = (target.closest('.os-icon') as HTMLElement | null)?.dataset.appId
        const a = id ? items.find(i => i.key === id) : undefined
        if (!a) return null
        return [
          { label: 'Open', onSelect: a.open },
          ...(a.nodeId ? [{ label: 'Move to Trash', onSelect: () => void trash(a.nodeId!) }] : []),
          { type: 'separator' as const },
          { label: 'Reset icon positions', onSelect: () => updateSettings(s => ({ iconCells: { ...s.iconCells, [theme.id]: {} } })) },
        ]
      }, { source: 'icon' }),
    [items, theme.id],
  )

  const onKeyDown = (e: ReactKeyboardEvent) => {
    const ids = items.map(a => a.key)
    const cur = [...selected][0]
    if (e.key === 'Enter' && cur) {
      for (const it of items) if (selected.has(it.key)) it.open()
      return
    }
    // Delete, or Cmd/Ctrl+Backspace (plain Backspace never deletes, like Files).
    if ((e.key === 'Delete' || (e.key === 'Backspace' && (e.metaKey || e.ctrlKey))) && cur) {
      for (const it of items) if (selected.has(it.key) && it.nodeId) void trash(it.nodeId)
      return
    }
    const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [right ? 1 : -1, 0], ArrowRight: [right ? -1 : 1, 0] }[e.key]
    if (!dir) return
    e.preventDefault()
    const from = cur ? cells.get(cur)! : { c: 0, r: -1 }
    const target = { c: from.c + dir[0], r: from.r + dir[1] }
    const hit = ids.find(id => {
      const v = cells.get(id)!
      return v.c === target.c && v.r === target.r
    })
    if (hit) {
      setSelected(new Set([hit]))
      layer.current?.querySelector<HTMLElement>(`[data-app-id="${hit}"]`)?.focus()
    }
  }

  return (
    <div ref={layer} className="os-icons" role="listbox" aria-label="Desktop" aria-multiselectable onKeyDown={onKeyDown}>
      {items.map(a => {
        const p = toPx(cells.get(a.key)!)
        return (
          <button
            key={a.key}
            type="button"
            className="os-icon"
            role="option"
            data-app-id={a.key}
            aria-selected={selected.has(a.key)}
            style={{ transform: undefined, left: p.x, top: p.y, width: cell.w }}
            onPointerDown={e => {
              ctx.onPointerDown(e)
              onIconPointerDown(e, a)
            }}
            onPointerMove={e => {
              ctx.onPointerMove(e)
              onIconPointerMove(e)
            }}
            onPointerUp={e => {
              ctx.onPointerUp()
              if (ctx.consumedClick()) {
                resetDrag()
                return
              }
              onIconPointerUp(e, a)
            }}
            onPointerCancel={() => {
              ctx.onPointerCancel()
              resetDrag()
            }}
            onContextMenu={e => {
              setSelected(new Set([a.key]))
              ctx.onContextMenu(e)
            }}
            onDoubleClick={e => input === 'mouse' && open(a, e.currentTarget)}
            onFocus={() => !selected.size && setSelected(new Set([a.key]))}
          >
            <span className="os-icon-img">
              <Icon name={a.icon} size={theme.desktopIconSize} />
            </span>
            <span className="os-icon-label">{a.label}</span>
          </button>
        )
      })}
    </div>
  )
})
