/**
 * Create: the full-screen video & design editor.
 *
 *   ┌ top bar: back · Menu · title · save status ········· Export ┐
 *   │ library tabs  │        player         │  details tabs      │
 *   │ (media, text, │  (page / video, with  │  (edit what is     │
 *   │  stickers…)   │   play, ratio, zoom)  │   selected)        │
 *   ├───────────────┴───────────────────────┴────────────────────┤
 *   │ timeline: toolbar · ruler · overlay tracks · main · audio   │
 *   └─────────────────────────────────────────────────────────────┘
 * On phones the player sits on top, the timeline below, and the library and details open as sheets.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Menu as MenuIcon, Download, Play, Pause, Maximize, Minimize, Check, Loader2, X, ChevronDown, FileDown, Copy as CopyIcon, FolderOpen,
  Keyboard, Image as ImageIcon, Music, Type, Sticker, Sparkles, ArrowLeftRight, SlidersHorizontal, Wand2, Layers3, LayoutTemplate, Upload, Film, SkipBack, SkipForward,
  Captions, SunMedium,
} from 'lucide-react';
import { CaptionsPanel, AdjustPanel, ProjectPanel, SpeakButton } from '../components/create/VideoPanels';
import { useEditor, flushSave, duplicateProject } from '../lib/create/store';
import { FORMATS, sceneStarts, totalDuration, type Project } from '../lib/create/model';
import { adaptScenes } from '../lib/create/library';
import { download, exportAllPages, exportImage, exportProjectFile, exportVideo, fileName, videoFormats, type VideoFormat } from '../lib/create/export';
import { db } from '../lib/db';
import { Stage } from '../components/create/Stage';
import { Panel, type PanelId } from '../components/create/Panels';
import { AnimationsPanel, EffectsPanel, FiltersPanel, TransitionsPanel } from '../components/create/Presets';
import { Inspector, InspectOnly, Row, Slider, type InspectSection } from '../components/create/Inspector';
import { Timeline, useTimelineSel, fmtTime, deleteSelected, splitSelected, duplicateSelected, trimAtPlayhead } from '../components/create/Timeline';

// ------------------------------------------------------------------ library tabs

type Tab = 'media' | 'audio' | 'text' | 'captions' | 'adjust' | 'stickers' | 'effects' | 'transitions' | 'filters' | 'animation' | 'backgrounds' | 'templates';
const TABS: { id: Tab; label: string; icon: typeof Type }[] = [
  { id: 'media', label: 'Media', icon: Upload },
  { id: 'audio', label: 'Audio', icon: Music },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'captions', label: 'Captions', icon: Captions },
  { id: 'stickers', label: 'Stickers', icon: Sticker },
  { id: 'effects', label: 'Effects', icon: Sparkles },
  { id: 'transitions', label: 'Transitions', icon: ArrowLeftRight },
  { id: 'filters', label: 'Filters', icon: SlidersHorizontal },
  { id: 'adjust', label: 'Adjust', icon: SunMedium },
  { id: 'animation', label: 'Animation', icon: Wand2 },
  { id: 'backgrounds', label: 'Backgrounds', icon: Layers3 },
  { id: 'templates', label: 'Templates', icon: LayoutTemplate },
];
const PANEL_OF: Partial<Record<Tab, PanelId>> = { media: 'uploads', audio: 'audio', text: 'text', stickers: 'elements', backgrounds: 'backgrounds', templates: 'templates' };
function LibraryBody({ tab }: { tab: Tab }) {
  switch (tab) {
    case 'effects': return <EffectsPanel />;
    case 'transitions': return <TransitionsPanel />;
    case 'filters': return <FiltersPanel />;
    case 'animation': return <AnimationsPanel />;
    case 'captions': return <CaptionsPanel />;
    case 'adjust': return <AdjustPanel />;
    default: return <Panel id={PANEL_OF[tab]!} />;
  }
}

// ------------------------------------------------------------------ details tabs

type DTab = { id: string; label: string; only: InspectSection[] };
function detailTabs(kind: string | null): DTab[] {
  switch (kind) {
    case 'text': return [{ id: 'text', label: 'Text', only: ['edit', 'effects'] }, { id: 'anim', label: 'Animation', only: ['animate'] }, { id: 'pos', label: 'Position', only: ['position'] }, { id: 'tts', label: 'Speech', only: [] }];
    case 'image': return [{ id: 'basic', label: 'Basic', only: ['edit'] }, { id: 'adjust', label: 'Adjust', only: ['effects'] }, { id: 'anim', label: 'Animation', only: ['animate'] }, { id: 'pos', label: 'Position', only: ['position'] }];
    case 'shape':
    case 'qr': return [{ id: 'basic', label: 'Basic', only: ['edit'] }, { id: 'anim', label: 'Animation', only: ['animate'] }, { id: 'pos', label: 'Position', only: ['position'] }];
    default: return [];
  }
}
function AudioDetails({ id }: { id: string }) {
  const project = useEditor((s) => s.project)!;
  const a = project.audio.find((x) => x.id === id);
  const st = useEditor.getState();
  if (!a) return null;
  const total = totalDuration(project);
  return (
    <div className="space-y-2 p-3">
      <input className="input h-9 font-semibold" value={a.name} onChange={(e) => st.patchAudio(a.id, { name: e.target.value }, 'aname')} aria-label="Audio name" />
      <Row label="Volume"><Slider value={Math.round(a.volume * 100)} min={0} max={100} onChange={(v) => st.patchAudio(a.id, { volume: v / 100 }, 'avol')} suffix="%" /></Row>
      <Row label="Fade in"><Slider value={a.fadeIn} min={0} max={Math.min(10, a.duration / 2)} step={0.1} onChange={(v) => st.patchAudio(a.id, { fadeIn: v }, 'afi')} suffix="s" /></Row>
      <Row label="Fade out"><Slider value={a.fadeOut} min={0} max={Math.min(10, a.duration / 2)} step={0.1} onChange={(v) => st.patchAudio(a.id, { fadeOut: v }, 'afo')} suffix="s" /></Row>
      <Row label="Starts at"><Slider value={a.start} min={0} max={Math.max(0, total - 0.3)} step={0.1} onChange={(v) => st.patchAudio(a.id, { start: v }, 'ast')} suffix="s" /></Row>
      <Row label="Skip first"><Slider value={a.trimStart} min={0} max={Math.max(0, a.fileDuration - 0.3)} step={0.1} onChange={(v) => st.patchAudio(a.id, { trimStart: v, duration: Math.min(a.duration, a.fileDuration - v) }, 'atr')} suffix="s" /></Row>
      <Row label="Length"><Slider value={a.duration} min={0.3} max={Math.max(0.3, a.fileDuration - a.trimStart)} step={0.1} onChange={(v) => st.patchAudio(a.id, { duration: v }, 'adur')} suffix="s" /></Row>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!a.muted} onChange={(e) => st.patchAudio(a.id, { muted: e.target.checked })} className="h-4 w-4 accent-[rgb(var(--accent))]" /> Mute this clip</label>
      <button type="button" className="btn-soft h-9 text-xs w-full" onClick={() => st.patchAudio(a.id, { start: 0, duration: Math.min(a.fileDuration - a.trimStart, total) })}>Fit to the whole video</button>
    </div>
  );
}
function Details({ textRef, tabId, setTabId }: { textRef: React.RefObject<HTMLTextAreaElement>; tabId: string; setTabId: (id: string) => void }) {
  const project = useEditor((s) => s.project)!;
  const sel = useEditor((s) => s.sel);
  const sceneId = useEditor((s) => s.sceneId);
  const audioId = useTimelineSel((s) => s.audioId);
  const scene = project.scenes.find((s) => s.id === sceneId) ?? project.scenes[0]!;
  const layer = scene.layers.find((l) => l.id === sel);
  if (audioId) return (<><DetailsHead tabs={[{ id: 'audio', label: 'Audio', only: [] }]} value="audio" onChange={() => {}} /><div className="flex-1 overflow-y-auto"><AudioDetails id={audioId} /></div></>);
  const tabs = detailTabs(layer?.kind ?? null);
  const cur = tabs.find((t) => t.id === tabId) ?? tabs[0];
  if (!layer) return <ProjectPanel clip={<Inspector textRef={textRef} />} />;
  if (cur?.id === 'tts' && layer.kind === 'text') return (<><DetailsHead tabs={tabs} value="tts" onChange={setTabId} /><div className="flex-1 overflow-y-auto p-3 space-y-2"><h3 className="section-title">Text to speech</h3><SpeakButton text={layer.text} /></div></>);
  return (
    <>
      <DetailsHead tabs={tabs.length ? tabs : [{ id: 'clip', label: 'Clip', only: [] }]} value={cur?.id ?? 'clip'} onChange={setTabId} />
      <div className="flex-1 overflow-y-auto px-1">
        <InspectOnly.Provider value={cur ? cur.only : null}>
          <Inspector textRef={textRef} />
        </InspectOnly.Provider>
      </div>
    </>
  );
}
function DetailsHead({ tabs, value, onChange }: { tabs: DTab[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="h-10 shrink-0 flex items-end gap-4 px-3 border-b border-line/60">
      {tabs.map((t) => (
        <button type="button" key={t.id} onClick={() => onChange(t.id)} className={`h-10 text-[13px] border-b-2 -mb-px ${value === t.id ? 'border-accent text-ink font-semibold' : 'border-transparent text-muted hover:text-ink'}`}>{t.label}</button>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ playback (with audio)

/** Moves the playhead in real time while playing, and plays the audio clips in step. */
function usePlayback() {
  const playing = useEditor((s) => s.playing);
  const audio = useEditor((s) => s.project?.audio);
  const els = useRef(new Map<string, { el: HTMLAudioElement; url: string; key: string }>());

  // One <audio> per clip, from the file saved on this device.
  useEffect(() => {
    const map = els.current;
    const want = new Set((audio ?? []).map((a) => a.id));
    for (const [id, x] of map) if (!want.has(id)) { x.el.pause(); URL.revokeObjectURL(x.url); map.delete(id); }
    for (const a of audio ?? []) {
      if (map.get(a.id)?.key === a.key) continue;
      void db.meta.get(a.key).then((row) => {
        const blob = row?.value as Blob | undefined;
        if (!blob || map.has(a.id)) return;
        const url = URL.createObjectURL(blob);
        const el = new Audio(url);
        el.preload = 'auto';
        map.set(a.id, { el, url, key: a.key });
      });
    }
  }, [audio]);
  useEffect(() => () => { for (const x of els.current.values()) { x.el.pause(); URL.revokeObjectURL(x.url); } els.current.clear(); }, []);

  useEffect(() => {
    const map = els.current;
    if (!playing) {
      for (const x of map.values()) x.el.pause();
      return;
    }
    const st = useEditor.getState();
    const total = totalDuration(st.project!);
    if (st.time >= total - 0.05) st.setTime(0);
    const t0 = useEditor.getState().time, n0 = performance.now();
    let raf = 0;
    const tick = () => {
      const s = useEditor.getState();
      const p = s.project!;
      const t = t0 + (performance.now() - n0) / 1000;
      if (t >= totalDuration(p)) {
        s.setTime(totalDuration(p));
        s.setPlaying(false);
        return;
      }
      s.setTime(t);
      for (const a of p.audio) {
        const x = map.get(a.id);
        if (!x) continue;
        const local = t - a.start;
        const inside = !a.muted && local >= 0 && local < a.duration;
        if (inside) {
          const fade = Math.min(1, a.fadeIn > 0 ? local / a.fadeIn : 1, a.fadeOut > 0 ? (a.duration - local) / a.fadeOut : 1);
          x.el.volume = Math.max(0, Math.min(1, a.volume * fade));
          const want = a.trimStart + local;
          if (x.el.paused) {
            x.el.currentTime = want;
            void x.el.play().catch(() => {});
          } else if (Math.abs(x.el.currentTime - want) > 0.25) x.el.currentTime = want;
        } else if (!x.el.paused) x.el.pause();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      for (const x of map.values()) x.el.pause();
    };
  }, [playing]);
}

// ------------------------------------------------------------------ export dialog

export function ExportDialog({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const time = useEditor((s) => s.time);
  const formats = videoFormats();
  const [kind, setKind] = useState<'video' | 'image' | 'pages' | 'project'>(project.video ? 'video' : 'image');
  const [vf, setVf] = useState<VideoFormat | undefined>(formats[0]);
  const [height, setHeight] = useState(1080);
  const [fps, setFps] = useState(30);
  const [img, setImg] = useState<'png' | 'jpg' | 'png-clear'>('png');
  const [scale, setScale] = useState(1);
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const [done, setDone] = useState('');
  const abort = useRef<AbortController | null>(null);
  const total = totalDuration(project);
  const short = Math.min(project.w, project.h);
  const heights = [480, 720, 1080, 1440, 2160].filter((h) => h <= Math.max(1080, short));

  const go = async () => {
    setErr('');
    setDone('');
    setBusy(0);
    try {
      await flushSave();
      if (kind === 'video') {
        if (!vf) throw new Error('This browser cannot record video. Try Chrome or Edge.');
        abort.current = new AbortController();
        const blob = await exportVideo(project, { format: vf, height, fps, signal: abort.current.signal }, setBusy);
        download(blob, fileName(project, vf.id));
        setDone(`Saved ${fileName(project, vf.id)} (${(blob.size / 1048576).toFixed(1)} MB).`);
      } else if (kind === 'image') {
        const blob = await exportImage(project, time, { format: img === 'jpg' ? 'jpg' : 'png', transparent: img === 'png-clear', scale });
        const ext = img === 'jpg' ? 'jpg' : 'png';
        download(blob, fileName(project, ext, project.scenes.length > 1 ? `-${fmtTime(time).replace(':', 'm')}s` : ''));
        setDone('Picture saved.');
      } else if (kind === 'pages') {
        const blob = await exportAllPages(project, { format: img === 'jpg' ? 'jpg' : 'png', transparent: img === 'png-clear', scale }, setBusy);
        download(blob, fileName(project, 'zip'));
        setDone(`Saved ${project.scenes.length} pictures in a ZIP.`);
      } else {
        download(await exportProjectFile(project), fileName(project, 'psalter-design.json'));
        setDone('Project file saved. Open it later from Create → Import a project.');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setErr((e as Error).message || 'Export failed.');
    } finally {
      setBusy(null);
      abort.current = null;
    }
  };
  const opt = (on: boolean) => `h-9 px-3 rounded-lg text-[13px] ${on ? 'bg-accent text-accent-ink font-semibold' : 'bg-raised text-ink hover:bg-line'}`;
  return (
    <div className="fixed inset-0 z-[80] bg-black/60 grid place-items-center p-3" onPointerDown={(e) => e.target === e.currentTarget && busy === null && onClose()}>
      <div className="w-full max-w-md rounded-2xl bg-surface ring-1 ring-line p-4 space-y-3 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center">
          <h2 className="font-semibold text-lg flex-1">Export</h2>
          <button type="button" className="h-8 w-8 grid place-items-center rounded-md hover:bg-raised" aria-label="Close" disabled={busy !== null} onClick={onClose}><X size={18} /></button>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button type="button" className={opt(kind === 'video')} onClick={() => setKind('video')}><Film size={14} className="inline mr-1" />Video</button>
          <button type="button" className={opt(kind === 'image')} onClick={() => setKind('image')}><ImageIcon size={14} className="inline mr-1" />This frame</button>
          <button type="button" className={opt(kind === 'pages')} onClick={() => setKind('pages')}>All pages (ZIP)</button>
          <button type="button" className={opt(kind === 'project')} onClick={() => setKind('project')}>Project file</button>
        </div>
        {kind === 'video' && (
          <div className="space-y-2 text-sm">
            <Row label="Format">{formats.length ? formats.map((f) => <button type="button" key={f.id} className={opt(vf?.id === f.id)} onClick={() => setVf(f)}>{f.id.toUpperCase()}</button>) : <span className="text-danger">Not supported in this browser</span>}</Row>
            <Row label="Resolution">{heights.map((h) => <button type="button" key={h} className={opt(height === h)} onClick={() => setHeight(h)}>{h === 2160 ? '4K' : `${h}p`}</button>)}</Row>
            <Row label="Frame rate">{[24, 30, 60].map((f) => <button type="button" key={f} className={opt(fps === f)} onClick={() => setFps(f)}>{f}</button>)}</Row>
            <p className="text-[12px] text-muted">Length {fmtTime(total)} · {project.audio.filter((a) => !a.muted).length} audio clip(s). The video is recorded as it plays, so it takes about {Math.ceil(total)} s. Keep this tab open.</p>
          </div>
        )}
        {(kind === 'image' || kind === 'pages') && (
          <div className="space-y-2 text-sm">
            <Row label="Type">
              <button type="button" className={opt(img === 'png')} onClick={() => setImg('png')}>PNG</button>
              <button type="button" className={opt(img === 'jpg')} onClick={() => setImg('jpg')}>JPG</button>
              <button type="button" className={opt(img === 'png-clear')} onClick={() => setImg('png-clear')}>PNG, no background</button>
            </Row>
            <Row label="Size">{[0.5, 1, 2].map((s) => <button type="button" key={s} className={opt(scale === s)} onClick={() => setScale(s)}>{Math.round(project.w * s)}×{Math.round(project.h * s)}</button>)}</Row>
            {kind === 'image' && <p className="text-[12px] text-muted">Saves the frame under the playhead ({fmtTime(time, true)}).</p>}
          </div>
        )}
        {kind === 'project' && <p className="text-sm text-muted">One file with everything (pictures and music included) to keep as a backup or open on another device.</p>}
        {busy !== null && (
          <div className="space-y-1">
            <div className="h-2 rounded-full bg-raised overflow-hidden"><div className="h-full bg-accent transition-[width]" style={{ width: `${Math.round(busy * 100)}%` }} /></div>
            <p className="text-[12px] text-muted">{kind === 'video' ? `Recording… ${Math.round(busy * 100)}%` : 'Working…'}</p>
          </div>
        )}
        {err && <p className="text-sm text-danger">{err}</p>}
        {done && <p className="text-sm text-ok flex items-center gap-1"><Check size={15} /> {done}</p>}
        <div className="flex gap-2">
          {busy !== null && kind === 'video' ? (
            <button type="button" className="btn-soft h-11 flex-1" onClick={() => abort.current?.abort()}>Cancel</button>
          ) : (
            <button type="button" className="btn-primary h-11 flex-1" disabled={busy !== null || (kind === 'video' && !vf)} onClick={go}>
              {busy !== null ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />} Export
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ small menus

export function Popover({ open, onClose, children, className }: { open: boolean; onClose: () => void; children: ReactNode; className?: string }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <div className="fixed inset-0 z-[60]" onPointerDown={onClose} />
      <div className={`absolute z-[61] rounded-xl bg-surface ring-1 ring-line shadow-lift p-1 ${className ?? ''}`}>{children}</div>
    </>
  );
}
export const menuItem = 'w-full flex items-center gap-2 h-9 px-3 rounded-lg text-[13px] text-left hover:bg-raised disabled:opacity-40';

export function changeRatio(fmtId: string) {
  const st = useEditor.getState();
  const p = st.project!;
  const f = FORMATS.find((x) => x.id === fmtId);
  if (!f || (f.w === p.w && f.h === p.h)) return;
  st.commit({ ...p, format: f.id, w: f.w, h: f.h, scenes: adaptScenes(p.scenes, p, f) });
}

// ------------------------------------------------------------------ the page

export function CreateEditorPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const project = useEditor((s) => s.project);
  const time = useEditor((s) => s.time);
  const playing = useEditor((s) => s.playing);
  const saveState = useEditor((s) => s.saveState);
  const sel = useEditor((s) => s.sel);
  const [missing, setMissing] = useState(false);
  const [tab, setTab] = useState<Tab>('media');
  const [dtab, setDtab] = useState('');
  const [menu, setMenu] = useState(false);
  const [ratio, setRatio] = useState(false);
  const [exp, setExp] = useState(false);
  const [keys, setKeys] = useState(false);
  const [zoomPick, setZoomPick] = useState<number | 'fit'>('fit');
  const [msg, setMsg] = useState('');
  const [sheet, setSheet] = useState<'library' | 'details' | null>(null);
  const [tlH, setTlH] = useState(() => Number(localStorage.getItem('create:tl-h')) || 280);
  const [libW, setLibW] = useState(() => Number(localStorage.getItem('create:lib-w')) || 380);
  const [detW, setDetW] = useState(() => Number(localStorage.getItem('create:det-w')) || 330);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const playerBox = useRef<HTMLDivElement>(null);
  const playerWrap = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 600, h: 400 });
  const [full, setFull] = useState(false);
  const [savedAt, setSavedAt] = useState('');
  useEffect(() => { if (saveState === 'saved' && project) setSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })); }, [saveState, project?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let live = true;
    void useEditor.getState().open(id).then((ok) => live && !ok && setMissing(true));
    const save = () => void flushSave();
    window.addEventListener('beforeunload', save);
    return () => {
      live = false;
      window.removeEventListener('beforeunload', save);
      useTimelineSel.getState().setAudio(null);
      void useEditor.getState().close();
    };
  }, [id]);
  usePlayback();

  useEffect(() => {
    const el = playerBox.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [project?.id]);
  useEffect(() => {
    const f = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(''), 3500);
    return () => clearTimeout(t);
  }, [msg]);
  useEffect(() => setDtab(''), [sel]);

  const say = useCallback((m: string) => m && setMsg(m), []);
  const editText = useCallback(() => {
    setDtab('text');
    if (window.innerWidth < 1024) setSheet('details');
    setTimeout(() => { textRef.current?.focus(); textRef.current?.select(); }, 60);
  }, []);

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable="true"]')) return;
      const st = useEditor.getState();
      if (!st.project) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? st.redo() : st.undo(); return; }
      if (mod && k === 'y') { e.preventDefault(); st.redo(); return; }
      if (mod && k === 'd') { e.preventDefault(); duplicateSelected(); return; }
      if (mod && k === 'b') { e.preventDefault(); say(splitSelected()); return; }
      if (mod && k === 's') { e.preventDefault(); void flushSave(); return; }
      if (mod) return;
      if (k === 'q') { say(trimAtPlayhead('l')); return; }
      if (k === 'w') { say(trimAtPlayhead('r')); return; }
      if (k === 'm') { const t = Math.round(st.time * 100) / 100, m = st.project.markers ?? [], near = m.find((x) => Math.abs(x - t) < 0.15); st.commit({ ...st.project, markers: near !== undefined ? m.filter((x) => x !== near) : [...m, t].sort((a, b) => a - b) }); return; }
      if (e.key === ' ') { e.preventDefault(); st.setPlaying(!st.playing); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); say(deleteSelected()); return; }
      if (e.key === 'Escape') { st.select(null); useTimelineSel.getState().setAudio(null); return; }
      if (e.key === 'Home') { st.setTime(0); return; }
      if (e.key === 'End') { st.setTime(totalDuration(st.project)); return; }
      if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const scene = st.project.scenes.find((s) => s.id === st.sceneId);
        const l = scene?.layers.find((x) => x.id === st.sel);
        if (l && !l.locked) {
          const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0, dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
          st.patchLayer(l.id, { x: l.x + dx, y: l.y + dy }, 'nudge');
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          st.setTime(st.time + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 1 / 30));
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [say]);

  if (missing)
    return (
      <div data-theme="studio" className="min-h-[100dvh] bg-bg grid place-items-center p-6 text-center">
        <div className="space-y-3">
          <p>This project is not on this device.</p>
          <button type="button" className="btn-primary h-11 px-5" onClick={() => nav('/create')}>Back to Create</button>
        </div>
      </div>
    );
  if (!project)
    return <div data-theme="studio" className="min-h-[100dvh] bg-bg grid place-items-center"><Loader2 className="animate-spin text-muted" /></div>;

  const st = useEditor.getState();
  const total = totalDuration(project);
  const fit = Math.max(0.02, Math.min((box.w - 24) / project.w, (box.h - 24) / project.h));
  const zoom = zoomPick === 'fit' ? fit : zoomPick;
  const fmt = FORMATS.find((f) => f.w === project.w && f.h === project.h);
  const starts = sceneStarts(project);
  const sceneIdx = Math.max(0, starts.findLastIndex((s) => s <= time + 1e-6));

  const libraryTabs = (onPick?: () => void) => (
    <div className="flex gap-0.5 overflow-x-auto no-scrollbar px-1.5 pt-1.5 border-b border-line/60 shrink-0">
      {TABS.map((t) => {
        const I = t.icon;
        return (
          <button
            type="button"
            key={t.id}
            onClick={() => { setTab(t.id); onPick?.(); }}
            className={`shrink-0 w-[62px] h-[52px] rounded-lg flex flex-col items-center justify-center gap-1 text-[11px] ${tab === t.id ? 'text-accent' : 'text-muted hover:text-ink hover:bg-raised/60'}`}
          >
            <I size={18} />
            {t.label}
          </button>
        );
      })}
    </div>
  );
  /** Drag a divider: the library and details panels left / right, the timeline up / down. */
  const dragSize = (e: React.PointerEvent, axis: 'x' | 'y', start: number, sign: 1 | -1, min: number, max: number, set: (v: number) => void, key: string) => {
    e.preventDefault();
    const p0 = axis === 'x' ? e.clientX : e.clientY;
    let last = start;
    document.body.style.cursor = axis === 'x' ? 'col-resize' : 'row-resize';
    const move = (ev: PointerEvent) => { last = Math.max(min, Math.min(max, start + sign * ((axis === 'x' ? ev.clientX : ev.clientY) - p0))); set(last); };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.style.cursor = '';
      localStorage.setItem(key, String(Math.round(last)));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const Divider = ({ onDown, axis }: { onDown: (e: React.PointerEvent) => void; axis: 'x' | 'y' }) => (
    <div
      onPointerDown={onDown}
      title="Drag to resize"
      className={`hidden lg:block shrink-0 relative z-40 group ${axis === 'x' ? 'w-1 cursor-col-resize' : 'h-1 cursor-row-resize'}`}
    >
      <div className={`absolute bg-transparent group-hover:bg-accent/70 transition ${axis === 'x' ? 'inset-y-0 -left-0.5 -right-0.5' : 'inset-x-0 -top-0.5 -bottom-0.5'}`} />
    </div>
  );
  const resizeTimeline = (e: React.PointerEvent) => {
    const y0 = e.clientY, h0 = tlH;
    const move = (ev: PointerEvent) => setTlH(Math.max(150, Math.min(window.innerHeight * 0.65, h0 - (ev.clientY - y0))));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setTlH((h) => (localStorage.setItem('create:tl-h', String(Math.round(h))), h));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <div data-theme="studio" className="h-[100dvh] flex flex-col bg-bg text-ink overflow-hidden">
      {/* ---------------- top bar */}
      <header className="h-12 shrink-0 flex items-center gap-1 px-2 border-b border-line/60 bg-surface">
        <button type="button" className="h-9 w-9 grid place-items-center rounded-lg hover:bg-raised" aria-label="Back to projects" title="Back to projects" onClick={async () => { await flushSave(); nav('/create'); }}><ArrowLeft size={18} /></button>
        <div className="relative">
          <button type="button" className="h-9 px-2.5 rounded-lg hover:bg-raised flex items-center gap-1.5 text-[13px]" onClick={() => setMenu(true)}><MenuIcon size={16} /> <span className="max-sm:hidden">Menu</span></button>
          <Popover open={menu} onClose={() => setMenu(false)} className="left-0 top-10 w-60">
            <button type="button" className={menuItem} onClick={async () => { setMenu(false); download(await exportProjectFile(project), fileName(project, 'psalter-design.json')); }}><FileDown size={15} /> Save project file</button>
            <button type="button" className={menuItem} onClick={async () => { setMenu(false); await flushSave(); const c = await duplicateProject(project); nav(`/create/${c.id}`); }}><CopyIcon size={15} /> Make a copy</button>
            <button type="button" className={menuItem} onClick={() => { setMenu(false); setRatio(true); }}><Maximize size={15} /> Change size / ratio</button>
            <button type="button" className={menuItem} onClick={() => { setMenu(false); setKeys(true); }}><Keyboard size={15} /> Keyboard shortcuts</button>
            <button type="button" className={menuItem} onClick={async () => { setMenu(false); st.commit({ ...project, video: false }); await flushSave(); window.location.reload(); }}><ImageIcon size={15} /> Open in the design editor</button>
            <div className="h-px bg-line my-1" />
            <button type="button" className={menuItem} onClick={async () => { setMenu(false); await flushSave(); nav('/create'); }}><FolderOpen size={15} /> All projects</button>
          </Popover>
        </div>
        <div className="flex-1 min-w-0 flex items-center justify-center gap-2">
          <input className="bg-transparent text-center text-[14px] font-semibold rounded-md px-2 h-8 min-w-0 w-full max-w-[320px] hover:bg-raised focus:bg-raised outline-none" value={project.name} onChange={(e) => st.setName(e.target.value)} aria-label="Project name" />
          <span className="text-[11px] text-muted whitespace-nowrap max-sm:hidden flex items-center gap-1">
            {saveState === 'saved' ? <><Check size={12} /> {savedAt ? `Auto saved ${savedAt}` : 'Saved'}</> : saveState === 'saving' ? <><Loader2 size={12} className="animate-spin" /> Saving…</> : 'Unsaved'}
          </span>
        </div>
        <button type="button" className="h-9 px-4 rounded-lg bg-accent text-accent-ink font-semibold text-[13px] flex items-center gap-1.5 hover:brightness-110" onClick={() => setExp(true)}><Download size={16} /> Export</button>
      </header>

      {/* ---------------- workspace */}
      <div className="flex-1 min-h-0 flex">
        {/* library (desktop) */}
        <aside className="hidden lg:flex shrink-0 flex-col border-r border-line/60 bg-surface" style={{ width: libW }}>
          {libraryTabs()}
          <div className="flex-1 overflow-y-auto p-3"><LibraryBody tab={tab} /></div>
        </aside>
        <Divider axis="x" onDown={(e) => dragSize(e, 'x', libW, 1, 260, Math.max(300, window.innerWidth * 0.45), setLibW, 'create:lib-w')} />

        {/* player */}
        <main ref={playerWrap} className="flex-1 min-w-0 flex flex-col bg-bg">
          <div className="h-9 shrink-0 flex items-center px-3 text-[12px] text-muted border-b border-line/60">
            <span className="font-semibold text-ink/90">Player</span>
            <span className="ml-2 truncate">· {project.scenes[sceneIdx]?.name} ({sceneIdx + 1}/{project.scenes.length})</span>
          </div>
          <div ref={playerBox} className={`flex-1 min-h-0 relative ${zoomPick === 'fit' ? 'overflow-hidden grid place-items-center' : 'overflow-auto'}`} onPointerDown={(e) => { if (e.target === e.currentTarget) { st.select(null); useTimelineSel.getState().setAudio(null); } }}>
            <div className={zoomPick === 'fit' ? '' : 'p-6 w-max mx-auto'}>
              <Stage zoom={zoom} onEditText={editText} />
            </div>
            {msg && <div className="absolute left-1/2 -translate-x-1/2 bottom-3 z-30 rounded-lg bg-black/80 text-white text-[13px] px-3 py-2 max-w-[90%] text-center">{msg}</div>}
          </div>
          <div className="h-11 shrink-0 flex items-center gap-2 px-3 border-t border-line/60 text-[12px]">
            <span className="tabular-nums"><span className="text-accent">{fmtTime(time, true)}</span> <span className="text-muted">/ {fmtTime(total, true)}</span></span>
            <div className="flex-1 flex items-center justify-center gap-1">
              <button type="button" className="h-8 w-8 grid place-items-center rounded-md hover:bg-raised" aria-label="Previous clip" onClick={() => st.setTime(starts[Math.max(0, time - starts[sceneIdx]! > 0.3 ? sceneIdx : sceneIdx - 1)] ?? 0)}><SkipBack size={15} /></button>
              <button type="button" className="h-9 w-9 grid place-items-center rounded-full bg-ink text-bg hover:brightness-90" aria-label={playing ? 'Pause' : 'Play'} title="Play / pause (Space)" onClick={() => st.setPlaying(!playing)}>{playing ? <Pause size={17} /> : <Play size={17} className="ml-0.5" />}</button>
              <button type="button" className="h-8 w-8 grid place-items-center rounded-md hover:bg-raised" aria-label="Next clip" onClick={() => st.setTime(starts[sceneIdx + 1] ?? total)}><SkipForward size={15} /></button>
            </div>
            <div className="relative">
              <button type="button" className="h-8 px-2 rounded-md hover:bg-raised flex items-center gap-1" onClick={() => setRatio(true)}>{fmt ? fmt.name.replace(/ \(.+\)/, '') : `${project.w}×${project.h}`} <ChevronDown size={13} /></button>
              <Popover open={ratio} onClose={() => setRatio(false)} className="right-0 bottom-10 w-64 max-h-[60vh] overflow-y-auto">
                {(['Video', 'Social', 'Print'] as const).map((g) => (
                  <div key={g}>
                    <div className="px-3 pt-2 pb-1 text-[10px] uppercase tracking-wider text-muted">{g}</div>
                    {FORMATS.filter((f) => f.group === g).map((f) => (
                      <button type="button" key={f.id} className={menuItem} onClick={() => { setRatio(false); changeRatio(f.id); }}>
                        <span className="w-5 grid place-items-center"><span className="block border border-current rounded-[2px]" style={{ width: Math.max(6, (16 * f.w) / Math.max(f.w, f.h)), height: Math.max(6, (16 * f.h) / Math.max(f.w, f.h)) }} /></span>
                        <span className="flex-1">{f.name}</span>
                        {fmt?.id === f.id && <Check size={14} className="text-accent" />}
                      </button>
                    ))}
                  </div>
                ))}
              </Popover>
            </div>
            <select className="h-8 rounded-md bg-raised px-1.5 text-[12px] max-sm:hidden" value={String(zoomPick)} onChange={(e) => setZoomPick(e.target.value === 'fit' ? 'fit' : Number(e.target.value))} aria-label="Zoom">
              <option value="fit">Fit</option>
              {[0.25, 0.5, 0.75, 1].map((z) => <option key={z} value={z}>{z * 100}%</option>)}
            </select>
            <button
              type="button"
              className="h-8 w-8 grid place-items-center rounded-md hover:bg-raised"
              aria-label={full ? 'Exit full screen' : 'Full screen'}
              onClick={() => (document.fullscreenElement ? void document.exitFullscreen() : void playerWrap.current?.requestFullscreen().then(() => setZoomPick('fit')))}
            >
              {full ? <Minimize size={15} /> : <Maximize size={15} />}
            </button>
          </div>
        </main>

        {/* details (desktop) */}
        <Divider axis="x" onDown={(e) => dragSize(e, 'x', detW, -1, 260, Math.max(300, window.innerWidth * 0.4), setDetW, 'create:det-w')} />
        <aside className="hidden lg:flex shrink-0 flex-col border-l border-line/60 bg-surface" style={{ width: detW }}>
          <Details textRef={textRef} tabId={dtab} setTabId={setDtab} />
        </aside>
      </div>

      {/* ---------------- timeline */}
      <div className="shrink-0 border-t border-line/60 relative" style={{ height: tlH }}>
        <div className="absolute -top-1 inset-x-0 h-2 cursor-row-resize z-50 max-lg:hidden hover:bg-accent/70 transition" onPointerDown={resizeTimeline} title="Drag up or down to resize the timeline" />
        <Timeline onOpenTab={(t) => { setTab(t === 'media' ? 'media' : t); if (window.innerWidth < 1024) setSheet('library'); }} onMessage={say} />
      </div>

      {/* ---------------- phone toolbar + sheets */}
      <nav className="lg:hidden shrink-0 flex overflow-x-auto no-scrollbar border-t border-line/60 bg-surface">
        <button type="button" className="shrink-0 w-[64px] h-14 flex flex-col items-center justify-center gap-0.5 text-[11px] text-accent" onClick={() => setSheet('details')}><SlidersHorizontal size={18} /> Edit</button>
        {TABS.map((t) => {
          const I = t.icon;
          return <button type="button" key={t.id} className="shrink-0 w-[64px] h-14 flex flex-col items-center justify-center gap-0.5 text-[11px] text-muted" onClick={() => { setTab(t.id); setSheet('library'); }}><I size={18} /> {t.label}</button>;
        })}
      </nav>
      {sheet && (
        <div className="lg:hidden fixed inset-0 z-[70] flex flex-col justify-end bg-black/40" onPointerDown={(e) => e.target === e.currentTarget && setSheet(null)}>
          <div className="h-[62dvh] rounded-t-2xl bg-surface ring-1 ring-line flex flex-col overflow-hidden">
            <div className="h-9 shrink-0 flex items-center px-3">
              <span className="text-[13px] font-semibold flex-1">{sheet === 'library' ? TABS.find((t) => t.id === tab)?.label : 'Edit'}</span>
              <button type="button" className="h-8 w-8 grid place-items-center rounded-md hover:bg-raised" aria-label="Close" onClick={() => setSheet(null)}><X size={17} /></button>
            </div>
            {sheet === 'library' ? (
              <>
                {libraryTabs()}
                <div className="flex-1 overflow-y-auto p-3"><LibraryBody tab={tab} /></div>
              </>
            ) : (
              <Details textRef={textRef} tabId={dtab} setTabId={setDtab} />
            )}
          </div>
        </div>
      )}

      {exp && <ExportDialog onClose={() => setExp(false)} />}
      {keys && (
        <div className="fixed inset-0 z-[80] bg-black/60 grid place-items-center p-3" onPointerDown={(e) => e.target === e.currentTarget && setKeys(false)}>
          <div className="w-full max-w-sm rounded-2xl bg-surface ring-1 ring-line p-4 space-y-2 text-sm">
            <div className="flex items-center"><h2 className="font-semibold flex-1">Keyboard shortcuts</h2><button type="button" aria-label="Close" className="h-8 w-8 grid place-items-center rounded-md hover:bg-raised" onClick={() => setKeys(false)}><X size={17} /></button></div>
            {[
              ['Space', 'Play / pause'], ['Ctrl + Z', 'Undo'], ['Ctrl + Y / Ctrl + Shift + Z', 'Redo'], ['Ctrl + B', 'Split at playhead'], ['Ctrl + D', 'Duplicate'],
              ['Delete', 'Delete selected'], ['Arrows', 'Nudge selected (Shift: 10 px)'], ['← / →', 'Step one frame (Shift: 1 s)'], ['Home / End', 'Go to start / end'],
              ['Q / W', 'Delete left / right of the playhead'], ['M', 'Add or remove a marker'], ['Esc', 'Deselect'], ['Ctrl + scroll', 'Zoom the timeline'], ['Double-click text', 'Edit the words'],
            ].map(([k, v]) => <div key={k} className="flex gap-3"><kbd className="min-w-[150px] text-[12px] text-accent font-mono">{k}</kbd><span className="text-muted">{v}</span></div>)}
          </div>
        </div>
      )}
    </div>
  );
}

export type { Project };
