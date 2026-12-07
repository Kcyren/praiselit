/** Side panels of the slide editor: the background library and the loop settings. */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus, Trash2, FolderOpen, FolderPlus, ChevronLeft, Pause, Play, Undo2, Redo2, Shuffle, Dices, Download, Loader2, Save,
  RotateCcw, Film, Search, Inbox, X, SlidersHorizontal, ChevronRight,
} from 'lucide-react';
import { BG_PRESETS, cssBackground, type SlideBackground } from '../lib/sets';
import { DESIGNS, LOOK_CATEGORIES, isLive, renderDesign } from '../lib/designs';
import { LOOPS, LOOP_CATEGORIES, defaultParams, exportLoopVideo, loopById, loopCount, renderLoopStill, type LoopParams } from '../lib/loops';
import { ShowMore, useLazyImage } from './LazyThumb';
import { fileBackground, useMedia, type MediaFile } from '../lib/media';
import { LoopCanvas } from './LoopCanvas';

type LibTab = 'loops' | 'looks' | 'files' | 'folders' | 'bins';

export const bgKey = (bg: SlideBackground): string =>
  bg.kind === 'image' ? `img:${bg.dataUrl.length}:${bg.dataUrl.slice(-40)}` : bg.kind === 'loop' ? `loop:${bg.id}:${JSON.stringify(bg.params)}` : bg.kind === 'video' ? `vid:${bg.id}` : JSON.stringify(bg);

export function bgLabel(bg: SlideBackground): string {
  switch (bg.kind) {
    case 'loop': return loopById(bg.id).name;
    case 'design': return DESIGNS.find((d) => d.id === bg.id)?.name ?? 'Design';
    case 'video': return bg.name ?? 'Video';
    case 'image': return 'Picture';
    case 'gradient': return 'Gradient';
    default: return 'Colour';
  }
}

/** Gallery of everything that can go behind the words. */
export function BackgroundLibrary({ current, onApply, onEditLoop, onAddFiles, onAddFolder, tab: initialTab = 'loops' }: {
  current: SlideBackground;
  onApply: (bg: SlideBackground, ink?: string) => void;
  onEditLoop: () => void;
  onAddFiles: () => void;
  onAddFolder: () => void;
  tab?: LibTab;
}) {
  const media = useMedia();
  useEffect(() => {
    if (!media.loaded) void media.load();
  }, [media]);
  const [tab, setTab] = useState<LibTab>(initialTab);
  useEffect(() => setTab(initialTab), [initialTab]);
  const [q, setQ] = useState('');
  const [size, setSize] = useState(130);
  const [cat, setCat] = useState<string>('All');
  const [lookCat, setLookCat] = useState<string>('All');
  const PAGE = 72;
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => setLimit(PAGE), [tab, cat, lookCat, q]);
  const [folder, setFolder] = useState<string | null>(null);
  const [openBin, setOpenBin] = useState<string | null>(null);
  const curKey = bgKey(current);
  const match = (s: string) => s.toLowerCase().includes(q.trim().toLowerCase());
  const loopList = useMemo(() => LOOPS.filter((l) => (cat === 'All' || l.cat === cat) && (match(l.name) || match(l.cat))), [cat, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const lookList = useMemo(() => DESIGNS.filter((d) => (lookCat === 'All' || (d.cat ?? 'Classic') === lookCat) && (match(d.name) || match(d.cat ?? 'Classic'))), [lookCat, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const grid = { gridTemplateColumns: `repeat(auto-fill, minmax(${size}px, 1fr))` };

  const folders = useMemo(() => {
    const m = new Map<string, MediaFile[]>();
    for (const f of media.files) if (f.folder) m.set(f.folder, [...(m.get(f.folder) ?? []), f]);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [media.files]);

  const fileTiles = (files: MediaFile[]) => (
    <div className="grid gap-2" style={grid}>
      {files.filter((f) => match(f.name)).map((f) => {
        const bg = fileBackground(f);
        return (
          <Tile key={f.id} label={f.name} img={f.thumb} badge={f.type === 'video' ? 'Video' : undefined} active={bgKey(bg) === curKey} onClick={() => onApply(bg, '#FFFFFF')}
            onRemove={() => confirm(`Remove “${f.name}” from My backgrounds?`) && void media.removeFile(f.id)} />
        );
      })}
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="sticky -top-3 z-10 -mx-3 px-3 pt-3 -mt-3 pb-2 bg-surface space-y-2 border-b border-line/40">
      <ChipRow>
        {([['loops', 'Loops'], ['looks', 'Looks'], ['files', 'My files'], ['folders', 'Folders'], ['bins', 'Bins']] as const).map(([v, l]) => (
          <button key={v} onClick={() => { setTab(v); setFolder(null); setOpenBin(null); }}
            className={`h-8 px-3 rounded-full text-[13px] font-medium shrink-0 transition ${tab === v ? 'bg-accent text-accent-ink' : 'bg-raised text-muted hover:text-ink'}`}>
            {l}
          </button>
        ))}
      </ChipRow>
      <div className="flex items-center gap-2">
        <label className="relative flex-1">
          <Search size={15} className="absolute left-2.5 top-2.5 text-muted" />
          <input className="input h-9 pl-8 text-sm" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
        </label>
        <input type="range" min={90} max={220} value={size} onChange={(e) => setSize(Number(e.target.value))} className="w-20 accent-[rgb(var(--accent))]" aria-label="Thumbnail size" title="Thumbnail size" />
      </div>
      {tab === 'loops' && (
        <ChipRow>
          {['All', ...LOOP_CATEGORIES].map((c) => (
            <button key={c} onClick={() => setCat(c)} className={`h-7 px-2.5 rounded-full text-xs border shrink-0 whitespace-nowrap transition ${cat === c ? 'border-accent text-accent bg-accent/10' : 'border-line/60 text-muted hover:text-ink'}`}>{c} <span className="opacity-60 tabular-nums">{loopCount(c)}</span></button>
          ))}
        </ChipRow>
      )}
      {tab === 'looks' && (
        <ChipRow>
          {['All', ...LOOK_CATEGORIES].map((c) => (
            <button key={c} onClick={() => setLookCat(c)} className={`h-7 px-2.5 rounded-full text-xs border shrink-0 whitespace-nowrap transition ${lookCat === c ? 'border-accent text-accent bg-accent/10' : 'border-line/60 text-muted hover:text-ink'}`}>
              {c} <span className="opacity-60 tabular-nums">{c === 'All' ? DESIGNS.length + BG_PRESETS.length : DESIGNS.filter((d) => (d.cat ?? 'Classic') === c).length + (c === 'Classic' ? BG_PRESETS.length : 0)}</span>
            </button>
          ))}
        </ChipRow>
      )}
      </div>

      {tab === 'loops' && (
        <>
          {media.presets.length > 0 && cat === 'All' && (
            <section>
              <h4 className="section-title mb-1.5">My loop presets</h4>
              <div className="grid gap-2" style={grid}>
                {media.presets.filter((p) => match(p.name)).map((p) => {
                  const bg: SlideBackground = { kind: 'loop', id: p.loopId, params: p.params };
                  return <LoopTile key={p.id} id={p.loopId} params={p.params} label={p.name} active={bgKey(bg) === curKey} onClick={() => onApply(bg, '#FFFFFF')} />;
                })}
              </div>
            </section>
          )}
          <div className="grid gap-2" style={grid}>
            {loopList.slice(0, limit).map((l) => {
              const on = current.kind === 'loop' && current.id === l.id;
              return (
                <LoopTile key={l.id} id={l.id} params={on && current.kind === 'loop' ? current.params : defaultParams(l.id)} label={l.name} sub={l.cat} active={on}
                  onClick={() => (on ? onEditLoop() : onApply({ kind: 'loop', id: l.id, params: defaultParams(l.id) }, '#FFFFFF'))} />
              );
            })}
          </div>
          <ShowMore shown={limit} total={loopList.length} onMore={() => setLimit((n) => n + PAGE * 2)} />
          {current.kind === 'loop' && (
            <button className="btn-soft w-full h-10 text-sm" onClick={onEditLoop}><SlidersHorizontal size={15} /> Adjust this loop</button>
          )}
        </>
      )}

      {tab === 'looks' && (
        <>
          <div className="grid gap-2" style={grid}>
            {(lookCat === 'All' || lookCat === 'Classic') && BG_PRESETS.filter((p) => match(p.name)).map((p) => (
              <Tile key={`p-${p.name}`} label={p.name} css={cssBackground(p.bg)} active={bgKey(p.bg) === curKey} onClick={() => onApply(p.bg, p.name === 'White' ? '#111111' : '#FFFFFF')} />
            ))}
            {lookList.slice(0, limit).map((d) => {
              const bg: SlideBackground = { kind: 'design', id: d.id };
              return <DesignTile key={d.id} id={d.id} label={d.name} badge={isLive(d.id) ? 'Moves' : undefined} active={bgKey(bg) === curKey} onClick={() => onApply(bg, d.text)} />;
            })}
          </div>
          <ShowMore shown={limit} total={lookList.length} onMore={() => setLimit((n) => n + PAGE * 2)} />
        </>
      )}

      {tab === 'files' && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-soft h-10 text-sm" onClick={onAddFiles}><Plus size={15} /> Pictures or videos</button>
            <button className="btn-soft h-10 text-sm" onClick={onAddFolder}><FolderPlus size={15} /> A whole folder</button>
          </div>
          {media.files.length === 0 ? (
            <Empty icon={<Film size={22} />} text="Add your own pictures and videos. They stay on this device." />
          ) : fileTiles(media.files)}
        </>
      )}

      {tab === 'folders' && (
        folder ? (
          <>
            <div className="flex items-center gap-2">
              <button className="btn-ghost h-9 px-2 text-sm" onClick={() => setFolder(null)}><ChevronLeft size={16} /> Folders</button>
              <span className="font-semibold truncate flex-1">{folder}</span>
              <button className="text-xs text-muted hover:text-ink" onClick={() => {
                const to = prompt('Rename folder', folder);
                if (to !== null) { void media.renameFolder(folder, to.trim()); setFolder(to.trim() || null); }
              }}>Rename</button>
            </div>
            {fileTiles(folders.find(([n]) => n === folder)?.[1] ?? [])}
          </>
        ) : (
          <>
            <button className="btn-soft w-full h-10 text-sm" onClick={onAddFolder}><FolderPlus size={15} /> Add a folder</button>
            {folders.length === 0 ? <Empty icon={<FolderOpen size={22} />} text="Folders you add show here, e.g. “Christmas”, “Easter”." /> : (
              <ul className="space-y-1.5">
                {folders.filter(([n]) => match(n)).map(([n, files]) => (
                  <li key={n}>
                    <button className="w-full card p-2 flex items-center gap-3 text-left hover:border-accent/50" onClick={() => setFolder(n)}>
                      <span className="h-10 w-16 rounded-md bg-cover bg-center shrink-0" style={{ backgroundImage: `url(${files[0]!.thumb})` }} />
                      <span className="flex-1 min-w-0">
                        <span className="block font-medium truncate">{n}</span>
                        <span className="block text-xs text-muted">{files.length} item{files.length === 1 ? '' : 's'}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )
      )}

      {tab === 'bins' && (
        openBin ? (() => {
          const bin = media.bins.find((b) => b.id === openBin);
          if (!bin) return null;
          return (
            <>
              <div className="flex items-center gap-2">
                <button className="btn-ghost h-9 px-2 text-sm" onClick={() => setOpenBin(null)}><ChevronLeft size={16} /> Bins</button>
                <span className="font-semibold truncate flex-1">{bin.name}</span>
                <button className="text-xs text-danger" onClick={() => { if (confirm(`Delete the bin “${bin.name}”?`)) { void media.removeBin(bin.id); setOpenBin(null); } }}>Delete bin</button>
              </div>
              <button className="btn-soft w-full h-10 text-sm" onClick={() => void media.addToBin(bin.id, { key: bgKey(current), label: bgLabel(current), bg: current })}>
                <Plus size={15} /> Add the current background
              </button>
              {bin.items.length === 0 ? <Empty icon={<Inbox size={22} />} text="Pick a background for the slide, then add it here." /> : (
                <div className="grid gap-2" style={grid}>
                  {bin.items.filter((i) => match(i.label)).map((i) =>
                    i.bg.kind === 'loop' ? (
                      <LoopTile key={i.key} id={i.bg.id} params={i.bg.params} label={i.label} active={i.key === curKey} onClick={() => onApply(i.bg, '#FFFFFF')} onRemove={() => void media.removeFromBin(bin.id, i.key)} />
                    ) : (
                      <Tile key={i.key} label={i.label} css={cssBackground(i.bg)} active={i.key === curKey} onClick={() => onApply(i.bg)} onRemove={() => void media.removeFromBin(bin.id, i.key)} />
                    ),
                  )}
                </div>
              )}
            </>
          );
        })() : (
          <>
            <button className="btn-soft w-full h-10 text-sm" onClick={async () => {
              const name = prompt('Name the bin, e.g. “Christmas”, “Youth night”');
              if (name?.trim()) setOpenBin((await media.addBin(name.trim())).id);
            }}><Plus size={15} /> New bin</button>
            {media.bins.length === 0 ? <Empty icon={<Inbox size={22} />} text="Bins keep your favourite backgrounds together for a season or event." /> : (
              <ul className="space-y-1.5">
                {media.bins.filter((b) => match(b.name)).map((b) => (
                  <li key={b.id}>
                    <button className="w-full card p-2 flex items-center gap-3 text-left hover:border-accent/50" onClick={() => setOpenBin(b.id)}>
                      <span className="h-10 w-16 rounded-md shrink-0 bg-raised" style={b.items[0] ? { background: cssBackground(b.items[0].bg) } : undefined} />
                      <span className="flex-1 min-w-0">
                        <span className="block font-medium truncate">{b.name}</span>
                        <span className="block text-xs text-muted">{b.items.length} background{b.items.length === 1 ? '' : 's'}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )
      )}
    </div>
  );
}

function Empty({ icon, text }: { icon: React.ReactNode; text: string }) {
  return <div className="text-center text-sm text-muted py-6 space-y-2"><div className="grid place-items-center">{icon}</div><p>{text}</p></div>;
}

function Tile({ label, img, css, badge, active, onClick, onRemove }: {
  label: string; img?: string; css?: string; badge?: string; active: boolean; onClick: () => void; onRemove?: () => void;
}) {
  return (
    <div className="relative group">
      <button onClick={onClick} className="w-full text-left" title={label}>
        <span className={`block aspect-video rounded-lg overflow-hidden ring-2 transition ${active ? 'ring-accent' : 'ring-line/40 group-hover:ring-accent/60'}`}
          style={css ? { background: css } : { background: `#111 center / cover no-repeat url(${img})` }} />
        <span className="block text-[11px] text-muted truncate mt-1">{label}</span>
      </button>
      {badge && <span className="absolute top-1 left-1 text-[9px] font-semibold uppercase tracking-wide bg-black/65 text-white px-1.5 py-0.5 rounded">{badge}</span>}
      {onRemove && (
        <button onClick={onRemove} aria-label={`Remove ${label}`} className="absolute top-1 right-1 h-6 w-6 rounded-md bg-black/65 text-white grid place-items-center opacity-100 sm:opacity-0 group-hover:opacity-100 transition">
          <X size={13} />
        </button>
      )}
    </div>
  );
}

/** One row of chips that scrolls sideways (mouse wheel too), with arrows when it overflows. */
function ChipRow({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ l: false, r: false });
  const check = () => {
    const el = ref.current;
    if (el) setEdge({ l: el.scrollLeft > 2, r: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
  };
  useEffect(() => {
    check();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) { el.scrollLeft += e.deltaY; e.preventDefault(); }
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => { ro.disconnect(); el.removeEventListener('wheel', wheel); };
  }, []);
  const nudge = (d: number) => ref.current?.scrollBy({ left: d * ref.current.clientWidth * 0.7, behavior: 'smooth' });
  return (
    <div className="relative">
      <div ref={ref} onScroll={check} className="flex gap-1 overflow-x-auto no-scrollbar">{children}</div>
      {edge.l && <button onClick={() => nudge(-1)} aria-label="Scroll left" className="absolute left-0 inset-y-0 w-7 grid place-items-center bg-gradient-to-r from-surface via-surface/90 to-transparent text-muted hover:text-ink"><ChevronLeft size={15} /></button>}
      {edge.r && <button onClick={() => nudge(1)} aria-label="Scroll right" className="absolute right-0 inset-y-0 w-7 grid place-items-center bg-gradient-to-l from-surface via-surface/90 to-transparent text-muted hover:text-ink"><ChevronRight size={15} /></button>}
    </div>
  );
}

/** A look's thumbnail, drawn when it scrolls near the screen. */
function DesignTile({ id, ...rest }: { id: string; label: string; badge?: string; active: boolean; onClick: () => void }) {
  const [ref, url] = useLazyImage(id, () => renderDesign(id, 320));
  return <div ref={ref}><Tile {...rest} css={url ? `center / cover no-repeat url(${url})` : '#1a1a1a'} /></div>;
}

/** A loop thumbnail: a still, which starts moving while hovered. */
function LoopTile({ id, params, label, sub, active, onClick, onRemove }: {
  id: string; params: LoopParams; label: string; sub?: string; active: boolean; onClick: () => void; onRemove?: () => void;
}) {
  const [hover, setHover] = useState(false);
  const [ref, still] = useLazyImage(`${id}:${JSON.stringify(params)}`, () => renderLoopStill(id, params, 320));
  return (
    <div ref={ref} className="relative group" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button onClick={onClick} className="w-full text-left" title={label}>
        <span className={`relative block aspect-video rounded-lg overflow-hidden ring-2 transition ${active ? 'ring-accent' : 'ring-line/40 group-hover:ring-accent/60'}`}
          style={{ background: still ? `#111 center / cover no-repeat url(${still})` : '#1a1a1a' }}>
          {hover && <LoopCanvas id={id} params={params} />}
        </span>
        <span className="block text-[11px] truncate mt-1"><span className="text-ink">{label}</span>{sub && <span className="text-muted"> · {sub}</span>}</span>
      </button>
      {active && <span className="absolute top-1 left-1 text-[9px] font-semibold uppercase bg-accent text-accent-ink px-1.5 py-0.5 rounded">In use · tap to adjust</span>}
      {onRemove && (
        <button onClick={onRemove} aria-label={`Remove ${label}`} className="absolute top-1 right-1 h-6 w-6 rounded-md bg-black/65 text-white grid place-items-center opacity-100 sm:opacity-0 group-hover:opacity-100 transition"><X size={13} /></button>
      )}
    </div>
  );
}

const PALETTES: [string, string, string][] = [
  ['#E53935', '#FF7043', '#120607'], ['#3D7BFF', '#9B5DE5', '#02040C'], ['#2EE6A6', '#7B61FF', '#020A14'], ['#F2B84B', '#FFE7B0', '#140C02'],
  ['#FF5FA2', '#38E8C6', '#5B3DF5'], ['#5AC8FA', '#AF52DE', '#050816'], ['#F72585', '#4CC9F0', '#0B0420'], ['#FFD166', '#EF476F', '#14102A'],
  ['#A9C7E8', '#3B5B85', '#0A1424'], ['#B8F2E6', '#5E6472', '#0B1A1A'], ['#F4A261', '#E76F51', '#1D1410'], ['#C3B1E1', '#8E7DBE', '#120E1F'],
  ['#9BE15D', '#00E3AE', '#04140C'], ['#FFFFFF', '#9CA3AF', '#0B0B0C'],
];

/** Settings for the loop on this slide: preview, presets, colours, motion, words, export. */
export function LoopSettings({ bg, words, onChange }: {
  bg: Extract<SlideBackground, { kind: 'loop' }>;
  /** Words shown over the preview. */
  words: string;
  onChange: (bg: Extract<SlideBackground, { kind: 'loop' }>) => void;
}) {
  const media = useMedia();
  useEffect(() => {
    if (!media.loaded) void media.load();
  }, [media]);
  const [id, setId] = useState(bg.id);
  const [p, setP] = useState<LoopParams>(bg.params);
  const [paused, setPaused] = useState(false);
  const [preview, setPreview] = useState(words);
  const hist = useRef<{ past: LoopParams[]; future: LoopParams[] }>({ past: [], future: [] });
  const [, bump] = useState(0);
  const [presetId, setPresetId] = useState('');
  const [name, setName] = useState('');
  const [len, setLen] = useState(20);
  const [hd, setHd] = useState(true);
  const [rec, setRec] = useState<number | null>(null);
  const def = loopById(id);

  // Follow the slide when it changes from outside (another slide picked, undo…).
  useEffect(() => {
    setId(bg.id);
    setP(bg.params);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bgKey(bg)]);
  useEffect(() => setPreview(words), [words]);

  // Save to the slide shortly after the last change (one undo step per adjustment).
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const commit = (nextId: string, next: LoopParams) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onChange({ kind: 'loop', id: nextId, params: next }), 300);
  };
  const change = (patch: Partial<LoopParams>, record = true) => {
    if (record) {
      hist.current.past.push(p);
      hist.current.future = [];
      bump((n) => n + 1);
    }
    const next = { ...p, ...patch };
    setP(next);
    commit(id, next);
  };
  const undo = () => {
    const prev = hist.current.past.pop();
    if (!prev) return;
    hist.current.future.push(p);
    setP(prev);
    commit(id, prev);
    bump((n) => n + 1);
  };
  const redo = () => {
    const nx = hist.current.future.pop();
    if (!nx) return;
    hist.current.past.push(p);
    setP(nx);
    commit(id, nx);
    bump((n) => n + 1);
  };
  const presets = media.presets.filter((x) => x.loopId === id);
  const slider = (label: string, k: 'speed' | 'intensity' | 'brightness' | 'vignette', min: number, max: number, step: number, unit = '') => (
    <label className="grid grid-cols-[72px_1fr_40px] items-center gap-2 text-sm">
      <span className="text-muted">{label}</span>
      <input type="range" min={min} max={max} step={step} value={p[k]} className="accent-[rgb(var(--accent))]"
        onPointerDown={() => { hist.current.past.push(p); hist.current.future = []; bump((n) => n + 1); }}
        onChange={(e) => change({ [k]: Number(e.target.value) } as Partial<LoopParams>, false)} />
      <span className="text-right tabular-nums text-xs">{p[k].toFixed(step < 0.1 ? 2 : 1)}{unit}</span>
    </label>
  );

  return (
    <div className="space-y-4">
      {/* Preview */}
      <div className="relative aspect-video rounded-xl overflow-hidden bg-black shadow-lg">
        <LoopCanvas id={id} params={p} paused={paused} />
        <div className="absolute inset-0 grid place-items-center p-3 pointer-events-none">
          <span className="text-white font-extrabold text-center leading-tight drop-shadow-[0_2px_6px_rgba(0,0,0,.7)]" style={{ fontSize: 'clamp(14px, 4.5cqw, 34px)' }}>{preview}</span>
        </div>
      </div>
      <div className="flex items-center gap-1.5 flex-wrap">
        <button className="btn-soft h-9 px-3 text-sm" onClick={() => setPaused((v) => !v)}>{paused ? <Play size={15} /> : <Pause size={15} />} {paused ? 'Play' : 'Pause'}</button>
        <button className="btn-soft h-9 w-9 p-0" onClick={undo} disabled={!hist.current.past.length} aria-label="Undo"><Undo2 size={15} /></button>
        <button className="btn-soft h-9 w-9 p-0" onClick={redo} disabled={!hist.current.future.length} aria-label="Redo"><Redo2 size={15} /></button>
        <button className="btn-soft h-9 px-3 text-sm" onClick={() => change({ seed: p.seed + 1 })} title="New random pattern"><Dices size={15} /> New pattern</button>
      </div>
      <label className="block text-sm">
        <span className="text-muted">Words in the preview</span>
        <input className="input h-9 mt-1 text-sm" value={preview} onChange={(e) => setPreview(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
      </label>

      {/* Loop */}
      <section className="space-y-2">
        <h4 className="section-title">Loop</h4>
        <select className="input h-10 text-sm" value={id} onChange={(e) => {
          const nid = e.target.value;
          const d = defaultParams(nid);
          const next = { ...p, main: d.main, accent: d.accent, bg: d.bg, text: d.text ?? p.text };
          hist.current.past.push(p);
          setId(nid);
          setP(next);
          commit(nid, next);
        }}>
          {LOOP_CATEGORIES.map((c) => (
            <optgroup key={c} label={c}>{LOOPS.filter((l) => l.cat === c && (!l.base || l.id === id)).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>
          ))}
        </select>
        <p className="text-xs text-muted">{def.desc}</p>
      </section>

      {/* Presets */}
      <section className="space-y-2">
        <h4 className="section-title">Presets</h4>
        <select className="input h-10 text-sm" value={presetId} onChange={(e) => {
          const pr = presets.find((x) => x.id === e.target.value);
          setPresetId(e.target.value);
          if (pr) { setName(pr.name); change(pr.params); }
        }}>
          <option value="">Saved presets ({presets.length})</option>
          {presets.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <div className="flex gap-2">
          <input className="input h-9 text-sm" placeholder="Name for a new preset" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
          <button className="btn-soft h-9 px-3 text-sm shrink-0" disabled={!name.trim()} onClick={async () => setPresetId((await media.savePreset({ loopId: id, name: name.trim(), params: p })).id)}><Save size={14} /> Save</button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button className="btn-soft h-9 text-sm" disabled={!presetId} onClick={() => { const pr = presets.find((x) => x.id === presetId); if (pr) void media.savePreset({ ...pr, name: name.trim() || pr.name, params: p }); }}>Update</button>
          <button className="btn-soft h-9 text-sm" disabled={!presetId} onClick={() => { void media.removePreset(presetId); setPresetId(''); setName(''); }}><Trash2 size={14} /> Delete</button>
          <button className="btn-soft h-9 text-sm" onClick={() => change({ ...defaultParams(id), seed: p.seed })}><RotateCcw size={14} /> Reset</button>
        </div>
      </section>

      {/* Colours */}
      <section className="space-y-2">
        <h4 className="section-title">Colours</h4>
        {([['main', 'Main'], ['accent', 'Accent'], ['bg', 'Background']] as const).map(([k, l]) => (
          <label key={k} className="flex items-center justify-between text-sm">
            <span className="text-muted">{l}</span>
            <span className="flex items-center gap-2">
              <span className="font-mono text-xs uppercase text-muted">{p[k]}</span>
              <input type="color" value={p[k]} className="h-8 w-12 rounded bg-transparent cursor-pointer"
                onFocus={() => { hist.current.past.push(p); bump((n) => n + 1); }}
                onChange={(e) => change({ [k]: e.target.value } as Partial<LoopParams>, false)} />
            </span>
          </label>
        ))}
        <button className="btn-soft w-full h-9 text-sm" onClick={() => {
          const [main, accent, b] = PALETTES[Math.floor(Math.random() * PALETTES.length)]!;
          change({ main, accent, bg: b });
        }}><Shuffle size={15} /> Shuffle colours</button>
      </section>

      {/* Motion */}
      <section className="space-y-2">
        <h4 className="section-title">Motion</h4>
        {slider('Speed', 'speed', 0.25, 3, 0.05, '×')}
        {slider('Intensity', 'intensity', 0, 2, 0.05)}
        {slider('Brightness', 'brightness', 0.3, 1.8, 0.05)}
        {slider('Vignette', 'vignette', 0, 1, 0.05)}
      </section>

      {def.cat === 'Typography' && (
        <section className="space-y-2">
          <h4 className="section-title">Words in the loop</h4>
          <p className="text-xs text-muted">Put a <b>/</b> between phrases to show them one after another.</p>
          <input className="input h-10 text-sm" value={p.text ?? ''} placeholder="e.g. HOLY SPIRIT / SET ON FIRE" onChange={(e) => change({ text: e.target.value }, false)}
            onFocus={() => { hist.current.past.push(p); bump((n) => n + 1); }} onKeyDown={(e) => e.stopPropagation()} />
        </section>
      )}

      {/* Export */}
      <section className="space-y-2">
        <h4 className="section-title">Save as a video</h4>
        <div className="grid grid-cols-2 gap-2">
          <select className="input h-9 text-sm" value={len} onChange={(e) => setLen(Number(e.target.value))} aria-label="Length">
            {[10, 20, 30, 60].map((s) => <option key={s} value={s}>{s} seconds</option>)}
          </select>
          <select className="input h-9 text-sm" value={hd ? '1080' : '720'} onChange={(e) => setHd(e.target.value === '1080')} aria-label="Quality">
            <option value="1080">1080p (HD)</option>
            <option value="720">720p (smaller)</option>
          </select>
        </div>
        <button className="btn-primary w-full h-10 text-sm" disabled={rec !== null} onClick={async () => {
          setRec(0);
          try {
            const blob = await exportLoopVideo(id, p, len, (f) => setRec(f), hd ? 1920 : 1280);
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `${def.name} loop.webm`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 5000);
          } catch (e) {
            alert(e instanceof Error ? e.message : String(e));
          } finally {
            setRec(null);
          }
        }}>
          {rec !== null ? <><Loader2 size={15} className="animate-spin" /> Recording… {Math.round(rec * 100)}%</> : <><Download size={15} /> Export loop (.webm)</>}
        </button>
        <p className="text-xs text-muted">Records in real time, so a 20-second loop takes 20 seconds. Plays in other presentation apps and video players.</p>
      </section>
    </div>
  );
}
