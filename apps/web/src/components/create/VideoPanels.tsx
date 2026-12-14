/**
 * Video editor panels: Captions (from a script or a song's lyrics), Adjustment (colour and light over
 * whole clips), and the Project panel shown when nothing is selected (settings, details, checks).
 */
import { useEffect, useMemo, useState } from 'react';
import { Captions as CaptionsIcon, Music2, ListChecks, Trash2, Check, AlertTriangle, Info, Wand2, Volume2, Palette, Sun } from 'lucide-react';
import { parseChordPro } from '@psalter/core';
import { useEditor } from '../../lib/create/store';
import { useLibrary } from '../../lib/library';
import { FORMATS, IMAGE_FILTERS, NO_ADJUST, newText, sceneStarts, totalDuration, type ImageAdjust, type Layer, type Project, type Scene, type TextLayer } from '../../lib/create/model';
import { Row, Slider } from './Inspector';
import { SearchBox } from './Panels';
import { fmtTime } from './Timeline';

const uid = () => crypto.randomUUID?.() ?? Math.random().toString(36).slice(2);

// ------------------------------------------------------------------ captions

interface CapStyle { id: string; name: string; patch: Partial<TextLayer> }
const CAP_STYLES: CapStyle[] = [
  { id: 'clean', name: 'Clean', patch: { color: '#FFFFFF', effect: 'shadow', effectColor: '#000000', effectAmount: 60, weight: 700, font: 'Montserrat' } },
  { id: 'box', name: 'Boxed', patch: { color: '#FFFFFF', effect: 'pill', effectColor: '#000000', effectAmount: 70, weight: 600, font: 'Inter' } },
  { id: 'yellow', name: 'Yellow', patch: { color: '#FFE14D', effect: 'outline', effectColor: '#000000', effectAmount: 55, weight: 800, font: 'Montserrat' } },
  { id: 'gold', name: 'Gold serif', patch: { color: '#F3D58A', effect: 'lift', effectColor: '#000000', effectAmount: 50, weight: 600, font: 'Lora', italic: false } },
  { id: 'bold', name: 'Bold caps', patch: { color: '#FFFFFF', effect: 'outline', effectColor: '#000000', effectAmount: 70, weight: 900, font: 'Arial Black', uppercase: true } },
  { id: 'neon', name: 'Neon', patch: { color: '#FFFFFF', effect: 'neon', effectColor: '#36E2FF', effectAmount: 60, weight: 700, font: 'Montserrat' } },
];

/** Puts caption lines on the video, one after another, spread evenly over [from, to). Old captions are replaced. */
function placeCaptions(lines: string[], style: CapStyle, opts: { from: number; to: number; pos: 'bottom' | 'middle' | 'top' }) {
  const st = useEditor.getState();
  const p = st.project!;
  const starts = sceneStarts(p);
  const span = Math.max(0.5, opts.to - opts.from);
  const each = span / Math.max(1, lines.length);
  const s = Math.min(p.w, p.h);
  const y = opts.pos === 'bottom' ? p.h * 0.84 : opts.pos === 'top' ? p.h * 0.14 : p.h * 0.5;
  const scenes: Scene[] = p.scenes.map((sc) => ({ ...sc, layers: sc.layers.filter((l) => !(l.kind === 'text' && l.caption)) }));
  lines.forEach((text, i) => {
    const a = opts.from + i * each, b = a + each;
    // The clip it starts in; it ends with that clip at the latest.
    let si = starts.findLastIndex((x) => x <= a + 1e-6);
    if (si < 0) si = 0;
    const sc = scenes[si]!;
    const local = a - starts[si]!;
    const end = Math.min(sc.duration, b - starts[si]!);
    if (end - local < 0.15) return;
    const l = newText(p, sc.duration, {
      text, size: Math.round(s * 0.05), w: p.w * 0.86, lineHeight: 1.2, align: 'center', name: 'Caption', caption: true,
      anim: { in: 'fade', out: 'fade', inDur: Math.min(0.25, each / 4), outDur: Math.min(0.2, each / 4) }, ...style.patch,
    });
    sc.layers.push({ ...l, id: uid(), y, start: Math.max(0, local), end } as Layer);
  });
  st.commit({ ...p, scenes });
}

/** Lyric lines of a song, in the order sung (its arrangement where one is written). */
function songLines(body: string): string[] {
  const song = parseChordPro(body);
  const order = song.meta.arrangement ? String(song.meta.arrangement).split(/\s*,\s*/) : [];
  const byCode = new Map(song.sections.map((s) => [s.code.toLowerCase(), s]));
  const seq = order.length
    ? order.flatMap((c) => {
        const m = c.match(/^(.+?)(?:\s*x\s*(\d+))?$/i);
        const sec = m && byCode.get(m[1]!.toLowerCase());
        return sec ? Array(Number(m![2] ?? 1)).fill(sec) : [];
      })
    : song.sections;
  const out: string[] = [];
  for (const sec of seq.length ? seq : song.sections)
    for (const ln of sec.lines) if (ln.kind === 'lyric' && ln.text.trim()) out.push(ln.text.replace(/\$\d+\w*\$?\d*/g, '').replace(/\s+/g, ' ').trim());
  return out.filter(Boolean);
}

export function CaptionsPanel() {
  const project = useEditor((s) => s.project)!;
  const [tab, setTab] = useState<'script' | 'lyrics' | 'list'>('script');
  const [script, setScript] = useState('');
  const [style, setStyle] = useState(CAP_STYLES[0]!);
  const [pos, setPos] = useState<'bottom' | 'middle' | 'top'>('bottom');
  const [q, setQ] = useState('');
  const [perLine, setPerLine] = useState(2);
  const lib = useLibrary();
  useEffect(() => {
    if (tab === 'lyrics' && !lib.ready) void lib.load();
  }, [tab, lib]);
  const [hymnBusy, setHymnBusy] = useState(false);
  const total = totalDuration(project);
  const caps = useMemo(() => {
    const starts = sceneStarts(project);
    return project.scenes.flatMap((s, i) => s.layers.filter((l): l is TextLayer => l.kind === 'text' && !!l.caption).map((l) => ({ l, at: starts[i]! + l.start, scene: s })))
      .sort((a, b) => a.at - b.at);
  }, [project]);
  const songs = useMemo(() => {
    const w = q.toLowerCase();
    return lib.songs.filter((s) => !w || s.title.toLowerCase().includes(w)).slice(0, 40);
  }, [lib.songs, q]);
  const [secs, setSecs] = useState(3);
  const [stretch, setStretch] = useState(true);
  const st = useEditor.getState();
  /** Lengthens the last clip so each caption gets about `secs` seconds, then places them. */
  const make = (lines: string[]) => {
    if (!lines.length) return;
    let p = useEditor.getState().project!;
    const need = lines.length * secs - totalDuration(p);
    if (stretch && need > 0.05) {
      const last = p.scenes[p.scenes.length - 1]!;
      p = { ...p, scenes: p.scenes.map((s) => (s.id === last.id ? { ...s, duration: Math.round((s.duration + need) * 10) / 10, layers: s.layers.map((l) => (l.end >= s.duration - 0.01 ? { ...l, end: s.duration + need } : l)) } : s)) };
      st.commit(p);
    }
    placeCaptions(lines, style, { from: 0, to: totalDuration(useEditor.getState().project!), pos });
    setTab('list');
  };
  const group = (lines: string[]) => {
    const out: string[] = [];
    for (let i = 0; i < lines.length; i += perLine) out.push(lines.slice(i, i + perLine).join('\n'));
    return out;
  };
  const styleRow = (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-1.5">
        {CAP_STYLES.map((c) => (
          <button type="button" key={c.id} className={`h-12 rounded-lg bg-zinc-800 text-[13px] ring-1 ${style.id === c.id ? 'ring-accent ring-2' : 'ring-line'}`} style={{ color: c.patch.color, fontFamily: c.patch.font, fontWeight: c.patch.weight, textTransform: c.patch.uppercase ? 'uppercase' : 'none', textShadow: c.patch.effect === 'neon' ? `0 0 8px ${c.patch.effectColor}` : '0 1px 3px #000' }} onClick={() => setStyle(c)}>{c.name}</button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-[12px]"><input type="checkbox" checked={stretch} onChange={(e) => setStretch(e.target.checked)} className="h-4 w-4 accent-[rgb(var(--accent))]" /> Lengthen the video so each caption shows for</label>
      {stretch && <Row label="Seconds each"><Slider value={secs} min={1} max={8} step={0.5} onChange={setSecs} suffix="s" /></Row>}
      <div className="flex gap-1.5">
        {(['bottom', 'middle', 'top'] as const).map((p) => <button type="button" key={p} className={`chip flex-1 justify-center ${pos === p ? 'chip-on' : ''}`} onClick={() => setPos(p)}>{p[0]!.toUpperCase() + p.slice(1)}</button>)}
      </div>
    </div>
  );
  return (
    <div className="space-y-3">
      <div className="flex gap-1.5">
        <button type="button" className={`chip ${tab === 'script' ? 'chip-on' : ''}`} onClick={() => setTab('script')}><CaptionsIcon size={13} /> From script</button>
        <button type="button" className={`chip ${tab === 'lyrics' ? 'chip-on' : ''}`} onClick={() => setTab('lyrics')}><Music2 size={13} /> Song lyrics</button>
        <button type="button" className={`chip ${tab === 'list' ? 'chip-on' : ''}`} onClick={() => setTab('list')}><ListChecks size={13} /> Captions ({caps.length})</button>
      </div>
      {tab === 'script' && (
        <>
          <p className="text-xs text-muted">Type or paste what is said or sung. Each line becomes a caption, spread evenly over the video ({fmtTime(total)}). Fine-tune timings on the timeline.</p>
          <textarea className="input w-full h-40 p-2 text-[13px]" placeholder={'Welcome to our Sunday service\nPlease stand as we worship'} value={script} onChange={(e) => setScript(e.target.value)} />
          {styleRow}
          <button type="button" className="btn-primary w-full h-10" disabled={!script.trim()} onClick={() => make(script.split('\n').map((x) => x.trim()).filter(Boolean))}><Wand2 size={16} /> Make captions</button>
        </>
      )}
      {tab === 'lyrics' && (
        <>
          <p className="text-xs text-muted">Pick a song from your library: its lyrics become captions in the order they are sung, spread over the video. Only use songs you are licensed to show.</p>
          {styleRow}
          <Row label="Lines per caption"><Slider value={perLine} min={1} max={4} onChange={setPerLine} /></Row>
          <SearchBox value={q} onChange={setQ} placeholder="Search your songs" />
          <div className="space-y-1">
            {songs.map((s) => (
              <button type="button" key={s.id} className="w-full text-left card px-3 py-2 hover:ring-1 hover:ring-accent" onClick={() => make(group(songLines(s.body)))}>
                <div className="text-[13px] font-semibold truncate">{s.title}</div>
                <div className="text-[11px] text-muted truncate">{s.artist ?? ''}{s.key ? ` · ${s.key}` : ''}</div>
              </button>
            ))}
            {!songs.length && (!lib.ready ? <p className="text-sm text-muted">Loading songs…</p> : lib.songs.length ? <p className="text-sm text-muted">No songs match.</p> : (
              <div className="card p-3 space-y-2 text-sm">
                <p>There are no songs on this device yet. Add your own in the Library, or get the free public-domain hymns.</p>
                <button type="button" className="btn-soft h-9 px-3 text-sm" disabled={hymnBusy} onClick={async () => { setHymnBusy(true); try { await lib.enableHymns(); } finally { setHymnBusy(false); } }}>{hymnBusy ? 'Adding hymns…' : 'Add the free hymns'}</button>
              </div>
            ))}
          </div>
        </>
      )}
      {tab === 'list' && (
        <>
          {!caps.length && <p className="text-sm text-muted">No captions yet. Make some from a script or a song.</p>}
          {!!caps.length && (
            <div className="flex gap-2">
              <select className="input h-9 flex-1" aria-label="Style for every caption" value="" onChange={(e) => { const c = CAP_STYLES.find((x) => x.id === e.target.value); if (!c) return; const p = useEditor.getState().project!; st.commit({ ...p, scenes: p.scenes.map((s) => ({ ...s, layers: s.layers.map((l) => (l.kind === 'text' && l.caption ? ({ ...l, ...c.patch } as Layer) : l)) })) }); }}>
                <option value="">Style every caption…</option>
                {CAP_STYLES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <button type="button" className="btn-ghost h-9 px-3 text-danger text-sm" onClick={() => { const p = useEditor.getState().project!; st.commit({ ...p, scenes: p.scenes.map((s) => ({ ...s, layers: s.layers.filter((l) => !(l.kind === 'text' && l.caption)) })) }); }}><Trash2 size={14} /> Remove all</button>
            </div>
          )}
          <div className="space-y-1.5">
            {caps.map(({ l, at }) => (
              <div key={l.id} className="flex items-start gap-2">
                <button type="button" className="text-[11px] text-accent tabular-nums pt-2 w-12 shrink-0 text-left" title="Go to this caption" onClick={() => { st.setTime(at + 0.01); st.select(l.id); }}>{fmtTime(at)}</button>
                <textarea className="input flex-1 min-h-[38px] p-1.5 text-[13px] resize-y" rows={Math.min(3, l.text.split('\n').length)} value={l.text} onChange={(e) => st.patchLayer(l.id, { text: e.target.value }, 'cap')} aria-label="Caption text" />
                <button type="button" aria-label="Remove caption" className="h-8 w-8 grid place-items-center rounded-md text-muted hover:text-danger" onClick={() => st.removeLayer(l.id)}><Trash2 size={14} /></button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ adjustment (whole clips)

const LUTS: { id: string; name: string; adjust: Partial<ImageAdjust> }[] = [
  ...IMAGE_FILTERS.filter((f) => f.id !== 'none'),
  { id: 'teal-orange', name: 'Teal & orange', adjust: { contrast: 115, saturation: 115, warmth: 25, tint: '#00A3A3', tintAmount: 12 } },
  { id: 'film', name: 'Film', adjust: { contrast: 108, saturation: 85, fade: 18, warmth: 10, vignette: 25 } },
  { id: 'night', name: 'Night', adjust: { brightness: 85, contrast: 112, saturation: 80, tint: '#1E3A8A', tintAmount: 20 } },
  { id: 'glow', name: 'Soft glow', adjust: { brightness: 108, contrast: 92, fade: 10, blur: 0.4 } },
  { id: 'dramatic', name: 'Dramatic', adjust: { contrast: 135, saturation: 90, vignette: 45, brightness: 95 } },
];

export function AdjustPanel() {
  const project = useEditor((s) => s.project)!;
  const sceneId = useEditor((s) => s.sceneId);
  const scene = project.scenes.find((s) => s.id === sceneId) ?? project.scenes[0]!;
  const a: ImageAdjust = { ...NO_ADJUST, ...scene.adjust };
  const st = useEditor.getState();
  const set = (patch: Partial<ImageAdjust>, key?: string) => st.patchScene(scene.id, { adjust: { ...a, ...patch } }, key);
  const all = () => st.commit({ ...project, scenes: project.scenes.map((s) => ({ ...s, adjust: { ...a } })) });
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted">Colour and light for the whole clip, over everything on it. Clip {project.scenes.indexOf(scene) + 1}: {scene.name}</p>
      <h3 className="section-title">Looks</h3>
      <div className="grid grid-cols-3 gap-1.5">
        <button type="button" className="chip justify-center" onClick={() => st.patchScene(scene.id, { adjust: undefined })}>None</button>
        {LUTS.map((f) => <button type="button" key={f.id} className="chip justify-center text-[12px]" onClick={() => st.patchScene(scene.id, { adjust: { ...NO_ADJUST, ...f.adjust } })}>{f.name}</button>)}
      </div>
      <h3 className="section-title pt-1">Fine-tune</h3>
      <Row label="Brightness"><Slider value={a.brightness} min={30} max={180} onChange={(v) => set({ brightness: v }, 'sab')} suffix="%" /></Row>
      <Row label="Contrast"><Slider value={a.contrast} min={30} max={200} onChange={(v) => set({ contrast: v }, 'sac')} suffix="%" /></Row>
      <Row label="Saturation"><Slider value={a.saturation} min={0} max={250} onChange={(v) => set({ saturation: v }, 'sas')} suffix="%" /></Row>
      <Row label="Warmth"><Slider value={a.warmth} min={-100} max={100} onChange={(v) => set({ warmth: v }, 'saw')} /></Row>
      <Row label="Hue"><Slider value={a.hue} min={-180} max={180} onChange={(v) => set({ hue: v }, 'sah')} suffix="°" /></Row>
      <Row label="Fade"><Slider value={a.fade ?? 0} min={0} max={100} onChange={(v) => set({ fade: v }, 'saf')} /></Row>
      <Row label="Vignette"><Slider value={a.vignette} min={0} max={100} onChange={(v) => set({ vignette: v }, 'sav')} /></Row>
      <Row label="Sepia"><Slider value={a.sepia ?? 0} min={0} max={100} onChange={(v) => set({ sepia: v }, 'sase')} /></Row>
      <Row label="Blur"><Slider value={a.blur} min={0} max={12} step={0.2} onChange={(v) => set({ blur: v }, 'sabl')} suffix="px" /></Row>
      <div className="flex gap-2">
        <button type="button" className="btn-soft flex-1 h-9 text-sm" onClick={all}><Check size={14} /> Apply to all clips</button>
        <button type="button" className="btn-ghost h-9 px-3 text-sm" onClick={() => st.patchScene(scene.id, { adjust: undefined })}>Reset</button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ project panel (nothing selected)

interface Issue { level: 'warn' | 'info'; text: string; fix?: () => void; fixLabel?: string; at?: number }
function hexLum(c: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(c);
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** Real checks over the project: things that are easy to miss before exporting. */
export function analyze(p: Project): Issue[] {
  const out: Issue[] = [];
  const st = useEditor.getState();
  const starts = sceneStarts(p);
  const total = totalDuration(p);
  const minSide = Math.min(p.w, p.h);
  p.scenes.forEach((s, i) => {
    const at = starts[i]!;
    if (!s.layers.length && s.background.kind === 'color') out.push({ level: 'info', text: `Clip ${i + 1} is an empty colour.`, at });
    if (s.duration < 1) out.push({ level: 'warn', text: `Clip ${i + 1} is only ${s.duration.toFixed(1)} s long: hard to see.`, at, fixLabel: 'Make it 2 s', fix: () => st.patchScene(s.id, { duration: 2 }) });
    for (const l of s.layers) {
      if (l.hidden) continue;
      if (l.kind === 'text') {
        if (l.size < minSide * 0.028) out.push({ level: 'warn', text: `Text “${l.text.slice(0, 24)}” in clip ${i + 1} may be too small to read on a phone.`, at: at + l.start, fixLabel: 'Make bigger', fix: () => st.patchLayer(l.id, { size: Math.round(minSide * 0.04) }) });
        if (s.background.kind === 'color' && l.effect === 'none') {
          const a = hexLum(l.color), b = hexLum(s.background.color);
          if (a !== null && b !== null && contrast(a, b) < 3) out.push({ level: 'warn', text: `Text “${l.text.slice(0, 24)}” in clip ${i + 1} is hard to read on its background.`, at: at + l.start, fixLabel: 'Add a shadow', fix: () => st.patchLayer(l.id, { effect: 'shadow', effectColor: b > 0.4 ? '#000000' : '#000000', effectAmount: 60 }) });
        }
        if (l.end - l.start < Math.max(1, l.text.split(/\s+/).length * 0.25)) out.push({ level: 'info', text: `Text “${l.text.slice(0, 24)}” in clip ${i + 1} is on screen too briefly to read it all.`, at: at + l.start });
      }
      const off = l.x + l.w / 2 < 0 || l.x - l.w / 2 > p.w || l.y + l.h / 2 < 0 || l.y - l.h / 2 > p.h;
      if (off) out.push({ level: 'warn', text: `${l.name} in clip ${i + 1} is outside the frame and will not be seen.`, at: at + l.start, fixLabel: 'Bring it in', fix: () => st.patchLayer(l.id, { x: p.w / 2, y: p.h / 2 }) });
      if (l.end > s.duration + 0.01) out.push({ level: 'info', text: `${l.name} in clip ${i + 1} runs past the end of its clip.`, at, fixLabel: 'Fit', fix: () => st.patchLayer(l.id, { end: s.duration }) });
    }
  });
  for (const a of p.audio) {
    if (a.start + a.duration > total + 0.05) out.push({ level: 'info', text: `Audio “${a.name}” runs past the end of the video and will be cut.`, at: a.start, fixLabel: 'Fit', fix: () => st.patchAudio(a.id, { duration: Math.max(0.3, total - a.start), fadeOut: Math.min(2, a.fadeOut || 1.5) }) });
    if (!a.muted && a.volume > 0.95 && p.audio.length > 1) out.push({ level: 'info', text: `Audio “${a.name}” is at full volume while other audio plays.`, at: a.start });
  }
  if (!p.audio.length) out.push({ level: 'info', text: 'There is no audio yet. Videos without sound are often skipped on social media.' });
  if (total > 0 && !p.scenes.some((s) => s.layers.some((l) => l.kind === 'text' && l.caption)) && p.audio.length) out.push({ level: 'info', text: 'No captions: many people watch with the sound off. Add captions from the Captions tab.' });
  return out;
}

export function ProjectPanel({ clip }: { clip: React.ReactNode }) {
  const project = useEditor((s) => s.project)!;
  const sceneId = useEditor((s) => s.sceneId);
  const [tab, setTab] = useState<'clip' | 'project' | 'details'>('clip');
  const [issues, setIssues] = useState<Issue[] | null>(null);
  const st = useEditor.getState();
  const total = totalDuration(project);
  const scene = project.scenes.find((s) => s.id === sceneId) ?? project.scenes[0]!;
  const fmt = FORMATS.find((f) => f.w === project.w && f.h === project.h);
  const layers = project.scenes.reduce((n, s) => n + s.layers.length, 0);
  const evenVolume = () => st.commit({ ...project, audio: project.audio.map((a, i) => ({ ...a, muted: false, volume: project.audio.length > 1 && i > 0 ? 0.55 : 0.85 })) });
  const sameColours = () => { const a = scene.adjust; st.commit({ ...project, scenes: project.scenes.map((s) => ({ ...s, adjust: a ? { ...a } : undefined })) }); };
  const brighter = () => st.commit({ ...project, scenes: project.scenes.map((s) => { const a = { ...NO_ADJUST, ...s.adjust }; return { ...s, adjust: { ...a, brightness: Math.min(160, a.brightness + 8), contrast: Math.min(160, a.contrast + 6), saturation: Math.min(180, a.saturation + 10) } }; }) });
  return (
    <>
      <div className="h-10 shrink-0 flex items-end gap-4 px-3 border-b border-line/60">
        {(['clip', 'project', 'details'] as const).map((t) => <button type="button" key={t} onClick={() => setTab(t)} className={`h-10 text-[13px] border-b-2 -mb-px ${tab === t ? 'border-accent text-ink font-semibold' : 'border-transparent text-muted hover:text-ink'}`}>{t === 'clip' ? 'Clip' : t === 'project' ? 'Project' : 'Details'}</button>)}
      </div>
      {tab === 'clip' && <div className="flex-1 overflow-y-auto px-1">{clip}</div>}
      {tab !== 'clip' && <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {tab === 'project' ? (
          <>
            <section className="space-y-2">
              <h3 className="section-title">Edit everything at once</h3>
              <button type="button" className="btn-soft w-full h-10 text-sm justify-start px-3" onClick={brighter}><Sun size={15} /> Make colours better (brighter, livelier)</button>
              <button type="button" className="btn-soft w-full h-10 text-sm justify-start px-3" onClick={sameColours}><Palette size={15} /> Make colours consistent (copy this clip's look)</button>
              <button type="button" className="btn-soft w-full h-10 text-sm justify-start px-3" disabled={!project.audio.length} onClick={evenVolume}><Volume2 size={15} /> Make volume consistent</button>
            </section>
            <section className="space-y-2">
              <div className="flex items-center"><h3 className="section-title flex-1">Check my video</h3><button type="button" className="btn-primary h-8 px-3 text-[12px]" onClick={() => setIssues(analyze(useEditor.getState().project!))}><ListChecks size={14} /> Analyze</button></div>
              {issues && !issues.length && <p className="text-sm text-emerald-400 flex items-center gap-1.5"><Check size={15} /> Nothing to fix. Ready to export.</p>}
              {issues?.map((x, i) => (
                <div key={i} className="card p-2.5 flex gap-2 text-[12px]">
                  {x.level === 'warn' ? <AlertTriangle size={15} className="text-amber-400 shrink-0 mt-0.5" /> : <Info size={15} className="text-sky-400 shrink-0 mt-0.5" />}
                  <div className="flex-1 space-y-1.5">
                    <div>{x.text}</div>
                    <div className="flex gap-1.5">
                      {x.at !== undefined && <button type="button" className="chip text-[11px] h-6" onClick={() => st.setTime(x.at! + 0.01)}>Go to {fmtTime(x.at)}</button>}
                      {x.fix && <button type="button" className="chip chip-on text-[11px] h-6" onClick={() => { x.fix!(); setIssues((list) => list?.filter((_, j) => j !== i) ?? null); }}>{x.fixLabel}</button>}
                    </div>
                  </div>
                </div>
              ))}
            </section>
          </>
        ) : (
          <dl className="text-[13px] grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
            <dt className="text-muted">Name</dt><dd className="truncate">{project.name}</dd>
            <dt className="text-muted">Size</dt><dd>{project.w} × {project.h}{fmt ? ` · ${fmt.name}` : ''}</dd>
            <dt className="text-muted">Frame rate</dt><dd>{project.fps} fps</dd>
            <dt className="text-muted">Length</dt><dd>{fmtTime(total)}</dd>
            <dt className="text-muted">Clips</dt><dd>{project.scenes.length}</dd>
            <dt className="text-muted">Layers</dt><dd>{layers}</dd>
            <dt className="text-muted">Audio</dt><dd>{project.audio.length}</dd>
            <dt className="text-muted">Markers</dt><dd>{project.markers?.length ?? 0}</dd>
            <dt className="text-muted">Created</dt><dd>{new Date(project.createdAt).toLocaleString()}</dd>
            <dt className="text-muted">Changed</dt><dd>{new Date(project.updatedAt).toLocaleString()}</dd>
            <dt className="text-muted">Saved on</dt><dd>This device</dd>
          </dl>
        )}
      </div>}
    </>
  );
}

/** Reads the selected text aloud with the device's own voice (a preview: it is not added to the video). */
export function SpeakButton({ text }: { text: string }) {
  const [on, setOn] = useState(false);
  const [voice, setVoice] = useState('');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return;
    const load = () => setVoices(speechSynthesis.getVoices());
    load();
    speechSynthesis.addEventListener('voiceschanged', load);
    return () => { speechSynthesis.removeEventListener('voiceschanged', load); speechSynthesis.cancel(); };
  }, []);
  if (typeof speechSynthesis === 'undefined') return null;
  return (
    <div className="space-y-1.5">
      <div className="flex gap-2">
        <select className="input h-9 flex-1 text-xs" value={voice} onChange={(e) => setVoice(e.target.value)} aria-label="Voice">
          <option value="">Default voice</option>
          {voices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>)}
        </select>
        <button type="button" className="btn-soft h-9 px-3 text-sm" onClick={() => {
          if (on) { speechSynthesis.cancel(); setOn(false); return; }
          const u = new SpeechSynthesisUtterance(text);
          const v = voices.find((x) => x.voiceURI === voice);
          if (v) u.voice = v;
          u.onend = () => setOn(false);
          setOn(true);
          speechSynthesis.speak(u);
        }}>{on ? 'Stop' : 'Read aloud'}</button>
      </div>
      <p className="text-[11px] text-muted">Preview with this device's voice. To have a voice in the video, record a voice-over with the mic button on the timeline.</p>
    </div>
  );
}
