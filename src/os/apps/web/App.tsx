import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent as RKeyboardEvent, type MouseEvent as RMouseEvent, type RefObject } from 'react'
import { appName, getApp } from '@os/core/apps'
import { closeWindow, saveWindowArgs, useWindowMenus, useWindowTitle } from '@os/core/appkit'
import { useEnv } from '@os/core/env'
import { contextMenuHandlers } from '@os/core/gestures'
import { notify } from '@os/core/notify'
import { settings, updateSettings, useSetting } from '@os/core/settings'
import { useStore } from '@os/core/store'
import { Icon, useTheme } from '@os/core/themes'
import type { AppProps, MenuItem, MenuSpec } from '@os/core/types'
import { openApp, wm } from '@os/core/wm'
import { appStyle } from '@os/core/styles'
import { Button, Field, Input, Progress, Switch, Toolbar, ToolbarButton } from '@os/ui'
import { helperPromptDismissed, helperSupport, useWebHelper, WebHelperSetup } from './helper'
import { addressToUrl, embeddable, engineName, ENGINES, hasWebHelper, hostOf, openInTab, siteUrl } from './url'
import css from './web.css?inline'

appStyle('web', css)

type Bookmark = { title: string; url: string }
/** In-window history of the addresses this window loaded. `key` remounts the iframe. */
type Nav = { stack: string[]; i: number; key: number }
type Draft = { index: number | null; title: string; url: string }

const EMBED_KEY = 'os.web.embed'
const MAX_STACK = 50
// Everything a normal site needs (dialogs, downloads, fullscreen, popups that
// work, sign-in prompts) — but never allow-top-navigation: a framed site must
// not be able to navigate os itself away ("frame busting").
const SANDBOX =
  'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-presentation allow-pointer-lock allow-storage-access-by-user-activation'
const ALLOW = 'fullscreen; autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share'
let frameSeq = 0
/** The setup guide opens by itself once per visit (until dismissed), not in every window. */
let autoPrompted = false

/** Your saved choice; without one, pages open inside os when the web helper is installed. */
const readEmbed = () => {
  try {
    const v = localStorage.getItem(EMBED_KEY)
    if (v === '1' || v === '0') return v === '1'
  } catch {
    /* private mode */
  }
  return hasWebHelper()
}

/**
 * A light web launcher, not a browser: the address bar opens a real browser
 * tab (or searches), bookmarks live in settings, and an optional embedded
 * mode shows one page in a sandboxed iframe.
 *
 * Memory: at most one iframe per window. Leaving the page view unmounts it
 * (its document is freed, not hidden). Back/forward/reload remount it with a
 * new key instead of changing `src`, so os never adds entries to the
 * browser's own history; in Lite mode a minimized window drops its page too.
 */
export default function Web({ winId, args }: AppProps) {
  const theme = useTheme()
  const phone = useEnv('form') === 'phone'
  const lite = useEnv('perf') === 'lite'
  const bookmarks = useSetting('bookmarks')
  const searchUrl = useSetting('searchUrl')
  const minimized = useStore(wm, s => s.wins[winId]?.mode === 'minimized')

  const [embed, setEmbedState] = useState(readEmbed)
  // No parking across remounts: theme and layout switches keep this subtree mounted (AppHosts portals).
  const [nav, setNav] = useState<Nav | null>(() => {
    const u = siteUrl(args?.url)
    return u ? { stack: [u], i: 0, key: ++frameSeq } : null
  })
  const [loadedKey, setLoadedKey] = useState(0)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [noteOpen, setNoteOpen] = useState(true)
  const [setupOpen, setSetupOpen] = useState(false)
  const helper = useWebHelper()
  const canHelp = !phone && helperSupport().kind !== 'none'
  const addrRef = useRef<HTMLInputElement>(null)

  const current = nav ? nav.stack[nav.i] : null
  const canBack = !!nav && nav.i > 0
  const canFwd = !!nav && nav.i < nav.stack.length - 1
  const loading = !!nav && loadedKey !== nav.key

  useWindowTitle(winId, current ? hostOf(current) : appName(getApp('web')!, theme.id))
  // Remember the open page so a restored session comes back to it.
  useEffect(() => {
    const saved = wm.get().wins[winId]?.args?.url
    if ((saved ?? null) !== current) saveWindowArgs(winId, { url: current ?? undefined })
  }, [winId, current])

  const go = useCallback((url: string) => {
    setNav(n => {
      const stack = (n ? n.stack.slice(0, n.i + 1) : []).concat(url).slice(-MAX_STACK)
      return { stack, i: stack.length - 1, key: ++frameSeq }
    })
  }, [])
  const step = useCallback((d: -1 | 1) => setNav(n => (n && n.stack[n.i + d] ? { ...n, i: n.i + d, key: ++frameSeq } : n)), [])
  const reload = useCallback(() => setNav(n => n && { ...n, key: ++frameSeq }), [])
  const home = useCallback(() => setNav(null), [])

  // Guide the user the first time a page is shown inside os without the helper.
  useEffect(() => {
    if (!current || !embed || helper || !canHelp || autoPrompted || helperPromptDismissed()) return
    autoPrompted = true
    setSetupOpen(true)
  }, [current, embed, helper, canHelp])

  const setEmbed = (v: boolean) => {
    setEmbedState(v)
    try {
      localStorage.setItem(EMBED_KEY, v ? '1' : '0')
    } catch {
      /* private mode: the choice lasts for this window */
    }
  }
  /** The helper just arrived: pages open inside os from now on, and the current one reloads. */
  const onHelperInstalled = () => {
    setSetupOpen(false)
    setEmbed(true)
    if (current) reload()
    notify({ title: 'Web helper is on', body: 'Sites like GitHub, YouTube and Google now open inside os.', icon: 'web' })
  }


  /** Bookmarks and the home search follow the switch; inside the page view everything stays inside. */
  const open = (url: string) => {
    const safe = siteUrl(url)
    if (!safe) return
    if (embed || nav) go(safe)
    else openInTab(safe)
  }
  const submit = (text: string): boolean => {
    const url = addressToUrl(text, searchUrl)
    if (!url) return false
    if (embed || nav) go(url)
    else openInTab(url)
    return !(embed || nav) // clear the home field after handing off to a tab
  }

  const addBookmark = (url?: string | null) => setDraft({ index: null, title: url ? hostOf(url) : '', url: url ?? '' })
  const editBookmark = (i: number) => {
    const b = settings.get().bookmarks[i]
    if (b) setDraft({ index: i, title: b.title, url: b.url })
  }
  const removeBookmark = (i: number) => {
    const removed = settings.get().bookmarks[i]
    if (!removed) return
    updateSettings(s => ({ bookmarks: s.bookmarks.filter((_, j) => j !== i) }))
    notify({
      title: 'Bookmark removed',
      body: removed.title,
      icon: 'web',
      action: {
        label: 'Undo',
        run: () =>
          updateSettings(s => {
            const list = s.bookmarks.slice()
            list.splice(Math.min(i, list.length), 0, removed)
            return { bookmarks: list }
          }),
      },
    })
  }
  const saveDraft = (d: Draft, title: string, url: string) => {
    const item: Bookmark = { title: title.trim() || hostOf(url), url }
    updateSettings(s => {
      const list = s.bookmarks.slice()
      if (d.index === null || d.index >= list.length) list.push(item)
      else list[d.index] = item
      return { bookmarks: list }
    })
    setDraft(null)
  }

  const focusAddress = () => {
    addrRef.current?.focus()
    addrRef.current?.select()
  }

  // Menus call through a ref, so they rebuild only when what they show changes.
  const openSetup = () => setSetupOpen(true)
  const act = useRef({ open, addBookmark, setEmbed, step, reload, home, openSetup })
  act.current = { open, addBookmark, setEmbed, step, reload, home, openSetup }

  useWindowMenus(
    winId,
    useMemo<MenuSpec[]>(() => {
      const a = () => act.current
      const marks: MenuItem[] = bookmarks.slice(0, 24).map(b => ({ label: b.title, onSelect: () => a().open(b.url) }))
      return [
        {
          label: 'File',
          items: [
            { label: 'New Window', onSelect: () => openApp('web') },
            { label: 'Open in New Tab', disabled: !current, onSelect: () => current && openInTab(current) },
            { type: 'separator' },
            { label: 'Close Window', onSelect: () => closeWindow(winId) },
          ],
        },
        {
          label: 'View',
          items: [
            { label: 'Home', disabled: !current, onSelect: () => a().home() },
            { label: 'Reload', disabled: !current, onSelect: () => a().reload() },
            { type: 'separator' },
            { label: 'Open Pages Inside os', checked: embed, onSelect: () => a().setEmbed(!embed) },
            ...(!helper && canHelp ? [{ label: 'Set Up Web Helper…', onSelect: () => a().openSetup() }] : []),
            { label: 'Search With', submenu: ENGINES.map(e => ({ label: e.name, checked: e.url === searchUrl, onSelect: () => updateSettings({ searchUrl: e.url }) })) },
          ],
        },
        {
          label: 'Go',
          items: [
            { label: 'Back', disabled: !canBack, onSelect: () => a().step(-1) },
            { label: 'Forward', disabled: !canFwd, onSelect: () => a().step(1) },
          ],
        },
        {
          label: 'Bookmarks',
          items: [
            { label: current ? 'Bookmark This Page…' : 'Add Bookmark…', onSelect: () => a().addBookmark(current) },
            {
              label: editing ? 'Done Editing' : 'Edit Bookmarks',
              onSelect: () => {
                a().home()
                setEditing(e => !e)
              },
            },
            ...(marks.length ? [{ type: 'separator' } as const, ...marks] : []),
          ],
        },
      ]
    }, [winId, bookmarks, current, embed, searchUrl, canBack, canFwd, editing, helper, canHelp]),
  )

  const onKeyDown = (e: RKeyboardEvent) => {
    const k = e.key.toLowerCase()
    if ((e.metaKey || e.ctrlKey) && k === 'l') {
      e.preventDefault()
      focusAddress()
    } else if (e.altKey && nav && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !(e.target as HTMLElement).closest('input')) {
      e.preventDefault()
      step(e.key === 'ArrowLeft' ? -1 : 1)
    }
  }

  const frameKey = nav?.key ?? 0
  const onFrameLoad = useCallback(() => setLoadedKey(frameKey), [frameKey])
  const showFrame = !!current && !(lite && minimized)

  const navButtons = (
    <>
      <ToolbarButton aria-label="Back" title="Back" disabled={!canBack} onClick={() => step(-1)}>
        <Glyph d={G.back} />
      </ToolbarButton>
      <ToolbarButton aria-label="Forward" title="Forward" disabled={!canFwd} onClick={() => step(1)}>
        <Glyph d={G.forward} />
      </ToolbarButton>
      <ToolbarButton aria-label="Reload" title="Reload" onClick={reload}>
        <Glyph d={G.reload} />
      </ToolbarButton>
    </>
  )
  const pageButtons = (
    <>
      <ToolbarButton aria-label="Bookmark this page" title="Bookmark this page" onClick={() => addBookmark(current)}>
        <Glyph d={G.star} />
      </ToolbarButton>
      <ToolbarButton aria-label="Open in new tab" title="Open in new tab" onClick={() => current && openInTab(current)}>
        <Glyph d={G.external} />
      </ToolbarButton>
      <ToolbarButton aria-label="Close page" title="Close page" onClick={home}>
        <Glyph d={G.home} />
      </ToolbarButton>
    </>
  )

  return (
    <div className="web-root" data-form={phone ? 'phone' : undefined} onKeyDown={onKeyDown}>
      {nav && current ? (
        <div className="web-page">
          <Toolbar label="Navigation">
            {!phone && navButtons}
            <AddressBar key={`${nav.key}`} initial={current} inputRef={addrRef} label="Address" placeholder="Search or type an address" onSubmit={submit} />
            {!phone && pageButtons}
          </Toolbar>
          {!helper && noteOpen && (
            <div className="web-note" role="note">
              <span>
                {canHelp
                  ? 'Most big sites (GitHub, YouTube, Google…) won’t open inside os until you add the free os web helper to your browser.'
                  : 'Most big sites (GitHub, YouTube, Google…) won’t open inside os in this browser.'}
                {lite && ' Embedded pages use a lot of memory; a new tab is lighter.'}
              </span>
              {canHelp && (
                <Button size="sm" variant="primary" onClick={() => setSetupOpen(true)}>
                  Set up (1 min)
                </Button>
              )}
              <Button size="sm" onClick={() => openInTab(current)}>
                Open in new tab
              </Button>
              <Button variant="ghost" size="sm" iconOnly aria-label="Hide this note" onClick={() => setNoteOpen(false)}>
                <Glyph d={G.close} />
              </Button>
            </div>
          )}
          <div className="web-frame-wrap">
            {loading && showFrame && (
              <div className="web-progress">
                <Progress label="Loading page" />
              </div>
            )}
            {showFrame && (
              <iframe
                key={nav.key}
                className="web-frame"
                src={helper ? current : embeddable(current)}
                title={`Page: ${hostOf(current)}`}
                sandbox={SANDBOX}
                allow={ALLOW}
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                onLoad={onFrameLoad}
              />
            )}
          </div>
          {phone && (
            <Toolbar label="Page">
              {navButtons}
              {pageButtons}
            </Toolbar>
          )}
        </div>
      ) : (
        <Home
          phone={phone}
          lite={lite}
          embed={embed}
          setEmbed={setEmbed}
          bookmarks={bookmarks}
          editing={editing}
          setEditing={setEditing}
          searchUrl={searchUrl}
          addrRef={addrRef}
          onSubmit={submit}
          onOpen={open}
          onAdd={() => addBookmark()}
          onEdit={editBookmark}
          onRemove={removeBookmark}
          helper={helper}
          canHelp={canHelp}
          onSetup={openSetup}
        />
      )}
      {draft && (
        <BookmarkDialog
          draft={draft}
          onCancel={() => setDraft(null)}
          onSave={(t, u) => saveDraft(draft, t, u)}
          onRemove={
            draft.index !== null
              ? () => {
                  removeBookmark(draft.index!)
                  setDraft(null)
                }
              : undefined
          }
        />
      )}
      {setupOpen && <WebHelperSetup onClose={() => setSetupOpen(false)} onOpenInTab={current ? () => openInTab(current) : undefined} onInstalled={onHelperInstalled} />}
    </div>
  )
}

/* ------------------------------------------------------------- home */

function Home(p: {
  phone: boolean
  lite: boolean
  embed: boolean
  setEmbed(v: boolean): void
  bookmarks: Bookmark[]
  editing: boolean
  setEditing(v: boolean | ((x: boolean) => boolean)): void
  searchUrl: string
  addrRef: RefObject<HTMLInputElement | null>
  onSubmit(text: string): boolean
  onOpen(url: string): void
  onAdd(): void
  onEdit(i: number): void
  onRemove(i: number): void
  helper: boolean
  canHelp: boolean
  onSetup(): void
}) {
  const headId = useId()
  // Latest callbacks for the memoized tiles and the (stable) context-menu handlers.
  const cb = useRef(p)
  cb.current = p
  const onTile = useCallback((i: number) => {
    const c = cb.current
    if (c.editing) c.onEdit(i)
    else if (c.bookmarks[i]) c.onOpen(c.bookmarks[i].url)
  }, [])
  const onRemove = useCallback((i: number) => cb.current.onRemove(i), [])

  const cm = useMemo(
    () =>
      contextMenuHandlers(({ target }) => {
        const c = cb.current
        const cell = target.closest<HTMLElement>('[data-index]')
        const i = cell ? Number(cell.dataset.index) : -1
        const b = c.bookmarks[i]
        if (!b) return [{ label: 'Add Bookmark…', onSelect: c.onAdd }]
        return [
          { label: 'Open', onSelect: () => c.onOpen(b.url) },
          { label: 'Open in New Tab', onSelect: () => openInTab(b.url) },
          { type: 'separator' },
          { label: 'Edit…', onSelect: () => c.onEdit(i) },
          { label: 'Remove', onSelect: () => c.onRemove(i) },
        ]
      }),
    [],
  )

  const engine = engineName(p.searchUrl)
  return (
    <div className="web-home os-scroll">
      <div className="web-home-inner">
        <div className="web-hero">
          {!p.phone && (
            <span className="web-hero-icon" aria-hidden>
              <Icon name="web" size={48} />
            </span>
          )}
          <AddressBar initial="" inputRef={p.addrRef} label={`Search ${engine} or type an address`} placeholder={p.phone ? 'Search or type an address' : `Search ${engine} or type an address`} onSubmit={p.onSubmit} search autoFocus={!p.phone} />
        </div>

        <div className="web-mode">
          <Switch label="Open pages inside os" checked={p.embed} onChange={e => p.setEmbed(e.target.checked)} />
          <p className="os-hint">
            {p.embed
              ? p.helper
                ? 'Pages open in this window. The os web helper is installed, so sites that normally refuse to be embedded open here too.'
                : 'Pages open in this window, where you can still send them to a new tab. Most big sites refuse to be embedded unless the os web helper is installed.'
              : 'Pages open in a new browser tab.'}
            {p.embed && p.lite && ' Embedded pages use a lot of memory; new tabs are lighter in Lite mode.'}
          </p>
          {!p.helper && p.canHelp && (
            <div className="web-helper-card">
              <div>
                <strong>Open any website inside os</strong>
                <p className="os-hint">GitHub, YouTube, Google and most big sites need the free os web helper for your browser.</p>
              </div>
              <Button variant="primary" onClick={p.onSetup}>
                Set up (1 min)
              </Button>
            </div>
          )}
        </div>

        <section className="web-section" aria-labelledby={headId}>
          <div className="web-section-head">
            <h3 id={headId}>Bookmarks</h3>
            {p.bookmarks.length > 0 && (
              <Button size="sm" variant="ghost" aria-pressed={p.editing} onClick={() => p.setEditing(e => !e)}>
                {p.editing ? 'Done' : 'Edit'}
              </Button>
            )}
          </div>
          <ul
            className="web-grid"
            data-editing={p.editing || undefined}
            onContextMenu={cm.onContextMenu}
            onPointerDown={cm.onPointerDown}
            onPointerMove={cm.onPointerMove}
            onPointerUp={cm.onPointerUp}
            onPointerCancel={cm.onPointerCancel}
            onClickCapture={(e: RMouseEvent) => {
              // A long-press that opened the menu must not also open the bookmark.
              if (cm.consumedClick()) {
                e.stopPropagation()
                e.preventDefault()
              }
            }}
          >
            {p.bookmarks.map((b, i) => (
              <Tile key={`${i}:${b.url}`} b={b} i={i} editing={p.editing} onTile={onTile} onRemove={onRemove} />
            ))}
            <li className="web-cell">
              <button type="button" className="web-tile" onClick={p.onAdd}>
                <span className="web-plate web-plate-add" aria-hidden>
                  <Glyph d={G.plus} size={22} />
                </span>
                <span className="web-tile-label">Add</span>
              </button>
            </li>
          </ul>
        </section>
      </div>
    </div>
  )
}

const Tile = memo(function Tile({ b, i, editing, onTile, onRemove }: { b: Bookmark; i: number; editing: boolean; onTile(i: number): void; onRemove(i: number): void }) {
  const host = hostOf(b.url)
  return (
    <li className="web-cell" data-index={i}>
      <button
        type="button"
        className="web-tile"
        title={editing ? `Edit ${b.title}` : `${b.title} — ${host}`}
        onClick={() => onTile(i)}
        onKeyDown={e => {
          if (editing && (e.key === 'Delete' || e.key === 'Backspace')) onRemove(i)
        }}
      >
        <Favicon key={host} host={host} title={b.title} />
        <span className="web-tile-label">{b.title}</span>
      </button>
      {editing && (
        <button type="button" className="web-remove" aria-label={`Remove ${b.title}`} onClick={() => onRemove(i)}>
          <Glyph d={G.minus} size={12} />
        </button>
      )}
    </li>
  )
})

/** Site icon from DuckDuckGo's icon service, loaded lazily; a letter tile shows until (or instead of) it. */
const Favicon = memo(function Favicon({ host, title }: { host: string; title: string }) {
  const [st, setSt] = useState<'loading' | 'ok' | 'fail'>('loading')
  const letter = (title.trim() || host).charAt(0).toUpperCase()
  return (
    <span className="web-plate" data-state={st} aria-hidden>
      {st !== 'ok' && <span className="web-letter">{letter}</span>}
      {st !== 'fail' && host && (
        <img
          src={`https://icons.duckduckgo.com/ip3/${encodeURIComponent(host)}.ico`}
          alt=""
          width={32}
          height={32}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={e => setSt(e.currentTarget.naturalWidth > 1 ? 'ok' : 'fail')}
          onError={() => setSt('fail')}
        />
      )}
    </span>
  )
})

/* ------------------------------------------------------- address bar */

/** Owns its own text, so typing re-renders only this field. Remount (key) to reset it. */
function AddressBar({
  initial, inputRef, label, placeholder, onSubmit, search, autoFocus,
}: {
  initial: string
  inputRef: RefObject<HTMLInputElement | null>
  label: string
  placeholder: string
  onSubmit(text: string): boolean
  search?: boolean
  autoFocus?: boolean
}) {
  const [text, setText] = useState(initial)
  const go = (e: FormEvent) => {
    e.preventDefault()
    if (onSubmit(text)) setText('')
    else inputRef.current?.blur()
  }
  return (
    <form className="web-addr" role="search" onSubmit={go}>
      <Input
        ref={inputRef}
        type={search ? 'search' : 'text'}
        value={text}
        onChange={e => setText(e.target.value)}
        onFocus={e => e.currentTarget.select()}
        onKeyDown={e => {
          if (e.key === 'Escape') {
            setText(initial)
            e.currentTarget.blur()
          }
        }}
        aria-label={label}
        placeholder={placeholder}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint={search ? 'search' : 'go'}
        autoFocus={autoFocus}
      />
      {search && (
        <Button type="submit" variant="primary" disabled={!text.trim()}>
          Go
        </Button>
      )}
    </form>
  )
}

/* ------------------------------------------------------------ dialog */

function BookmarkDialog({ draft, onCancel, onSave, onRemove }: { draft: Draft; onCancel(): void; onSave(title: string, url: string): void; onRemove?: () => void }) {
  const [title, setTitle] = useState(draft.title)
  const [url, setUrl] = useState(draft.url)
  const [bad, setBad] = useState(false)
  const first = useRef<HTMLInputElement>(null)
  const titleId = useId()
  useEffect(() => {
    // Adding from the home grid: start with the address; editing: start with the name.
    first.current?.focus()
  }, [])
  const save = (e: FormEvent) => {
    e.preventDefault()
    const u = siteUrl(url)
    if (!u) return setBad(true)
    onSave(title, u)
  }
  return (
    <div
      className="web-modal"
      onPointerDown={e => e.target === e.currentTarget && onCancel()}
      onKeyDown={e => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          onCancel()
        }
      }}
    >
      <form className="os-dialog web-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} onSubmit={save} noValidate>
        <h3 className="web-dialog-title" id={titleId}>
          {draft.index === null ? 'Add Bookmark' : 'Edit Bookmark'}
        </h3>
        <Field label="Address" hint={bad ? 'Enter a web address, like example.com' : undefined}>
          <Input
            ref={first}
            value={url}
            onChange={e => {
              setUrl(e.target.value)
              setBad(false)
            }}
            placeholder="example.com"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={bad || undefined}
          />
        </Field>
        <Field label="Name">
          <Input value={title} onChange={e => setTitle(e.target.value)} placeholder={siteUrl(url) ? hostOf(siteUrl(url)!) : 'Name'} />
        </Field>
        <div className="os-dialog-actions">
          {onRemove && (
            <Button variant="danger" onClick={onRemove}>
              Remove
            </Button>
          )}
          <span className="web-dialog-spacer" />
          <Button onClick={onCancel}>Cancel</Button>
          <Button type="submit" variant="primary">
            {draft.index === null ? 'Add' : 'Save'}
          </Button>
        </div>
      </form>
    </div>
  )
}

/* ------------------------------------------------------------ glyphs */

/** Our own 24×24 stroke glyphs (currentColor), so they take each theme's text colour. */
const G = {
  back: 'M15 5l-7 7 7 7',
  forward: 'M9 5l7 7-7 7',
  reload: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4v4.5H15',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  home: 'M4 11l8-7 8 7M6 9.5V20h4.5v-5.5h3V20H18V9.5',
  star: 'M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.85L12 16.9l-5.25 2.75 1-5.85L3.5 9.7l5.9-.9z',
  close: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M6 12h12',
}

function Glyph({ d, size = 16 }: { d: string; size?: number }) {
  return (
    <svg className="web-glyph" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  )
}
