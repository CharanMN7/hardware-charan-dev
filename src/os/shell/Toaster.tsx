import { useEffect } from 'react'
import { dismiss, holdToasts, useToasts } from '@os/core/notify'
import { Icon } from '@os/core/themes'

/** Renders notifications with contract markup; position and look come from the theme. */
export function Toaster() {
  const list = useToasts()
  // If the stack disappears under the pointer, pointerleave never fires: release the hold.
  useEffect(() => {
    if (!list.length) holdToasts(false)
  }, [list.length])
  if (!list.length) return null
  return (
    <div className="os-toaster" aria-live="polite" onPointerEnter={() => holdToasts(true)} onPointerLeave={() => holdToasts(false)} onFocus={() => holdToasts(true)} onBlur={() => holdToasts(false)}>
      {list.map((t, i) => (
        <div key={t.id} className="os-toast" role="status" data-index={list.length - 1 - i}>
          {t.icon && (
            <span className="os-toast-icon">
              <Icon name={t.icon} size={20} />
            </span>
          )}
          <div className="os-toast-text">
            <strong className="os-toast-title">{t.title}</strong>
            {t.body && <span className="os-toast-body">{t.body}</span>}
          </div>
          {t.action && (
            <button
              className="os-btn"
              data-size="sm"
              onClick={() => {
                t.action!.run()
                dismiss(t.id)
              }}
            >
              {t.action.label}
            </button>
          )}
          <button className="os-toast-close" aria-label="Dismiss" onClick={() => dismiss(t.id)}>
            ×
          </button>
        </div>
      ))}
    </div>
  )
}
