import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Upload, Music, Trash2, ImageIcon, Plus, Check, Camera, Folder, FolderPlus } from 'lucide-react';
import { useEditor, listProjects, flushSave } from '../../lib/create/store';
import { drawLayer, renderThumb } from '../../lib/create/render';
import { GRAPHIC_COLLECTIONS, graphicAspect, graphics, paintGraphic, searchGraphics, type Graphic } from '../../lib/create/graphics';
import { elements, ELEMENT_CATS, framePatch, templates, templateScenes, textStyles, type ElementItem } from '../../lib/create/library';
import { FORMATS, newImage, newText, type Layer, type Project, type SceneBg } from '../../lib/create/model';
import { LOOPS, LOOP_CATEGORIES, defaultParams, renderLoopStill } from '../../lib/loops';
import { DESIGNS, renderDesign } from '../../lib/designs';
import { useMedia } from '../../lib/media';
import { compressImage } from '../../lib/sets';
import { Row, Slider } from './Inspector';

export type PanelId = 'templates' | 'elements' | 'text' | 'backgrounds' | 'uploads' | 'audio' | 'projects';

// ------------------------------------------------------------------ lazy previews

/** Previews are drawn one at a time, only when they scroll into view. */
const thumbCache = new Map<string, string>();
const queue: (() => void)[] = [];
let busy = false;
function pump() {
  if (busy) return;
  const job = queue.shift();
  if (!job) return;
  busy = true;
  setTimeout(() => {
    try {
      job();
    } finally {
      busy = false;
      pump();
    }
  }, 0);
}
export function LazyThumb({ id, make, className, alt, contain }: { id: string; make: () => string; className?: string; alt: string; contain?: boolean }) {
  const [src, setSrc] = useState(() => thumbCache.get(id));
  const ref = useRef<HTMLDivElement>(null);
  const makeRef = useRef(make);
  makeRef.current = make;
  useEffect(() => {
    if (src || !ref.current) return;
    let live = true;
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      queue.push(() => {
        if (!live) return;
        let url = thumbCache.get(id);
        if (!url) {
          try {
            url = makeRef.current();
          } catch {
            url = '';
          }
          thumbCache.set(id, url);
        }
        setSrc(url);
      });
      pump();
    }, { rootMargin: '200px' });
    io.observe(ref.current);
    return () => {
      live = false;
      io.disconnect();
    };
  }, [id, src]);
  return (
    <div ref={ref} className={`bg-raised overflow-hidden ${className ?? ''}`}>
      {src ? <img src={src} alt={alt} className={`w-full h-full ${contain ? "object-contain" : "object-cover"}`} draggable={false} /> : <div className="w-full h-full animate-pulse bg-line/40" />}
    </div>
  );
}
const FAKE = { w: 200, h: 200 } as Project;
export function layerThumb(l: Layer, dark = true) {
  const c = document.createElement('canvas');
  c.width = c.height = 200;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = dark ? '#1F2937' : '#F3F4F6';
  ctx.fillRect(0, 0, 200, 200);
  drawLayer(ctx, FAKE, l, 1);
  return c.toDataURL('image/png');
}

function Grid({ children, cols = 3 }: { children: React.ReactNode; cols?: 2 | 3 | 4 }) {
  return <div className={`grid gap-2 ${cols === 2 ? 'grid-cols-2' : cols === 4 ? 'grid-cols-4' : 'grid-cols-3'}`}>{children}</div>;
}
export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="flex items-center gap-2 input h-11 rounded-2xl">
      <Search size={16} className="text-muted shrink-0" />
      <input className="flex-1 bg-transparent outline-none" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </label>
  );
}
export function MoreButton({ shown, total, onMore }: { shown: number; total: number; onMore: () => void }) {
  if (shown >= total) return null;
  return <button type="button" className="btn-soft w-full h-10 text-sm mt-2" onClick={onMore}>Show more ({total - shown} left)</button>;
}

// ------------------------------------------------------------------ helpers that add things

export function currentScene() {
  const st = useEditor.getState();
  const p = st.project!;
  return p.scenes.find((s) => s.id === st.sceneId) ?? p.scenes[0]!;
}
function loadSize(src: string) {
  return new Promise<{ w: number; h: number }>((res) => {
    const im = new Image();
    im.onload = () => res({ w: im.naturalWidth, h: im.naturalHeight });
    im.onerror = () => res({ w: 800, h: 600 });
    im.src = src;
  });
}
export async function addPicture(src: string, patch: Partial<Layer> = {}) {
  const st = useEditor.getState();
  const p = st.project!;
  const { w, h } = await loadSize(src);
  const l = { ...newImage(p, currentScene().duration, src, w, h), ...patch } as Layer;
  if ('radius' in patch && (patch as { radius: number }).radius >= 9999) {
    const s = Math.min(l.w, l.h);
    Object.assign(l, { w: s, h: s });
  }
  st.addLayer(l);
}
function setBackground(bg: SceneBg, all = false) {
  const st = useEditor.getState();
  const p = st.project!;
  if (all) st.commit({ ...p, scenes: p.scenes.map((s) => ({ ...s, background: bg })) });
  else st.patchScene(st.sceneId, { background: bg });
}

// ------------------------------------------------------------------ Templates

function TemplatesPanel() {
  const project = useEditor((s) => s.project)!;
  const [q, setQ] = useState('');
  const [fmt, setFmt] = useState<string>('all');
  const [orient, setOrient] = useState<'any' | 'portrait' | 'landscape' | 'square'>('any');
  const [n, setN] = useState(24);
  const all = templates();
  const shapeOf = (f: string) => { const x = FORMATS.find((y) => y.id === f); return !x ? 'any' : x.w === x.h ? 'square' : x.w > x.h ? 'landscape' : 'portrait'; };
  const list = all.filter((t) => (fmt === 'all' || t.format === fmt) && (orient === 'any' || shapeOf(t.format) === orient) && `${t.name} ${t.desc}`.toLowerCase().includes(q.toLowerCase()));
  const use = (t: (typeof all)[number]) => {
    const st = useEditor.getState();
    const p = st.project!;
    const scenes = templateScenes(t, p);
    const blank = p.scenes.length === 1 && p.scenes[0]!.layers.length === 0;
    st.commit({ ...p, scenes: blank ? scenes : [...p.scenes, ...scenes] });
    st.selectScene(scenes[0]!.id);
  };
  return (
    <div className="space-y-3">
      <SearchBox value={q} onChange={setQ} placeholder="Search templates" />
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {[['all', 'All'], ...Array.from(new Set(all.map((t) => t.format))).map((f) => [f, FORMATS.find((x) => x.id === f)?.name ?? f])].map(([id, name]) => (
          <button type="button" key={id} className={`chip shrink-0 ${fmt === id ? 'chip-on' : ''}`} onClick={() => setFmt(id!)}>{name}</button>
        ))}
      </div>
      <div className="flex gap-1.5">
        {(['any', 'portrait', 'landscape', 'square'] as const).map((o) => <button type="button" key={o} className={`chip text-[12px] ${orient === o ? 'chip-on' : ''}`} onClick={() => { setOrient(o); setN(24); }}>{o === 'any' ? 'Any shape' : o[0]!.toUpperCase() + o.slice(1)}</button>)}
      </div>
      <p className="text-xs text-muted">Tapping a template adds its pages {project.scenes.length === 1 && !project.scenes[0]!.layers.length ? '(replaces this empty page)' : 'after your pages'}, fitted to this size. Undo brings back what you had.</p>
      <Grid cols={2}>
        {list.slice(0, n).map((t) => (
          <button type="button" key={t.id} className="text-left group" onClick={() => use(t)}>
            <LazyThumb id={`tpl:${t.id}`} make={() => renderThumb(t.make(), 240)} alt={t.name} contain className="rounded-xl aspect-square ring-1 ring-line group-hover:ring-accent bg-black/40" />
            <div className="text-xs font-semibold mt-1 truncate">{t.name}</div>
            <div className="text-[11px] text-muted truncate">{FORMATS.find((f) => f.id === t.format)?.name}</div>
          </button>
        ))}
      </Grid>
      {!list.length && <p className="text-sm text-muted">No templates match.</p>}
      <MoreButton shown={n} total={list.length} onMore={() => setN((x) => x + 24)} />
    </div>
  );
}

// ------------------------------------------------------------------ Elements

const RECENT_KEY = 'psalter.create.recentElements';
const recentIds = (): string[] => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]'); } catch { return []; } };
function remember(id: string) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...recentIds().filter((x) => x !== id)].slice(0, 16))); } catch { /* full */ }
}
const QUICK = ['God', 'heaven', 'cross', 'dove', 'flowers', 'leaves', 'easter', 'christmas', 'music', 'praying hands', 'gold', 'clouds', 'fire', 'love'];

/** Adds a painted graphic as a picture, at its own shape. */
export function addGraphic(id: string) {
  const st = useEditor.getState();
  const p = st.project!;
  const a = graphicAspect(id);
  const l = newImage(p, currentScene().duration, `art:${id}`, 1000, 1000 / a);
  st.addLayer({ ...l, fit: 'contain', name: graphics().find((g) => g.id === id)?.collection ?? 'Graphic' } as Layer);
}
function GraphicThumb({ g, onAdd, wide }: { g: Graphic; onAdd: () => void; wide?: boolean }) {
  return (
    <button type="button" title={g.collection} onClick={onAdd} className={`group shrink-0 ${wide ? 'w-[104px]' : ''}`}>
      <LazyThumb id={`gr:${g.id}`} make={() => paintGraphic(g.id, 260).toDataURL('image/png')} alt={g.collection} contain className="rounded-xl aspect-square p-1.5 bg-raised/60 ring-1 ring-transparent group-hover:ring-accent" />
    </button>
  );
}
/** One collection: a row you can scroll sideways, with See all. */
function Row4({ title, onAll, children }: { title: string; onAll: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <section className="space-y-1.5">
      <div className="flex items-center"><h3 className="text-[14px] font-semibold flex-1">{title}</h3><button type="button" className="text-[12px] font-semibold text-muted hover:text-ink" onClick={onAll}>See all</button></div>
      <div className="relative">
        <div ref={ref} className="flex gap-2 overflow-x-auto no-scrollbar scroll-smooth">{children}</div>
        <button type="button" aria-label="More" className="absolute right-0 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-surface shadow-lift grid place-items-center text-ink" onClick={() => ref.current?.scrollBy({ left: 240 })}>›</button>
      </div>
    </section>
  );
}
type Browse = { id: string; label: string; icon: string; tint: string };
const BROWSE: Browse[] = [
  { id: 'graphics', label: 'Graphics', icon: '🌻', tint: 'from-orange-400 to-rose-400' },
  { id: 'Shapes', label: 'Shapes', icon: '🔷', tint: 'from-cyan-400 to-violet-400' },
  { id: 'Concert', label: 'Concert', icon: '🎵', tint: 'from-fuchsia-500 to-indigo-500' },
  { id: 'Symbols', label: 'Symbols', icon: '✝️', tint: 'from-amber-300 to-yellow-600' },
  { id: 'Flowers', label: 'Flat flowers', icon: '🌸', tint: 'from-pink-300 to-rose-500' },
  { id: 'Frames', label: 'Frames', icon: '🖼️', tint: 'from-emerald-400 to-teal-500' },
  { id: 'Badges', label: 'Badges', icon: '🏅', tint: 'from-yellow-300 to-orange-500' },
  { id: 'Lines', label: 'Lines', icon: '〰️', tint: 'from-slate-300 to-slate-500' },
  { id: 'QR codes', label: 'QR codes', icon: '🔳', tint: 'from-zinc-400 to-zinc-700' },
];

function ElementsPanel() {
  const [q, setQ] = useState('');
  /** '' = home, 'graphics' = all collections, a collection name, or a shape category. */
  const [view, setView] = useState('');
  const [n, setN] = useState(48);
  const [recent, setRecent] = useState(recentIds);
  const picker = useRef<HTMLInputElement>(null);
  const frame = useRef<string>('');
  const all = elements();
  const gall = graphics();
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const byId = useMemo(() => new Map(all.map((e) => [e.id, e])), [all]);
  const gById = useMemo(() => new Map(gall.map((g) => [g.id, g])), [gall]);
  const add = (e: ElementItem) => {
    remember(e.id);
    setRecent(recentIds());
    if (e.needsImage) {
      frame.current = e.id;
      picker.current?.click();
      return;
    }
    const st = useEditor.getState();
    st.addLayer({ ...e.make(st.project!, currentScene().duration), id: crypto.randomUUID?.() ?? String(Math.random()) } as Layer);
  };
  const addG = (g: Graphic) => { remember(`g:${g.id}`); setRecent(recentIds()); addGraphic(g.id); };
  const thumb = (e: ElementItem) => (
    <button type="button" key={e.id} title={e.name} onClick={() => add(e)} className="group">
      <LazyThumb id={`el:${e.id}`} make={() => layerThumb(e.preview, !e.id.includes('black') && !e.id.includes('navy'))} alt={e.name} className="rounded-xl aspect-square ring-1 ring-line group-hover:ring-accent" />
    </button>
  );
  const go = (v: string) => { setView(v); setN(48); };
  const isShapeCat = (ELEMENT_CATS as string[]).includes(view);

  // ---- search: graphics first, then shapes; never an empty page
  const gHits = useMemo(() => (words.length ? searchGraphics(q) : []), [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const sHits = words.length ? all.filter((e) => words.every((w) => e.tags.includes(w))) : [];
  const header = (
    <div className="space-y-2">
      {view && !words.length && (
        <button type="button" className="flex items-center gap-2 text-[15px] font-semibold" onClick={() => go(view === 'graphics' || isShapeCat ? '' : 'graphics')}><span className="text-lg">←</span> {view === 'graphics' ? 'Graphics' : view}</button>
      )}
      <SearchBox value={q} onChange={(v) => { setQ(v); setN(48); }} placeholder="Search elements" />
    </div>
  );
  const picInput = (
    <input ref={picker} type="file" accept="image/*" hidden onChange={async (ev) => { const f = ev.target.files?.[0]; ev.target.value = ''; if (f) await addPicture(await compressImage(f), framePatch(frame.current)); }} />
  );

  if (words.length) {
    const fallback = !gHits.length && !sHits.length;
    const shownG = fallback ? gall.filter((_, i) => i % 9 === 0) : gHits;
    return (
      <div className="space-y-3">
        {header}
        {picInput}
        {fallback && <p className="text-[12px] text-muted">No exact matches for “{q}”. Here are graphics you might like; try words like God, heaven, cross, flowers or music.</p>}
        {!!shownG.length && (
          <>
            {!fallback && <h3 className="text-[13px] font-semibold">Graphics <span className="text-muted font-normal">· {shownG.length}</span></h3>}
            <div className="grid grid-cols-3 gap-2">{shownG.slice(0, n).map((g) => <GraphicThumb key={g.id} g={g} onAdd={() => addG(g)} />)}</div>
            <MoreButton shown={n} total={shownG.length} onMore={() => setN((x) => x + 48)} />
          </>
        )}
        {!!sHits.length && (
          <>
            <h3 className="text-[13px] font-semibold pt-1">Shapes & symbols <span className="text-muted font-normal">· {sHits.length}</span></h3>
            <Grid cols={4}>{sHits.slice(0, 48).map(thumb)}</Grid>
          </>
        )}
      </div>
    );
  }

  // ---- one collection, or one shape category
  if (view && view !== 'graphics') {
    const list = isShapeCat ? all.filter((e) => e.cat === view) : gall.filter((g) => g.collection === view);
    return (
      <div className="space-y-3">
        {header}
        {picInput}
        {isShapeCat ? <Grid cols={4}>{(list as ElementItem[]).slice(0, n).map(thumb)}</Grid> : <div className="grid grid-cols-3 gap-2">{(list as Graphic[]).slice(0, n).map((g) => <GraphicThumb key={g.id} g={g} onAdd={() => addG(g)} />)}</div>}
        <MoreButton shown={n} total={list.length} onMore={() => setN((x) => x + 48)} />
      </div>
    );
  }

  // ---- all graphics collections, or home
  const collections = (
    <>
      {GRAPHIC_COLLECTIONS.map((name) => (
        <Row4 key={name} title={name} onAll={() => go(name)}>
          {gall.filter((g) => g.collection === name).slice(0, 8).map((g) => <GraphicThumb key={g.id} g={g} wide onAdd={() => addG(g)} />)}
        </Row4>
      ))}
    </>
  );
  if (view === 'graphics') return <div className="space-y-4">{header}{collections}</div>;
  const rec = recent.map((id) => (id.startsWith('g:') ? gById.get(id.slice(2)) : byId.get(id))).filter(Boolean).slice(0, 8);
  return (
    <div className="space-y-4">
      {header}
      {picInput}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {QUICK.map((w) => <button type="button" key={w} className="chip shrink-0 text-[12px]" onClick={() => setQ(w)}>{w}</button>)}
      </div>
      {!!rec.length && (
        <Row4 title="Recently used" onAll={() => { localStorage.removeItem(RECENT_KEY); setRecent([]); }}>
          {rec.map((x) => ('collection' in x! ? <GraphicThumb key={x.id} g={x as Graphic} wide onAdd={() => addG(x as Graphic)} /> : <div key={x!.id} className="w-[104px] shrink-0">{thumb(x as ElementItem)}</div>))}
        </Row4>
      )}
      <section className="space-y-2">
        <h3 className="text-[14px] font-semibold">Browse categories</h3>
        <div className="grid grid-cols-3 gap-x-2 gap-y-3">
          {BROWSE.map((b) => (
            <button type="button" key={b.id} className="flex flex-col items-center gap-1 group" onClick={() => go(b.id)}>
              <span className={`h-16 w-16 rounded-2xl bg-gradient-to-br ${b.tint} grid place-items-center text-3xl shadow-soft group-hover:-translate-y-0.5 transition`}>{b.icon}</span>
              <span className="text-[12px]">{b.label}</span>
            </button>
          ))}
        </div>
      </section>
      {collections}
      <p className="text-xs text-muted">{gall.length} graphics and {all.length} shapes, all made for this app.</p>
    </div>
  );
}

// ------------------------------------------------------------------ Text

/** A small number in the corner that shows each page's own number ({page} and {pages} are filled in when drawn). */
function addPageNumber(text: string) {
  const st = useEditor.getState();
  const p = st.project!;
  const s = Math.min(p.w, p.h);
  const l = newText(p, currentScene().duration, { text, size: Math.round(s * 0.035), weight: 600, color: '#888888', name: 'Page number', anim: { in: 'none', out: 'none', inDur: 0.5, outDur: 0.5 } });
  st.addLayer({ ...l, x: p.w - l.w / 2 - s * 0.04, y: p.h - s * 0.06, align: 'right' } as Layer);
}

function TextPanel() {
  const [n, setN] = useState(24);
  const styles = useMemo(() => textStyles(), []);
  const add = (make: (typeof styles)[number]['make']) => {
    const st = useEditor.getState();
    const layers = make(st.project!, currentScene().duration);
    layers.forEach((l) => st.addLayer(l));
  };
  return (
    <div className="space-y-3">
      <button type="button" className="btn-primary w-full h-11" onClick={() => add(styles[0]!.make)}><Plus size={18} /> Add a text box</button>
      <div className="space-y-2">
        <button type="button" className="card w-full text-left px-4 py-3 text-2xl font-extrabold" onClick={() => add(styles[0]!.make)}>Add a heading</button>
        <button type="button" className="card w-full text-left px-4 py-3 text-lg font-semibold" onClick={() => add(styles[1]!.make)}>Add a subheading</button>
        <button type="button" className="card w-full text-left px-4 py-3 text-sm" onClick={() => add(styles[2]!.make)}>Add a little bit of body text</button>
      </div>
      <h3 className="section-title pt-2">Dynamic text</h3>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="card px-3 py-3 text-left" onClick={() => addPageNumber('{page}')}>
          <div className="text-xl font-bold">1 2 3</div><div className="text-[11px] text-muted">Page numbers</div>
        </button>
        <button type="button" className="card px-3 py-3 text-left" onClick={() => addPageNumber('Page {page} of {pages}')}>
          <div className="text-sm font-bold">Page 1 of 3</div><div className="text-[11px] text-muted">Page of total</div>
        </button>
      </div>
      <h3 className="section-title pt-2">Font combinations</h3>
      <Grid cols={2}>
        {styles.slice(3, 3 + n).map((s) => (
          <button type="button" key={s.id} title={s.name} onClick={() => add(s.make)} className="group text-left">
            <LazyThumb
              id={`txt:${s.id}`}
              alt={s.name}
              className="rounded-xl aspect-[4/3] ring-1 ring-line group-hover:ring-accent"
              make={() => {
                const c = document.createElement('canvas');
                c.width = 320;
                c.height = 240;
                const ctx = c.getContext('2d')!;
                ctx.fillStyle = '#111827';
                ctx.fillRect(0, 0, 320, 240);
                const p = { w: 320, h: 240 } as Project;
                for (const l of s.make(p, 5)) drawLayer(ctx, p, { ...l, anim: { ...l.anim, in: 'none' } }, 3);
                return c.toDataURL('image/png');
              }}
            />
            <div className="text-[11px] text-muted mt-1 truncate">{s.name}</div>
          </button>
        ))}
      </Grid>
      <MoreButton shown={n} total={styles.length - 3} onMore={() => setN((x) => x + 24)} />
    </div>
  );
}

// ------------------------------------------------------------------ Backgrounds

const SWATCHES = ['#000000', '#FFFFFF', '#0E1A33', '#14233D', '#1F2937', '#3B1C5A', '#7B5CFF', '#1FA2FF', '#10B981', '#D4A64A', '#FF5A1F', '#D7263D', '#FF5C8A', '#F5E6C8', '#FFF5F7', '#E6DCFF'];
const GRADIENTS: [string, string, number][] = [
  ['#14233D', '#3B1C5A', 160], ['#0B1530', '#1FA2FF', 180], ['#FF7A59', '#FFD166', 135], ['#F72585', '#7209B7', 135], ['#00F5A0', '#00D9F5', 120],
  ['#FFFDF7', '#F3E9D2', 160], ['#FFF5F7', '#F8DCE3', 160], ['#F5F9FF', '#D6E4FF', 160], ['#1A1206', '#D4A64A', 180], ['#000000', '#434343', 180],
  ['#2E5BFF', '#8EC5FF', 150], ['#FF4500', '#FFD700', 160],
];
function BackgroundsPanel() {
  const project = useEditor((s) => s.project)!;
  const sceneId = useEditor((s) => s.sceneId);
  const scene = project.scenes.find((s) => s.id === sceneId) ?? project.scenes[0]!;
  const [tab, setTab] = useState<'colour' | 'moving' | 'designs'>('moving');
  const [cat, setCat] = useState<string>('Worship');
  const [n, setN] = useState(30);
  const [all, setAll] = useState(false);
  const pic = useRef<HTMLInputElement>(null);
  const dim = 'dim' in scene.background ? scene.background.dim : 0.15;
  const loops = useMemo(() => LOOPS.filter((l) => l.cat === cat), [cat]);
  return (
    <div className="space-y-3">
      <div className="flex gap-1.5">
        {(['moving', 'colour', 'designs'] as const).map((t) => <button type="button" key={t} className={`chip ${tab === t ? 'chip-on' : ''}`} onClick={() => setTab(t)}>{t === 'moving' ? 'Moving' : t === 'colour' ? 'Colour & picture' : 'Designs'}</button>)}
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="h-4 w-4 accent-[rgb(var(--accent))]" /> Use on every page</label>
      {tab === 'colour' && (
        <>
          <h3 className="section-title">Colours</h3>
          <Grid cols={4}>
            <button type="button" className="aspect-square rounded-xl ring-1 ring-line text-[11px] text-muted" style={{ background: 'repeating-conic-gradient(#d4d4d8 0% 25%, #f4f4f5 0% 50%) 50% / 12px 12px' }} onClick={() => setBackground({ kind: 'none' }, all)}>See-through</button>
            {SWATCHES.map((c) => <button type="button" key={c} aria-label={c} className="aspect-square rounded-xl ring-1 ring-line" style={{ background: c }} onClick={() => setBackground({ kind: 'color', color: c }, all)} />)}
          </Grid>
          <Row label="Any colour"><input type="color" className="h-9 w-14 rounded-lg" value={scene.background.kind === 'color' ? scene.background.color : '#000000'} onChange={(e) => setBackground({ kind: 'color', color: e.target.value.toUpperCase() }, all)} /></Row>
          <h3 className="section-title">Gradients</h3>
          <Grid cols={4}>
            {GRADIENTS.map(([a, b, ang]) => <button type="button" key={a + b} aria-label={`${a} to ${b}`} className="aspect-square rounded-xl ring-1 ring-line" style={{ background: `linear-gradient(${ang}deg, ${a}, ${b})` }} onClick={() => setBackground({ kind: 'gradient', from: a, to: b, angle: ang }, all)} />)}
          </Grid>
          {scene.background.kind === 'gradient' && (
            <Row label="Angle"><Slider value={scene.background.angle} min={0} max={360} onChange={(v) => scene.background.kind === 'gradient' && useEditor.getState().patchScene(scene.id, { background: { ...scene.background, angle: v } }, 'gang')} suffix="°" /></Row>
          )}
          <button type="button" className="btn-soft w-full h-10" onClick={() => pic.current?.click()}><ImageIcon size={16} /> Use a picture</button>
          <input ref={pic} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setBackground({ kind: 'image', src: await compressImage(f), dim }, all); }} />
        </>
      )}
      {tab === 'moving' && (
        <>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {LOOP_CATEGORIES.map((c) => <button type="button" key={c} className={`chip shrink-0 ${cat === c ? 'chip-on' : ''}`} onClick={() => { setCat(c); setN(30); }}>{c}</button>)}
          </div>
          <Grid cols={2}>
            {loops.slice(0, n).map((l) => (
              <button type="button" key={l.id} title={l.name} className="group text-left" onClick={() => setBackground({ kind: 'loop', id: l.id, params: defaultParams(l.id), dim }, all)}>
                <LazyThumb id={`loop:${l.id}`} make={() => renderLoopStill(l.id, defaultParams(l.id), 240)} alt={l.name} className="rounded-xl aspect-video ring-1 ring-line group-hover:ring-accent" />
                <div className="text-[11px] text-muted mt-0.5 truncate">{l.name}</div>
              </button>
            ))}
          </Grid>
          <MoreButton shown={n} total={loops.length} onMore={() => setN((x) => x + 30)} />
          {scene.background.kind === 'loop' && <p className="text-xs text-muted">Typography backgrounds use their own words; change them in the slide editor's loop settings, or add your own text on top.</p>}
        </>
      )}
      {tab === 'designs' && (
        <>
          <Grid cols={2}>
            {DESIGNS.slice(0, n).map((d) => (
              <button type="button" key={d.id} title={d.name} className="group text-left" onClick={() => setBackground({ kind: 'design', id: d.id, dim }, all)}>
                <LazyThumb id={`des:${d.id}`} make={() => renderDesign(d.id, 320)} alt={d.name} className="rounded-xl aspect-video ring-1 ring-line group-hover:ring-accent" />
                <div className="text-[11px] text-muted mt-0.5 truncate">{d.name}</div>
              </button>
            ))}
          </Grid>
          <MoreButton shown={n} total={DESIGNS.length} onMore={() => setN((x) => x + 30)} />
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Uploads

/** Camera preview with a shutter button; nothing is recorded or sent anywhere. */
function CameraShot({ onClose, onShot }: { onClose: () => void; onShot: (dataUrl: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState('');
  const [count, setCount] = useState(0);
  useEffect(() => {
    let stream: MediaStream | undefined;
    let live = true;
    navigator.mediaDevices?.getUserMedia({ video: { width: { ideal: 1920 } }, audio: false })
      .then((s) => { if (!live) { s.getTracks().forEach((t) => t.stop()); return; } stream = s; if (video.current) { video.current.srcObject = s; void video.current.play(); } })
      .catch(() => setErr('The camera could not be opened. Check that this app may use it.'));
    return () => { live = false; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  const shoot = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const x = c.getContext('2d')!;
    x.translate(c.width, 0);
    x.scale(-1, 1);
    x.drawImage(v, 0, 0);
    onShot(c.toDataURL('image/jpeg', 0.9));
  };
  const timer = () => {
    setCount(3);
    let n = 3;
    const id = setInterval(() => { n -= 1; setCount(n); if (n <= 0) { clearInterval(id); shoot(); } }, 1000);
  };
  return (
    <div className="fixed inset-0 z-[95] bg-black/80 grid place-items-center p-4" onClick={onClose}>
      <div className="bg-surface rounded-2xl p-3 w-full max-w-lg space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="relative rounded-xl overflow-hidden bg-black aspect-video">
          <video ref={video} muted playsInline className="w-full h-full object-cover -scale-x-100" />
          {count > 0 && <div className="absolute inset-0 grid place-items-center text-white text-7xl font-bold">{count}</div>}
        </div>
        {err && <p className="text-sm text-danger">{err}</p>}
        <div className="flex gap-2">
          <button type="button" className="btn-ghost h-10 px-4" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-soft h-10 px-4 ml-auto" disabled={!!err || count > 0} onClick={timer}>3 s timer</button>
          <button type="button" className="btn-primary h-10 px-5" disabled={!!err || count > 0} onClick={shoot}><Camera size={16} /> Take photo</button>
        </div>
      </div>
    </div>
  );
}

function UploadsPanel() {
  const media = useMedia();
  const [busy, setBusy] = useState('');
  const [cam, setCam] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!media.loaded) void media.load();
  }, [media]);
  const pics = media.files.filter((f) => f.type === 'image');
  return (
    <div className="space-y-3">
      <button type="button" className="btn-primary w-full h-11" onClick={() => input.current?.click()}><Upload size={18} /> Upload pictures</button>
      <button type="button" className="btn-soft w-full h-10" onClick={() => setCam(true)}><Camera size={16} /> Take a photo</button>
      {cam && <CameraShot onClose={() => setCam(false)} onShot={async (url) => { setCam(false); const [f] = await media.addFiles([await (await fetch(url)).blob().then((b) => new File([b], `Photo ${new Date().toLocaleString()}.jpg`, { type: 'image/jpeg' }))]); await addPicture(f?.dataUrl ?? url); }} />}
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={async (e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (!files.length) return;
          const added = await media.addFiles(files, undefined, (d, t) => setBusy(`Adding ${d + 1} of ${t}…`));
          setBusy('');
          if (added.length === 1 && added[0]!.dataUrl) await addPicture(added[0]!.dataUrl);
        }}
      />
      {busy && <p className="text-sm text-muted">{busy}</p>}
      <p className="text-xs text-muted">Pictures stay on this device (shared with My backgrounds). Tap one to add it; use the corner button to make it the page background.</p>
      <Grid cols={2}>
        {pics.map((f) => (
          <div key={f.id} className="relative group">
            <button type="button" className="block w-full" onClick={() => f.dataUrl && addPicture(f.dataUrl)} title={f.name}>
              <img src={f.thumb} alt={f.name} className="rounded-xl aspect-square object-cover w-full ring-1 ring-line group-hover:ring-accent" />
            </button>
            <button type="button" className="absolute top-1 right-1 h-7 px-2 rounded-lg bg-black/60 text-white text-[11px]" onClick={() => f.dataUrl && setBackground({ kind: 'image', src: f.dataUrl, dim: 0 })}>Background</button>
          </div>
        ))}
      </Grid>
      {!pics.length && media.loaded && <p className="text-sm text-muted">No pictures yet.</p>}
    </div>
  );
}

// ------------------------------------------------------------------ Audio

function AudioPanel() {
  const project = useEditor((s) => s.project)!;
  const st = useEditor.getState();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const total = project.scenes.reduce((s, x) => s + x.duration, 0);
  return (
    <div className="space-y-3">
      <button type="button" className="btn-primary w-full h-11" disabled={busy} onClick={() => input.current?.click()}><Music size={18} /> {busy ? 'Adding…' : 'Add music or a voice-over'}</button>
      <input
        ref={input}
        type="file"
        accept="audio/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setErr('');
          setBusy(true);
          try {
            await st.addAudio(f);
          } catch (x) {
            setErr((x as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
      {err && <p className="text-sm text-danger">{err}</p>}
      <p className="text-xs text-muted">Use music you have the rights to (your own recordings, CCLI/CCLI Video licence, or royalty-free). It is mixed into the video when you download it.</p>
      {project.audio.map((a) => (
        <div key={a.id} className="card p-3 space-y-1">
          <div className="flex items-center gap-2">
            <Music size={16} className="text-accent" />
            <input className="input h-8 flex-1 text-sm" value={a.name} onChange={(e) => st.patchAudio(a.id, { name: e.target.value }, 'aname')} aria-label="Audio name" />
            <button type="button" aria-label="Remove audio" className="icon-btn h-8 w-8 text-danger" onClick={() => st.removeAudio(a.id)}><Trash2 size={15} /></button>
          </div>
          <Row label="Starts at"><Slider value={a.start} min={0} max={Math.max(0, total - 0.5)} step={0.1} onChange={(v) => st.patchAudio(a.id, { start: v }, 'ast')} suffix="s" /></Row>
          <Row label="Skip first"><Slider value={a.trimStart} min={0} max={Math.max(0, a.fileDuration - 0.5)} step={0.1} onChange={(v) => st.patchAudio(a.id, { trimStart: v, duration: Math.min(a.duration, a.fileDuration - v) }, 'atr')} suffix="s" /></Row>
          <Row label="Length"><Slider value={a.duration} min={0.5} max={Math.max(0.5, a.fileDuration - a.trimStart)} step={0.1} onChange={(v) => st.patchAudio(a.id, { duration: v }, 'adur')} suffix="s" /></Row>
          <Row label="Volume"><Slider value={Math.round(a.volume * 100)} min={0} max={100} onChange={(v) => st.patchAudio(a.id, { volume: v / 100 }, 'avol')} suffix="%" /></Row>
          <Row label="Fade in"><Slider value={a.fadeIn} min={0} max={5} step={0.1} onChange={(v) => st.patchAudio(a.id, { fadeIn: v }, 'afi')} suffix="s" /></Row>
          <Row label="Fade out"><Slider value={a.fadeOut} min={0} max={8} step={0.1} onChange={(v) => st.patchAudio(a.id, { fadeOut: v }, 'afo')} suffix="s" /></Row>
          <button type="button" className="btn-ghost h-8 text-xs w-full" onClick={() => st.patchAudio(a.id, { start: 0, duration: Math.min(a.fileDuration - a.trimStart, total) })}><Check size={14} /> Fit to the whole video</button>
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ Projects

function ProjectsPanel() {
  const cur = useEditor((s) => s.project)!;
  const nav = useNavigate();
  const [list, setList] = useState<Project[] | null>(null);
  const [tab, setTab] = useState<'all' | 'designs' | 'videos'>('all');
  const [folder, setFolder] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const reload = () => void listProjects().then(setList);
  useEffect(reload, []);
  const folders = Array.from(new Set((list ?? []).map((p) => (p.id === cur.id ? cur.folder : p.folder) ?? '').filter(Boolean))).sort();
  const shown = (list ?? []).filter((p) => {
    const f = (p.id === cur.id ? cur.folder : p.folder) ?? '';
    return (tab === 'all' || (tab === 'videos') === p.video) && (folder === null || f === folder) && p.name.toLowerCase().includes(q.toLowerCase());
  });
  const moveCurrent = (f: string) => {
    const st = useEditor.getState();
    st.commit({ ...st.project!, folder: f });
    setTimeout(reload, 50);
  };
  return (
    <div className="space-y-3">
      <button type="button" className="btn-soft w-full h-10" onClick={async () => { await flushSave(); nav('/create'); }}><Plus size={16} /> New design</button>
      <SearchBox value={q} onChange={setQ} placeholder="Search your projects" />
      <div className="flex gap-1.5">
        {(['all', 'designs', 'videos'] as const).map((t) => <button type="button" key={t} className={`chip ${tab === t ? 'chip-on' : ''}`} onClick={() => setTab(t)}>{t === 'all' ? 'All' : t === 'designs' ? 'Designs' : 'Videos'}</button>)}
      </div>
      <div className="flex gap-1.5 flex-wrap items-center">
        <button type="button" className={`chip ${folder === null ? 'chip-on' : ''}`} onClick={() => setFolder(null)}>Every folder</button>
        {folders.map((f) => <button type="button" key={f} className={`chip ${folder === f ? 'chip-on' : ''}`} onClick={() => setFolder(f)}><Folder size={13} /> {f}</button>)}
      </div>
      <div className="card p-3 space-y-2">
        <div className="text-xs text-muted">This project's folder</div>
        <div className="flex gap-2">
          <select className="input h-9 flex-1" value={cur.folder ?? ''} onChange={(e) => moveCurrent(e.target.value)} aria-label="Folder">
            <option value="">No folder</option>
            {Array.from(new Set([...folders, cur.folder ?? ''].filter(Boolean))).map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
          <button type="button" className="btn-soft h-9 px-3 text-sm" onClick={() => { const f = prompt('New folder name')?.trim(); if (f) moveCurrent(f); }}><FolderPlus size={15} /> New</button>
        </div>
      </div>
      {!shown.length && list && <p className="text-sm text-muted">No projects here yet.</p>}
      <Grid cols={2}>
        {shown.map((p) => (
          <button type="button" key={p.id} className="text-left group" disabled={p.id === cur.id} onClick={async () => { await flushSave(); nav(`/create/${p.id}`); }}>
            <div className={`rounded-xl aspect-square bg-raised overflow-hidden ring-1 ${p.id === cur.id ? 'ring-accent ring-2' : 'ring-line group-hover:ring-accent'}`}>
              {p.thumb && <img src={p.thumb} alt="" className="w-full h-full object-contain" />}
            </div>
            <div className="text-xs font-semibold mt-1 truncate">{p.name}</div>
            <div className="text-[11px] text-muted">{p.w} × {p.h}{p.id === cur.id ? ' · open' : ''}</div>
          </button>
        ))}
      </Grid>
    </div>
  );
}

export function Panel({ id }: { id: PanelId }) {
  switch (id) {
    case 'templates': return <TemplatesPanel />;
    case 'elements': return <ElementsPanel />;
    case 'text': return <TextPanel />;
    case 'backgrounds': return <BackgroundsPanel />;
    case 'uploads': return <UploadsPanel />;
    case 'audio': return <AudioPanel />;
    case 'projects': return <ProjectsPanel />;
  }
}
