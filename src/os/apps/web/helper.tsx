/**
 * The os web helper: an optional browser extension that lets sites which
 * forbid framing (GitHub, YouTube, Google…) open inside the Web app. This file
 * holds its detection and the guided setup shown inside the Web window.
 *
 * Detection: the helper's content script sets <html data-os-web-helper="1">.
 * On install it also marks already-open os tabs, so the setup panel notices
 * within a second and reloads the page, with no manual refresh.
 */
import { useEffect, useRef, useState } from 'react'
import { Button } from '@os/ui'
import { hasWebHelper, WEB_HELPER_ZIP } from './url'

export function useWebHelper(): boolean {
  const [on, setOn] = useState(hasWebHelper)
  useEffect(() => {
    if (on) return
    const el = document.documentElement
    const mo = new MutationObserver(() => hasWebHelper() && setOn(true))
    mo.observe(el, { attributes: true, attributeFilter: ['data-os-web-helper'] })
    return () => mo.disconnect()
  }, [on])
  return on
}

type Support = { kind: 'chromium'; extPage: string; name: string } | { kind: 'firefox' } | { kind: 'none'; why: string }

export function helperSupport(): Support {
  const ua = navigator.userAgent
  const mobile = /Android|iPhone|iPad|iPod|Mobile/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  if (mobile) return { kind: 'none', why: 'Phone and tablet browsers can’t run extensions.' }
  if (/Firefox\//.test(ua)) return { kind: 'firefox' }
  if (/Edg\//.test(ua)) return { kind: 'chromium', extPage: 'edge://extensions', name: 'Edge' }
  if (/OPR\//.test(ua)) return { kind: 'chromium', extPage: 'opera://extensions', name: 'Opera' }
  if ((navigator as Navigator & { brave?: unknown }).brave) return { kind: 'chromium', extPage: 'brave://extensions', name: 'Brave' }
  if (/Chrome\/|Chromium\//.test(ua)) return { kind: 'chromium', extPage: 'chrome://extensions', name: 'Chrome' }
  return { kind: 'none', why: 'Safari can’t remove these blocks.' }
}

const PROMPT_KEY = 'os.web.helperPrompt'
export const helperPromptDismissed = () => {
  try {
    return localStorage.getItem(PROMPT_KEY) === 'dismissed'
  } catch {
    return false
  }
}
const dismissPrompt = () => {
  try {
    localStorage.setItem(PROMPT_KEY, 'dismissed')
  } catch {
    /* private mode */
  }
}

/** Step-by-step setup, shown over the page area of a Web window. */
export function WebHelperSetup(p: { onClose(): void; onOpenInTab?: () => void; onInstalled(): void }) {
  const installed = useWebHelper()
  const support = helperSupport()
  const [downloaded, setDownloaded] = useState(false)
  const [copied, setCopied] = useState(false)

  const card = useRef<HTMLDivElement>(null)
  useEffect(() => card.current?.focus(), [])
  const onInstalled = useRef(p.onInstalled)
  onInstalled.current = p.onInstalled
  useEffect(() => {
    if (!installed) return
    const t = setTimeout(() => onInstalled.current(), 1200)
    return () => clearTimeout(t)
  }, [installed])

  const close = () => {
    dismissPrompt()
    p.onClose()
  }

  return (
    <div className="web-setup" role="dialog" aria-modal="true" aria-labelledby="web-setup-title" onKeyDown={e => e.key === 'Escape' && close()}>
      <div className="os-dialog web-setup-card" ref={card} tabIndex={-1}>
        <h2 id="web-setup-title" className="web-setup-title">
          {installed ? 'The web helper is on' : 'Open any website inside os'}
        </h2>
        {installed ? (
          <p className="web-setup-done" role="status">
            ✓ Installed. Sites like GitHub, YouTube and Google now open here. Reloading the page…
          </p>
        ) : support.kind === 'none' ? (
          <>
            <p className="os-hint">
              Most big sites refuse to be shown inside other pages, and only a browser extension can change that. {support.why} Open pages in a new tab instead,
              or use os in Chrome, Edge or Firefox on a computer.
            </p>
            <div className="os-dialog-actions web-setup-actions">
              {p.onOpenInTab && (
                <Button variant="primary" onClick={p.onOpenInTab}>
                  Open in new tab
                </Button>
              )}
              <Button onClick={close}>Close</Button>
            </div>
          </>
        ) : (
          <>
            <p className="os-hint">
              Sites like GitHub, YouTube and Google tell browsers not to show them inside other pages. The free os web helper lifts that block for pages shown
              inside os, and nowhere else. It takes about a minute.
            </p>
            <ol className="web-setup-steps">
              <li data-done={downloaded || undefined}>
                <div className="web-setup-step">
                  <strong>Download the helper</strong>
                  <span className="os-hint">Then open the zip in your Downloads folder to unzip it (double-click on a Mac).</span>
                </div>
                <a className="os-btn" data-variant={downloaded ? 'default' : 'primary'} href={WEB_HELPER_ZIP} download onClick={() => setDownloaded(true)}>
                  {downloaded ? 'Download again' : 'Download'}
                </a>
              </li>
              {support.kind === 'chromium' ? (
                <>
                  <li data-done={copied || undefined}>
                    <div className="web-setup-step">
                      <strong>Open your extensions page</strong>
                      <span className="os-hint">
                        Copy <code>{support.extPage}</code>, paste it into a new tab and press Enter. ({support.name} doesn’t let websites open it for you.)
                      </span>
                    </div>
                    <Button
                      onClick={() => {
                        void navigator.clipboard?.writeText(support.extPage).then(() => setCopied(true), () => setCopied(false))
                      }}
                    >
                      {copied ? 'Copied ✓' : 'Copy address'}
                    </Button>
                  </li>
                  <li>
                    <div className="web-setup-step">
                      <strong>Turn on “Developer mode”</strong>
                      <span className="os-hint">It’s the switch in the top-right corner of that page.</span>
                    </div>
                  </li>
                  <li>
                    <div className="web-setup-step">
                      <strong>Click “Load unpacked” and choose the os-web-helper folder</strong>
                      <span className="os-hint">The button appears at the top left once Developer mode is on. Pick the unzipped folder, not the zip.</span>
                    </div>
                  </li>
                </>
              ) : (
                <li>
                  <div className="web-setup-step">
                    <strong>Load it in Firefox</strong>
                    <span className="os-hint">
                      Open <code>about:debugging#/runtime/this-firefox</code>, click “Load Temporary Add-on…”, pick <code>manifest.json</code> inside the folder,
                      then allow it on all websites. Firefox removes temporary add-ons when it restarts.
                    </span>
                  </div>
                </li>
              )}
            </ol>
            <p className="web-setup-wait" role="status">
              <span className="web-setup-spinner" aria-hidden /> Waiting for the helper… this page updates by itself once it’s installed.
            </p>
            <p className="os-hint web-setup-fine">
              Pages inside os may be signed out on some sites, so use “Open in new tab” for signed-in work. The helper only changes pages shown inside os tabs.
            </p>
            <div className="os-dialog-actions web-setup-actions">
              {p.onOpenInTab && <Button onClick={p.onOpenInTab}>Open this page in a new tab</Button>}
              <span className="web-dialog-spacer" />
              <Button variant="ghost" onClick={close}>
                Not now
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
