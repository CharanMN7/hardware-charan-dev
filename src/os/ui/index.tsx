/**
 * App-facing UI primitives. They only produce contract markup
 * (docs/architecture/dom-contract.md); every theme skins the same classes, so
 * an app written with these looks native in every theme with zero theme code.
 */
import {
  forwardRef,
  useId,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { Icon } from '@os/core/themes'
import type { IconName } from '@os/core/types'

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default' | 'primary' | 'ghost' | 'danger'
  size?: 'sm' | 'md'
  icon?: IconName
  iconOnly?: boolean
}
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button(
  { variant = 'default', size = 'md', icon, iconOnly, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} className="os-btn" data-variant={variant} data-size={size} data-icon={iconOnly || undefined} {...rest}>
      {icon && <Icon name={icon} size={16} />}
      {children}
    </button>
  )
})

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(props, ref) {
  return <input ref={ref} className="os-input" data-kind={props.type === 'search' ? 'search' : undefined} {...props} />
})

export const TextArea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function TextArea(props, ref) {
  return <textarea ref={ref} className="os-textarea" {...props} />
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

export function Select({ children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className="os-select" {...rest}>
      {children}
    </select>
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

export function ToolbarButton({ icon, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon?: IconName }) {
  return (
    <button type="button" className="os-toolbar-btn" {...rest}>
      {icon && <Icon name={icon} size={16} />}
      {children && <span>{children}</span>}
    </button>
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
