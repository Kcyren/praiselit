/**
 * The multi-track timeline under the player.
 *
 * Tracks, top to bottom: overlay rows (text, stickers, pictures, packed by time), the main track
 * (clips = pages / scenes, with a filmstrip and transition markers between them), then audio
 * (with its waveform). Drag clips to move them, drag their edges to trim, drag the ruler or the
 * playhead to scrub. Every drag is one Undo step.
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPE } from 'react';
import { create } from 'zustand';
import {
  Undo2, Redo2, Scissors, Trash2, Copy, Plus, Lock, Unlock, Eye, EyeOff, Volume2, VolumeX, ZoomIn, ZoomOut, Maximize2,
  Type, Sticker, ImageIcon, QrCode, Music, Film, ArrowLeftRight,
  ArrowLeftToLine, ArrowRightToLine, Flag, FlipHorizontal2, RotateCw, Mic, Square, Magnet, ImagePlus,
} from 'lucide-react';
import { useEditor } from '../../lib/create/store';
import { renderFrame } from '../../lib/create/render';
import { sceneAt, sceneStarts, totalDuration, type AudioClip, type Layer, type Project, type Scene } from '../../lib/create/model';
import { db, uid } from '../../lib/db';
import { selectLayer } from './Inspector';

// ------------------------------------------------------------------ selection of an audio clip (layers and clips live in the editor store)

/** The selected audio clip, or main-track clip (tapped on the timeline). Layers use the editor's own selection. */
export const useTimelineSel = create<{ audioId: string | null; clipId: string | null; setAudio: (id: string | null) => void; setClip: (id: string | null) => void }>()((set) => ({
  audioId: null,
  clipId: null,
  setAudio: (audioId) => set({ audioId, clipId: null }),
  setClip: (clipId) => set({ clipId, audioId: null }),
}));

const HEAD = 104; // track header width
const RULER = 26;
const ROW = 34;
const MAIN = 58;
const AUDIO = 44;

export const fmtTime = (t: number, frames = false) => {
  const m = Math.floor(t / 60), s = Math.floor(t % 60), f = Math.floor((t % 1) * 30);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${frames ? `:${String(f).padStart(2, '0')}` : ''}`;
};

// ------------------------------------------------------------------ thumbnails & waveforms

const sceneThumbs = new WeakMap<Scene, string>();
function sceneThumb(p: Project, s: Scene): string {
  let url = sceneThumbs.get(s);
  if (url) return url;
  const c = document.createElement('canvas');
  const w = 112, h = Math.max(24, Math.round((w * p.h) / p.w));
  c.width = w;
  c.height = h;
  const lastIn = Math.max(0, ...s.layers.map((l) => l.start + (l.anim.in === 'none' ? 0 : l.anim.inDur)));
  try {
    renderFrame(c.getContext('2d')!, { ...p, scenes: [{ ...s, transition: { kind: 'cut', dur: 0 } }] }, Math.min(s.duration - 0.05, lastIn + 0.05), { scale: w / p.w });
    url = c.toDataURL('image/jpeg', 0.7);
  } catch {
    url = '';
  }
  sceneThumbs.set(s, url);
  return url;
}

const peaksCache = new Map<string, Promise<Float32Array | null>>();
/** Loudness every 1/50 s of an audio file, for drawing its wave. */
function peaks(key: string): Promise<Float32Array | null> {
  let p = peaksCache.get(key);
  if (!p) {
    p = (async () => {
      try {
        const blob = (await db.meta.get(key))?.value as Blob | undefined;
        if (!blob) return null;
        const ac = new (window.OfflineAudioContext || (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext)(1, 1, 44100);
        const buf = await ac.decodeAudioData(await blob.arrayBuffer());
        const ch = buf.getChannelData(0), step = Math.max(1, Math.floor(buf.sampleRate / 50));
        const out = new Float32Array(Math.ceil(ch.length / step));
        for (let i = 0; i < out.length; i++) {
          let m = 0;
          for (let j = i * step, e = Math.min(ch.length, j + step); j < e; j += 4) m = Math.max(m, Math.abs(ch[j]!));
          out[i] = m;
        }
        return out;
      } catch {
        return null;
      }
    })();
    peaksCache.set(key, p);
  }
  return p;
}
function Wave({ clip, pps }: { clip: AudioClip; pps: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [data, setData] = useState<Float32Array | null>(null);
  useEffect(() => {
    let live = true;
    void peaks(clip.key).then((d) => live && setData(d));
    return () => { live = false; };
  }, [clip.key]);
  const w = Math.min(8000, Math.max(1, Math.round(clip.duration * pps)));
  useEffect(() => {
    const c = ref.current;
    if (!c || !data) return;
    c.width = w;
    c.height = AUDIO - 18;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, w, c.height);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    const mid = c.height / 2;
    for (let x = 0; x < w; x += 2) {
      const t = clip.trimStart + (x / w) * clip.duration;
      const v = data[Math.floor(t * 50)] ?? 0;
      const h = Math.max(1, v * mid * clip.volume * 1.6);
      ctx.fillRect(x, mid - h, 1.4, h * 2);
    }
  }, [data, w, clip.trimStart, clip.duration, clip.volume]);
  return <canvas ref={ref} className="absolute left-0 bottom-1 h-[calc(100%-18px)] pointer-events-none" style={{ width: w }} />;
}

// ------------------------------------------------------------------ overlay rows

interface Placed { l: Layer; scene: Scene; start: number; end: number }
function packRows(p: Project): Placed[][] {
  const starts = sceneStarts(p);
  const items: Placed[] = [];
  p.scenes.forEach((s, i) => s.layers.forEach((l) => items.push({ l, scene: s, start: starts[i]! + l.start, end: starts[i]! + Math.min(l.end, s.duration) })));
  items.sort((a, b) => a.start - b.start || a.end - b.end);
  const rows: Placed[][] = [];
  for (const it of items) {
    const row = rows.find((r) => r[r.length - 1]!.end <= it.start + 0.001);
    if (row) row.push(it);
    else rows.push([it]);
  }
  return rows.reverse(); // newest rows on top, like a stack
}
const KIND_STYLE: Record<Layer['kind'], { bg: string; icon: typeof Type; label: string }> = {
  text: { bg: 'bg-[#7C3AED]/80 ring-[#A78BFA]', icon: Type, label: 'Text' },
  shape: { bg: 'bg-[#D97706]/80 ring-[#FBBF24]', icon: Sticker, label: 'Sticker' },
  image: { bg: 'bg-[#0D9488]/80 ring-[#5EEAD4]', icon: ImageIcon, label: 'Picture' },
  qr: { bg: 'bg-[#475569]/90 ring-[#94A3B8]', icon: QrCode, label: 'QR' },
};
const layerLabel = (l: Layer) => (l.kind === 'text' ? l.text.split('\n')[0] || l.name : l.name);

// ------------------------------------------------------------------ editing helpers

/** Move a layer to a new absolute time range, into whichever clip that lands in. */
function placeLayer(p: Project, id: string, absStart: number, length: number): Project {
  const starts = sceneStarts(p), total = totalDuration(p);
  const from = p.scenes.find((s) => s.layers.some((l) => l.id === id));
  const layer = from?.layers.find((l) => l.id === id);
  if (!from || !layer) return p;
  absStart = Math.max(0, Math.min(total - 0.2, absStart));
  let i = starts.length - 1;
  while (i > 0 && starts[i]! > absStart + 0.0001) i--;
  const to = p.scenes[i]!;
  const start = Math.max(0, absStart - starts[i]!);
  const end = Math.min(to.duration, start + Math.max(0.2, length));
  const moved = { ...layer, start: Math.min(start, end - 0.2), end };
  return {
    ...p,
    scenes: p.scenes.map((s) => {
      if (s.id === to.id && s.id === from.id) return { ...s, layers: s.layers.map((l) => (l.id === id ? moved : l)) };
      if (s.id === from.id) return { ...s, layers: s.layers.filter((l) => l.id !== id) };
      if (s.id === to.id) return { ...s, layers: [...s.layers, moved] };
      return s;
    }),
  };
}
/** Split the selected item (layer or audio) at the playhead, or else the clip under it. */
export function splitSelected(): string {
  const st = useEditor.getState();
  const p = st.project!;
  const t = st.time;
  const starts = sceneStarts(p);
  const audioId = useTimelineSel.getState().audioId;
  if (audioId) {
    const a = p.audio.find((x) => x.id === audioId);
    if (a && t > a.start + 0.1 && t < a.start + a.duration - 0.1) {
      const cut = t - a.start;
      const b: AudioClip = { ...a, id: uid(), start: t, trimStart: a.trimStart + cut, duration: a.duration - cut, fadeIn: 0 };
      st.commit({ ...p, audio: p.audio.flatMap((x) => (x.id === a.id ? [{ ...a, duration: cut, fadeOut: 0 }, b] : [x])) });
      return '';
    }
    return 'Move the playhead inside the audio clip to split it.';
  }
  if (st.sel) {
    const si = p.scenes.findIndex((s) => s.layers.some((l) => l.id === st.sel));
    const s = p.scenes[si];
    const l = s?.layers.find((x) => x.id === st.sel);
    if (s && l) {
      const local = t - starts[si]!;
      if (local > l.start + 0.1 && local < l.end - 0.1) {
        const b = { ...l, id: uid(), start: local, anim: { ...l.anim, in: 'none' as const } };
        const a = { ...l, end: local, anim: { ...l.anim, out: 'none' as const } };
        st.commit({ ...p, scenes: p.scenes.map((x) => (x.id !== s.id ? x : { ...x, layers: x.layers.flatMap((y) => (y.id === l.id ? [a, b] : [y])) })) });
        return '';
      }
      return 'Move the playhead inside the selected item to split it.';
    }
  }
  return st.splitAtPlayhead() ? '' : 'Move the playhead inside a clip (not at its very start or end) to split it.';
}
/** Delete whatever is selected: a layer, an audio clip, or else the current clip. */
export function deleteSelected(): string {
  const st = useEditor.getState();
  const audioId = useTimelineSel.getState().audioId;
  if (audioId) {
    st.removeAudio(audioId);
    useTimelineSel.getState().setAudio(null);
    return '';
  }
  if (st.sel) {
    st.removeLayer(st.sel);
    return '';
  }
  if (st.project!.scenes.length > 1) {
    st.removeScene(st.sceneId);
    return '';
  }
  return 'A video needs at least one clip.';
}
/** Delete everything before (side 'l') or after (side 'r') the playhead in the selected item, or else in the clip under it. */
export function trimAtPlayhead(side: 'l' | 'r'): string {
  const st = useEditor.getState();
  const p = st.project!;
  const t = st.time;
  const starts = sceneStarts(p);
  const audioId = useTimelineSel.getState().audioId;
  if (audioId) {
    const a = p.audio.find((x) => x.id === audioId);
    if (!a || t <= a.start + 0.05 || t >= a.start + a.duration - 0.05) return 'Move the playhead inside the audio clip first.';
    const cut = t - a.start;
    st.patchAudio(a.id, side === 'l' ? { start: t, trimStart: a.trimStart + cut, duration: a.duration - cut } : { duration: cut });
    return '';
  }
  if (st.sel) {
    const si = p.scenes.findIndex((s) => s.layers.some((l) => l.id === st.sel));
    const l = p.scenes[si]?.layers.find((x) => x.id === st.sel);
    if (!l) return '';
    const local = t - starts[si]!;
    if (local <= l.start + 0.05 || local >= l.end - 0.05) return 'Move the playhead inside the selected item first.';
    st.patchLayer(l.id, side === 'l' ? { start: local } : { end: local });
    return '';
  }
  const { index, local } = sceneAt(p, t);
  const s = p.scenes[index]!;
  if (local <= 0.1 || local >= s.duration - 0.1) return 'Move the playhead inside a clip first.';
  const next: Scene = side === 'r'
    ? { ...s, duration: Math.round(local * 100) / 100, layers: s.layers.filter((l) => l.start < local - 0.05).map((l) => ({ ...l, end: Math.min(l.end, local) })) }
    : { ...s, duration: Math.round((s.duration - local) * 100) / 100, layers: s.layers.filter((l) => l.end > local + 0.05).map((l) => ({ ...l, start: Math.max(0, l.start - local), end: l.end - local })) };
  st.commit({ ...p, scenes: p.scenes.map((x) => (x.id === s.id ? next : x)) });
  if (side === 'l') st.setTime(starts[index]!);
  return '';
}

export function duplicateSelected() {
  const st = useEditor.getState();
  if (st.sel) st.duplicateLayer(st.sel);
  else st.duplicateScene(st.sceneId);
}

// ------------------------------------------------------------------ the component

type Drag =
  | { kind: 'scrub' }
  | { kind: 'scene-end'; id: string; x0: number; d0: number }
  | { kind: 'scene-start'; id: string; x0: number; d0: number; layers: Layer[] }
  | { kind: 'layer'; id: string; x0: number; s0: number; len: number; moved: boolean }
  | { kind: 'layer-l'; id: string; x0: number; s0: number; e0: number }
  | { kind: 'layer-r'; id: string; x0: number; e0: number; max: number }
  | { kind: 'audio'; id: string; x0: number; s0: number; moved: boolean }
  | { kind: 'audio-l'; id: string; x0: number; s0: number; t0: number; d0: number }
  | { kind: 'audio-r'; id: string; x0: number; d0: number; max: number };

export function Timeline({ onOpenTab, onMessage }: { onOpenTab: (tab: 'transitions' | 'audio' | 'text' | 'media') => void; onMessage: (m: string) => void }) {
  const project = useEditor((s) => s.project)!;
  const time = useEditor((s) => s.time);
  const sel = useEditor((s) => s.sel);
  const sceneId = useEditor((s) => s.sceneId);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const audioId = useTimelineSel((s) => s.audioId);
  const setAudio = useTimelineSel((s) => s.setAudio);
  const clipId = useTimelineSel((s) => s.clipId);
  const setClip = useTimelineSel((s) => s.setClip);
  // A clip loses its handles when something else gets selected.
  useEffect(() => { if (sel) setClip(null); }, [sel, setClip]);
  const st = useEditor.getState();
  const total = totalDuration(project);
  const starts = sceneStarts(project);
  const rows = useMemo(() => packRows(project), [project]);

  const scroller = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const fitPps = Math.max(4, (width - HEAD - 40) / Math.max(1, total));
  const [pps, setPps] = useState<number | null>(null); // null = fit
  const k = pps ?? fitPps;
  const zoomTo = (v: number) => setPps(Math.max(4, Math.min(600, v)));
  const [mainLocked, setMainLocked] = useState(false);
  const [snapOn, setSnapOn] = useState(true);
  const [rec, setRec] = useState<{ stop: () => void; t0: number } | null>(null);
  const [recNow, setRecNow] = useState(0);
  useEffect(() => {
    if (!rec) return;
    const id = setInterval(() => setRecNow((performance.now() - rec.t0) / 1000), 200);
    return () => clearInterval(id);
  }, [rec]);
  const markers = project.markers ?? [];
  const selLayer = sel ? project.scenes.flatMap((s) => s.layers).find((l) => l.id === sel) : undefined;
  const voiceOver = async () => {
    if (rec) return rec.stop();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return onMessage('Recording is not available in this browser.');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return onMessage('The microphone could not be opened. Check that this app may use it.');
    }
    const at = useEditor.getState().time;
    const mr = new MediaRecorder(stream);
    const parts: Blob[] = [];
    mr.ondataavailable = (e) => e.data.size && parts.push(e.data);
    mr.onstop = async () => {
      stream.getTracks().forEach((x) => x.stop());
      setRec(null);
      const blob = new Blob(parts, { type: mr.mimeType || 'audio/webm' });
      if (blob.size < 500) return;
      const ext = (mr.mimeType || 'audio/webm').includes('mp4') ? 'm4a' : 'webm';
      const file = new File([blob], `Voice-over ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.${ext}`, { type: blob.type });
      const before = new Set(useEditor.getState().project!.audio.map((a) => a.id));
      try {
        await useEditor.getState().addAudio(file);
        const added = useEditor.getState().project!.audio.find((a) => !before.has(a.id));
        if (added) useEditor.getState().patchAudio(added.id, { start: at, fadeIn: 0, fadeOut: 0.2, volume: 1, duration: Math.min(added.fileDuration, Math.max(0.5, total - at)) });
        onMessage('Voice-over added to the audio track.');
      } catch (x) {
        onMessage((x as Error).message);
      }
    };
    mr.start();
    setRecNow(0);
    setRec({ stop: () => mr.state !== 'inactive' && mr.stop(), t0: performance.now() });
    st.setPlaying(true);
  };
  const toggleMarker = () => {
    const t = Math.round(time * 100) / 100;
    const near = markers.find((m) => Math.abs(m - t) < 0.15);
    st.commit({ ...project, markers: near !== undefined ? markers.filter((m) => m !== near) : [...markers, t].sort((a, b) => a - b) });
  };
  const [audioLocked, setAudioLocked] = useState(false);

  // Keep the playhead in view while playing.
  const playing = useEditor((s) => s.playing);
  useEffect(() => {
    const el = scroller.current;
    if (!el || !playing) return;
    const x = HEAD + time * k;
    if (x > el.scrollLeft + el.clientWidth - 40 || x < el.scrollLeft + HEAD) el.scrollLeft = x - HEAD - 40;
  }, [time, k, playing]);

  const drag = useRef<Drag | null>(null);
  const xToTime = (clientX: number) => {
    const el = scroller.current!;
    const r = el.getBoundingClientRect();
    return Math.max(0, Math.min(total - 0.001, (clientX - r.left + el.scrollLeft - HEAD) / k));
  };
  /** Snap a time to clip edges and the playhead (within 8 px). */
  const snap = (t: number) => {
    if (!snapOn) return t;
    const pts = [0, total, time, ...markers, ...starts, ...project.scenes.map((s, i) => starts[i]! + s.duration)];
    let best = t, d = 8 / k;
    for (const p of pts) if (Math.abs(p - t) < d) { d = Math.abs(p - t); best = p; }
    return best;
  };
  const begin = (e: RPE, d: Drag) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = d;
    st.setPlaying(false);
  };
  const onMove = (e: RPE) => {
    const d = drag.current;
    if (!d) return;
    const p = useEditor.getState().project!;
    const dt = 'x0' in d ? (e.clientX - d.x0) / k : 0;
    switch (d.kind) {
      case 'scrub': st.setTime(xToTime(e.clientX)); break;
      case 'scene-end': st.patchScene(d.id, { duration: Math.max(0.5, Math.round((d.d0 + dt) * 10) / 10) }, `tl-dur-${d.id}`); break;
      case 'scene-start': {
        // Trim from the left: the clip loses (or gains) time at its start; what is on it moves with the cut.
        const cut = Math.min(d.d0 - 0.5, Math.round(dt * 10) / 10);
        const dur = d.d0 - cut;
        const layers = d.layers
          .map((l) => ({ ...l, start: Math.max(0, l.start - cut), end: Math.min(dur, l.end - cut) }))
          .map((l) => (l.end - l.start < 0.2 ? { ...l, start: Math.max(0, Math.min(l.start, dur - 0.2)), end: Math.min(dur, Math.max(l.end, l.start + 0.2)) } : l));
        st.patchScene(d.id, { duration: dur, layers }, `tl-start-${d.id}`);
        break;
      }
      case 'layer': {
        if (!d.moved && Math.abs(e.clientX - d.x0) < 3) return;
        d.moved = true;
        st.commit(placeLayer(p, d.id, snap(d.s0 + dt), d.len), `tl-${d.id}`);
        break;
      }
      case 'layer-l': {
        const si = p.scenes.findIndex((s) => s.layers.some((l) => l.id === d.id));
        const ns = Math.max(0, Math.min(d.e0 - 0.2, snap(starts[si]! + d.s0 + dt) - starts[si]!));
        st.patchLayer(d.id, { start: Math.round(ns * 100) / 100 }, `tl-l-${d.id}`);
        break;
      }
      case 'layer-r': {
        const si = p.scenes.findIndex((s) => s.layers.some((l) => l.id === d.id));
        const l = p.scenes[si]!.layers.find((x) => x.id === d.id)!;
        const ne = Math.min(d.max, Math.max(l.start + 0.2, snap(starts[si]! + d.e0 + dt) - starts[si]!));
        st.patchLayer(d.id, { end: Math.round(ne * 100) / 100 }, `tl-r-${d.id}`);
        break;
      }
      case 'audio': {
        if (!d.moved && Math.abs(e.clientX - d.x0) < 3) return;
        d.moved = true;
        st.patchAudio(d.id, { start: Math.max(0, Math.round(snap(d.s0 + dt) * 100) / 100) }, 'tl-a');
        break;
      }
      case 'audio-l': {
        const cut = Math.max(-d.t0, Math.min(d.d0 - 0.3, dt));
        st.patchAudio(d.id, { start: Math.max(0, d.s0 + cut), trimStart: d.t0 + cut, duration: d.d0 - cut }, 'tl-al');
        break;
      }
      case 'audio-r': st.patchAudio(d.id, { duration: Math.max(0.3, Math.min(d.max, d.d0 + dt)) }, 'tl-ar'); break;
    }
  };
  const onUp = () => { drag.current = null; };

  const toggleRow = (row: Placed[], key: 'hidden' | 'locked') => {
    const on = !row.every((x) => x.l[key]);
    const ids = new Set(row.map((x) => x.l.id));
    st.commit({ ...project, scenes: project.scenes.map((s) => ({ ...s, layers: s.layers.map((l) => (ids.has(l.id) ? { ...l, [key]: on } : l)) })) });
  };
  const allMuted = project.audio.length > 0 && project.audio.every((a) => a.muted);
  const contentW = Math.max(width - HEAD, total * k + 200);
  const ticks = useMemo(() => {
    const steps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120];
    const step = steps.find((s) => s * k >= 70) ?? 300;
    const out: number[] = [];
    for (let t = 0; t <= total + step; t += step) out.push(t);
    return { step, out };
  }, [k, total]);

  const toolBtn = 'h-8 w-8 grid place-items-center rounded-md text-ink/85 hover:bg-raised disabled:opacity-30 disabled:hover:bg-transparent';
  return (
    <div className="h-full flex flex-col bg-bg select-none">
      {/* toolbar */}
      <div className="h-10 shrink-0 flex items-center gap-0.5 px-2 border-b border-line/60 overflow-x-auto no-scrollbar">
        <button type="button" className={toolBtn} title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!canUndo} onClick={() => st.undo()}><Undo2 size={16} /></button>
        <button type="button" className={toolBtn} title="Redo (Ctrl+Y)" aria-label="Redo" disabled={!canRedo} onClick={() => st.redo()}><Redo2 size={16} /></button>
        <span className="w-px h-5 bg-line mx-1" />
        <button type="button" className={toolBtn} title="Split at playhead (Ctrl+B)" aria-label="Split" onClick={() => onMessage(splitSelected())}><Scissors size={16} /></button>
        <button type="button" className={toolBtn} title="Delete (Del)" aria-label="Delete" onClick={() => onMessage(deleteSelected())}><Trash2 size={16} /></button>
        <button type="button" className={toolBtn} title="Duplicate (Ctrl+D)" aria-label="Duplicate" onClick={duplicateSelected}><Copy size={16} /></button>
        <button type="button" className={`${toolBtn} max-sm:hidden`} title="Delete left of the playhead (Q)" aria-label="Delete left" onClick={() => onMessage(trimAtPlayhead('l'))}><ArrowLeftToLine size={16} /></button>
        <button type="button" className={`${toolBtn} max-sm:hidden`} title="Delete right of the playhead (W)" aria-label="Delete right" onClick={() => onMessage(trimAtPlayhead('r'))}><ArrowRightToLine size={16} /></button>
        <button type="button" className={toolBtn} title="Add or remove a marker at the playhead (M)" aria-label="Marker" onClick={toggleMarker}><Flag size={15} /></button>
        <button type="button" className={`${toolBtn} max-sm:hidden`} title="Mirror the selected picture" aria-label="Mirror" disabled={selLayer?.kind !== 'image'} onClick={() => selLayer?.kind === 'image' && st.patchLayer(selLayer.id, { flipX: !selLayer.flipX })}><FlipHorizontal2 size={15} /></button>
        <button type="button" className={`${toolBtn} max-sm:hidden`} title="Rotate the selected item 90°" aria-label="Rotate" disabled={!selLayer} onClick={() => selLayer && st.patchLayer(selLayer.id, { rotation: ((selLayer.rotation + 90) % 360) })}><RotateCw size={15} /></button>
        <span className="w-px h-5 bg-line mx-1" />
        <button type="button" className="h-8 px-2 rounded-md text-[12px] text-ink/85 hover:bg-raised flex items-center gap-1" title="Add a clip after this one" onClick={() => st.addScene()}><Plus size={15} /> Clip</button>
        <button type="button" className="h-8 px-2 rounded-md text-[12px] text-ink/85 hover:bg-raised flex items-center gap-1 max-sm:hidden" onClick={() => onOpenTab('text')}><Type size={14} /> Text</button>
        <button type="button" className="h-8 px-2 rounded-md text-[12px] text-ink/85 hover:bg-raised flex items-center gap-1 max-sm:hidden" onClick={() => onOpenTab('audio')}><Music size={14} /> Audio</button>
        <div className="ml-auto flex items-center gap-1">
          <button type="button" className={`h-8 px-2 rounded-md text-[12px] flex items-center gap-1 ${rec ? 'bg-red-600 text-white' : 'text-ink/85 hover:bg-raised'}`} title={rec ? 'Stop recording' : 'Record a voice-over from the playhead'} onClick={voiceOver}>{rec ? <><Square size={12} fill="currentColor" /> {recNow.toFixed(0)}s</> : <Mic size={15} />}</button>
          <button type="button" className={`${toolBtn} ${snapOn ? 'text-accent' : ''}`} title={snapOn ? 'Snapping on (clips stick to edges, markers and the playhead)' : 'Snapping off'} aria-label="Snap" aria-pressed={snapOn} onClick={() => setSnapOn(!snapOn)}><Magnet size={15} /></button>
          <button type="button" className={`${toolBtn} max-sm:hidden`} title="Use this moment as the cover picture" aria-label="Set cover" onClick={() => { st.commit({ ...project, cover: Math.round(time * 100) / 100 }); onMessage(`Cover picture set at ${fmtTime(time)}. It shows in your projects list.`); }}><ImagePlus size={15} /></button>
          <span className="w-px h-5 bg-line mx-1" />
          <button type="button" className={toolBtn} aria-label="Zoom out" onClick={() => zoomTo(k / 1.4)}><ZoomOut size={15} /></button>
          <input type="range" aria-label="Timeline zoom" min={0} max={100} value={Math.round((Math.log(k / 4) / Math.log(150)) * 100)} onChange={(e) => zoomTo(4 * Math.pow(150, Number(e.target.value) / 100))} className="w-24 sm:w-32 accent-[rgb(var(--accent))]" />
          <button type="button" className={toolBtn} aria-label="Zoom in" onClick={() => zoomTo(k * 1.4)}><ZoomIn size={15} /></button>
          <button type="button" className={toolBtn} title="Fit the whole video" aria-label="Fit" onClick={() => setPps(null)}><Maximize2 size={14} /></button>
        </div>
      </div>

      {/* tracks */}
      <div
        ref={scroller}
        className="flex-1 min-h-0 overflow-auto relative"
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            zoomTo(k * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
          }
        }}
      >
        <div className="relative" style={{ width: HEAD + contentW, minHeight: '100%' }}>
          {/* ruler */}
          <div className="sticky top-0 z-30 flex bg-bg" style={{ height: RULER }}>
            <div className="sticky left-0 z-10 shrink-0 bg-bg border-r border-line/60 text-[10px] text-muted grid place-items-center tabular-nums" style={{ width: HEAD }}>{fmtTime(time, true)}</div>
            <div className="relative flex-1 cursor-text border-b border-line/60" onPointerDown={(e) => { begin(e, { kind: 'scrub' }); st.setTime(xToTime(e.clientX)); }}>
              {markers.map((m) => (
                <button type="button" key={`m${m}`} className="absolute top-0 z-10 -ml-[5px] text-amber-400 hover:text-amber-300" style={{ left: m * k }} title={`Marker at ${fmtTime(m)} · tap to jump, double-tap to remove`} onPointerDown={(e) => e.stopPropagation()} onClick={() => st.setTime(m)} onDoubleClick={() => st.commit({ ...project, markers: markers.filter((x) => x !== m) })}>
                  <Flag size={11} fill="currentColor" />
                </button>
              ))}
              {project.cover !== undefined && <span className="absolute bottom-0 -ml-1 h-1.5 w-2 rounded-sm bg-accent" style={{ left: project.cover * k }} title="Cover picture" />}
              {ticks.out.map((t) => (
                <div key={t} className="absolute top-0 h-full" style={{ left: t * k }}>
                  <div className="w-px h-2 bg-line" />
                  <span className="absolute top-2 left-1 text-[10px] text-muted tabular-nums whitespace-nowrap">{ticks.step < 1 ? (t < 60 ? `${Math.round(t * 10) / 10}s` : fmtTime(t)) : fmtTime(t)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* overlay rows */}
          {rows.map((row, ri) => {
            const hidden = row.every((x) => x.l.hidden), locked = row.every((x) => x.l.locked);
            const kinds = new Set(row.map((x) => x.l.kind));
            const K = KIND_STYLE[kinds.size === 1 ? [...kinds][0]! : 'shape'];
            return (
              <div key={ri} className="flex" style={{ height: ROW + 6 }}>
                <TrackHead label={kinds.size === 1 ? K.label : 'Overlay'} icon={K.icon}>
                  <HeadBtn on={locked} label={locked ? 'Unlock track' : 'Lock track'} onClick={() => toggleRow(row, 'locked')}>{locked ? <Lock size={12} /> : <Unlock size={12} />}</HeadBtn>
                  <HeadBtn on={hidden} label={hidden ? 'Show track' : 'Hide track'} onClick={() => toggleRow(row, 'hidden')}>{hidden ? <EyeOff size={12} /> : <Eye size={12} />}</HeadBtn>
                </TrackHead>
                <div className="relative flex-1">
                  {row.map(({ l, scene, start, end }) => {
                    const S = KIND_STYLE[l.kind], Icon = S.icon, on = l.id === sel;
                    return (
                      <div
                        key={l.id}
                        className={`absolute top-[3px] rounded-md text-white text-[11px] flex items-center overflow-hidden ${S.bg} ${on ? 'ring-2 ring-white z-10' : 'ring-1 ring-black/20'} ${l.hidden ? 'opacity-40' : ''} ${l.locked ? 'cursor-not-allowed' : on ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`}
                        style={{ left: start * k, width: Math.max(6, (end - start) * k), height: ROW }}
                        onPointerDown={(e) => {
                          setAudio(null);
                          // First tap selects. Dragging a clip that is not selected only moves the playhead.
                          if (l.id !== sel) { selectLayer(l.id); begin(e, { kind: 'scrub' }); return; }
                          if (!l.locked) begin(e, { kind: 'layer', id: l.id, x0: e.clientX, s0: start, len: end - start, moved: false });
                          else e.stopPropagation();
                        }}
                        title={`${layerLabel(l)} · ${scene.name}`}
                      >
                        {on && !l.locked && <Grip side="l" onDown={(e) => begin(e, { kind: 'layer-l', id: l.id, x0: e.clientX, s0: l.start, e0: l.end })} />}
                        <Icon size={12} className="shrink-0 ml-2 opacity-80" />
                        <span className="truncate px-1.5">{layerLabel(l)}</span>
                        {l.anim.in !== 'none' && <span className="absolute left-0 bottom-0 h-[3px] bg-white/70" style={{ width: Math.min((end - start) * k, l.anim.inDur * k) }} />}
                        {l.anim.out !== 'none' && <span className="absolute right-0 bottom-0 h-[3px] bg-white/70" style={{ width: Math.min((end - start) * k, l.anim.outDur * k) }} />}
                        {on && !l.locked && <Grip side="r" onDown={(e) => begin(e, { kind: 'layer-r', id: l.id, x0: e.clientX, e0: l.end, max: scene.duration })} />}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* main track */}
          <div className="flex my-1" style={{ height: MAIN + 8 }}>
            <TrackHead label="Main" icon={Film}>
              <HeadBtn on={mainLocked} label={mainLocked ? 'Unlock track' : 'Lock track'} onClick={() => setMainLocked(!mainLocked)}>{mainLocked ? <Lock size={12} /> : <Unlock size={12} />}</HeadBtn>
            </TrackHead>
            <div className="relative flex-1">
              {project.scenes.map((s, i) => {
                const on = s.id === clipId && !sel && !audioId;
                const thumb = sceneThumb(project, s);
                return (
                  <div
                    key={s.id}
                    className={`absolute top-1 rounded-md overflow-hidden cursor-pointer bg-raised ${on ? 'ring-2 ring-white z-10' : 'ring-1 ring-black/30'}`}
                    style={{ left: starts[i]! * k + 1, width: Math.max(8, s.duration * k - 2), height: MAIN, backgroundImage: thumb ? `url(${thumb})` : undefined, backgroundSize: `auto ${MAIN}px`, backgroundRepeat: 'repeat-x' }}
                    onPointerDown={(e) => {
                      st.select(null);
                      setClip(s.id);
                      st.selectScene(s.id, false);
                      st.setTime(Math.max(starts[i]!, Math.min(starts[i]! + s.duration - 0.01, xToTime(e.clientX))));
                      begin(e, { kind: 'scrub' });
                    }}
                    title={`${s.name} · ${s.duration}s`}
                  >
                    <div className="absolute inset-x-0 top-0 px-1.5 py-0.5 text-[10px] text-white bg-gradient-to-b from-black/70 to-transparent truncate">{s.name} · {s.duration.toFixed(1)}s</div>
                    {on && !mainLocked && <Grip side="l" onDown={(e) => begin(e, { kind: 'scene-start', id: s.id, x0: e.clientX, d0: s.duration, layers: s.layers })} />}
                    {on && !mainLocked && <Grip side="r" onDown={(e) => begin(e, { kind: 'scene-end', id: s.id, x0: e.clientX, d0: s.duration })} />}
                  </div>
                );
              })}
              {project.scenes.map((s, i) =>
                i === 0 ? null : (
                  <button
                    type="button"
                    key={`tr-${s.id}`}
                    title={`Transition: ${s.transition.kind === 'cut' ? 'none' : s.transition.kind} · tap to change`}
                    aria-label="Change transition"
                    className={`absolute z-20 h-5 w-5 rounded-[5px] grid place-items-center text-[10px] shadow ${s.transition.kind === 'cut' ? 'bg-zinc-700 text-zinc-300' : 'bg-white text-black'}`}
                    style={{ left: starts[i]! * k - 10, top: MAIN / 2 - 6 }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => { setAudio(null); st.select(null); st.selectScene(s.id, false); onOpenTab('transitions'); }}
                  >
                    <ArrowLeftRight size={11} />
                  </button>
                ),
              )}
              <button type="button" aria-label="Add clip" title="Add a clip at the end" className="absolute top-1 h-[58px] w-10 rounded-md border border-dashed border-line text-muted hover:text-ink hover:border-accent grid place-items-center" style={{ left: total * k + 8 }} onClick={() => { st.selectScene(project.scenes[project.scenes.length - 1]!.id, false); st.addScene(); }}><Plus size={18} /></button>
            </div>
          </div>

          {/* audio */}
          <div className="flex" style={{ height: AUDIO + 6 }}>
            <TrackHead label="Audio" icon={Music}>
              <HeadBtn on={audioLocked} label={audioLocked ? 'Unlock track' : 'Lock track'} onClick={() => setAudioLocked(!audioLocked)}>{audioLocked ? <Lock size={12} /> : <Unlock size={12} />}</HeadBtn>
              <HeadBtn on={allMuted} label={allMuted ? 'Unmute' : 'Mute'} onClick={() => st.commit({ ...project, audio: project.audio.map((a) => ({ ...a, muted: !allMuted })) })}>{allMuted ? <VolumeX size={12} /> : <Volume2 size={12} />}</HeadBtn>
            </TrackHead>
            <div className="relative flex-1">
              {project.audio.map((a) => (
                <div
                  key={a.id}
                  className={`absolute top-[3px] rounded-md overflow-hidden text-white text-[11px] bg-[#1D4ED8]/75 ${a.id === audioId ? 'ring-2 ring-white z-10' : 'ring-1 ring-black/20'} ${a.muted ? 'opacity-40' : ''} ${audioLocked ? '' : a.id === audioId ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`}
                  style={{ left: a.start * k, width: Math.max(8, a.duration * k), height: AUDIO }}
                  onPointerDown={(e) => {
                    st.select(null);
                    if (a.id !== audioId) { setAudio(a.id); begin(e, { kind: 'scrub' }); return; }
                    if (!audioLocked) begin(e, { kind: 'audio', id: a.id, x0: e.clientX, s0: a.start, moved: false });
                    else e.stopPropagation();
                  }}
                  title={a.name}
                >
                  <div className="px-2 pt-0.5 truncate flex items-center gap-1"><Music size={11} /> {a.name}{a.muted ? ' (muted)' : ''}</div>
                  <Wave clip={a} pps={k} />
                  {a.fadeIn > 0 && <div className="absolute left-0 top-0 h-full bg-gradient-to-r from-black/50 to-transparent pointer-events-none" style={{ width: a.fadeIn * k }} />}
                  {a.fadeOut > 0 && <div className="absolute right-0 top-0 h-full bg-gradient-to-l from-black/50 to-transparent pointer-events-none" style={{ width: a.fadeOut * k }} />}
                  {a.id === audioId && !audioLocked && <Grip side="l" onDown={(e) => { setAudio(a.id); begin(e, { kind: 'audio-l', id: a.id, x0: e.clientX, s0: a.start, t0: a.trimStart, d0: a.duration }); }} />}
                  {a.id === audioId && !audioLocked && <Grip side="r" onDown={(e) => { setAudio(a.id); begin(e, { kind: 'audio-r', id: a.id, x0: e.clientX, d0: a.duration, max: a.fileDuration - a.trimStart }); }} />}
                </div>
              ))}
              {!project.audio.length && (
                <button type="button" className="absolute top-[3px] left-0 h-[44px] px-3 rounded-md border border-dashed border-line text-muted text-[12px] hover:text-ink hover:border-accent flex items-center gap-1.5" onClick={() => onOpenTab('audio')}>
                  <Music size={13} /> Add audio
                </button>
              )}
            </div>
          </div>
          <div style={{ height: 24 }} />

          {/* playhead */}
          <div className="absolute top-0 bottom-0 z-40 pointer-events-none" style={{ left: HEAD + time * k }}>
            <div
              className="absolute -left-[6px] top-0 w-3 h-4 bg-white rounded-b-[4px] pointer-events-auto cursor-ew-resize"
              style={{ clipPath: 'polygon(0 0, 100% 0, 100% 60%, 50% 100%, 0 60%)' }}
              onPointerDown={(e) => begin(e, { kind: 'scrub' })}
            />
            <div className="w-px h-full bg-white" />
          </div>
        </div>
      </div>
    </div>
  );
}

function TrackHead({ label, icon: Icon, children }: { label: string; icon: typeof Type; children?: React.ReactNode }) {
  return (
    <div className="sticky left-0 z-20 shrink-0 bg-bg border-r border-line/60 flex items-center gap-1 px-2 text-[11px] text-muted" style={{ width: HEAD }}>
      <Icon size={12} className="shrink-0" />
      <span className="truncate flex-1">{label}</span>
      {children}
    </div>
  );
}
function HeadBtn({ on, label, onClick, children }: { on: boolean; label: string; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-label={label} title={label} className={`h-6 w-6 grid place-items-center rounded ${on ? 'text-accent bg-raised' : 'text-muted hover:text-ink'}`} onClick={onClick}>{children}</button>;
}
/** A trim handle on a selected clip: drag it to shorten or lengthen the clip from that side. */
function Grip({ side, onDown }: { side: 'l' | 'r'; onDown: (e: RPE) => void }) {
  return (
    <div
      title={side === 'l' ? 'Drag to trim the start' : 'Drag to trim the end'}
      className={`absolute top-0 ${side === 'l' ? 'left-0 rounded-l-md' : 'right-0 rounded-r-md'} h-full w-3 bg-white cursor-ew-resize z-20 grid place-items-center touch-none`}
      onPointerDown={onDown}
    >
      <span className="block w-[2px] h-1/3 rounded bg-zinc-500" />
    </div>
  );
}
