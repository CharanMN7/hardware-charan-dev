/**
 * The site this engine runs on. Every repo that carries the engine (os,
 * hardware.charan.dev, swe.charan.dev) has the same src/os folder and its own
 * src/site/config.ts; everything that differs between the sites is said there
 * (or is a site app in src/site/apps, or a theme extension in
 * src/site/themes/<theme>/). See .claude/skills/os-desktop/reference/sites.md.
 *
 * config.ts imports only types from the engine, so it can be read anywhere:
 * by the browser bundle, by the Astro layer at build time, by the scripts.
 */
import config from '@site/config'
import type { AppManifest, IconComponent, ThemeId } from './types'

/** What a site may change in an app's manifest (engine app or its own). */
export type AppOverride = Partial<Pick<AppManifest, 'name' | 'names' | 'pinned' | 'description' | 'keywords' | 'desktop' | 'launcher' | 'size' | 'minSize' | 'resizable'>>

/** The window manager calls a site's first-visit layout with these. */
export interface FirstVisitKit {
  /** Opens an app; returns its window id (undefined when the app doesn't exist). */
  openApp(id: string, args?: Record<string, unknown>): string | undefined
  /** Moves/resizes a window (desktop form). */
  place(winId: string, rect: { x: number; y: number; w: number; h: number }): void
  /** The window's current size. */
  size(winId: string): { w: number; h: number } | undefined
  /** The free desktop area (inside menu bar, Dock, taskbar). */
  area(): { x: number; y: number; w: number; h: number }
  form: 'desktop' | 'tablet' | 'phone'
}

/** Where a site command writes. */
export interface TerminalIO {
  print(text?: string): void
  note(text: string): void
  err(text: string): void
  /** Opens an app (`open` command semantics). */
  open(appId: string, args?: Record<string, unknown>): void
}

/** A site's own Terminal commands (src/site/terminal.ts, loaded when the Terminal opens). */
export interface SiteTerminal {
  /** `name: run`. Return an exit code (0 = ok); lines go through `io`. */
  commands: Record<string, (args: string[], io: TerminalIO) => number | void | Promise<number | void>>
  /** Rows added to `help`: [usage, what it does]. */
  help?: [string, string][]
}

/** A site's additions to one theme (src/site/themes/<theme>/index.ts or index.tsx). Loaded with the theme. */
export interface SiteThemeExtension {
  /** Drawings of the site's own icon names (SiteIcons) in this theme, made with the theme's kit. */
  icons?: Record<string, IconComponent>
  /** Rules for the site's own apps in this theme, appended to the theme's stylesheet. */
  css?: string
}

/** The About app's panel for a site (os itself shows the system panel). */
export interface AboutPanel {
  title: string
  subtitle?: string
  /** [label, value] rows; the engine adds an Activity row. */
  specs?: [string, string][]
  moreInfo?: { label?: string; href: string }
  links?: { label: string; href: string }[]
  legal?: string
}

export interface SiteConfig {
  /** Short id: the Gallery's site key, the Terminal's host, `npm run photos`' default site. */
  id: string
  /** The site's name (system menu, About, page titles, feeds). */
  name: string
  /** The system menu's first item; opens the About app. */
  about: string
  /** Canonical origin, without a trailing slash. */
  url: string
  /** Default meta description. */
  description: string
  /** Open Graph locale. Default en_US. */
  locale?: string
  /** Document language. Default en. */
  lang?: string
  /** Who writes the site (structured data, feeds). */
  author?: { name: string; url?: string; sameAs?: string[]; type?: 'Person' | 'Organization' }
  /** Twitter/X handle for cards, e.g. '@CharanMNX'. */
  twitter?: string
  /** The Blog's page and feed. */
  blog?: { title?: string; description?: string }

  /** The theme a first visit opens in. */
  theme: ThemeId
  /** Themes offered (default: every theme in the engine). */
  themes?: ThemeId[]

  apps?: {
    /** Engine apps this site leaves out. */
    exclude?: string[]
    /** Manifest changes by app id: Dock order (pinned), names, descriptions, window size. */
    overrides?: Record<string, AppOverride>
  }

  welcome?: {
    /** Documents/Welcome.txt, written on first run. */
    note?: string
    /** Shown once, on the first visit to the home page. */
    toast?: { title: string; body: string }
    /** Lays out what a first visit to the home page sees (after the toast is queued). */
    firstVisit?: (os: FirstVisitKit) => void
  }

  terminal?: {
    /** guest@<host>. Default: id. */
    host?: string
    /** Shell name in errors and `about`. Default 'osh'. */
    shell?: string
    /** ASCII logo for `about`. */
    logo?: string
    /** `about`'s first rows after the user@host line, e.g. [['OS', 'os, a desktop in your browser']]. */
    about?: [string, string][]
    /** The win dialect's banner line. Default `(C) <name>.` */
    copyright?: string
    /** The site's own commands, loaded with the Terminal: () => import('./terminal'). */
    commands?: () => Promise<{ default: SiteTerminal }>
  }

  /** exp's Start menu: apps pinned bold at the top (with subtitles), and the name at the top. */
  start?: { top?: string[]; sub?: Record<string, string>; user?: string }

  gallery?: {
    /** The /gallery page's description. */
    description?: string
    /** This site's key in the photo index. Default: id. */
    site?: string
    /** Also show photos with no site (the shared ones). Default true. */
    shared?: boolean
  }

  /** The About app's site panel. Without it About shows os's system panel. */
  aboutPanel?: AboutPanel

  features?: {
    /**
     * os.devsforfun.com's app features: the offline service worker, the share
     * target, "Make it your desktop" in Settings and the extension downloads.
     */
    pwa?: boolean
  }
}

export const site: SiteConfig = config

/** The site's name: system menu, aria-labels, "Close all windows in …". */
export const BRAND = { name: site.name, about: site.about } as const

export const hasFeature = (f: keyof NonNullable<SiteConfig['features']>) => !!site.features?.[f]
