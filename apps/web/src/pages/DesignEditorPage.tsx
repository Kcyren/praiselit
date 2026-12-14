/**
 * Create: the design editor (invitations, posts, flyers, posters, slides).
 *
 *   ┌ top bar: home · File · Resize · undo/redo · title ······ Present · Download ┐
 *   │ rail │ side panel │  context toolbar (changes with what is selected)        │
 *   │      │ (templates,│  ───────────────────────────────────────────────────    │
 *   │      │  elements, │  Page 1 ▢▢▢▢▢  (pages stacked, the active one editable) │
 *   │      │  text …)   │  Page 2 ▢▢▢▢▢          + Add page                       │
 *   │      │            │  bottom bar: pages · zoom · page n of m                 │
 *   └──────┴────────────┴──────────────────────────────────────────────────────────┘
 * Videos open in the video editor instead (timeline, audio, transitions).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Home, ChevronDown, Undo2, Redo2, Check, Loader2, Download, Play, LayoutTemplate, Shapes, Type, Upload, Layers3, FolderOpen, X,
  ChevronUp, Copy, Trash2, Plus, Lock, Unlock, Bold, Italic, CaseUpper, AlignLeft, AlignCenter, AlignRight, Sparkles, Wand2, Move,
  SlidersHorizontal, FlipHorizontal2, Minus, Grid2x2, Maximize2, ChevronLeft, ChevronRight, FileDown, Film, PaintBucket, Image as ImageIcon,
  Palette, PenTool, Eye, EyeOff, StickyNote, Timer, Share2, Paintbrush, Eraser, Rows3, Expand,
} from 'lucide-react';
import { useEditor, flushSave, duplicateProject } from '../lib/create/store';
import { FORMATS, sceneStarts, type Layer, type Project, type Scene } from '../lib/create/model';
import { renderFrame } from '../lib/create/render';
import { FONT_LIST } from '../lib/create/library';
import { exportProjectFile, exportImage, download, fileName } from '../lib/create/export';
import { BrandPanel, ToolsPanel, DrawSheet } from '../components/create/DesignTools';
import { db } from '../lib/db';
import { Stage } from '../components/create/Stage';
import { Panel, type PanelId } from '../components/create/Panels';
import { AnimationsPanel, EffectsPanel, FiltersPanel } from '../components/create/Presets';
import { Inspector, InspectOnly, type InspectSection } from '../components/create/Inspector';
import { ExportDialog, Popover, changeRatio, menuItem } from './CreateEditorPage';

// ------------------------------------------------------------------ side panels

type Side = 'design' | 'elements' | 'text' | 'brand' | 'tools' | 'uploads' | 'backgrounds' | 'projects' | 'effects' | 'filters' | 'animate' | 'position' | 'edit' | 'adjust';
const RAIL: { id: Side; label: string; icon: typeof Type }[] = [
  { id: 'design', label: 'Design', icon: LayoutTemplate },
  { id: 'elements', label: 'Elements', icon: Shapes },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'brand', label: 'Brand', icon: Palette },
  { id: 'uploads', label: 'Uploads', icon: Upload },
  { id: 'tools', label: 'Tools', icon: PenTool },
  { id: 'projects', label: 'Projects', icon: FolderOpen },
  { id: 'backgrounds', label: 'Background', icon: Layers3 },
];
const PANEL_OF: Partial<Record<Side, PanelId>> = { design: 'templates', elements: 'elements', text: 'text', uploads: 'uploads', backgrounds: 'backgrounds', projects: 'projects' };
const TITLE: Record<Side, string> = {
  design: 'Templates', elements: 'Elements', text: 'Text', brand: 'Brand kit', tools: 'Tools', uploads: 'Uploads', backgrounds: 'Background', projects: 'Projects',
  effects: 'Text effects', filters: 'Filters', animate: 'Animate', position: 'Position', edit: 'Edit', adjust: 'Adjust',
};
const ONLY: Partial<Record<Side, InspectSection[]>> = { position: ['position'], edit: ['edit'], adjust: ['effects'] };
function SideBody({ side, onDraw }: { side: Side; onDraw: () => void }) {
  switch (side) {
    case 'brand': return <BrandPanel />;
    case 'tools': return <ToolsPanel onDraw={onDraw} />;
    case 'effects': return <EffectsPanel />;
    case 'filters': return <FiltersPanel />;
    case 'animate': return <AnimationsPanel />;
    case 'position':
    case 'edit':
    case 'adjust':
      return <InspectOnly.Provider value={ONLY[side]!}><Inspector /></InspectOnly.Provider>;
    default: return <Panel id={PANEL_OF[side]!} />;
  }
}

// ------------------------------------------------------------------ page thumbnails

const pageThumbs = new WeakMap<Scene, Map<string, string>>();
/** Which number a page shows for {page} (hidden pages are not counted). */
function pageNumber(p: Project, s: Scene) {
  const shown = p.scenes.filter((x) => !x.hidden || x === s);
  return { n: shown.indexOf(s) + 1 || 1, of: p.scenes.filter((x) => !x.hidden).length || 1 };
}
function pageImage(p: Project, s: Scene, width: number): string {
  let m = pageThumbs.get(s);
  if (!m) pageThumbs.set(s, (m = new Map()));
  const page = pageNumber(p, s);
  const key = `${width}:${page.n}/${page.of}`;
  const hit = m.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = width;
  c.height = Math.round((width * p.h) / p.w);
  const lastIn = Math.max(0, ...s.layers.map((l) => l.start + (l.anim.in === 'none' ? 0 : l.anim.inDur)));
  try {
    renderFrame(c.getContext('2d')!, { ...p, scenes: [{ ...s, transition: { kind: 'cut', dur: 0 } }] }, Math.min(s.duration - 0.05, lastIn + 0.05), { scale: width / p.w, page });
  } catch {
    /* drawn as blank */
  }
  const url = c.toDataURL('image/jpeg', 0.85);
  m.set(key, url);
  return url;
}

// ------------------------------------------------------------------ context toolbar

const tb = 'h-9 min-w-9 px-2 rounded-md flex items-center justify-center gap-1.5 text-[13px] text-ink hover:bg-raised disabled:opacity-40';
const tbOn = 'bg-accent/10 text-accent';
const Sep = () => <span className="w-px h-6 bg-line mx-1 shrink-0" />;
function ColorDot({ value, onChange, label, icon }: { value: string; onChange: (v: string) => void; label: string; icon?: ReactNode }) {
  return (
    <label className={`${tb} cursor-pointer relative`} title={label}>
      {icon}
      <span className="h-6 w-6 rounded-md ring-1 ring-black/15" style={{ background: value || 'repeating-conic-gradient(#ddd 0% 25%, #fff 0% 50%) 50% / 8px 8px' }} />
      <input type="color" aria-label={label} className="absolute inset-0 opacity-0 cursor-pointer" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'} onChange={(e) => onChange(e.target.value.toUpperCase())} />
    </label>
  );
}
function ContextBar({ open, side }: { open: (s: Side) => void; side: Side | null }) {
  const project = useEditor((s) => s.project)!;
  const sel = useEditor((s) => s.sel);
  const sceneId = useEditor((s) => s.sceneId);
  const st = useEditor.getState();
  const scene = project.scenes.find((s) => s.id === sceneId) ?? project.scenes[0]!;
  const l = scene.layers.find((x) => x.id === sel);
  const set = (patch: Partial<Layer>, key?: string) => l && st.patchLayer(l.id, patch, key);
  const btn = (id: Side, label: string, icon: ReactNode) => <button type="button" className={`${tb} ${side === id ? tbOn : ''}`} onClick={() => open(id)}>{icon}{label}</button>;
  const [styleOn, setStyleOn] = useState(false);

  if (!l) {
    const bg = scene.background;
    return (
      <>
        {bg.kind === 'color' ? (
          <ColorDot value={bg.color} label="Background colour" onChange={(v) => st.patchScene(scene.id, { background: { kind: 'color', color: v } }, 'bgc')} />
        ) : (
          <button type="button" className={tb} title="Background colour" onClick={() => st.patchScene(scene.id, { background: { kind: 'color', color: '#FFFFFF' } })}><PaintBucket size={16} /></button>
        )}
        {btn('backgrounds', 'Background', <Layers3 size={16} />)}
        <Sep />
        {btn('animate', 'Animate', <Wand2 size={16} />)}
        {btn('position', 'Layers', <Move size={16} />)}
        <span className="text-[12px] text-muted ml-2 max-md:hidden">Click anything on the page to edit it.</span>
      </>
    );
  }
  return (
    <>
      {l.kind === 'text' && (
        <>
          <select className="h-9 rounded-md border border-line bg-surface px-2 text-[13px] w-40" value={FONT_LIST.includes(l.font) ? l.font : ''} onChange={(e) => set({ font: e.target.value })} aria-label="Font">
            {!FONT_LIST.includes(l.font) && <option value="">{l.font}</option>}
            {FONT_LIST.map((f) => <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>)}
          </select>
          <div className="flex items-center rounded-md border border-line h-9 ml-1">
            <button type="button" className="h-9 w-8 grid place-items-center hover:bg-raised rounded-l-md" aria-label="Smaller" onClick={() => set({ size: Math.max(6, Math.round(l.size * 0.9)) })}><Minus size={14} /></button>
            <input className="w-12 h-9 text-center text-[13px] bg-transparent outline-none tabular-nums" value={l.size} aria-label="Font size" onChange={(e) => Number(e.target.value) > 0 && set({ size: Number(e.target.value) }, 'size')} />
            <button type="button" className="h-9 w-8 grid place-items-center hover:bg-raised rounded-r-md" aria-label="Bigger" onClick={() => set({ size: Math.round(l.size * 1.1) + 1 })}><Plus size={14} /></button>
          </div>
          <ColorDot value={l.color} label="Text colour" icon={<span className="font-bold underline decoration-2 text-[15px]" style={{ textDecorationColor: l.color }}>A</span>} onChange={(v) => set({ color: v }, 'color')} />
          <button type="button" className={`${tb} ${l.weight >= 700 ? tbOn : ''}`} aria-label="Bold" onClick={() => set({ weight: l.weight >= 700 ? 400 : 800 })}><Bold size={16} /></button>
          <button type="button" className={`${tb} ${l.italic ? tbOn : ''}`} aria-label="Italic" onClick={() => set({ italic: !l.italic })}><Italic size={16} /></button>
          <button type="button" className={`${tb} ${l.uppercase ? tbOn : ''}`} aria-label="Uppercase" onClick={() => set({ uppercase: !l.uppercase })}><CaseUpper size={16} /></button>
          <button type="button" className={tb} aria-label="Alignment" onClick={() => set({ align: l.align === 'left' ? 'center' : l.align === 'center' ? 'right' : 'left' })}>
            {l.align === 'left' ? <AlignLeft size={16} /> : l.align === 'right' ? <AlignRight size={16} /> : <AlignCenter size={16} />}
          </button>
          <Sep />
          {btn('effects', 'Effects', <Sparkles size={16} />)}
          {btn('edit', 'Spacing', <SlidersHorizontal size={16} />)}
        </>
      )}
      {l.kind === 'shape' && (
        <>
          {l.shape !== 'line' && l.shape !== 'arrow' && <ColorDot value={l.fill} label="Fill colour" onChange={(v) => set({ fill: v }, 'fill')} />}
          {l.shape !== 'dove' && <ColorDot value={l.stroke} label="Border colour" icon={<span className="text-[11px] text-muted">Border</span>} onChange={(v) => set({ stroke: v, strokeWidth: l.strokeWidth || 6 }, 'stroke')} />}
          <Sep />
          {btn('edit', 'Edit', <SlidersHorizontal size={16} />)}
        </>
      )}
      {l.kind === 'image' && (
        <>
          {btn('filters', 'Filters', <ImageIcon size={16} />)}
          {btn('adjust', 'Adjust', <SlidersHorizontal size={16} />)}
          <button type="button" className={`${tb} ${l.flipX ? tbOn : ''}`} aria-label="Flip" onClick={() => set({ flipX: !l.flipX })}><FlipHorizontal2 size={16} /></button>
          {btn('edit', 'Crop & frame', <Grid2x2 size={16} />)}
          {btn('edit', 'Remove background', <Eraser size={16} />)}
        </>
      )}
      {l.kind === 'qr' && btn('edit', 'Edit QR code', <SlidersHorizontal size={16} />)}
      <Sep />
      {btn('animate', 'Animate', <Wand2 size={16} />)}
      {btn('position', 'Position', <Move size={16} />)}
      <div className="ml-auto flex items-center gap-0.5">
        <button type="button" className={`${tb} ${styleOn ? tbOn : ''}`} aria-label="Copy style" title={styleOn ? 'Click another item, then this button, to give it the copied style' : 'Copy style'} onClick={() => { copyStyle(l); setStyleOn(true); }}><Paintbrush size={16} /></button>
        {styleOn && <button type="button" className={`${tb} ${tbOn}`} title="Paste the copied style on this item" onClick={() => { pasteStyle(l); setStyleOn(false); }}>Paste style</button>}
        <label className={`${tb} max-lg:hidden`} title="Transparency">
          <span className="text-[11px] text-muted">Opacity</span>
          <input type="range" min={0} max={100} value={Math.round(l.opacity * 100)} onChange={(e) => set({ opacity: Number(e.target.value) / 100 }, 'op')} className="w-20 accent-[rgb(var(--accent))]" />
        </label>
        <button type="button" className={tb} aria-label={l.locked ? 'Unlock' : 'Lock'} title={l.locked ? 'Unlock' : 'Lock'} onClick={() => set({ locked: !l.locked })}>{l.locked ? <Lock size={16} /> : <Unlock size={16} />}</button>
        <button type="button" className={tb} aria-label="Duplicate" title="Duplicate (Ctrl+D)" onClick={() => st.duplicateLayer(l.id)}><Copy size={16} /></button>
        <button type="button" className={tb} aria-label="Delete" title="Delete" onClick={() => st.removeLayer(l.id)}><Trash2 size={16} /></button>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ present (full-screen slideshow)

function Present({ onClose, timer }: { onClose: () => void; timer: number }) {
  const project = useEditor((s) => s.project)!;
  const pages = useMemo(() => project.scenes.filter((s) => !s.hidden), [project]);
  const [i, setI] = useState(() => Math.max(0, pages.findIndex((s) => s.id === useEditor.getState().sceneId)));
  const [notes, setNotes] = useState(false);
  const ref = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const last = pages.length - 1;
  useEffect(() => {
    void box.current?.requestFullscreen?.().catch(() => {});
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') setI((x) => Math.min(last, x + 1));
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') setI((x) => Math.max(0, x - 1));
      if (e.key.toLowerCase() === 'n') setNotes((v) => !v);
    };
    const fs = () => !document.fullscreenElement && onClose();
    window.addEventListener('keydown', k);
    document.addEventListener('fullscreenchange', fs);
    return () => { window.removeEventListener('keydown', k); document.removeEventListener('fullscreenchange', fs); if (document.fullscreenElement) void document.exitFullscreen(); };
  }, [onClose, last]);
  // Timer: moves on by itself, and stops on the last page.
  useEffect(() => {
    if (!timer || i >= last) return;
    const id = setTimeout(() => setI((x) => Math.min(last, x + 1)), timer * 1000);
    return () => clearTimeout(id);
  }, [timer, i, last]);
  useEffect(() => {
    const c = ref.current;
    const s = pages[i];
    if (!c || !s) return;
    const one = { ...project, scenes: [{ ...s, transition: { kind: 'cut' as const, dur: 0 } }] };
    const page = { n: i + 1, of: pages.length };
    const k = Math.min(window.innerWidth / project.w, window.innerHeight / project.h) * Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(project.w * k);
    c.height = Math.round(project.h * k);
    const ctx = c.getContext('2d')!;
    const t0 = performance.now();
    let raf = 0;
    const draw = () => {
      const t = Math.min(s.duration - 0.01, (performance.now() - t0) / 1000);
      renderFrame(ctx, one, t, { scale: k, page });
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [i, project, pages]);
  const note = pages[i]?.notes?.trim();
  return (
    <div ref={box} className="fixed inset-0 z-[90] bg-black grid place-items-center" onClick={() => setI((x) => Math.min(last, x + 1))}>
      {pages.length ? <canvas ref={ref} className="max-w-full max-h-full" style={{ aspectRatio: `${project.w} / ${project.h}` }} /> : <p className="text-white/70">Every page is hidden.</p>}
      {notes && note && <div className="absolute top-4 left-1/2 -translate-x-1/2 max-w-2xl w-[90%] rounded-xl bg-black/75 text-white p-4 text-[15px] whitespace-pre-wrap" onClick={(e) => e.stopPropagation()}>{note}</div>}
      {timer > 0 && i < last && <div key={i} className="absolute top-0 left-0 h-1 bg-white/60" style={{ animation: `grow ${timer}s linear forwards`, width: 0 }} />}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-full bg-white/10 text-white px-2 py-1 text-sm opacity-60 hover:opacity-100" onClick={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Previous page" className="h-8 w-8 grid place-items-center" onClick={() => setI((x) => Math.max(0, x - 1))}><ChevronLeft size={18} /></button>
        <span className="tabular-nums">{Math.min(i + 1, pages.length)} / {pages.length}</span>
        <button type="button" aria-label="Next page" className="h-8 w-8 grid place-items-center" onClick={() => setI((x) => Math.min(last, x + 1))}><ChevronRight size={18} /></button>
        <button type="button" aria-label="Speaker notes" title="Notes (N)" className={`h-8 w-8 grid place-items-center rounded-full ${notes ? 'bg-white/25' : ''}`} onClick={() => setNotes((v) => !v)}><StickyNote size={16} /></button>
        <button type="button" aria-label="Exit" className="h-8 w-8 grid place-items-center" onClick={onClose}><X size={18} /></button>
      </div>
      <style>{'@keyframes grow { from { width: 0 } to { width: 100% } }'}</style>
    </div>
  );
}

// ------------------------------------------------------------------ copy style

const STYLE_KEYS = ['font', 'size', 'weight', 'italic', 'color', 'align', 'lineHeight', 'letterSpacing', 'uppercase', 'effect', 'effectColor', 'effectAmount', 'underline',
  'fill', 'fill2', 'stroke', 'strokeWidth', 'dash', 'radius', 'filter', 'adjust', 'border', 'borderColor', 'opacity', 'blend', 'anim', 'loop', 'loopSpeed'];
let copiedStyle: { kind: Layer['kind']; style: Record<string, unknown> } | null = null;
function copyStyle(l: Layer) {
  const style: Record<string, unknown> = {};
  for (const k of STYLE_KEYS) if (k in l) style[k] = (l as unknown as Record<string, unknown>)[k];
  copiedStyle = { kind: l.kind, style };
}
function pasteStyle(l: Layer) {
  if (!copiedStyle) return;
  const patch: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(copiedStyle.style)) if (k in l || copiedStyle.kind === l.kind) patch[k] = v;
  if (l.kind !== copiedStyle.kind) for (const k of ['font', 'size', 'fill', 'stroke', 'filter', 'adjust']) if (!(k in l)) delete patch[k];
  useEditor.getState().patchLayer(l.id, patch as Partial<Layer>);
}

/** The current page as a PNG, shared through the phone's share sheet (or downloaded where sharing is not offered). */
async function shareCurrentPage(p: Project) {
  const st = useEditor.getState();
  const blob = await exportImage(p, st.time, { format: 'png' });
  const file = new File([blob], fileName(p, 'png'), { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: p.name });
      return;
    } catch {
      return; // cancelled
    }
  }
  download(blob, file.name);
}

// ------------------------------------------------------------------ the page

export function DesignEditorPage({ onSwitchToVideo }: { onSwitchToVideo: () => void }) {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const project = useEditor((s) => s.project);
  const sceneId = useEditor((s) => s.sceneId);
  const sel = useEditor((s) => s.sel);
  const saveState = useEditor((s) => s.saveState);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const [side, setSide] = useState<Side | null>('design');
  const [file, setFile] = useState(false);
  const [resize, setResize] = useState(false);
  const [exp, setExp] = useState(false);
  const [present, setPresent] = useState(false);
  const [grid, setGrid] = useState(false);
  const [draw, setDraw] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [timerOpen, setTimerOpen] = useState(false);
  const [timer, setTimer] = useState(0);
  const [strip, setStrip] = useState(false);
  const [lastSide, setLastSide] = useState<Side>('design');
  const [shareBusy, setShareBusy] = useState(false);
  const [zoomPct, setZoomPct] = useState<number | null>(null); // null = fit
  const [missing, setMissing] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const [areaW, setAreaW] = useState(800);
  const [areaH, setAreaH] = useState(600);
  const pageRefs = useRef(new Map<string, HTMLDivElement>());

  useEffect(() => {
    let live = true;
    void useEditor.getState().open(id).then((ok) => live && !ok && setMissing(true));
    const save = () => void flushSave();
    window.addEventListener('beforeunload', save);
    return () => {
      live = false;
      window.removeEventListener('beforeunload', save);
      void useEditor.getState().close();
    };
  }, [id]);
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { setAreaW(el.clientWidth); setAreaH(el.clientHeight); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [project?.id]);
  // The context panels follow the selection: close one that no longer applies.
  useEffect(() => {
    if (!sel && side && ['effects', 'filters', 'edit', 'adjust'].includes(side)) setSide(null);
  }, [sel, side]);

  const open = useCallback((s: Side) => setSide((cur) => (cur === s ? null : s)), []);
  useEffect(() => { if (side) setLastSide(side); }, [side]);
  // A design page always shows its finished look (after every animation has come in).
  useEffect(() => {
    if (!project || present) return;
    const st = useEditor.getState();
    const i = project.scenes.findIndex((x) => x.id === sceneId);
    const sc = project.scenes[i];
    if (!sc) return;
    const lastIn = Math.max(0, ...sc.layers.map((l) => l.start + (l.anim.in === 'none' ? 0 : l.anim.inDur)));
    const t = sceneStarts(project)[i]! + Math.min(sc.duration - 0.02, lastIn + 0.05);
    if (Math.abs(st.time - t) > 0.001 && !st.playing) useEditor.setState({ time: t });
  }, [project, sceneId, present]);

  // Keyboard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return;
      const st = useEditor.getState();
      if (!st.project) return;
      const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? st.redo() : st.undo(); return; }
      if (mod && k === 'y') { e.preventDefault(); st.redo(); return; }
      if (mod && k === 'd') { e.preventDefault(); if (st.sel) st.duplicateLayer(st.sel); else st.duplicateScene(st.sceneId); return; }
      if (mod) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && st.sel) { e.preventDefault(); st.removeLayer(st.sel); return; }
      if (e.key === 'Escape') { st.select(null); return; }
      if (e.key.startsWith('Arrow') && st.sel) {
        e.preventDefault();
        const l = st.project.scenes.find((s) => s.id === st.sceneId)?.layers.find((x) => x.id === st.sel);
        if (!l || l.locked) return;
        const step = e.shiftKey ? 10 : 1;
        st.patchLayer(l.id, { x: l.x + (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0), y: l.y + (e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0) }, 'nudge');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const fitZoom = project ? Math.max(0.03, Math.min((areaW - 96) / project.w, (areaH - 120) / project.h)) : 0.2;
  const zoom = zoomPct ? zoomPct / 100 : fitZoom;
  const pageNo = project ? Math.max(0, project.scenes.findIndex((s) => s.id === sceneId)) : 0;
  const goPage = (sid: string, scroll = true) => {
    const st = useEditor.getState();
    st.select(null);
    st.selectScene(sid);
    if (scroll) pageRefs.current.get(sid)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  const fmt = useMemo(() => project && FORMATS.find((f) => f.w === project.w && f.h === project.h), [project]);

  if (missing)
    return (
      <div data-theme="canvas" className="min-h-[100dvh] bg-bg grid place-items-center p-6 text-center">
        <div className="space-y-3"><p>This design is not on this device.</p><button type="button" className="btn-primary h-11 px-5" onClick={() => nav('/create')}>Back to Create</button></div>
      </div>
    );
  if (!project) return <div data-theme="canvas" className="min-h-[100dvh] bg-bg grid place-items-center"><Loader2 className="animate-spin text-muted" /></div>;
  const st = useEditor.getState();

  return (
    <div data-theme="canvas" className="h-[100dvh] flex flex-col bg-bg text-ink overflow-hidden">
      {/* ---------------- top bar */}
      <header className="h-14 shrink-0 flex items-center gap-1 px-3 text-white" style={{ background: 'linear-gradient(90deg, #00C4CC 0%, #6A3DE8 55%, #7D2AE8 100%)' }}>
        <button type="button" className="h-9 px-3 rounded-lg hover:bg-white/15 flex items-center gap-1.5 text-[14px] font-medium" onClick={async () => { await flushSave(); nav('/create'); }}><Home size={17} /> <span className="max-sm:hidden">Home</span></button>
        <div className="relative">
          <button type="button" className="h-9 px-3 rounded-lg hover:bg-white/15 text-[14px] font-medium flex items-center gap-1" onClick={() => setFile(true)}>File <ChevronDown size={14} /></button>
          <Popover open={file} onClose={() => setFile(false)} className="left-0 top-11 w-64 text-ink">
            <button type="button" className={menuItem} onClick={async () => { setFile(false); download(await exportProjectFile(project), fileName(project, 'psalter-design.json')); }}><FileDown size={15} /> Save project file</button>
            <button type="button" className={menuItem} onClick={async () => { setFile(false); await flushSave(); const c = await duplicateProject(project); nav(`/create/${c.id}`); }}><Copy size={15} /> Make a copy</button>
            <button type="button" className={menuItem} onClick={() => { setFile(false); setExp(true); }}><Download size={15} /> Download</button>
            <div className="h-px bg-line my-1" />
            <button type="button" className={menuItem} onClick={() => { setFile(false); onSwitchToVideo(); }}><Film size={15} /> Turn into a video (timeline editor)</button>
            <button type="button" className={menuItem} onClick={async () => { setFile(false); await flushSave(); nav('/create'); }}><FolderOpen size={15} /> All projects</button>
          </Popover>
        </div>
        <div className="relative">
          <button type="button" className="h-9 px-3 rounded-lg hover:bg-white/15 text-[14px] font-medium flex items-center gap-1" onClick={() => setResize(true)}><Maximize2 size={15} /> <span className="max-sm:hidden">Resize</span></button>
          <Popover open={resize} onClose={() => setResize(false)} className="left-0 top-11 w-72 max-h-[70vh] overflow-y-auto text-ink">
            <p className="px-3 pt-2 pb-1 text-[12px] text-muted">Everything is moved and scaled to fit the new size. Undo brings it back.</p>
            {(['Social', 'Print', 'Video'] as const).map((g) => (
              <div key={g}>
                <div className="px-3 pt-2 pb-1 text-[10px] uppercase tracking-wider text-muted">{g}</div>
                {FORMATS.filter((f) => f.group === g).map((f) => (
                  <button type="button" key={f.id} className={menuItem} onClick={() => { setResize(false); changeRatio(f.id); }}>
                    <span className="flex-1">{f.name}</span><span className="text-[11px] text-muted">{f.w}×{f.h}</span>{fmt?.id === f.id && <Check size={14} className="text-accent" />}
                  </button>
                ))}
              </div>
            ))}
          </Popover>
        </div>
        <span className="w-px h-6 bg-white/30 mx-1" />
        <button type="button" className="h-9 w-9 grid place-items-center rounded-lg hover:bg-white/15 disabled:opacity-40" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={() => st.undo()}><Undo2 size={17} /></button>
        <button type="button" className="h-9 w-9 grid place-items-center rounded-lg hover:bg-white/15 disabled:opacity-40" aria-label="Redo" title="Redo (Ctrl+Y)" disabled={!canRedo} onClick={() => st.redo()}><Redo2 size={17} /></button>
        <span className="text-[12px] text-white/80 ml-1 max-md:hidden flex items-center gap-1">{saveState === 'saved' ? <><Check size={13} /> Saved</> : saveState === 'saving' ? <><Loader2 size={13} className="animate-spin" /> Saving…</> : 'Unsaved'}</span>
        <div className="flex-1 min-w-0 flex justify-end">
          <input className="bg-transparent text-right text-[14px] font-medium rounded-md px-2 h-9 min-w-0 w-full max-w-[280px] hover:bg-white/15 focus:bg-white/20 outline-none placeholder:text-white/70" value={project.name} onChange={(e) => st.setName(e.target.value)} aria-label="Design name" />
        </div>
        <button type="button" className="h-9 px-3 rounded-lg bg-white/15 hover:bg-white/25 text-[14px] font-medium flex items-center gap-1.5 ml-1" onClick={() => setPresent(true)}><Play size={15} /> <span className="max-sm:hidden">Present</span></button>
        <button type="button" aria-label="Share" className="h-9 px-3 rounded-lg bg-white/15 hover:bg-white/25 text-[14px] font-medium flex items-center gap-1.5 ml-1 disabled:opacity-50" disabled={shareBusy} title="Share this page as a picture" onClick={async () => { setShareBusy(true); try { await shareCurrentPage(project); } finally { setShareBusy(false); } }}>{shareBusy ? <Loader2 size={15} className="animate-spin" /> : <Share2 size={15} />} <span className="max-md:hidden">Share</span></button>
        <button type="button" className="h-9 px-4 rounded-lg bg-white text-[#3B2A80] text-[14px] font-semibold flex items-center gap-1.5 ml-1 hover:bg-white/90" onClick={() => setExp(true)} aria-label="Download"><Download size={16} /> <span className="max-sm:hidden">Download</span></button>
      </header>

      <div className="flex-1 min-h-0 flex">
        {/* ---------------- rail */}
        <nav className="w-[76px] shrink-0 bg-surface border-r border-line flex flex-col items-center py-2 gap-1 max-sm:hidden">
          {RAIL.map((r) => {
            const I = r.icon;
            return (
              <button type="button" key={r.id} onClick={() => open(r.id)} className={`w-[64px] h-[60px] rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] ${side === r.id ? 'bg-accent/10 text-accent font-semibold' : 'text-muted hover:text-ink hover:bg-raised'}`}>
                <I size={22} />
                {r.label}
              </button>
            );
          })}
        </nav>

        {/* ---------------- side panel */}
        {side && (
          <aside className="relative z-10 w-[340px] max-sm:fixed max-sm:inset-x-0 max-sm:bottom-14 max-sm:top-auto max-sm:h-[60dvh] max-sm:w-auto max-sm:z-50 max-sm:rounded-t-2xl max-sm:shadow-lift shrink-0 bg-surface border-r border-line flex flex-col">
            <div className="h-12 shrink-0 flex items-center px-4">
              <h2 className="font-semibold flex-1">{TITLE[side]}</h2>
              <button type="button" className="h-8 w-8 grid place-items-center rounded-md hover:bg-raised text-muted" aria-label="Close panel" onClick={() => setSide(null)}><ChevronLeft size={18} /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-4 pb-4"><SideBody side={side} onDraw={() => { setDraw(true); if (window.innerWidth < 640) setSide(null); }} /></div>
            <button type="button" className="max-sm:hidden absolute -right-3 top-1/2 -translate-y-1/2 h-16 w-3 rounded-r-md bg-surface border border-l-0 border-line grid place-items-center text-muted hover:text-ink" aria-label="Hide panel" title="Hide panel" onClick={() => setSide(null)}><ChevronLeft size={12} /></button>
          </aside>
        )}
        {!side && (
          <button type="button" className="max-sm:hidden self-center h-16 w-3 rounded-r-md bg-surface border border-l-0 border-line grid place-items-center text-muted hover:text-ink shrink-0" aria-label="Show panel" title="Show panel" onClick={() => setSide(lastSide)}><ChevronRight size={12} /></button>
        )}

        {/* ---------------- workspace */}
        <main className="flex-1 min-w-0 flex flex-col">
          <div className="h-12 shrink-0 bg-surface border-b border-line flex items-center gap-0.5 px-2 overflow-x-auto no-scrollbar">
            <ContextBar open={open} side={side} />
          </div>

          <div ref={area} className="flex-1 min-h-0 overflow-auto" onPointerDown={(e) => e.target === e.currentTarget && st.select(null)}>
            {grid ? (
              <div className="p-6 grid gap-5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
                {project.scenes.map((s, i) => (
                  <button type="button" key={s.id} className="text-left group" onClick={() => { setGrid(false); setTimeout(() => goPage(s.id), 30); }}>
                    <img src={pageImage(project, s, 320)} alt="" className={`w-full rounded-lg shadow-soft ring-2 ${s.id === sceneId ? 'ring-accent' : 'ring-transparent group-hover:ring-accent/50'}`} />
                    <div className="text-[12px] text-muted mt-1">{i + 1}{s.name ? ` · ${s.name}` : ''}</div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="min-w-max px-12 py-6 flex flex-col items-center gap-3">
                {project.scenes.map((s, i) => {
                  const active = s.id === sceneId;
                  return (
                    <div key={s.id} ref={(el) => { if (el) pageRefs.current.set(s.id, el); else pageRefs.current.delete(s.id); }} className="flex flex-col items-stretch" style={{ width: Math.round(project.w * zoom) }}>
                      <div className="h-9 flex items-center gap-1 text-[13px] text-muted">
                        <span className={`font-medium ${s.hidden ? 'text-muted line-through' : 'text-ink/80'}`}>Page {i + 1}</span>
                        {s.hidden && <span className="text-[11px] rounded bg-raised px-1.5 py-0.5">Hidden</span>}
                        <input className="bg-transparent px-1.5 h-7 rounded hover:bg-surface focus:bg-surface outline-none min-w-0 flex-1 text-[13px]" placeholder="– Add page title" value={s.name.startsWith('Scene ') ? '' : s.name} onChange={(e) => st.patchScene(s.id, { name: e.target.value || `Scene ${i + 1}` }, 'pname')} aria-label={`Page ${i + 1} title`} />
                        <button type="button" className={`h-7 w-7 grid place-items-center rounded hover:bg-surface ${s.hidden ? 'text-accent' : ''}`} aria-label={s.hidden ? 'Show page' : 'Hide page'} title={s.hidden ? 'Show page (it is left out of presenting and downloads)' : 'Hide page from presenting and downloads'} onClick={() => st.patchScene(s.id, { hidden: !s.hidden })}>{s.hidden ? <EyeOff size={14} /> : <Eye size={14} />}</button>
                        <button type="button" className={`h-7 w-7 grid place-items-center rounded hover:bg-surface ${s.locked ? 'text-accent' : ''}`} aria-label={s.locked ? 'Unlock page' : 'Lock page'} title={s.locked ? 'Unlock page' : 'Lock page so nothing on it moves'} onClick={() => { if (!s.locked && active) st.select(null); st.patchScene(s.id, { locked: !s.locked }); }}>{s.locked ? <Lock size={14} /> : <Unlock size={14} />}</button>
                        <button type="button" className="h-7 w-7 grid place-items-center rounded hover:bg-surface disabled:opacity-30" aria-label="Move page up" disabled={i === 0} onClick={() => st.moveScene(s.id, -1)}><ChevronUp size={15} /></button>
                        <button type="button" className="h-7 w-7 grid place-items-center rounded hover:bg-surface disabled:opacity-30" aria-label="Move page down" disabled={i === project.scenes.length - 1} onClick={() => st.moveScene(s.id, 1)}><ChevronDown size={15} /></button>
                        <button type="button" className="h-7 w-7 grid place-items-center rounded hover:bg-surface" aria-label="Duplicate page" title="Duplicate page" onClick={() => st.duplicateScene(s.id)}><Copy size={14} /></button>
                        <button type="button" className="h-7 w-7 grid place-items-center rounded hover:bg-surface disabled:opacity-30" aria-label="Delete page" title="Delete page" disabled={project.scenes.length < 2} onClick={() => st.removeScene(s.id)}><Trash2 size={14} /></button>
                        <button type="button" className="h-7 w-7 grid place-items-center rounded hover:bg-surface" aria-label="Add page after" title="Add a page after this one" onClick={() => { goPage(s.id, false); st.addScene(); }}><Plus size={15} /></button>
                      </div>
                      {active && !s.locked ? (
                        <div className={`shadow-lift ${active ? 'ring-2 ring-accent/60' : ''} ${s.hidden ? 'opacity-50' : ''}`}><Stage zoom={zoom} onEditText={() => setSide('edit')} /></div>
                      ) : active ? (
                        <div className="relative shadow-lift ring-2 ring-accent/60" style={{ width: Math.round(project.w * zoom), height: Math.round(project.h * zoom) }}>
                          <img src={pageImage(project, s, Math.min(1200, Math.round(project.w * zoom * 1.5)))} alt="" className={`w-full h-full ${s.hidden ? 'opacity-50' : ''}`} draggable={false} />
                          <button type="button" className="absolute top-2 right-2 h-8 px-3 rounded-full bg-black/65 text-white text-[12px] flex items-center gap-1.5" onClick={() => st.patchScene(s.id, { locked: false })}><Lock size={13} /> Locked · tap to unlock</button>
                        </div>
                      ) : (
                        <button type="button" className={`block shadow-soft hover:ring-2 hover:ring-accent/40 ${s.hidden ? 'opacity-50' : ''}`} style={{ width: Math.round(project.w * zoom), height: Math.round(project.h * zoom) }} onClick={() => goPage(s.id, false)} aria-label={`Edit page ${i + 1}`}>
                          <img src={pageImage(project, s, Math.min(1200, Math.round(project.w * zoom * 1.5)))} alt="" className="w-full h-full" draggable={false} />
                        </button>
                      )}
                    </div>
                  );
                })}
                <div className="flex gap-2" style={{ width: Math.round(project.w * zoom) }}>
                  <button type="button" className="h-11 flex-1 rounded-lg border border-line bg-surface hover:bg-raised text-[14px] flex items-center justify-center gap-1.5" onClick={() => { goPage(project.scenes[project.scenes.length - 1]!.id, false); st.addScene(); }}><Plus size={16} /> Add page</button>
                  <button type="button" className="h-11 px-4 rounded-lg border border-line bg-surface hover:bg-raised text-[14px] flex items-center justify-center gap-1.5" title="Add a copy of the page you are on" onClick={() => st.duplicateScene(sceneId)}><Copy size={15} /> <span className="max-sm:hidden">Duplicate page</span></button>
                </div>
              </div>
            )}
          </div>

          {/* ---------------- thumbnail strip */}
          {strip && (
            <div className="h-24 shrink-0 bg-surface border-t border-line flex items-center gap-2 px-3 overflow-x-auto">
              {project.scenes.map((s, i) => (
                <button type="button" key={s.id} className="shrink-0 relative" onClick={() => { setGrid(false); setTimeout(() => goPage(s.id), 30); }} title={`Page ${i + 1}`}>
                  <img src={pageImage(project, s, 160)} alt="" className={`h-16 w-auto rounded-md ring-2 ${s.id === sceneId ? 'ring-accent' : 'ring-line'} ${s.hidden ? 'opacity-40' : ''}`} />
                  <span className="absolute bottom-0.5 left-1 text-[10px] font-semibold text-white drop-shadow">{i + 1}</span>
                </button>
              ))}
              <button type="button" className="shrink-0 h-16 w-16 rounded-md border border-dashed border-line grid place-items-center text-muted hover:text-ink" aria-label="Add page" onClick={() => { goPage(project.scenes[project.scenes.length - 1]!.id, false); st.addScene(); }}><Plus size={18} /></button>
            </div>
          )}

          {/* ---------------- bottom bar */}
          <div className="h-11 shrink-0 bg-surface border-t border-line flex items-center gap-1 px-3 text-[13px]">
            <div className="relative">
              <button type="button" className={`${tb} ${notesOpen ? tbOn : ''}`} onClick={() => setNotesOpen(!notesOpen)}><StickyNote size={15} /> <span className="max-sm:hidden">Notes</span></button>
              <Popover open={notesOpen} onClose={() => setNotesOpen(false)} className="left-0 bottom-11 w-80 p-3">
                <div className="text-[12px] text-muted mb-1.5">Notes for page {pageNo + 1} (shown when presenting: press N)</div>
                <textarea className="input w-full h-32 p-2 text-[13px] resize-none" placeholder="What to say on this page…" value={project.scenes[pageNo]?.notes ?? ''} onChange={(e) => st.patchScene(sceneId, { notes: e.target.value }, 'notes')} autoFocus />
              </Popover>
            </div>
            <div className="relative">
              <button type="button" className={`${tb} ${timer ? tbOn : ''}`} onClick={() => setTimerOpen(!timerOpen)}><Timer size={15} /> <span className="max-sm:hidden">{timer ? `${timer}s` : 'Timer'}</span></button>
              <Popover open={timerOpen} onClose={() => setTimerOpen(false)} className="left-0 bottom-11 w-56 p-2">
                <div className="text-[12px] text-muted px-1 pb-1.5">Present moves on by itself every:</div>
                <div className="grid grid-cols-3 gap-1">
                  {[0, 3, 5, 8, 10, 15, 20, 30, 60].map((n) => <button type="button" key={n} className={`chip justify-center ${timer === n ? 'chip-on' : ''}`} onClick={() => { setTimer(n); setTimerOpen(false); }}>{n ? `${n}s` : 'Off'}</button>)}
                </div>
              </Popover>
            </div>
            <Sep />
            <button type="button" className={`${tb} ${strip ? tbOn : ''}`} title="Thumbnail strip" onClick={() => setStrip(!strip)}><Rows3 size={15} /> <span className="max-sm:hidden">Thumbnails</span></button>
            <button type="button" className={`${tb} ${grid ? tbOn : ''}`} onClick={() => setGrid(!grid)}><Grid2x2 size={15} /> <span className="max-sm:hidden">Pages</span></button>
            <span className="text-muted tabular-nums">Page {pageNo + 1} / {project.scenes.length}</span>
            <div className="ml-auto flex items-center gap-2">
              <input type="range" aria-label="Zoom" min={10} max={200} value={Math.round(zoom * 100)} onChange={(e) => setZoomPct(Number(e.target.value))} className="w-28 sm:w-40 accent-[rgb(var(--accent))]" />
              <button type="button" className="h-8 px-2 rounded-md border border-line tabular-nums w-16 hover:bg-raised" title="Fit to screen" onClick={() => setZoomPct(null)}>{zoomPct ? `${zoomPct}%` : 'Fit'}</button>
              <button type="button" className={tb} aria-label="Full screen" title="Present full screen" onClick={() => setPresent(true)}><Expand size={15} /></button>
            </div>
          </div>
        </main>
      </div>

      {/* phone rail */}
      <nav className="sm:hidden shrink-0 h-14 flex bg-surface border-t border-line">
        {RAIL.map((r) => {
          const I = r.icon;
          return <button type="button" key={r.id} onClick={() => open(r.id)} className={`flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] ${side === r.id ? 'text-accent' : 'text-muted'}`}><I size={19} />{r.label}</button>;
        })}
      </nav>

      {exp && <ExportDialog onClose={() => setExp(false)} />}
      {present && <Present timer={timer} onClose={() => setPresent(false)} />}
      {draw && <DrawSheet onClose={() => setDraw(false)} />}
    </div>
  );
}

/** Opens a project in the right editor: designs in the page editor, videos in the timeline editor. */
export function CreateProjectPage() {
  const { id = '' } = useParams();
  const [video, setVideo] = useState<boolean | null>(null);
  const [Video, setVideoPage] = useState<React.ComponentType | null>(null);
  useEffect(() => {
    let live = true;
    void db.projects.get(id).then((p) => live && setVideo(p ? p.video : false));
    return () => { live = false; };
  }, [id]);
  useEffect(() => {
    if (video) void import('./CreateEditorPage').then((m) => setVideoPage(() => m.CreateEditorPage));
  }, [video]);
  const switchToVideo = async () => {
    await flushSave();
    const p = await db.projects.get(id);
    if (p) await db.projects.put({ ...p, video: true });
    window.location.reload();
  };
  if (video === null || (video && !Video)) return <div data-theme="canvas" className="min-h-[100dvh] bg-bg grid place-items-center"><Loader2 className="animate-spin text-muted" /></div>;
  if (video && Video) return <Video />;
  return <DesignEditorPage onSwitchToVideo={switchToVideo} />;
}
