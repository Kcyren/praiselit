/** YouTube link helpers and play-along sync (lyrics follow the video). */
import type { SyncPoint } from './types';

/** Extract the video id from any common YouTube URL form. */
export function youtubeId(url: string | undefined): string | null {
  if (!url) return null;
  const m =
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(url);
  return m ? m[1]! : null;
}

export function youtubeWatchUrl(id: string, startSeconds = 0): string {
  return `https://www.youtube.com/watch?v=${id}${startSeconds > 0 ? `&t=${Math.floor(startSeconds)}s` : ''}`;
}

/** Which arrangement step is playing at time `t` (−1 before the first point). */
export function stepAtTime(points: SyncPoint[], t: number): number {
  let step = -1;
  for (const p of [...points].sort((a, b) => a.t - b.t)) {
    if (p.t <= t) step = p.step;
    else break;
  }
  return step;
}

/** Progress 0..1 through the current step: drives smooth scrolling within a section. */
export function progressInStep(points: SyncPoint[], t: number, duration?: number): number {
  const sorted = [...points].sort((a, b) => a.t - b.t);
  const i = sorted.findIndex((p, idx) => p.t <= t && (sorted[idx + 1]?.t ?? Infinity) > t);
  if (i === -1) return 0;
  const start = sorted[i]!.t;
  const end = sorted[i + 1]?.t ?? duration ?? start + 30;
  return Math.min(1, Math.max(0, (t - start) / (end - start)));
}

/** "Tap to sync": record a point for `step` at time `t`, replacing any existing one. */
export function setSyncPoint(points: SyncPoint[], step: number, t: number): SyncPoint[] {
  return [...points.filter((p) => p.step !== step), { step, t: Math.round(t * 10) / 10 }].sort((a, b) => a.t - b.t);
}
