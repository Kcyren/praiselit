/**
 * My backgrounds, kept on this device: pictures and videos (optionally in folders), bins
 * (named collections of any background), and saved loop presets.
 */
import { create } from 'zustand';
import { db, uid } from './db';
import { compressImage, type SlideBackground } from './sets';
import type { LoopParams } from './loops';

export interface MediaFile {
  id: string;
  name: string;
  type: 'image' | 'video';
  folder?: string;
  /** Small picture for the gallery. */
  thumb: string;
  /** Pictures: the full (compressed) image. Videos are stored separately as a Blob. */
  dataUrl?: string;
  size: number;
  addedAt: string;
}

export interface Bin {
  id: string;
  name: string;
  items: { key: string; label: string; bg: SlideBackground }[];
}

export interface LoopPreset {
  id: string;
  loopId: string;
  name: string;
  params: LoopParams;
}

interface MediaState {
  loaded: boolean;
  files: MediaFile[];
  bins: Bin[];
  presets: LoopPreset[];
  load: () => Promise<void>;
  addFiles: (files: File[], folder?: string, onStep?: (done: number, total: number) => void) => Promise<MediaFile[]>;
  removeFile: (id: string) => Promise<void>;
  renameFolder: (from: string, to: string) => Promise<void>;
  addBin: (name: string) => Promise<Bin>;
  removeBin: (id: string) => Promise<void>;
  addToBin: (binId: string, item: Bin['items'][number]) => Promise<void>;
  removeFromBin: (binId: string, key: string) => Promise<void>;
  savePreset: (p: Omit<LoopPreset, 'id'> & { id?: string }) => Promise<LoopPreset>;
  removePreset: (id: string) => Promise<void>;
}

const put = (key: string, value: unknown) => db.meta.put({ key, value });

export const useMedia = create<MediaState>()((set, get) => ({
  loaded: false,
  files: [],
  bins: [],
  presets: [],
  load: async () => {
    const [f, b, p] = await Promise.all([db.meta.get('media:index'), db.meta.get('media:bins'), db.meta.get('loop:presets')]);
    set({ loaded: true, files: (f?.value as MediaFile[]) ?? [], bins: (b?.value as Bin[]) ?? [], presets: (p?.value as LoopPreset[]) ?? [] });
  },
  addFiles: async (list, folder, onStep) => {
    const added: MediaFile[] = [];
    const ok = list.filter((f) => f.type.startsWith('image/') || f.type.startsWith('video/'));
    for (let i = 0; i < ok.length; i++) {
      const f = ok[i]!;
      onStep?.(i, ok.length);
      try {
        const id = uid();
        if (f.type.startsWith('image/')) {
          const dataUrl = await compressImage(f);
          added.push({ id, name: f.name, type: 'image', folder, thumb: await compressImage(f, 320), dataUrl, size: dataUrl.length, addedAt: new Date().toISOString() });
        } else {
          await put(`media:blob:${id}`, f);
          added.push({ id, name: f.name, type: 'video', folder, thumb: await videoThumb(f), size: f.size, addedAt: new Date().toISOString() });
        }
      } catch {
        // Skip files the browser can't read.
      }
    }
    onStep?.(ok.length, ok.length);
    const files = [...added, ...get().files];
    await put('media:index', files);
    set({ files });
    return added;
  },
  removeFile: async (id) => {
    const files = get().files.filter((f) => f.id !== id);
    await db.meta.delete(`media:blob:${id}`);
    await put('media:index', files);
    urls.delete(id);
    set({ files });
  },
  renameFolder: async (from, to) => {
    const files = get().files.map((f) => (f.folder === from ? { ...f, folder: to || undefined } : f));
    await put('media:index', files);
    set({ files });
  },
  addBin: async (name) => {
    const bin: Bin = { id: uid(), name, items: [] };
    const bins = [...get().bins, bin];
    await put('media:bins', bins);
    set({ bins });
    return bin;
  },
  removeBin: async (id) => {
    const bins = get().bins.filter((b) => b.id !== id);
    await put('media:bins', bins);
    set({ bins });
  },
  addToBin: async (binId, item) => {
    const bins = get().bins.map((b) => (b.id === binId ? { ...b, items: [item, ...b.items.filter((x) => x.key !== item.key)] } : b));
    await put('media:bins', bins);
    set({ bins });
  },
  removeFromBin: async (binId, key) => {
    const bins = get().bins.map((b) => (b.id === binId ? { ...b, items: b.items.filter((x) => x.key !== key) } : b));
    await put('media:bins', bins);
    set({ bins });
  },
  savePreset: async (p) => {
    const preset: LoopPreset = { ...p, id: p.id ?? uid() };
    const presets = [...get().presets.filter((x) => x.id !== preset.id), preset];
    await put('loop:presets', presets);
    set({ presets });
    return preset;
  },
  removePreset: async (id) => {
    const presets = get().presets.filter((x) => x.id !== id);
    await put('loop:presets', presets);
    set({ presets });
  },
}));

/** The background a gallery file applies. */
export function fileBackground(f: MediaFile): SlideBackground {
  return f.type === 'image' ? { kind: 'image', dataUrl: f.dataUrl ?? f.thumb } : { kind: 'video', id: f.id, name: f.name, thumb: f.thumb };
}

const urls = new Map<string, Promise<string | null>>();
/** Playable address for a stored video (null if this device doesn't have it). */
export function videoUrl(id: string): Promise<string | null> {
  let hit = urls.get(id);
  if (!hit) {
    hit = db.meta.get(`media:blob:${id}`).then((r) => (r?.value instanceof Blob ? URL.createObjectURL(r.value) : null));
    urls.set(id, hit);
  }
  return hit;
}

async function videoThumb(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const v = document.createElement('video');
    v.muted = true;
    v.preload = 'auto';
    v.src = url;
    await new Promise<void>((res, rej) => {
      v.onloadeddata = () => res();
      v.onerror = () => rej(new Error('video'));
      setTimeout(res, 4000);
    });
    v.currentTime = Math.min(1, (v.duration || 2) / 3);
    await new Promise<void>((res) => {
      v.onseeked = () => res();
      setTimeout(res, 1500);
    });
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 180;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 320, 180);
    const s = Math.max(320 / (v.videoWidth || 320), 180 / (v.videoHeight || 180));
    const w = (v.videoWidth || 320) * s, h = (v.videoHeight || 180) * s;
    ctx.drawImage(v, (320 - w) / 2, (180 - h) / 2, w, h);
    return c.toDataURL('image/jpeg', 0.75);
  } catch {
    return 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="#222"/><path d="M6.5 3v3l3-1.5z" fill="#aaa"/></svg>');
  } finally {
    URL.revokeObjectURL(url);
  }
}
