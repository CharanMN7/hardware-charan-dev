import { useMemo, useState } from 'react'
import { useShortcutStyle, useWindowMenus } from '@os/core/appkit'
import { notify } from '@os/core/notify'
import { openMenu, shortcutLabel } from '@os/core/popups'
import { Icon } from '@os/core/themes'
import { ICON_NAMES, type AppProps } from '@os/core/types'
import { appStyle } from '@os/core/styles'
import {
  Button, Checkbox, Field, Group, Input, Kbd, List, ListItem, Progress, Radio, Range, Segmented, Select, Sep,
  Sidebar, SidebarItem, StatusBar, StatusCell, Switch, TabPanel, Tabs, TextArea, Toolbar, ToolbarButton, ToolbarSep,
} from '@os/ui'
import css from './controls.css?inline'

appStyle('controls', css)

/** Every primitive of the DOM contract, in every state, for theme work. */
export default function Controls({ winId }: AppProps) {
  const style = useShortcutStyle()
  const [tab, setTab] = useState<'controls' | 'lists' | 'icons'>('controls')
  const [seg, setSeg] = useState<'a' | 'b' | 'c'>('a')
  const [sel, setSel] = useState(1)
  const [sort, setSort] = useState<'ascending' | 'descending'>('ascending')
  useWindowMenus(
    winId,
    useMemo(
      () => [
        { label: 'File', items: [{ label: 'New', shortcut: shortcutLabel('n', style) }, { label: 'Open…', shortcut: shortcutLabel('o', style) }, { type: 'separator' }, { label: 'Disabled item', disabled: true }, { label: 'Submenu', submenu: [{ label: 'One' }, { label: 'Two', checked: true }, { label: 'Three' }] }] },
        { label: 'Edit', items: [{ label: 'Undo', shortcut: shortcutLabel('z', style) }, { label: 'Redo', shortcut: shortcutLabel('z', style, { shift: true }) }, { type: 'separator' }, { label: 'Checked', checked: true }] },
      ],
      [style],
    ),
  )
  return (
    <div className="ctl-root">
      <Toolbar label="Sample tools">
        <ToolbarButton icon="folder">Open</ToolbarButton>
        <ToolbarButton icon="document" aria-pressed>
          Pressed
        </ToolbarButton>
        <ToolbarSep />
        <ToolbarButton icon="search" />
        <ToolbarButton
          icon="help"
          onClick={e => {
            const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
            openMenu({ x: r.left, y: r.bottom, items: [{ label: 'Context item' }, { label: 'With shortcut', shortcut: 'F1' }, { type: 'separator' }, { label: 'Disabled', disabled: true }] })
          }}
        >
          Menu
        </ToolbarButton>
      </Toolbar>
      <div className="ctl-main">
        <Sidebar label="Sections">
          <div className="os-sidebar-section">Places</div>
          <SidebarItem icon="computer" label="Overview" current />
          <SidebarItem icon="folder" label="Documents" />
          <SidebarItem icon="image" label="Pictures" />
          <div className="os-sidebar-section">System</div>
          <SidebarItem icon="settings" label="Settings" />
        </Sidebar>
        <div className="ctl-pane os-scroll">
          <Tabs<'controls' | 'lists' | 'icons'> value={tab} onChange={setTab} tabs={[{ id: 'controls', label: 'Controls' }, { id: 'lists', label: 'Lists' }, { id: 'icons', label: 'Icons' }]} />
          {tab === 'controls' && (
            <TabPanel>
              <Group title="Buttons">
                <div className="ctl-row">
                  <Button variant="primary">Default (primary)</Button>
                  <Button>Button</Button>
                  <Button variant="ghost">Ghost</Button>
                  <Button variant="danger">Delete</Button>
                  <Button disabled>Disabled</Button>
                  <Button size="sm">Small</Button>
                  <Button aria-pressed>Pressed</Button>
                  <Button icon="search" iconOnly aria-label="Search" />
                </div>
              </Group>
              <Group title="Fields">
                <div className="ctl-grid">
                  <Field label="Text field" hint="A hint below the field">
                    <Input placeholder="Placeholder" />
                  </Field>
                  <Field label="Search">
                    <Input type="search" placeholder="Search" />
                  </Field>
                  <Field label="Disabled">
                    <Input value="Read only" disabled readOnly />
                  </Field>
                  <Field label="Select">
                    <Select defaultValue="b">
                      <option value="a">Option A</option>
                      <option value="b">Option B</option>
                    </Select>
                  </Field>
                  <Field label="Text area">
                    <TextArea rows={3} defaultValue={'Multi-line\ntext'} />
                  </Field>
                  <Field label="Slider">
                    <Range min={0} max={100} defaultValue={40} />
                  </Field>
                </div>
              </Group>
              <Group title="Choices">
                <div className="ctl-grid">
                  <div className="ctl-col">
                    <Checkbox label="Checkbox" />
                    <Checkbox label="Checked" defaultChecked />
                    <Checkbox label="Disabled" disabled />
                  </div>
                  <div className="ctl-col">
                    <Radio name="ctl-r" label="Radio one" defaultChecked />
                    <Radio name="ctl-r" label="Radio two" />
                    <Radio name="ctl-r" label="Disabled" disabled />
                  </div>
                  <div className="ctl-col">
                    <Switch label="Switch" />
                    <Switch label="On" defaultChecked />
                    <Segmented<'a' | 'b' | 'c'> label="Segmented" value={seg} onChange={setSeg} options={[{ id: 'a', label: 'Day' }, { id: 'b', label: 'Week' }, { id: 'c', label: 'Month' }]} />
                  </div>
                </div>
              </Group>
              <Group title="Progress and feedback">
                <div className="ctl-col">
                  <Progress value={0.62} label="Determinate" />
                  <Progress label="Indeterminate" />
                  <div className="ctl-row">
                    <Button onClick={() => notify({ title: 'Saved', body: 'Your file was saved to Documents.', icon: 'document' })}>Show toast</Button>
                    <span className="os-hint">
                      Shortcut: <Kbd>{shortcutLabel('k', style)}</Kbd>
                    </span>
                    <a className="os-link" href="#controls" onClick={e => e.preventDefault()}>
                      A link
                    </a>
                  </div>
                  <div className="os-tooltip ctl-static" role="tooltip">
                    A tooltip
                  </div>
                </div>
              </Group>
              <div className="os-dialog ctl-dialog" role="alertdialog" aria-label="Alert sample">
                <div className="os-dialog-icon">
                  <Icon name="help" size={32} />
                </div>
                <div className="os-dialog-message">
                  <strong>Save changes to “Untitled”?</strong>
                  <p className="os-hint">Your changes will be lost if you don’t save them.</p>
                </div>
                <div className="os-dialog-actions">
                  <Button>Don’t Save</Button>
                  <Button>Cancel</Button>
                  <Button variant="primary">Save</Button>
                </div>
              </div>
            </TabPanel>
          )}
          {tab === 'lists' && (
            <TabPanel>
              <List label="List">
                {['Applications', 'Documents', 'Pictures', 'Music'].map((n, i) => (
                  <ListItem key={n} icon="folder" label={n} detail={`${(i + 1) * 3} items`} selected={i === sel} onClick={() => setSel(i)} />
                ))}
              </List>
              <Sep />
              <table className="os-table">
                <thead>
                  <tr>
                    <th aria-sort={sort} onClick={() => setSort(s => (s === 'ascending' ? 'descending' : 'ascending'))}>
                      Name
                    </th>
                    <th>Size</th>
                    <th>Kind</th>
                  </tr>
                </thead>
                <tbody>
                  {['Budget.txt', 'Holiday.png', 'Notes.md'].map((n, i) => (
                    <tr key={n} aria-selected={i === 1}>
                      <td>{n}</td>
                      <td>{(i + 1) * 12} KB</td>
                      <td>{n.endsWith('.png') ? 'Picture' : 'Text'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TabPanel>
          )}
          {tab === 'icons' && (
            <TabPanel>
              <div className="ctl-icons">
                {ICON_NAMES.map(n => (
                  <figure key={n}>
                    <Icon name={n} size={48} />
                    <Icon name={n} size={16} />
                    <figcaption>{n}</figcaption>
                  </figure>
                ))}
              </div>
            </TabPanel>
          )}
        </div>
      </div>
      <StatusBar>
        <StatusCell>Ready</StatusCell>
        <StatusCell>{ICON_NAMES.length} icons</StatusCell>
      </StatusBar>
    </div>
  )
}
