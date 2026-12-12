import { useMemo, useState } from 'react'
import { useWindowMenus, useWindowTitle } from '@os/core/appkit'
import { useEnv } from '@os/core/env'
import { Icon } from '@os/core/themes'
import type { AppProps, MenuSpec } from '@os/core/types'
import { Input, Select, Sidebar, SidebarItem } from '@os/ui'
import { resources } from '@/data/resources'
import './resources.css'

const ALL = '__all'

const host = (href: string) => {
  try {
    return new URL(href).hostname.replace(/^www\./, '')
  } catch {
    return href
  }
}

/** Resources: curated links, grouped like a browser's bookmarks manager. */
export default function Resources({ winId }: AppProps) {
  const phone = useEnv('form') === 'phone'
  const [section, setSection] = useState(ALL)
  const [query, setQuery] = useState('')
  useWindowTitle(winId, section === ALL ? 'Resources' : section)

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase()
    return resources
      .filter(r => section === ALL || r.sectionTitle === section)
      .map(r => ({
        title: r.sectionTitle,
        lists: r.sectionContent
          .map(c => ({ title: c.title, items: c.listItems.filter(i => !q || i.title.toLowerCase().includes(q) || i.href.toLowerCase().includes(q)) }))
          .filter(c => c.items.length),
      }))
      .filter(g => g.lists.length)
  }, [section, query])

  const menus = useMemo<MenuSpec[]>(
    () => [
      {
        label: 'View',
        items: [
          { label: 'All Resources', checked: section === ALL, onSelect: () => setSection(ALL) },
          ...resources.map(r => ({ label: r.sectionTitle, checked: section === r.sectionTitle, onSelect: () => setSection(r.sectionTitle) })),
        ],
      },
    ],
    [section],
  )
  useWindowMenus(winId, menus)

  return (
    <div className="res-root">
      {!phone && (
        <Sidebar label="Collections">
          <div className="os-sidebar-section">Collections</div>
          <SidebarItem icon="resources" label="All Resources" current={section === ALL} onClick={() => setSection(ALL)} />
          {resources.map(r => (
            <SidebarItem key={r.sectionTitle} icon="folder" label={r.sectionTitle} current={section === r.sectionTitle} onClick={() => setSection(r.sectionTitle)} />
          ))}
        </Sidebar>
      )}
      <section className="res-main">
        <div className="res-bar">
          {phone && (
            <Select value={section} onChange={e => setSection(e.target.value)} aria-label="Collection">
              <option value={ALL}>All Resources</option>
              {resources.map(r => (
                <option key={r.sectionTitle} value={r.sectionTitle}>
                  {r.sectionTitle}
                </option>
              ))}
            </Select>
          )}
          <Input type="search" data-kind="search" placeholder="Search links" value={query} onChange={e => setQuery(e.target.value)} aria-label="Search links" />
        </div>
        <div className="res-scroll">
          {groups.map(g => (
            <section key={g.title} className="res-group">
              {section === ALL && <h2 className="res-group-title">{g.title}</h2>}
              {g.lists.map(l => (
                <div key={l.title} className="res-list">
                  <h3 className="res-list-title">{l.title}</h3>
                  <ul className="res-cards">
                    {l.items.map(i => (
                      <li key={i.href}>
                        <a className="res-card" href={i.href} target="_blank" rel="noopener noreferrer">
                          <span className="res-card-icon" aria-hidden>
                            <Icon name="link" size={20} />
                          </span>
                          <span className="res-card-text">
                            <span className="res-card-title">{i.title}</span>
                            <span className="res-card-host">{host(i.href)}</span>
                          </span>
                          <span className="res-card-go" aria-hidden>↗</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          ))}
          {groups.length === 0 && <p className="os-hint res-empty">No links match “{query}”.</p>}
        </div>
      </section>
    </div>
  )
}
