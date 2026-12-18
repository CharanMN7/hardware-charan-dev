import { useMemo, useState } from 'react'
import { useWindowMenus, useWindowTitle } from '@os/core/appkit'
import { appStyle } from '@os/core/styles'
import { useEnv } from '@os/core/env'
import { Icon } from '@os/core/themes'
import type { AppProps, MenuSpec } from '@os/core/types'
import { Input, Select, Sidebar, SidebarItem } from '@os/ui'
import { resourceGroups, resources } from '@/data/resources'
import css from './resources.css?inline'

appStyle('resources', css)

const ALL = '__all'
const GROUPS = resourceGroups().map(g => g.title)

const host = (href: string) => {
  try {
    return new URL(href).hostname.replace(/^www\./, '')
  } catch {
    return href
  }
}

/** Resources: the places Charan learns from, with what each one is and why he likes it. */
export default function Resources({ winId }: AppProps) {
  const phone = useEnv('form') === 'phone'
  const [group, setGroup] = useState(ALL)
  const [query, setQuery] = useState('')
  useWindowTitle(winId, group === ALL ? 'Resources' : group)

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return resourceGroups(
      resources.filter(r => (group === ALL || r.group === group) && (!q || [r.title, r.href, r.summary, r.note ?? ''].some(s => s.toLowerCase().includes(q)))),
    )
  }, [group, query])

  const menus = useMemo<MenuSpec[]>(
    () => [
      {
        label: 'View',
        items: [
          { label: 'All Resources', checked: group === ALL, onSelect: () => setGroup(ALL) },
          ...GROUPS.map(g => ({ label: g, checked: group === g, onSelect: () => setGroup(g) })),
        ],
      },
    ],
    [group],
  )
  useWindowMenus(winId, menus)

  return (
    <div className="res-root">
      {!phone && (
        <Sidebar label="Collections">
          <div className="os-sidebar-section">Collections</div>
          <SidebarItem icon="resources" label="All Resources" current={group === ALL} onClick={() => setGroup(ALL)} />
          {GROUPS.map(g => (
            <SidebarItem key={g} icon="folder" label={g} current={group === g} onClick={() => setGroup(g)} />
          ))}
        </Sidebar>
      )}
      <section className="res-main">
        <div className="res-bar">
          {phone && GROUPS.length > 1 && (
            <Select value={group} onChange={e => setGroup(e.target.value)} aria-label="Collection">
              <option value={ALL}>All Resources</option>
              {GROUPS.map(g => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </Select>
          )}
          <Input type="search" data-kind="search" placeholder="Search resources" value={query} onChange={e => setQuery(e.target.value)} aria-label="Search resources" />
        </div>
        <div className="res-scroll">
          {shown.map(g => (
            <section key={g.title} className="res-group">
              <h2 className="res-group-title">{g.title}</h2>
              <ul className="res-cards">
                {g.items.map(r => (
                  <li key={r.href}>
                    <a className="res-card" href={r.href} target="_blank" rel="noopener noreferrer">
                      <span className="res-card-head">
                        <span className="res-card-icon" aria-hidden>
                          <Icon name="link" size={20} />
                        </span>
                        <span className="res-card-text">
                          <span className="res-card-title">{r.title}</span>
                          <span className="res-card-host">{host(r.href)}</span>
                        </span>
                        <span className="res-card-go" aria-hidden>↗</span>
                      </span>
                      <span className="res-card-summary">{r.summary}</span>
                      {r.note && <span className="res-card-note">{r.note}</span>}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {shown.length === 0 && <p className="os-hint res-empty">Nothing matches “{query}”.</p>}
        </div>
      </section>
    </div>
  )
}
