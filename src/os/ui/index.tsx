/**
 * App-facing UI primitives. They only produce contract markup
 * (docs/architecture/dom-contract.md); every theme skins the same classes, so
 * an app written with these looks native in every theme with zero theme code.
 */
import {
  Children,
  forwardRef,
  isValidElement,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ChangeEvent,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { env } from '@os/core/env'
import { closeMenu, openMenu, useOpenMenu } from '@os/core/popups'
import { Icon } from '@os/core/themes'
import type { IconName } from '@os/core/types'

/** Join class names, dropping empties. Primitives keep their contract class when an app adds its own. */
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default' | 'primary' | 'ghost' | 'danger'
  size?: 'sm' | 'md'
  icon?: IconName
  iconOnly?: boolean
}
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button(
  { variant = 'default', size = 'md', icon, iconOnly, children, type = 'button', className, ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} className={cx('os-btn', className)} data-variant={variant} data-size={size} data-icon={iconOnly || undefined} {...rest}>
      {icon && <Icon name={icon} size={16} />}
      {children}
    </button>
  )
})

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={cx('os-input', className)} data-kind={props.type === 'search' ? 'search' : undefined} {...props} />
})

export const TextArea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function TextArea({ className, ...props }, ref) {
  return <textarea ref={ref} className={cx('os-textarea', className)} {...props} />
})

export function Checkbox({ label, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label className="os-check">
      <input type="checkbox" {...rest} />
      <span className="os-check-box" aria-hidden />
      <span>{label}</span>
    </label>
  )
}

export function Radio({ label, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label className="os-radio">
      <input type="radio" {...rest} />
      <span className="os-radio-dot" aria-hidden />
      <span>{label}</span>
    </label>
  )
}

export function Switch({ label, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label className="os-switch">
      <input type="checkbox" role="switch" {...rest} />
      <span className="os-switch-track" aria-hidden />
      <span>{label}</span>
    </label>
  )
}

/**
 * Pop-up button. Same props as a <select> with <option> children, but the
 * list is the theme's own menu (a bottom sheet on phones), never the
 * browser's: the button keeps the .os-select contract class, the menu is
 * the shared popup layer. onChange receives { target: { value } }.
 */
export function Select({ children, value, defaultValue, onChange, disabled, className, style, id, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  const options: { value: string; label: ReactNode; text: string; disabled?: boolean }[] = []
  Children.forEach(children, c => {
    if (!isValidElement<{ value?: string | number; children?: ReactNode; disabled?: boolean }>(c) || c.type !== 'option') return
    const label = c.props.children
    const text = Children.toArray(label).filter(x => typeof x === 'string' || typeof x === 'number').join('')
    options.push({ value: String(c.props.value ?? text), label, text, disabled: c.props.disabled })
  })
  const [inner, setInner] = useState(String(defaultValue ?? options[0]?.value ?? ''))
  const cur = value !== undefined ? String(value) : inner
  const sel = options.find(o => o.value === cur) ?? options[0]
  const btn = useRef<HTMLButtonElement>(null)
  const source = useId()
  const open = useOpenMenu()
  const isOpen = open?.source === source
  const pick = (v: string) => {
    if (value === undefined) setInner(v)
    onChange?.({ target: { value: v }, currentTarget: { value: v } } as unknown as ChangeEvent<HTMLSelectElement>)
    btn.current?.focus()
  }
  const show = () => {
    const el = btn.current
    if (!el || disabled) return
    if (isOpen) return closeMenu()
    const r = el.getBoundingClientRect()
    openMenu({
      items: options.map(o => ({ label: o.text, checked: o.value === cur, disabled: o.disabled, onSelect: () => pick(o.value) })),
      x: r.left,
      y: r.bottom + 4,
      anchor: { left: r.left, right: r.right, top: r.top, bottom: r.bottom + 4 },
      source,
      sheet: env.get().form === 'phone',
      title: rest['aria-label'],
    })
  }
  return (
    <button
      ref={btn}
      type="button"
      id={id}
      className={cx('os-select', className)}
      style={style}
      disabled={disabled}
      aria-haspopup="listbox"
      aria-expanded={isOpen}
      aria-label={rest['aria-label']}
      data-menu-source={source}
      onClick={show}
      onKeyDown={e => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          show()
        }
      }}
    >
      <span className="os-select-label">{sel?.label}</span>
    </button>
  )
}

/** Slider. Exposes the fill fraction as --value (0..1) so themes can paint the filled track. */
export function Range({ style, onInput, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  const min = Number(props.min ?? 0)
  const max = Number(props.max ?? 100)
  const v = Number(props.value ?? props.defaultValue ?? (min + max) / 2)
  const frac = max > min ? (v - min) / (max - min) : 0
  return (
    <input
      type="range"
      className="os-range"
      style={{ ...style, ['--value' as string]: frac }}
      onInput={e => {
        const el = e.currentTarget
        el.style.setProperty('--value', String((Number(el.value) - min) / Math.max(1e-9, max - min)))
        onInput?.(e)
      }}
      {...props}
    />
  )
}

export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: ReactNode }[]; value: T; onChange(v: T): void; label?: string }) {
  const base = useId()
  return (
    <div className="os-tabs" role="tablist" aria-label={label}>
      {tabs.map(t => (
        <button
          key={t.id}
          type="button"
          role="tab"
          id={`${base}-${t.id}`}
          className="os-tab"
          aria-selected={t.id === value}
          tabIndex={t.id === value ? 0 : -1}
          onClick={() => onChange(t.id)}
          onKeyDown={e => {
            const i = tabs.findIndex(x => x.id === value)
            if (e.key === 'ArrowRight') onChange(tabs[(i + 1) % tabs.length].id)
            if (e.key === 'ArrowLeft') onChange(tabs[(i - 1 + tabs.length) % tabs.length].id)
          }}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

export function TabPanel({ children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className="os-tabpanel" role="tabpanel" {...rest}>
      {children}
    </div>
  )
}

export function Segmented<T extends string>({ options, value, onChange, label }: { options: { id: T; label: ReactNode }[]; value: T; onChange(v: T): void; label?: string }) {
  return (
    <div className="os-segmented" role="radiogroup" aria-label={label}>
      {options.map(o => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === value} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Group({ title, children, ...rest }: HTMLAttributes<HTMLFieldSetElement> & { title?: ReactNode }) {
  return (
    <fieldset className="os-group" {...rest}>
      {title && <legend>{title}</legend>}
      {children}
    </fieldset>
  )
}

export function List({ children, label, ...rest }: HTMLAttributes<HTMLUListElement> & { label?: string }) {
  return (
    <ul className="os-list" role="listbox" aria-label={label} tabIndex={0} {...rest}>
      {children}
    </ul>
  )
}

export function ListItem({ icon, label, detail, selected, ...rest }: HTMLAttributes<HTMLLIElement> & { icon?: IconName; label: ReactNode; detail?: ReactNode; selected?: boolean }) {
  return (
    <li className="os-list-item" role="option" aria-selected={!!selected} {...rest}>
      {icon && (
        <span className="os-list-icon">
          <Icon name={icon} size={16} />
        </span>
      )}
      <span className="os-list-label">{label}</span>
      {detail !== undefined && <span className="os-list-detail">{detail}</span>}
    </li>
  )
}

export function Toolbar({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className="os-toolbar" role="toolbar" aria-label={label}>
      {children}
    </div>
  )
}

export const ToolbarButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { icon?: IconName; sym?: SymbolName }>(function ToolbarButton(
  { icon, sym, children, className, ...rest },
  ref,
) {
  return (
    <button ref={ref} type="button" className={cx('os-toolbar-btn', className)} {...rest}>
      {icon && <Icon name={icon} size={16} />}
      {sym && <Sym name={sym} />}
      {children && <span>{children}</span>}
    </button>
  )
})

/** Toolbar buttons that belong together: the theme joins them into one control. */
export const ToolbarGroup = ({ children, label }: { children: ReactNode; label?: string }) => (
  <div className="os-toolbar-group" role="group" aria-label={label}>
    {children}
  </div>
)

/*
 * Line symbols for toolbars and inline controls: a small, theme-free set in
 * the spirit of system symbols, drawn in currentColor so every theme tints
 * them (Glass grey, Tron's grid colour).
 */
const SYMBOLS = {
  'chevron-left': 'M12.5 4.5 7 10l5.5 5.5',
  'chevron-right': 'M7.5 4.5 13 10l-5.5 5.5',
  check: 'M4.5 10.5 8.2 14l7.3-8',
  'check-circle': 'M10 2.8a7.2 7.2 0 1 1 0 14.4 7.2 7.2 0 0 1 0-14.4ZM6.7 10.2l2.3 2.3 4.3-4.8',
  circle: 'M10 2.8a7.2 7.2 0 1 1 0 14.4 7.2 7.2 0 0 1 0-14.4Z',
  info: 'M10 2.8a7.2 7.2 0 1 1 0 14.4 7.2 7.2 0 0 1 0-14.4ZM10 9v5M10 6.2v.1',
  grid: 'M3.5 3.5h5v5h-5zM11.5 3.5h5v5h-5zM3.5 11.5h5v5h-5zM11.5 11.5h5v5h-5z',
  list: 'M7 5.5h9.5M7 10h9.5M7 14.5h9.5M3.7 5.5h.1M3.7 10h.1M3.7 14.5h.1',
  cabinet: 'M3 3.5h14v13H3zM3 8h14M3 12.5h14M8.5 5.6h3M8.5 10.1h3M8.5 14.6h3',
  expand: 'M11.5 3.5h5v5M8.5 16.5h-5v-5M16.5 3.5 11 9M3.5 16.5 9 11',
  collapse: 'M16.5 8.5h-5v-5M3.5 11.5h5v5M11.5 8.5 17 3M8.5 11.5 3 17',
  xmark: 'M5.5 5.5l9 9M14.5 5.5l-9 9',
  copy: 'M7 7h9.5v9.5H7zM4 13V4h9',
  link: 'M8.6 11.4a3.2 3.2 0 0 0 4.5 0l2.6-2.6a3.2 3.2 0 0 0-4.5-4.5L10 5.5M11.4 8.6a3.2 3.2 0 0 0-4.5 0l-2.6 2.6a3.2 3.2 0 0 0 4.5 4.5L10 14.5',
  book: 'M10 5.5C8.2 4.2 5.8 3.8 3 4.2v11c2.8-.4 5.2 0 7 1.3 1.8-1.3 4.2-1.7 7-1.3v-11c-2.8-.4-5.2 0-7 1.3Zm0 0v11',
  play: 'M6.5 4.5v11l9-5.5z',
  text: 'M4 4.5h12M10 4.5v11.5M7.5 16h5',
} as const
export type SymbolName = keyof typeof SYMBOLS

export function Sym({ name, size, className }: { name: SymbolName; size?: number; className?: string }) {
  return (
    <svg className={cx('os-sym', className)} viewBox="0 0 20 20" width={size} height={size} aria-hidden fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      <path d={SYMBOLS[name]} />
    </svg>
  )
}

export const ToolbarSep = () => <span className="os-toolbar-sep" aria-hidden />

export function Progress({ value, label }: { value?: number; label?: string }) {
  return (
    <div className="os-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value === undefined ? undefined : Math.round(value * 100)}>
      <div className="os-progress-bar" style={{ ['--value' as string]: value ?? 0.3 }} />
    </div>
  )
}

export function Field({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="os-field">
      <span className="os-label">{label}</span>
      {children}
      {hint && <span className="os-hint">{hint}</span>}
    </label>
  )
}

export function Sidebar({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <aside className="os-sidebar" aria-label={label}>
      {children}
    </aside>
  )
}

export function SidebarItem({ icon, label, current, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon?: IconName; label: ReactNode; current?: boolean }) {
  return (
    <button type="button" className="os-sidebar-item" aria-current={current ? 'page' : undefined} {...rest}>
      {icon && <Icon name={icon} size={16} />}
      <span>{label}</span>
    </button>
  )
}

export function StatusBar({ children }: { children: ReactNode }) {
  return <footer className="os-statusbar">{children}</footer>
}
export const StatusCell = ({ children }: { children: ReactNode }) => <span className="os-statusbar-cell">{children}</span>

export const Sep = () => <hr className="os-sep" />
export const Kbd = ({ children }: { children: ReactNode }) => <kbd className="os-kbd">{children}</kbd>

/** A scroll container that themes can style (lite mode keeps native scrollbars). */
export function Scroll({ children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className="os-scroll" {...rest}>
      {children}
    </div>
  )
}
