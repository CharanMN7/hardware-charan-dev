import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { closeMenu, useOpenMenu, type OpenMenu } from '@os/core/popups'
import { Icon } from '@os/core/themes'
import type { MenuItem } from '@os/core/types'

/**
 * Data-driven menus shared by every theme: context menus, menu-bar menus,
 * start-menu submenus. Keyboard: arrows, Home/End, Enter/Space, Esc, →/← for
 * submenus, type-ahead by first letter. Positioned inside the viewport.
 */

type Item = Extract<MenuItem, { label: string; type?: 'item' }>
const isItem = (m: MenuItem): m is Item => m.type === undefined || m.type === 'item'

function place(el: HTMLElement, m: Pick<OpenMenu, 'x' | 'y' | 'anchor'>, sub: boolean) {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const r = el.getBoundingClientRect()
  let x = m.x
  let y = m.y
  if (m.anchor) {
    if (sub) {
      x = m.anchor.right
      y = m.anchor.top - 3
      if (x + r.width > vw) x = m.anchor.left - r.width
    } else {
      x = m.anchor.left
      y = m.anchor.bottom
      if (y + r.height > vh) y = Math.max(0, m.anchor.top - r.height)
    }
  }
  if (x + r.width > vw) x = Math.max(0, vw - r.width - 2)
  if (y + r.height > vh) y = Math.max(0, vh - r.height - 2)
  el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`
  el.style.visibility = 'visible'
}

export function MenuList({
  items,
  at,
  sub = false,
  onDone,
  autoFocus = true,
}: {
  items: MenuItem[]
  at: Pick<OpenMenu, 'x' | 'y' | 'anchor'>
  sub?: boolean
  onDone: () => void
  autoFocus?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState<{ index: number; rect: DOMRect } | null>(null)

  useLayoutEffect(() => {
    if (ref.current) place(ref.current, at, sub)
  }, [at, sub])

  useEffect(() => {
    if (!autoFocus) return
    const first = ref.current?.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')
    if (sub) first?.focus()
    else ref.current?.focus()
  }, [autoFocus, sub])

  const focusables = () => Array.from(ref.current?.querySelectorAll<HTMLElement>(':scope > [role="menuitem"]:not([aria-disabled="true"])') ?? [])

  const onKeyDown = (e: KeyboardEvent) => {
    // Submenus are React children of their parent menu: keep their keys to themselves.
    e.stopPropagation()
    const list = focusables()
    const i = list.indexOf(document.activeElement as HTMLElement)
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        list[(i + 1) % list.length]?.focus()
        break
      case 'ArrowUp':
        e.preventDefault()
        list[(i - 1 + list.length) % list.length]?.focus()
        break
      case 'Home':
        e.preventDefault()
        list[0]?.focus()
        break
      case 'End':
        e.preventDefault()
        list[list.length - 1]?.focus()
        break
      case 'Escape':
        e.preventDefault()
        e.stopPropagation()
        if (sub) onDone()
        else closeMenu()
        break
      case 'ArrowLeft':
        if (sub) {
          e.preventDefault()
          e.stopPropagation()
          onDone()
        }
        break
      default:
        if (e.key.length === 1 && /\S/.test(e.key)) {
          const k = e.key.toLowerCase()
          const start = Math.max(0, i + 1)
          const hit = [...list.slice(start), ...list.slice(0, start)].find(el => el.textContent?.trim().toLowerCase().startsWith(k))
          hit?.focus()
        }
    }
  }

  return (
    <div
      ref={ref}
      className="os-menu"
      role="menu"
      tabIndex={-1}
      style={{ position: 'fixed', left: 0, top: 0, visibility: 'hidden' }}
      onKeyDown={onKeyDown}
      onContextMenu={e => e.preventDefault()}
    >
      {items.map((m, index) => {
        if (m.type === 'separator') return <div key={index} className="os-menu-sep" role="separator" />
        if (m.type === 'label')
          return (
            <div key={index} className="os-menu-group-label" role="presentation">
              {m.label}
            </div>
          )
        if (!isItem(m)) return null
        const hasSub = !!m.submenu?.length
        const activate = (el: HTMLElement) => {
          if (m.disabled) return
          if (hasSub) {
            setOpen({ index, rect: el.getBoundingClientRect() })
            return
          }
          closeMenu()
          m.onSelect?.()
        }
        return (
          <button
            key={index}
            type="button"
            className="os-menu-item"
            role="menuitem"
            aria-disabled={m.disabled || undefined}
            aria-haspopup={hasSub ? 'menu' : undefined}
            aria-expanded={hasSub ? open?.index === index : undefined}
            aria-checked={m.checked}
            data-default={m.default || undefined}
            tabIndex={-1}
            onPointerEnter={e => {
              ;(e.currentTarget as HTMLElement).focus({ preventScroll: true })
              if (hasSub && e.pointerType === 'mouse') setOpen({ index, rect: e.currentTarget.getBoundingClientRect() })
              else if (open && open.index !== index) setOpen(null)
            }}
            onClick={e => activate(e.currentTarget)}
            onKeyDown={e => {
              if (hasSub && e.key === 'ArrowRight') {
                e.preventDefault()
                e.stopPropagation()
                activate(e.currentTarget)
              }
            }}
          >
            <span className="os-menu-check" aria-hidden>
              {m.checked ? '✓' : m.icon ? <Icon name={m.icon} size={16} /> : null}
            </span>
            <span className="os-menu-label">{m.label}</span>
            {m.shortcut && <span className="os-menu-shortcut">{m.shortcut}</span>}
            {hasSub && <span className="os-menu-arrow" aria-hidden />}
          </button>
        )
      })}
      {open && (() => {
        const m = items[open.index]
        if (!m || !isItem(m) || !m.submenu) return null
        const r = open.rect
        // Portal to <body>: the parent menu is transformed and scrolls, which
        // would otherwise clip and mis-position a fixed-position child.
        return createPortal(
          <MenuList
            items={m.submenu}
            sub
            at={{ x: r.right, y: r.top, anchor: { left: r.left, right: r.right, top: r.top, bottom: r.bottom } }}
            onDone={() => {
              setOpen(null)
              ref.current?.querySelector<HTMLElement>(`[aria-expanded="true"]`)?.focus()
            }}
          />,
          document.body,
        )
      })()}
    </div>
  )
}

/** Bottom sheet rendering of a menu, used on phones. */
function MenuSheet({ menu }: { menu: OpenMenu }) {
  // A long-press opens the sheet while the finger is still down; the release's
  // late click would land on the new backdrop and close it at once. Ignore it.
  const openedAt = useRef(performance.now())
  const items = menu.items
  const [stack, setStack] = useState<{ title?: string; items: MenuItem[] }[]>([{ title: menu.title, items }])
  const top = stack[stack.length - 1]
  return (
    // Dismiss on click (not pointerdown) so the tap cannot fall through to what was under the backdrop.
    <div className="os-sheet-backdrop" onClick={e => e.target === e.currentTarget && performance.now() - openedAt.current > 450 && closeMenu()}>
      <div className="os-sheet" role="dialog" aria-label={top.title ?? 'Menu'}>
        <div className="os-sheet-grabber" aria-hidden />
        {(top.title || stack.length > 1) && (
          <div className="os-sheet-title">
            {stack.length > 1 && (
              <button className="os-btn" data-variant="ghost" onClick={() => setStack(s => s.slice(0, -1))}>
                ‹ Back
              </button>
            )}
            <span>{top.title}</span>
          </div>
        )}
        <div className="os-menu" role="menu" data-sheet>
          {top.items.map((m, i) => {
            if (m.type === 'separator') return <div key={i} className="os-menu-sep" role="separator" />
            if (m.type === 'label') return <div key={i} className="os-menu-group-label">{m.label}</div>
            if (!isItem(m)) return null
            return (
              <button
                key={i}
                className="os-menu-item"
                role="menuitem"
                aria-disabled={m.disabled || undefined}
                aria-checked={m.checked}
                onClick={() => {
                  if (m.disabled) return
                  if (m.submenu) return setStack(s => [...s, { title: m.label, items: m.submenu! }])
                  closeMenu()
                  m.onSelect?.()
                }}
              >
                <span className="os-menu-check" aria-hidden>{m.checked ? '✓' : null}</span>
                <span className="os-menu-label">{m.label}</span>
                {m.submenu && <span className="os-menu-arrow" aria-hidden />}
              </button>
            )
          })}
        </div>
        <button className="os-btn os-sheet-cancel" onClick={closeMenu}>
          Cancel
        </button>
      </div>
    </div>
  )
}

/** The single popup host. Closes on outside pointerdown, Esc, blur and resize. */
export function PopupLayer() {
  const menu = useOpenMenu()
  const isOpen = !!menu
  // Give keyboard focus back to where it was (e.g. the Notes editor) when the menu closes.
  useEffect(() => {
    if (!isOpen) return
    const prev = document.activeElement as HTMLElement | null
    return () => {
      const a = document.activeElement
      if (prev?.isConnected && (!a || a === document.body || a.closest('.os-menu, .os-sheet'))) prev.focus({ preventScroll: true })
    }
  }, [isOpen])
  useEffect(() => {
    if (!menu) return
    const width = window.innerWidth
    const onDown = (e: PointerEvent) => {
      if (menu.sheet) return // the sheet's own backdrop handles outside taps
      const t = e.target as HTMLElement
      if (t.closest('.os-menu, .os-sheet')) return
      if (menu.source && t.closest(`[data-menu-source="${menu.source}"]`)) return
      closeMenu()
    }
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && closeMenu()
    const onBlur = () => closeMenu()
    // Only a width change (rotation, window resize) closes: the on-screen keyboard changes height only.
    const onResize = () => window.innerWidth !== width && closeMenu()
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey)
    window.addEventListener('blur', onBlur)
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('resize', onResize)
    }
  }, [menu])
  if (!menu) return null
  if (menu.sheet) return <MenuSheet key={menu.source ?? 'sheet'} menu={menu} />
  return <MenuList key={`${menu.source}-${menu.x}-${menu.y}`} items={menu.items} at={menu} onDone={closeMenu} />
}
