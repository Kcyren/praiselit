/**
 * Design editor extras: the brand kit, the Tools panel (draw, sticky notes, tables, lines, shapes)
 * and the free-hand drawing sheet.
 */
import { useEffect, useRef, useState } from 'react';
import { Pencil, Highlighter, Eraser, StickyNote, Table2, Minus, ArrowRight, Square, Circle, Triangle, Type, Trash2, Plus, Upload, Undo2, Palette } from 'lucide-react';
import { useEditor } from '../../lib/create/store';
import { newImage, newShape, newText, type Layer, type Project } from '../../lib/create/model';
import { FONT_LIST } from '../../lib/create/library';
import { renderFrame } from '../../lib/create/render';
import { compressImage } from '../../lib/sets';
import { currentScene, addPicture } from './Panels';

const uid = () => crypto.randomUUID?.() ?? Math.random().toString(36).slice(2);

// ------------------------------------------------------------------ brand kit

export interface Brand { colors: string[]; heading: string; sub: string; body: string; logos: string[] }
const BRAND_KEY = 'psalter.create.brand';
const DEFAULT_BRAND: Brand = { colors: ['#14233D', '#D4A64A', '#FFFFFF', '#7B5CFF'], heading: 'Montserrat', sub: 'Lora', body: 'Inter', logos: [] };
export function loadBrand(): Brand {
  try {
    return { ...DEFAULT_BRAND, ...JSON.parse(localStorage.getItem(BRAND_KEY) ?? '{}') };
  } catch {
    return DEFAULT_BRAND;
  }
}

/** Gives the selected thing (or the page, when nothing is selected) a brand colour. */
function applyColor(c: string) {
  const st = useEditor.getState();
  const sc = currentScene();
  const l = sc.layers.find((x) => x.id === st.sel);
  if (!l) return st.patchScene(sc.id, { background: { kind: 'color', color: c } });
  if (l.kind === 'text') st.patchLayer(l.id, { color: c });
  else if (l.kind === 'shape') st.patchLayer(l.id, l.shape === 'line' || l.shape === 'arrow' ? { stroke: c } : { fill: c });
  else if (l.kind === 'qr') st.patchLayer(l.id, { color: c });
  else st.patchLayer(l.id, { borderColor: c, border: l.border || 12 });
}

export function BrandPanel() {
  const [b, setB] = useState(loadBrand);
  const logo = useRef<HTMLInputElement>(null);
  const save = (next: Brand) => {
    setB(next);
    try {
      localStorage.setItem(BRAND_KEY, JSON.stringify(next));
    } catch {
      /* storage full: kept for this visit */
    }
  };
  const addText = (font: string, size: number, text: string, weight: number) => {
    const st = useEditor.getState();
    const p = st.project!;
    st.addLayer(newText(p, currentScene().duration, { font, text, weight, size: Math.round(Math.min(p.w, p.h) * size), color: b.colors[0] === '#FFFFFF' ? '#111111' : b.colors[0] }));
  };
  const applyFonts = () => {
    const st = useEditor.getState();
    const p = st.project!;
    const sc = currentScene();
    const sizes = sc.layers.filter((l) => l.kind === 'text').map((l) => (l.kind === 'text' ? l.size : 0)).sort((x, y) => y - x);
    const big = sizes[0] ?? 0;
    st.commit({
      ...p,
      scenes: p.scenes.map((s) => (s.id !== sc.id ? s : { ...s, layers: s.layers.map((l) => (l.kind !== 'text' ? l : { ...l, font: l.size >= big * 0.8 ? b.heading : l.size >= big * 0.45 ? b.sub : b.body })) })),
    });
  };
  const fontRow = (label: string, key: 'heading' | 'sub' | 'body', size: number, weight: number) => (
    <div className="flex items-center gap-2">
      <button type="button" className="flex-1 text-left card px-3 py-2 hover:ring-1 hover:ring-accent" style={{ fontFamily: b[key], fontWeight: weight, fontSize: size }} onClick={() => addText(b[key], key === 'heading' ? 0.08 : key === 'sub' ? 0.05 : 0.032, label, weight)}>{label}</button>
      <select className="input h-9 w-32 text-xs" value={b[key]} onChange={(e) => save({ ...b, [key]: e.target.value })} aria-label={`${label} font`}>
        {FONT_LIST.map((f) => <option key={f} value={f}>{f}</option>)}
      </select>
    </div>
  );
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted">Your church's colours, fonts and logos, kept on this device. Tap a colour to use it on what is selected (or on the page background).</p>
      <section className="space-y-2">
        <h3 className="section-title flex items-center gap-1.5"><Palette size={14} /> Colours</h3>
        <div className="flex flex-wrap gap-2">
          {b.colors.map((c, i) => (
            <div key={i} className="relative group">
              <button type="button" aria-label={`Use ${c}`} title={c} className="h-11 w-11 rounded-full ring-1 ring-black/15 hover:scale-105 transition" style={{ background: c }} onClick={() => applyColor(c)} />
              <button type="button" aria-label={`Remove ${c}`} className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-surface ring-1 ring-line text-[10px] hidden group-hover:grid place-items-center" onClick={() => save({ ...b, colors: b.colors.filter((_, j) => j !== i) })}>×</button>
            </div>
          ))}
          <label className="h-11 w-11 rounded-full border-2 border-dashed border-line grid place-items-center cursor-pointer relative" title="Add a colour">
            <Plus size={16} className="text-muted" />
            <input type="color" className="absolute inset-0 opacity-0 cursor-pointer" onChange={(e) => save({ ...b, colors: [...b.colors, e.target.value.toUpperCase()].slice(0, 24) })} />
          </label>
        </div>
      </section>
      <section className="space-y-2">
        <h3 className="section-title">Fonts</h3>
        {fontRow('Heading', 'heading', 20, 800)}
        {fontRow('Subheading', 'sub', 16, 600)}
        {fontRow('Body text', 'body', 13, 400)}
        <button type="button" className="btn-soft w-full h-9 text-sm" onClick={applyFonts}>Use these fonts on this page</button>
      </section>
      <section className="space-y-2">
        <h3 className="section-title">Logos</h3>
        <div className="grid grid-cols-3 gap-2">
          {b.logos.map((src, i) => (
            <div key={i} className="relative group">
              <button type="button" className="w-full aspect-square rounded-xl ring-1 ring-line bg-raised p-2 hover:ring-accent" onClick={() => void addPicture(src, { fit: 'contain' } as Partial<Layer>)}><img src={src} alt="" className="w-full h-full object-contain" /></button>
              <button type="button" aria-label="Remove logo" className="absolute top-1 right-1 h-6 w-6 rounded-md bg-black/60 text-white hidden group-hover:grid place-items-center" onClick={() => save({ ...b, logos: b.logos.filter((_, j) => j !== i) })}><Trash2 size={12} /></button>
            </div>
          ))}
          <button type="button" className="aspect-square rounded-xl border-2 border-dashed border-line grid place-items-center text-muted text-xs" onClick={() => logo.current?.click()}><span className="flex flex-col items-center gap-1"><Upload size={16} />Add logo</span></button>
        </div>
        <input ref={logo} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) save({ ...b, logos: [...b.logos, await compressImage(f)].slice(0, 12) }); }} />
      </section>
    </div>
  );
}

// ------------------------------------------------------------------ tools

function addSticky(color: string) {
  const st = useEditor.getState();
  const p = st.project!;
  const d = currentScene().duration, s = Math.min(p.w, p.h) * 0.32;
  const note = newShape(p, d, 'rect', { fill: color, w: s, h: s, radius: s * 0.04, name: 'Sticky note' });
  const text = newText(p, d, { text: 'Write a note', size: Math.round(s * 0.11), color: '#2B2B2B', weight: 500, font: 'Trebuchet MS', w: s * 0.84, name: 'Note text' });
  st.addLayer(note);
  st.addLayer(text);
}

function addTable(rows: number, cols: number) {
  const st = useEditor.getState();
  const p = st.project!;
  const d = currentScene().duration;
  const W = p.w * 0.7, cw = W / cols, ch = Math.min(p.h * 0.6 / rows, cw * 0.5);
  const x0 = p.w / 2 - W / 2, y0 = p.h / 2 - (ch * rows) / 2;
  const fs = Math.round(Math.min(ch * 0.3, cw * 0.11));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const cx = x0 + cw * c + cw / 2, cy = y0 + ch * r + ch / 2;
      st.addLayer({ ...newShape(p, d, 'rect', { fill: r === 0 ? '#14233D' : r % 2 ? '#FFFFFF' : '#F3F4F6', stroke: '#C7CBD1', strokeWidth: 2, name: `Cell ${r + 1}-${c + 1}` }), x: cx, y: cy, w: cw, h: ch, anim: { in: 'none', out: 'none', inDur: 0.5, outDur: 0.5 } } as Layer);
      st.addLayer({ ...newText(p, d, { text: r === 0 ? `Heading ${c + 1}` : 'Text', size: fs, weight: r === 0 ? 700 : 400, color: r === 0 ? '#FFFFFF' : '#1F2937', w: cw * 0.9, name: `Cell text ${r + 1}-${c + 1}` }), x: cx, y: cy, anim: { in: 'none', out: 'none', inDur: 0.5, outDur: 0.5 } } as Layer);
    }
  st.select(null);
}

const STICKY = ['#FFF176', '#FFCC80', '#F8BBD0', '#B3E5FC', '#C8E6C9', '#E1BEE7'];
export function ToolsPanel({ onDraw }: { onDraw: () => void }) {
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  const add = (l: Layer) => useEditor.getState().addLayer(l);
  const p = useEditor((s) => s.project)!;
  const d = () => currentScene().duration;
  const tool = (icon: React.ReactNode, label: string, on: () => void) => (
    <button type="button" className="card flex flex-col items-center justify-center gap-1.5 py-3 text-[12px] hover:ring-1 hover:ring-accent" onClick={on}>{icon}{label}</button>
  );
  return (
    <div className="space-y-4">
      <section className="space-y-2">
        <h3 className="section-title">Draw</h3>
        <button type="button" className="btn-primary w-full h-11" onClick={onDraw}><Pencil size={17} /> Draw on this page</button>
        <p className="text-xs text-muted">Pen, marker, highlighter and eraser. What you draw becomes a picture you can move, resize and animate.</p>
      </section>
      <section className="space-y-2">
        <h3 className="section-title">Add</h3>
        <div className="grid grid-cols-3 gap-2">
          {tool(<Type size={20} />, 'Text', () => add(newText(p, d(), { color: '#111111' })))}
          {tool(<Minus size={20} />, 'Line', () => add(newShape(p, d(), 'line', { stroke: '#111111' })))}
          {tool(<ArrowRight size={20} />, 'Arrow', () => add(newShape(p, d(), 'arrow', { stroke: '#111111' })))}
          {tool(<Square size={20} />, 'Square', () => add(newShape(p, d(), 'rect', { fill: '#7B5CFF' })))}
          {tool(<Circle size={20} />, 'Circle', () => add(newShape(p, d(), 'ellipse', { fill: '#1FA2FF' })))}
          {tool(<Triangle size={20} />, 'Triangle', () => add(newShape(p, d(), 'triangle', { fill: '#FF5A1F' })))}
        </div>
      </section>
      <section className="space-y-2">
        <h3 className="section-title flex items-center gap-1.5"><StickyNote size={14} /> Sticky notes</h3>
        <div className="flex gap-2">
          {STICKY.map((c) => <button type="button" key={c} aria-label="Add sticky note" className="h-11 w-11 rounded-md shadow-soft hover:-translate-y-0.5 transition" style={{ background: c }} onClick={() => addSticky(c)} />)}
        </div>
      </section>
      <section className="space-y-2">
        <h3 className="section-title flex items-center gap-1.5"><Table2 size={14} /> Table</h3>
        <div className="flex items-center gap-2 text-sm">
          <label className="flex items-center gap-1">Rows <input type="number" min={1} max={12} className="input h-9 w-16" value={rows} onChange={(e) => setRows(Math.max(1, Math.min(12, Number(e.target.value) || 1)))} /></label>
          <label className="flex items-center gap-1">Columns <input type="number" min={1} max={8} className="input h-9 w-16" value={cols} onChange={(e) => setCols(Math.max(1, Math.min(8, Number(e.target.value) || 1)))} /></label>
        </div>
        <button type="button" className="btn-soft w-full h-10" onClick={() => addTable(rows, cols)}><Table2 size={16} /> Add a {rows} × {cols} table</button>
        <p className="text-xs text-muted">Good for service schedules, rosters and sign-up sheets. Each cell's text can be edited.</p>
      </section>
    </div>
  );
}

// ------------------------------------------------------------------ drawing sheet

type Pen = 'pen' | 'marker' | 'highlighter' | 'eraser';
interface Stroke { pen: Pen; color: string; size: number; pts: [number, number][] }
const PEN_COLORS = ['#111111', '#FFFFFF', '#D7263D', '#FF5A1F', '#FACC15', '#10B981', '#1FA2FF', '#7B5CFF', '#FF5C8A', '#D4A64A'];

function paint(ctx: CanvasRenderingContext2D, strokes: Stroke[], k: number) {
  for (const s of strokes) {
    if (!s.pts.length) continue;
    ctx.save();
    ctx.globalCompositeOperation = s.pen === 'eraser' ? 'destination-out' : 'source-over';
    ctx.globalAlpha = s.pen === 'highlighter' ? 0.4 : 1;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.size * k * (s.pen === 'marker' ? 2 : s.pen === 'highlighter' ? 4 : s.pen === 'eraser' ? 3 : 1);
    ctx.lineCap = s.pen === 'highlighter' ? 'square' : 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const [x0, y0] = s.pts[0]!;
    ctx.moveTo(x0 * k, y0 * k);
    if (s.pts.length === 1) ctx.lineTo(x0 * k + 0.1, y0 * k);
    for (let i = 1; i < s.pts.length; i++) {
      const [ax, ay] = s.pts[i - 1]!, [bx, by] = s.pts[i]!;
      ctx.quadraticCurveTo(ax * k, ay * k, ((ax + bx) / 2) * k, ((ay + by) / 2) * k);
    }
    ctx.stroke();
    ctx.restore();
  }
}

/** Full-screen drawing over the current page. Strokes are kept in project pixels. */
export function DrawSheet({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)! as Project;
  const time = useEditor((s) => s.time);
  const bg = useRef<HTMLCanvasElement>(null);
  const ink = useRef<HTMLCanvasElement>(null);
  const [pen, setPen] = useState<Pen>('pen');
  const [color, setColor] = useState('#111111');
  const [size, setSize] = useState(Math.max(4, Math.round(Math.min(project.w, project.h) / 150)));
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const cur = useRef<Stroke | null>(null);
  const [box, setBox] = useState({ w: 600, h: 400 });

  useEffect(() => {
    const fit = () => {
      const k = Math.min((window.innerWidth - 32) / project.w, (window.innerHeight - 150) / project.h);
      setBox({ w: Math.round(project.w * k), h: Math.round(project.h * k) });
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [project.w, project.h]);
  useEffect(() => {
    const c = bg.current;
    if (!c) return;
    c.width = box.w;
    c.height = box.h;
    try {
      renderFrame(c.getContext('2d')!, project, time, { scale: box.w / project.w });
    } catch {
      /* blank */
    }
  }, [box, project, time]);
  const redraw = (list: Stroke[]) => {
    const c = ink.current;
    if (!c) return;
    c.width = box.w;
    c.height = box.h;
    paint(c.getContext('2d')!, list, box.w / project.w);
  };
  useEffect(() => redraw(strokes), [box, strokes]); // eslint-disable-line react-hooks/exhaustive-deps

  const at = (e: React.PointerEvent): [number, number] => {
    const r = ink.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * project.w, ((e.clientY - r.top) / r.height) * project.h];
  };
  const done = () => {
    if (!strokes.some((s) => s.pen !== 'eraser')) return onClose();
    const c = document.createElement('canvas');
    c.width = project.w;
    c.height = project.h;
    const ctx = c.getContext('2d')!;
    paint(ctx, strokes, 1);
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y += 2)
      for (let x = 0; x < c.width; x += 2)
        if (data[(y * c.width + x) * 4 + 3]! > 8) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
    if (x1 < 0) return onClose();
    const pad = size * 3;
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
    x1 = Math.min(c.width, x1 + pad); y1 = Math.min(c.height, y1 + pad);
    const out = document.createElement('canvas');
    out.width = x1 - x0;
    out.height = y1 - y0;
    out.getContext('2d')!.drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    const st = useEditor.getState();
    const l = newImage(project, currentScene().duration, out.toDataURL('image/png'), out.width, out.height);
    st.addLayer({ ...l, id: uid(), name: 'Drawing', fit: 'contain', x: x0 + out.width / 2, y: y0 + out.height / 2, w: out.width, h: out.height, anim: { ...l.anim, in: 'none' } } as Layer);
    onClose();
  };
  const penBtn = (id: Pen, icon: React.ReactNode, label: string) => (
    <button type="button" aria-label={label} title={label} className={`h-10 px-3 rounded-lg flex items-center gap-1.5 text-[13px] ${pen === id ? 'bg-accent text-accent-ink' : 'hover:bg-raised'}`} onClick={() => setPen(id)}>{icon}<span className="max-sm:hidden">{label}</span></button>
  );
  return (
    <div className="fixed inset-0 z-[95] bg-black/85 flex flex-col items-center justify-center gap-3 p-4">
      <div className="bg-surface text-ink rounded-2xl shadow-lift px-2 py-1.5 flex items-center gap-1 flex-wrap justify-center">
        {penBtn('pen', <Pencil size={16} />, 'Pen')}
        {penBtn('marker', <Pencil size={18} strokeWidth={3} />, 'Marker')}
        {penBtn('highlighter', <Highlighter size={16} />, 'Highlighter')}
        {penBtn('eraser', <Eraser size={16} />, 'Eraser')}
        <span className="w-px h-6 bg-line mx-1" />
        {PEN_COLORS.map((c) => <button type="button" key={c} aria-label={`Colour ${c}`} className={`h-7 w-7 rounded-full ring-1 ring-black/20 ${color === c ? 'ring-2 ring-accent ring-offset-2' : ''}`} style={{ background: c }} onClick={() => { setColor(c); if (pen === 'eraser') setPen('pen'); }} />)}
        <label className="h-7 w-7 rounded-full overflow-hidden ring-1 ring-black/20 relative" title="Any colour" style={{ background: 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)' }}>
          <input type="color" className="absolute inset-0 opacity-0" value={color} onChange={(e) => setColor(e.target.value)} />
        </label>
        <span className="w-px h-6 bg-line mx-1" />
        <input type="range" aria-label="Size" min={1} max={60} value={size} onChange={(e) => setSize(Number(e.target.value))} className="w-24 accent-[rgb(var(--accent))]" />
        <button type="button" aria-label="Undo stroke" className="h-10 w-10 grid place-items-center rounded-lg hover:bg-raised disabled:opacity-40" disabled={!strokes.length} onClick={() => setStrokes((s) => s.slice(0, -1))}><Undo2 size={16} /></button>
        <button type="button" className="h-10 px-3 rounded-lg hover:bg-raised text-[13px] disabled:opacity-40" disabled={!strokes.length} onClick={() => setStrokes([])}>Clear</button>
      </div>
      <div className="relative shadow-lift" style={{ width: box.w, height: box.h }}>
        <canvas ref={bg} className="absolute inset-0 w-full h-full opacity-90" />
        <canvas
          ref={ink}
          className="absolute inset-0 w-full h-full touch-none cursor-crosshair"
          onPointerDown={(e) => {
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
            cur.current = { pen, color, size, pts: [at(e)] };
            redraw([...strokes, cur.current]);
          }}
          onPointerMove={(e) => {
            if (!cur.current) return;
            cur.current.pts.push(at(e));
            redraw([...strokes, cur.current]);
          }}
          onPointerUp={() => {
            if (cur.current) setStrokes((s) => [...s, cur.current!]);
            cur.current = null;
          }}
        />
      </div>
      <div className="flex gap-2">
        <button type="button" className="h-10 px-5 rounded-lg bg-white/15 text-white hover:bg-white/25" onClick={onClose}>Cancel</button>
        <button type="button" className="h-10 px-6 rounded-lg bg-white text-[#3B2A80] font-semibold hover:bg-white/90" onClick={done}>Done</button>
      </div>
    </div>
  );
}
