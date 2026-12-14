/** Create: saving pictures, videos and project files. */
import { db, uid } from '../db';
import { normalizeProject, sceneStarts, totalDuration, type Project } from './model';
import { preloadProject, renderFrame } from './render';

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export const fileName = (p: Project, ext: string, suffix = '') => `${(p.name || 'design').replace(/[\\/:*?"<>|]+/g, '').trim() || 'design'}${suffix}.${ext}`;

const toBlob = (c: HTMLCanvasElement, type: string, q?: number) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not make the picture.'))), type, q));

/** One picture of the project at time t. */
export async function exportImage(p: Project, t: number, o: { format: 'png' | 'jpg'; transparent?: boolean; scale?: number; quality?: number }): Promise<Blob> {
  await preloadProject(p);
  const scale = o.scale ?? 1;
  const c = document.createElement('canvas');
  c.width = Math.round(p.w * scale);
  c.height = Math.round(p.h * scale);
  const ctx = c.getContext('2d')!;
  renderFrame(ctx, p, t, { scale, transparent: o.format === 'png' && o.transparent, loopScale: 1 });
  if (o.format === 'jpg') {
    // JPG has no see-through parts: put white behind.
    ctx.globalCompositeOperation = 'destination-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, c.width, c.height);
  }
  return toBlob(c, o.format === 'png' ? 'image/png' : 'image/jpeg', o.quality ?? 0.92);
}

/** Every page as a picture, in one .zip. Each page is captured once its animations have played in. */
export async function exportAllPages(p: Project, o: { format: 'png' | 'jpg'; transparent?: boolean; scale?: number }, onProgress?: (f: number) => void): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const starts = sceneStarts(p);
  const shown = p.scenes.filter((s) => !s.hidden).length;
  let n = 0;
  for (let i = 0; i < p.scenes.length; i++) {
    const s = p.scenes[i]!;
    if (s.hidden) continue;
    n++;
    const settled = Math.max(s.transition.dur, ...s.layers.map((l) => l.start + (l.anim.in === 'none' ? 0 : l.anim.inDur)), 0) + 0.05;
    const t = starts[i]! + Math.min(s.duration - 0.02, settled);
    zip.file(`${String(n).padStart(2, '0')} ${s.name.replace(/[\\/:*?"<>|]+/g, '')}.${o.format}`, await exportImage(p, t, o));
    onProgress?.(n / shown);
  }
  return zip.generateAsync({ type: 'blob' });
}

export interface VideoFormat { id: 'mp4' | 'webm'; mime: string }
/** The video types this browser can record (MP4 first where it works). */
export function videoFormats(): VideoFormat[] {
  if (typeof MediaRecorder === 'undefined') return [];
  const list: VideoFormat[] = [];
  const mp4 = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t));
  if (mp4) list.push({ id: 'mp4', mime: mp4 });
  const webm = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  if (webm) list.push({ id: 'webm', mime: webm });
  return list;
}

/**
 * Record the whole project with its music. It plays in real time (a 30 s video takes 30 s),
 * which is how browsers record video. Cancel with the signal.
 */
export async function exportVideo(
  p: Project,
  o: { format: VideoFormat; height: number; fps: number; signal?: AbortSignal },
  onProgress?: (f: number) => void,
): Promise<Blob> {
  await preloadProject(p);
  const scale = o.height / p.h;
  const c = document.createElement('canvas');
  c.width = Math.round((p.w * scale) / 2) * 2;
  c.height = Math.round((p.h * scale) / 2) * 2;
  const ctx = c.getContext('2d')!;
  const total = totalDuration(p);
  renderFrame(ctx, p, 0, { scale, loopScale: 1 });

  // Music: decoded and scheduled on an audio graph that feeds the recording.
  const ac = new AudioContext();
  const dest = ac.createMediaStreamDestination();
  const buffers = await Promise.all(
    p.audio.map(async (a) => {
      const blob = (await db.meta.get(a.key))?.value as Blob | undefined;
      if (!blob) return null;
      try {
        return { a, buf: await ac.decodeAudioData(await blob.arrayBuffer()) };
      } catch {
        return null;
      }
    }),
  );
  const stream = c.captureStream(o.fps);
  const tracks = [...stream.getVideoTracks()];
  if (buffers.some(Boolean)) tracks.push(...dest.stream.getAudioTracks());
  const rec = new MediaRecorder(new MediaStream(tracks), { mimeType: o.format.mime, videoBitsPerSecond: o.height >= 1080 ? 12_000_000 : 6_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<Blob>((res) => (rec.onstop = () => res(new Blob(chunks, { type: o.format.mime.split(';')[0] }))));

  await ac.resume();
  rec.start(500);
  const t0 = ac.currentTime + 0.05;
  for (const b of buffers) {
    if (!b || b.a.muted) continue;
    const { a, buf } = b;
    const src = ac.createBufferSource();
    src.buffer = buf;
    const g = ac.createGain();
    src.connect(g).connect(dest);
    const at = t0 + a.start, end = at + a.duration;
    g.gain.setValueAtTime(a.fadeIn > 0 ? 0 : a.volume, at);
    if (a.fadeIn > 0) g.gain.linearRampToValueAtTime(a.volume, at + a.fadeIn);
    if (a.fadeOut > 0) {
      g.gain.setValueAtTime(a.volume, Math.max(at + a.fadeIn, end - a.fadeOut));
      g.gain.linearRampToValueAtTime(0, end);
    }
    src.start(at, a.trimStart, a.duration);
  }

  await new Promise<void>((res, rej) => {
    const tick = () => {
      if (o.signal?.aborted) return rej(new DOMException('Cancelled', 'AbortError'));
      const t = ac.currentTime - t0;
      renderFrame(ctx, p, Math.max(0, Math.min(total - 0.001, t)), { scale, loopScale: 1 });
      onProgress?.(Math.min(1, Math.max(0, t / total)));
      if (t >= total) res();
      else setTimeout(tick, 1000 / o.fps / 2);
    };
    tick();
  }).finally(() => {
    if (rec.state !== 'inactive') rec.stop();
    stream.getTracks().forEach((t) => t.stop());
    void ac.close();
  });
  return done;
}

// ------------------------------------------------------------------ project files

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });

/** The whole project (with its music) as one .json file. */
export async function exportProjectFile(p: Project): Promise<Blob> {
  const audio = await Promise.all(
    p.audio.map(async (a) => {
      const blob = (await db.meta.get(a.key))?.value as Blob | undefined;
      return { ...a, data: blob ? await blobToDataUrl(blob) : undefined };
    }),
  );
  return new Blob([JSON.stringify({ kind: 'psalter-create', ...p, audio })], { type: 'application/json' });
}

/** Read a project file into a new project on this device. */
export async function importProjectFile(file: File): Promise<Project> {
  let raw: { audio?: ({ data?: string } & Record<string, unknown>)[] } & Record<string, unknown>;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    throw new Error('This file is not a Psalter Create project.');
  }
  const p = normalizeProject(raw);
  const now = new Date().toISOString();
  const audio = await Promise.all(
    (raw.audio ?? []).map(async (a, i) => {
      const id = uid(), key = `create:audio:${id}`;
      if (typeof a.data === 'string') await db.meta.put({ key, value: await (await fetch(a.data)).blob() });
      return { ...p.audio[i]!, id, key };
    }),
  );
  const next: Project = { ...p, id: uid(), audio, createdAt: now, updatedAt: now };
  await db.projects.put(next);
  return next;
}
