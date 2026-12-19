import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as RKeyboardEvent,
} from 'react';
import { KIND_ORDER, KINDS, PARTS, PARTS_BY_KIND, PIECES, UPDATED, type KindId, type Part } from '@/data/parts';
import {
  rootToken,
  saveWindowArgs,
  useAddress,
  useThemeTick,
  useWindowMenus,
  useWindowTitle,
  useWindowVisible,
} from '@os/core/appkit';
import { useEnv } from '@os/core/env';
import { appStyle } from '@os/core/styles';
import { notify } from '@os/core/notify';
import { useTheme } from '@os/core/themes';
import type { AppProps, MenuSpec } from '@os/core/types';
import {
  Button,
  Input,
  Segmented,
  Select,
  Sidebar,
  SidebarItem,
  StatusBar,
  StatusCell,
  Sym,
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
} from '@os/ui';
import { hasModel } from '@site/models';
import ModelView from '@site/models/ModelView';
import type { CabinetHandle } from './cabinet';
import { drawPart } from './drawings';
import { loadLabelFont } from './fonts';
import { holoUrl } from './holo';
import css from './parts.css?inline';

appStyle('parts', css);

type View = 'cabinet' | 'icons' | 'list';
type SortKey = 'kind' | 'name' | 'qty';

const byId = new Map(PARTS.map((p) => [p.id, p]));
const fmt = (n: number) => n.toLocaleString('en-US');
const kindCount = (k: KindId) => PARTS.filter((p) => p.cat === k).length;

/* Drawings become data URLs once per size, so any view can show them as <img>. */
const art = new Map<string, string>();
function artUrl(p: Part, k: number, fit: boolean) {
  const key = `${p.id}|${k}|${fit}`;
  let u = art.get(key);
  if (!u) {
    u = drawPart(p, k, fit).toDataURL();
    art.set(key, u);
  }
  return u;
}
/** True in themes that draw parts as holograms (Tron). */
const Holo = createContext(false);

function Art({ part, k, fit, className }: { part: Part; k: number; fit: boolean; className?: string }) {
  const holo = useContext(Holo);
  if (holo) {
    const m = holoUrl(part, k, fit);
    return (
      <span
        className={`parts-holo${className ? ` ${className}` : ''}`}
        aria-hidden
        style={{ aspectRatio: `${m.w} / ${m.h}`, maskImage: `url(${m.url})`, WebkitMaskImage: `url(${m.url})` }}
      />
    );
  }
  return <img className={className} src={artUrl(part, k, fit)} alt="" draggable={false} decoding="async" />;
}

const Tape = ({ part }: { part: Part }) => (
  <span className="parts-tape" style={{ '--c': KINDS[part.cat].c, '--t': KINDS[part.cat].t } as React.CSSProperties}>
    {part.tag}
  </span>
);

function haystack(p: Part) {
  return [p.name, p.tag, p.what, p.uses, p.note ?? '', p.specs.map((s) => s.join(' ')).join(' '), KINDS[p.cat].n]
    .join(' ')
    .toLowerCase();
}
const hay = new Map(PARTS.map((p) => [p.id, haystack(p)]));

/** The inventory as plain text, for pasting into notes or a chat. */
function inventoryText() {
  const out = ["CHARAN'S PARTS CABINET", `${PARTS.length} parts, ${fmt(PIECES)} pieces. Last updated ${UPDATED}.`, ''];
  for (const k of KIND_ORDER) {
    out.push(KINDS[k].n.toUpperCase());
    for (const p of PARTS_BY_KIND.filter((i) => i.cat === k)) {
      out.push(
        `- ${p.name}, qty ${p.qty}. ${p.what} Good for: ${p.uses} Specs: ${p.specs.map(([a, b]) => `${a}: ${b}`).join('; ')}.${p.note ? ` Good to know: ${p.note}` : ''}`,
      );
    }
    out.push('');
  }
  return out.join('\n');
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Parts Cabinet: Charan's bench inventory. A 3D cabinet of drawers (three.js,
 * loaded on demand), an icon grid and a sortable list, all filtered by kind
 * and search; selecting a part opens its Info pane. The page URL follows the
 * selected part (/parts/<id>).
 */
export default function Parts({ winId, args }: AppProps) {
  const form = useEnv('form');
  const phone = form === 'phone';
  const lite = useEnv('perf') === 'lite';
  const scheme = useEnv('scheme');
  const reduced = useEnv('motion') === 'reduced';
  const visible = useWindowVisible(winId);
  const tick = useThemeTick();
  const tron = useTheme().id === 'tron';

  const [ready, setReady] = useState(false);
  const [gl, setGl] = useState(true);
  const [view, setView] = useState<View>(() =>
    args?.view === 'icons' || args?.view === 'list' || args?.view === 'cabinet'
      ? (args.view as View)
      : phone || lite
        ? 'icons'
        : 'cabinet',
  );
  const [kind, setKind] = useState<KindId | null>(
    typeof args?.kind === 'string' && args.kind in KINDS ? (args.kind as KindId) : null,
  );
  const [query, setQuery] = useState('');
  const [sel, setSel] = useState<string | null>(typeof args?.id === 'string' && byId.has(args.id) ? args.id : null);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'kind', dir: 1 });
  const [text, setText] = useState(false);
  // The Info pane on wide windows (narrow ones slide it in over the view when a part is picked).
  const [info, setInfo] = useState(args?.info !== false);
  // Info made big: it covers the window, the model (or drawing) on top and the details in columns below.
  const [big, setBig] = useState(args?.big === true && typeof args?.id === 'string');
  const searchRef = useRef<HTMLInputElement>(null);
  const part = sel ? (byId.get(sel) ?? null) : null;

  useEffect(() => {
    let live = true;
    void loadLabelFont().then(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, []);

  // Deep links while the window is open (/parts/<id> from another page, Spotlight).
  useEffect(() => {
    if (typeof args?.id === 'string' && byId.has(args.id)) setSel(args.id);
  }, [args?.id]);

  useEffect(() => {
    if (!sel) setBig(false);
  }, [sel]);

  useEffect(() => {
    saveWindowArgs(winId, { id: sel ?? undefined, view, kind: kind ?? undefined, info, big: big || undefined });
  }, [sel, view, kind, info, big, winId]);

  useAddress(sel ? `/parts/${sel}` : '/parts');

  const q = query.trim().toLowerCase();
  const filtering = !!kind || !!q;
  const matches = useCallback(
    (p: Part) => (!kind || p.cat === kind) && (!q || q.split(/\s+/).every((w) => hay.get(p.id)!.includes(w))),
    [kind, q],
  );
  const shown = useMemo(() => PARTS_BY_KIND.filter(matches), [matches]);
  const sorted = useMemo(() => {
    const order = (p: Part) => KIND_ORDER.indexOf(p.cat) * 1000 + PARTS_BY_KIND.indexOf(p);
    return shown.slice().sort((a, b) => {
      const r =
        sort.key === 'name'
          ? a.name.localeCompare(b.name)
          : sort.key === 'qty'
            ? a.qty - b.qty || a.name.localeCompare(b.name)
            : order(a) - order(b);
      return r * sort.dir;
    });
  }, [shown, sort]);

  const step = useCallback(
    (d: number) => {
      const pool = filtering && shown.length ? shown : PARTS_BY_KIND;
      let i = pool.findIndex((p) => p.id === sel);
      if (i < 0) i = d > 0 ? -1 : 0;
      setSel(pool[(i + d + pool.length) % pool.length].id);
    },
    [filtering, shown, sel],
  );

  const pick = useCallback((id: string | null) => setSel(id), []);
  const toggleKind = (k: KindId | null) => setKind((cur) => (k && cur === k ? null : k));

  const copyInventory = async () => {
    const ok = await copy(inventoryText());
    notify({ title: ok ? `Copied ${PARTS.length} parts as text` : 'Couldn’t copy', icon: 'parts', duration: 2500 });
  };
  const copyLink = async () => {
    if (!sel) return;
    const ok = await copy(`${location.origin}/parts/${sel}`);
    notify({ title: ok ? 'Link copied' : 'Couldn’t copy', icon: 'link', duration: 2500 });
  };

  useWindowTitle(winId, part ? `${part.tag} — Parts Cabinet` : 'Parts Cabinet');
  const menus = useMemo<MenuSpec[]>(
    () => [
      {
        label: 'File',
        items: [
          { label: 'Get Info', shortcut: '⌘I', onSelect: () => setSel((s) => s ?? (shown[0] ?? PARTS_BY_KIND[0]).id) },
          { label: 'Copy Link to Part', disabled: !sel, onSelect: () => void copyLink() },
          { type: 'separator' },
          { label: 'Open Inventory.txt', onSelect: () => setText(true) },
          { label: 'Copy Inventory as Text', shortcut: '⇧⌘C', onSelect: () => void copyInventory() },
        ],
      },
      {
        label: 'View',
        items: [
          {
            label: 'as Cabinet',
            shortcut: '⌘1',
            checked: view === 'cabinet',
            disabled: !gl,
            onSelect: () => setView('cabinet'),
          },
          { label: 'as Icons', shortcut: '⌘2', checked: view === 'icons', onSelect: () => setView('icons') },
          { label: 'as List', shortcut: '⌘3', checked: view === 'list', onSelect: () => setView('list') },
          { type: 'separator' },
          { label: big ? 'Make Info Smaller' : 'Make Info Bigger', disabled: !sel, onSelect: () => setBig((b) => !b) },
          { type: 'separator' },
          {
            label: 'Sort By',
            submenu: (
              [
                ['kind', 'Kind'],
                ['name', 'Name'],
                ['qty', 'Quantity'],
              ] as const
            ).map(([k, l]) => ({ label: l, checked: sort.key === k, onSelect: () => setSort({ key: k, dir: 1 }) })),
          },
          { type: 'separator' },
          { label: 'Find', shortcut: '⌘F', onSelect: () => searchRef.current?.focus() },
        ],
      },
      {
        label: 'Kind',
        items: [
          { label: 'All Parts', checked: !kind, onSelect: () => setKind(null) },
          { type: 'separator' },
          ...KIND_ORDER.map((k) => ({ label: KINDS[k].n, checked: kind === k, onSelect: () => setKind(k) })),
        ],
      },
      {
        label: 'Go',
        items: [
          { label: 'Previous Part', shortcut: '⌘[', onSelect: () => step(-1) },
          { label: 'Next Part', shortcut: '⌘]', onSelect: () => step(1) },
        ],
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sel, view, gl, sort, kind, shown, step, big],
  );
  useWindowMenus(winId, menus);

  const onKey = (e: RKeyboardEvent) => {
    const mod = e.metaKey || e.ctrlKey;
    if (mod && ['1', '2', '3'].includes(e.key)) {
      e.preventDefault();
      const v = (['cabinet', 'icons', 'list'] as const)[Number(e.key) - 1];
      if (v !== 'cabinet' || gl) setView(v);
    } else if (mod && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      searchRef.current?.focus();
    } else if (mod && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      setSel((s) => s ?? (shown[0] ?? PARTS_BY_KIND[0]).id);
    } else if (mod && (e.key === '[' || e.key === ']')) {
      e.preventDefault();
      step(e.key === ']' ? 1 : -1);
    } else if (e.key === 'Escape' && !text && sel && document.activeElement !== searchRef.current) {
      if (big) setBig(false);
      else setSel(null);
    }
  };

  const status = !filtering
    ? `${PARTS.length} parts, ${fmt(PIECES)} pieces`
    : shown.length
      ? `${shown.length} of ${PARTS.length} parts`
      : 'No parts match. Try “SPI”, “5 V” or “servo”.';

  return (
    <Holo.Provider value={tron}>
      <div className="parts-wrap">
        <div
          className="parts-root"
          data-info={info || undefined}
          data-sel={part ? '' : undefined}
          data-big={(big && !!part) || undefined}
          onKeyDown={onKey}
        >
          {/* Big Info covers the window: no sidebar then, so the title bar runs edge to edge. */}
          {!phone && !(big && part) && (
            <Sidebar label="Kinds">
              <div className="os-sidebar-section">Cabinet</div>
              <SidebarItem
                icon="parts"
                label={<KindRow name="All Parts" n={PARTS.length} />}
                current={!kind}
                onClick={() => setKind(null)}
              />
              <div className="os-sidebar-section">Kinds</div>
              {KIND_ORDER.map((k) => (
                <SidebarItem
                  key={k}
                  label={<KindRow name={KINDS[k].n} n={kindCount(k)} color={KINDS[k].c} />}
                  current={kind === k}
                  onClick={() => toggleKind(k)}
                />
              ))}
              <div className="os-sidebar-section">Files</div>
              <SidebarItem icon="text" label="Inventory.txt" onClick={() => setText(true)} />
            </Sidebar>
          )}

          <section className="parts-main" aria-label="Parts">
            <Toolbar label="Parts">
              <Segmented
                label="View"
                value={view}
                onChange={(v) => (v !== 'cabinet' || gl) && setView(v)}
                options={[
                  { id: 'cabinet', label: <ViewLabel sym="cabinet" text="Cabinet" /> },
                  { id: 'icons', label: <ViewLabel sym="grid" text="Icons" /> },
                  { id: 'list', label: <ViewLabel sym="list" text="List" /> },
                ]}
              />
              <div className="parts-kindpop">
                <Select
                  aria-label="Kind"
                  value={kind ?? ''}
                  onChange={(e) => setKind((e.target.value || null) as KindId | null)}
                >
                  <option value="">All Parts ({PARTS.length})</option>
                  {KIND_ORDER.map((k) => (
                    <option key={k} value={k}>
                      {KINDS[k].n} ({kindCount(k)})
                    </option>
                  ))}
                </Select>
              </div>
              <span className="parts-spacer" />
              <Input
                ref={searchRef}
                type="search"
                className="parts-search"
                placeholder="Search parts"
                aria-label="Search parts"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && shown[0]) setSel(shown[0].id);
                }}
              />
              {!phone && (
                <ToolbarButton
                  sym="info"
                  className="parts-info-btn"
                  aria-label={info ? 'Hide Info' : 'Show Info'}
                  aria-pressed={info}
                  onClick={() => setInfo((v) => !v)}
                />
              )}
            </Toolbar>

            <div className="parts-view" data-view={view}>
              {!ready ? (
                <p className="os-hint parts-empty">Opening the cabinet…</p>
              ) : view === 'cabinet' && gl ? (
                <CabinetView
                  selected={sel}
                  match={filtering ? matches : null}
                  dark={scheme === 'dark'}
                  tron={tron}
                  tick={tick}
                  lite={lite}
                  reduced={reduced}
                  active={visible && !big}
                  onPick={pick}
                  onFail={() => {
                    setGl(false);
                    setView('icons');
                  }}
                />
              ) : view === 'list' ? (
                <PartList parts={sorted} sel={sel} sort={sort} setSort={setSort} onPick={pick} />
              ) : (
                <PartIcons parts={shown} sel={sel} onPick={pick} />
              )}
              {ready && shown.length === 0 && view !== 'cabinet' && <p className="os-hint parts-empty">{status}</p>}
            </div>

            <StatusBar>
              <StatusCell>{status}</StatusCell>
              <StatusCell>Updated {UPDATED}</StatusCell>
            </StatusBar>
          </section>

          {ready && (!phone || part) && (
            <Info
              part={part}
              big={big && !!part}
              active={visible}
              onBig={() => setBig((b) => !b)}
              onClose={() => setSel(null)}
              onStep={step}
              onKind={(k) => setKind(k)}
              onCopyLink={() => void copyLink()}
            />
          )}

          {text && <InventorySheet onClose={() => setText(false)} />}
        </div>
      </div>
    </Holo.Provider>
  );
}

/** A view switcher segment: the symbol, with its name for screen readers (and beside it on wide toolbars). */
const ViewLabel = ({ sym, text }: { sym: 'cabinet' | 'grid' | 'list'; text: string }) => (
  <span className="parts-seg">
    <Sym name={sym} />
    <span className="parts-seg-text">{text}</span>
  </span>
);

function KindRow({ name, n, color }: { name: string; n: number; color?: string }) {
  return (
    <span className="parts-kind">
      {color && <i className="parts-dot" style={{ background: color }} aria-hidden />}
      <span className="parts-kind-name">{name}</span>
      <span className="parts-count">{n}</span>
    </span>
  );
}

function CabinetView(p: {
  selected: string | null;
  match: ((p: Part) => boolean) | null;
  dark: boolean;
  tron: boolean;
  tick: number;
  lite: boolean;
  reduced: boolean;
  active: boolean;
  onPick(id: string | null): void;
  onFail(): void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const cab = useRef<CabinetHandle | null>(null);
  const [loading, setLoading] = useState(true);
  const latest = useRef(p);
  latest.current = p;

  useEffect(() => {
    let live = true;
    import('@site/gl').then(
      ({ createCabinet }) => {
        if (!live || !host.current) return;
        const cur = latest.current;
        try {
          cab.current = createCabinet({
            host: host.current,
            parts: PARTS_BY_KIND,
            kinds: KINDS,
            look: { dark: cur.dark, tron: cur.tron, accent: rootToken('--os-accent') },
            lite: cur.lite,
            reducedMotion: cur.reduced,
            onPick: (id) => latest.current.onPick(id),
          });
          cab.current.select(cur.selected);
          cab.current.filter(cur.match);
          if (!cur.selected && !cur.match) cab.current.wave();
          setLoading(false);
        } catch {
          cur.onFail();
        }
      },
      () => live && latest.current.onFail(),
    );
    return () => {
      live = false;
      cab.current?.dispose();
      cab.current = null;
    };
  }, []);

  useEffect(() => {
    cab.current?.select(p.selected);
  }, [p.selected]);
  useEffect(() => {
    cab.current?.filter(p.match);
  }, [p.match]);
  useEffect(() => {
    cab.current?.setActive(p.active);
  }, [p.active]);
  useEffect(() => {
    cab.current?.setLook({ dark: p.dark, tron: p.tron, accent: rootToken('--os-accent') });
  }, [p.dark, p.tron, p.tick]);

  return (
    <div
      ref={host}
      className="parts-stage"
      tabIndex={0}
      role="group"
      aria-label="Parts cabinet. Arrow keys move between drawers, Enter opens one."
      onKeyDown={(e) => {
        if (cab.current?.key(e.nativeEvent)) e.preventDefault();
      }}
      onBlur={() => cab.current?.blur()}
    >
      {loading && <p className="os-hint parts-empty">Opening the cabinet…</p>}
    </div>
  );
}

function PartIcons({ parts, sel, onPick }: { parts: Part[]; sel: string | null; onPick(id: string | null): void }) {
  const grid = useRef<HTMLDivElement>(null);
  const move = (e: RKeyboardEvent, i: number) => {
    const tiles = [...(grid.current?.querySelectorAll<HTMLButtonElement>('.parts-tile') ?? [])];
    if (!tiles.length) return;
    const top = tiles[0].offsetTop;
    const cols = Math.max(
      1,
      tiles.findIndex((t) => t.offsetTop !== top) === -1 ? tiles.length : tiles.findIndex((t) => t.offsetTop !== top),
    );
    const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
    if (d === undefined) return;
    e.preventDefault();
    const n = tiles[Math.max(0, Math.min(tiles.length - 1, i + d))];
    n.focus();
    onPick(n.dataset.id ?? null);
  };
  return (
    <div className="parts-icons" ref={grid} role="listbox" aria-label="Parts">
      {parts.map((p, i) => (
        <button
          key={p.id}
          type="button"
          role="option"
          aria-selected={p.id === sel}
          className="parts-tile"
          data-id={p.id}
          data-wide={p.wide || undefined}
          tabIndex={p.id === sel || (!sel && i === 0) ? 0 : -1}
          onClick={() => onPick(p.id === sel ? null : p.id)}
          onKeyDown={(e) => move(e, i)}
        >
          <span className="parts-well">
            <Art part={p} k={0.5} fit />
          </span>
          <Tape part={p} />
          <span className="parts-tile-name">{p.name}</span>
        </button>
      ))}
    </div>
  );
}

function PartList({
  parts,
  sel,
  sort,
  setSort,
  onPick,
}: {
  parts: Part[];
  sel: string | null;
  sort: { key: SortKey; dir: 1 | -1 };
  setSort(s: { key: SortKey; dir: 1 | -1 }): void;
  onPick(id: string | null): void;
}) {
  const head = (key: SortKey, label: string, cls?: string) => (
    <th scope="col" className={cls} aria-sort={sort.key === key ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => setSort({ key, dir: sort.key === key ? (-sort.dir as 1 | -1) : 1 })}>
        {label}
        <span className="parts-sort" aria-hidden>
          {sort.key === key ? (sort.dir > 0 ? '▲' : '▼') : ''}
        </span>
      </button>
    </th>
  );
  return (
    <div className="parts-list">
      <table>
        <thead>
          <tr>
            {head('name', 'Name')}
            {head('kind', 'Kind')}
            {head('qty', 'Qty', 'num')}
            <th scope="col" className="gf">
              Good for
            </th>
          </tr>
        </thead>
        <tbody>
          {parts.map((p) => (
            <tr
              key={p.id}
              tabIndex={0}
              aria-selected={p.id === sel}
              onClick={() => onPick(p.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onPick(p.id);
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  const tr = (
                    e.key === 'ArrowDown' ? e.currentTarget.nextElementSibling : e.currentTarget.previousElementSibling
                  ) as HTMLElement | null;
                  tr?.focus();
                  tr?.click();
                }
              }}
            >
              <td>
                <span className="parts-name">
                  <Art part={p} k={0.25} fit className="parts-thumb" />
                  <span>{p.name}</span>
                </span>
              </td>
              <td>
                <Tape part={p} />
              </td>
              <td className="num">{p.qty}</td>
              <td className="gf">{p.uses}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Info({
  part,
  big,
  active,
  onBig,
  onClose,
  onStep,
  onKind,
  onCopyLink,
}: {
  part: Part | null;
  big: boolean;
  active: boolean;
  onBig(): void;
  onClose(): void;
  onStep(d: number): void;
  onKind(k: KindId): void;
  onCopyLink(): void;
}) {
  const body = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
    textRef.current?.scrollTo({ top: 0 });
  }, [part?.id]);
  const model = part && hasModel(part.model) ? part.model : null;
  const art = part && <Art part={part} k={big ? 2 : part.wide ? 1 : 1.5} fit={false} />;
  return (
    <aside className="parts-info" aria-label={part ? `${part.name} info` : 'Info'}>
      <div className="parts-info-bar">
        <span className="parts-info-title">
          {big && part ? (
            <>
              <Tape part={part} />
              <span className="parts-info-title-name">{part.name}</span>
            </>
          ) : (
            'Info'
          )}
        </span>
        {big && <ToolbarButton sym="link" aria-label="Copy link to this part" onClick={onCopyLink} />}
        {part && (
          <ToolbarButton
            sym={big ? 'collapse' : 'expand'}
            className="parts-big-btn"
            aria-label={big ? 'Make Info smaller' : 'Make Info bigger'}
            aria-pressed={big}
            onClick={onBig}
          />
        )}
        <ToolbarGroup label="Browse parts">
          <ToolbarButton sym="chevron-left" aria-label="Previous part" onClick={() => onStep(-1)} />
          <ToolbarButton sym="chevron-right" aria-label="Next part" onClick={() => onStep(1)} />
        </ToolbarGroup>
        <ToolbarButton className="parts-info-done" onClick={big ? onBig : onClose}>
          Done
        </ToolbarButton>
      </div>
      {part ? (
        <div className="parts-info-body" ref={body}>
          <div className="parts-info-art" data-wide={(part.wide && !model) || undefined} data-model={model ? '' : undefined}>
            {model ? (
              <ModelView
                model={model}
                label={part.name}
                wheel={big ? 'zoom' : 'modifier'}
                active={active}
                expanded={big}
                onExpand={onBig}
                fallback={art}
              />
            ) : (
              art
            )}
          </div>
          <div className="parts-info-text" ref={textRef} key={part.id} aria-live="polite">
            <div className="parts-info-head">
              <h2 className="parts-info-name">{part.name}</h2>
              <p className="parts-info-meta">
                <Tape part={part} />
                <button type="button" className="parts-chip" onClick={() => onKind(part.cat)}>
                  {KINDS[part.cat].n}
                </button>
                <span className="parts-qty">Qty {fmt(part.qty)}</span>
              </p>
            </div>
            <div className="parts-info-about">
              <section className="parts-sec">
                <h3>What it is</h3>
                <p>{part.what}</p>
              </section>
              <section className="parts-sec">
                <h3>Good for</h3>
                <p>{part.uses}</p>
              </section>
            </div>
            {part.specs.length > 0 && (
              <section className="parts-sec">
                <h3>Specs</h3>
                <dl className="parts-specs">
                  {part.specs.map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
            {part.note && (
              <section className="parts-sec parts-note" role="note">
                <h3>Good to know</h3>
                <p>{part.note}</p>
              </section>
            )}
            <p className="parts-info-foot">
              <Button onClick={onCopyLink}>
                <Sym name="link" /> Copy Link
              </Button>
            </p>
          </div>
        </div>
      ) : (
        <div className="parts-info-body parts-info-none">
          <div className="parts-info-art parts-skel-art" aria-hidden>
            <Sym name="cabinet" size={34} />
          </div>
          <h2 className="parts-none-title">No Part Selected</h2>
          <p className="parts-none-hint">
            Pick a drawer, an icon or a row to see what it is, what it’s good for and its specs.
          </p>
          <div className="parts-skel" aria-hidden>
            <i style={{ width: '42%' }} />
            <i style={{ width: '88%' }} />
            <i style={{ width: '70%' }} />
            <b />
          </div>
        </div>
      )}
    </aside>
  );
}

function InventorySheet({ onClose }: { onClose(): void }) {
  const [copied, setCopied] = useState('');
  const value = useMemo(inventoryText, []);
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    ta.current?.focus();
  }, []);
  return (
    <div
      className="parts-sheet-scrim"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="parts-sheet" role="dialog" aria-label="Inventory.txt">
        <div className="parts-sheet-head">
          <strong>Inventory.txt</strong>
          <span className="os-hint">
            {PARTS.length} parts · {value.length.toLocaleString('en-US')} characters
          </span>
        </div>
        <textarea
          ref={ta}
          className="parts-sheet-text"
          readOnly
          spellCheck={false}
          value={value}
          aria-label="The inventory as plain text"
        />
        <div className="parts-sheet-foot">
          <span className="os-hint">{copied}</span>
          <Button
            onClick={async () => {
              setCopied((await copy(value)) ? 'Copied.' : 'Select the text and copy it.');
            }}
          >
            Copy All
          </Button>
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
