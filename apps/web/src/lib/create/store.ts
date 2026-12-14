/**
 * Create editor state: the open project, selection, playhead, and undo/redo history.
 * Every change goes through `commit`, which keeps the previous project for Undo (unchanged parts
 * are shared, so history is cheap) and autosaves to this device. Quick repeated changes with the
 * same key (dragging, sliders, typing) become one Undo step.
 */
import { create } from 'zustand';
import { db, uid } from '../db';
import { newScene, reId, sceneStarts, totalDuration, type AudioClip, type Layer, type Project, type Scene } from './model';
import { renderThumb, textHeight } from './render';

const HISTORY = 100;
const MERGE_MS = 900;

interface EditorState {
  project: Project | null;
  sceneId: string;
  sel: string | null;
  time: number;
  playing: boolean;
  past: Project[];
  future: Project[];
  lastKey: string;
  lastAt: number;
  saveState: 'saved' | 'saving' | 'unsaved';

  open: (id: string) => Promise<boolean>;
  close: () => Promise<void>;
  commit: (next: Project, key?: string) => void;
  undo: () => void;
  redo: () => void;

  setName: (name: string) => void;
  select: (layerId: string | null) => void;
  selectScene: (sceneId: string, seek?: boolean) => void;
  setTime: (t: number) => void;
  setPlaying: (on: boolean) => void;

  addLayer: (l: Layer) => void;
  patchLayer: (id: string, patch: Partial<Layer>, key?: string) => void;
  removeLayer: (id: string) => void;
  duplicateLayer: (id: string) => void;
  orderLayer: (id: string, to: 'up' | 'down' | 'top' | 'bottom') => void;
  moveLayerTo: (id: string, index: number) => void;

  addScene: () => void;
  duplicateScene: (id: string) => void;
  removeScene: (id: string) => void;
  moveScene: (id: string, dir: -1 | 1) => void;
  patchScene: (id: string, patch: Partial<Scene>, key?: string) => void;
  splitAtPlayhead: () => boolean;

  addAudio: (file: File) => Promise<void>;
  patchAudio: (id: string, patch: Partial<AudioClip>, key?: string) => void;
  removeAudio: (id: string) => void;
}

/** Text boxes grow and shrink with their text. */
const TEXT_FIT_KEYS = ['text', 'size', 'font', 'weight', 'lineHeight', 'letterSpacing', 'w', 'uppercase', 'italic', 'curve'];
function fitText(l: Layer, patch: Partial<Layer>): Layer {
  const next = { ...l, ...patch } as Layer;
  if (next.kind === 'text' && Object.keys(patch).some((k) => TEXT_FIT_KEYS.includes(k))) {
    const h = next.curve ? Math.max(next.size * 1.6, next.h) : textHeight(next);
    return { ...next, h };
  }
  return next;
}

const mapScene = (p: Project, id: string, f: (s: Scene) => Scene): Project => ({ ...p, scenes: p.scenes.map((s) => (s.id === id ? f(s) : s)) });
const sceneOfLayer = (p: Project, layerId: string) => p.scenes.find((s) => s.layers.some((l) => l.id === layerId));

let saveTimer: ReturnType<typeof setTimeout> | undefined;
async function saveNow(p: Project, thumb = false) {
  const next = { ...p, updatedAt: new Date().toISOString(), thumb: thumb ? safeThumb(p) ?? p.thumb : p.thumb };
  await db.projects.put(next);
  return next;
}
function safeThumb(p: Project) {
  try {
    return renderThumb(p);
  } catch {
    return undefined;
  }
}

export const useEditor = create<EditorState>()((set, get) => {
  const edit = (f: (p: Project) => Project, key?: string) => {
    const p = get().project;
    if (p) get().commit(f(p), key);
  };
  return {
    project: null,
    sceneId: '',
    sel: null,
    time: 0,
    playing: false,
    past: [],
    future: [],
    lastKey: '',
    lastAt: 0,
    saveState: 'saved',

    open: async (id) => {
      const p = await db.projects.get(id);
      if (!p) return false;
      set({ project: p, sceneId: p.scenes[0]?.id ?? '', sel: null, time: 0, playing: false, past: [], future: [], lastKey: '', saveState: 'saved' });
      return true;
    },
    close: async () => {
      clearTimeout(saveTimer);
      const p = get().project;
      if (p) await saveNow(p, true);
      // Another project may have been opened meanwhile (switching projects): leave it alone.
      if (get().project === p || !get().project) set({ project: null, playing: false, past: [], future: [] });
    },
    commit: (next, key) => {
      const s = get();
      if (!s.project || next === s.project) return;
      const now = Date.now();
      const merge = !!key && key === s.lastKey && now - s.lastAt < MERGE_MS;
      const past = merge ? s.past : [...s.past, s.project].slice(-HISTORY);
      const sceneId = next.scenes.some((x) => x.id === s.sceneId) ? s.sceneId : next.scenes[0]?.id ?? '';
      const sel = s.sel && next.scenes.some((x) => x.layers.some((l) => l.id === s.sel)) ? s.sel : null;
      set({ project: next, past, future: [], lastKey: key ?? '', lastAt: now, saveState: 'unsaved', sceneId, sel, time: Math.min(s.time, Math.max(0, totalDuration(next) - 0.001)) });
      clearTimeout(saveTimer);
      saveTimer = setTimeout(async () => {
        const cur = get().project;
        if (!cur) return;
        set({ saveState: 'saving' });
        await saveNow(cur);
        if (get().project === cur) set({ saveState: 'saved' });
      }, 700);
    },
    undo: () => {
      const s = get();
      const prev = s.past[s.past.length - 1];
      if (!prev || !s.project) return;
      set({ past: s.past.slice(0, -1), future: [s.project, ...s.future], lastKey: '' });
      get().commit(prev);
      // commit pushed onto past and cleared future: put them back the way Undo needs them.
      set((x) => ({ past: x.past.slice(0, -1), future: [s.project!, ...s.future] }));
    },
    redo: () => {
      const s = get();
      const next = s.future[0];
      if (!next || !s.project) return;
      const future = s.future.slice(1);
      get().commit(next);
      set({ future, lastKey: '' });
    },

    setName: (name) => edit((p) => ({ ...p, name }), 'name'),
    select: (sel) => set({ sel }),
    selectScene: (sceneId, seek = true) => {
      const p = get().project;
      if (!p) return;
      const i = p.scenes.findIndex((s) => s.id === sceneId);
      if (i < 0) return;
      const sc = p.scenes[i]!;
      const lastIn = Math.max(0, ...sc.layers.map((l) => l.start + (l.anim.in === 'none' ? 0 : l.anim.inDur)));
      const t = sceneStarts(p)[i]! + Math.min(sc.duration - 0.05, Math.max(sc.transition.dur, lastIn) + 0.05);
      set({ sceneId, sel: get().sel && sc.layers.some((l) => l.id === get().sel) ? get().sel : null, ...(seek ? { time: t } : {}) });
    },
    setTime: (t) => {
      const p = get().project;
      if (!p) return;
      const time = Math.max(0, Math.min(totalDuration(p) - 0.001, t));
      const starts = sceneStarts(p);
      let i = starts.length - 1;
      while (i > 0 && starts[i]! > time) i--;
      const sceneId = p.scenes[i]?.id ?? '';
      set({ time, sceneId, sel: sceneId === get().sceneId ? get().sel : null });
    },
    setPlaying: (playing) => set({ playing }),

    addLayer: (l) => {
      const { sceneId } = get();
      edit((p) => mapScene(p, sceneId, (s) => ({ ...s, layers: [...s.layers, fitText(l, l.kind === 'text' ? { text: l.text } : {})] })));
      set({ sel: l.id });
    },
    patchLayer: (id, patch, key) =>
      edit((p) => {
        const sc = sceneOfLayer(p, id);
        if (!sc) return p;
        return mapScene(p, sc.id, (s) => ({ ...s, layers: s.layers.map((l) => (l.id === id ? fitText(l, patch) : l)) }));
      }, key ? `${key}:${id}` : undefined),
    removeLayer: (id) => {
      edit((p) => {
        const sc = sceneOfLayer(p, id);
        return sc ? mapScene(p, sc.id, (s) => ({ ...s, layers: s.layers.filter((l) => l.id !== id) })) : p;
      });
      if (get().sel === id) set({ sel: null });
    },
    duplicateLayer: (id) => {
      const p = get().project;
      const sc = p && sceneOfLayer(p, id);
      const l = sc?.layers.find((x) => x.id === id);
      if (!sc || !l) return;
      const copy = { ...l, id: uid(), name: `${l.name} copy`, x: l.x + 30, y: l.y + 30, locked: false };
      edit((q) => mapScene(q, sc.id, (s) => {
        const i = s.layers.findIndex((x) => x.id === id);
        const layers = [...s.layers];
        layers.splice(i + 1, 0, copy);
        return { ...s, layers };
      }));
      set({ sel: copy.id });
    },
    orderLayer: (id, to) =>
      edit((p) => {
        const sc = sceneOfLayer(p, id);
        if (!sc) return p;
        return mapScene(p, sc.id, (s) => {
          const layers = [...s.layers];
          const i = layers.findIndex((l) => l.id === id);
          const [l] = layers.splice(i, 1);
          const j = to === 'top' ? layers.length : to === 'bottom' ? 0 : to === 'up' ? Math.min(layers.length, i + 1) : Math.max(0, i - 1);
          layers.splice(j, 0, l!);
          return { ...s, layers };
        });
      }),
    moveLayerTo: (id, index) =>
      edit((p) => {
        const sc = sceneOfLayer(p, id);
        if (!sc) return p;
        return mapScene(p, sc.id, (s) => {
          const layers = [...s.layers];
          const i = layers.findIndex((l) => l.id === id);
          const [l] = layers.splice(i, 1);
          layers.splice(Math.max(0, Math.min(layers.length, index)), 0, l!);
          return { ...s, layers };
        });
      }),

    addScene: () => {
      const p = get().project;
      if (!p) return;
      const cur = p.scenes.find((s) => s.id === get().sceneId) ?? p.scenes[p.scenes.length - 1]!;
      const s = newScene(`Scene ${p.scenes.length + 1}`, p.video ? 4 : 6, cur.background);
      const i = p.scenes.indexOf(cur);
      edit((q) => ({ ...q, scenes: [...q.scenes.slice(0, i + 1), s, ...q.scenes.slice(i + 1)] }));
      get().selectScene(s.id);
    },
    duplicateScene: (id) => {
      const p = get().project;
      const i = p?.scenes.findIndex((s) => s.id === id) ?? -1;
      if (!p || i < 0) return;
      const copy = { ...reId(p.scenes[i]!), name: `${p.scenes[i]!.name} copy` };
      edit((q) => ({ ...q, scenes: [...q.scenes.slice(0, i + 1), copy, ...q.scenes.slice(i + 1)] }));
      get().selectScene(copy.id);
    },
    removeScene: (id) => {
      const p = get().project;
      if (!p || p.scenes.length < 2) return;
      edit((q) => ({ ...q, scenes: q.scenes.filter((s) => s.id !== id) }));
      const left = get().project!.scenes;
      get().selectScene(left[Math.max(0, p.scenes.findIndex((s) => s.id === id) - 1)]!.id);
    },
    moveScene: (id, dir) => {
      edit((p) => {
        const i = p.scenes.findIndex((s) => s.id === id), j = i + dir;
        if (i < 0 || j < 0 || j >= p.scenes.length) return p;
        const scenes = [...p.scenes];
        [scenes[i], scenes[j]] = [scenes[j]!, scenes[i]!];
        return { ...p, scenes };
      });
      get().selectScene(id);
    },
    patchScene: (id, patch, key) =>
      edit((p) => mapScene(p, id, (s) => {
        const next = { ...s, ...patch };
        // A shorter scene keeps its layers inside it.
        if (patch.duration !== undefined) next.layers = next.layers.map((l) => ({ ...l, start: Math.min(l.start, Math.max(0, next.duration - 0.2)), end: Math.min(Math.max(l.end, l.start + 0.2), next.duration) }));
        return next;
      }), key ? `${key}:${id}` : undefined),
    splitAtPlayhead: () => {
      const p = get().project;
      if (!p) return false;
      const starts = sceneStarts(p), t = get().time;
      const i = p.scenes.findIndex((s, k) => t > starts[k]! + 0.25 && t < starts[k]! + s.duration - 0.25);
      if (i < 0) return false;
      const s = p.scenes[i]!, cut = t - starts[i]!;
      const a: Scene = { ...s, duration: cut, layers: s.layers.filter((l) => l.start < cut).map((l) => ({ ...l, end: Math.min(l.end, cut) })) };
      const b: Scene = reId({
        ...s, name: `${s.name} (2)`, duration: s.duration - cut, transition: { kind: 'cut', dur: 0.5 },
        layers: s.layers.filter((l) => l.end > cut).map((l) => ({ ...l, start: Math.max(0, l.start - cut), end: l.end - cut, anim: l.start < cut ? { ...l.anim, in: 'none' as const } : l.anim })),
      });
      get().commit({ ...p, scenes: [...p.scenes.slice(0, i), a, b, ...p.scenes.slice(i + 1)] });
      set({ sceneId: b.id, sel: null });
      return true;
    },

    addAudio: async (file) => {
      const id = uid(), key = `create:audio:${id}`;
      const fileDuration = await audioDuration(file);
      await db.meta.put({ key, value: file });
      const p = get().project;
      if (!p) return;
      const total = totalDuration(p);
      const clip: AudioClip = {
        id, name: file.name.replace(/\.[^.]+$/, ''), key, start: 0, trimStart: 0, duration: Math.max(0.5, Math.min(fileDuration, total)), fileDuration,
        volume: 0.9, fadeIn: 0.5, fadeOut: Math.min(2, total / 4),
      };
      edit((q) => ({ ...q, audio: [...q.audio, clip] }));
    },
    patchAudio: (id, patch, key) => edit((p) => ({ ...p, audio: p.audio.map((a) => (a.id === id ? { ...a, ...patch } : a)) }), key ? `${key}:${id}` : undefined),
    removeAudio: (id) => edit((p) => ({ ...p, audio: p.audio.filter((a) => a.id !== id) })),
  };
});

/** Save immediately (before leaving the page or exporting). */
export async function flushSave() {
  clearTimeout(saveTimer);
  const p = useEditor.getState().project;
  if (p) await saveNow(p);
  useEditor.setState({ saveState: 'saved' });
}

export function audioDuration(file: Blob): Promise<number> {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    a.preload = 'metadata';
    a.onloadedmetadata = () => {
      const d = a.duration;
      URL.revokeObjectURL(url);
      Number.isFinite(d) && d > 0 ? res(d) : rej(new Error('Could not read the length of this audio file.'));
    };
    a.onerror = () => {
      URL.revokeObjectURL(url);
      rej(new Error('This audio file cannot be played here. Try an MP3, M4A or WAV.'));
    };
    a.src = url;
  });
}

// ------------------------------------------------------------------ projects list

export const listProjects = () => db.projects.orderBy('updatedAt').reverse().toArray();
export async function saveNewProject(p: Project) {
  const next = { ...p, thumb: safeThumb(p) };
  await db.projects.put(next);
  return next;
}
export async function deleteProject(p: Project) {
  await db.projects.delete(p.id);
  await Promise.all(p.audio.map((a) => db.meta.delete(a.key)));
}
export async function duplicateProject(p: Project) {
  const now = new Date().toISOString();
  const audio = await Promise.all(
    p.audio.map(async (a) => {
      const id = uid(), key = `create:audio:${id}`;
      const blob = (await db.meta.get(a.key))?.value;
      if (blob) await db.meta.put({ key, value: blob });
      return { ...a, id, key };
    }),
  );
  const copy: Project = { ...p, id: uid(), name: `${p.name} (copy)`, scenes: p.scenes.map(reId), audio, createdAt: now, updatedAt: now };
  await db.projects.put(copy);
  return copy;
}
