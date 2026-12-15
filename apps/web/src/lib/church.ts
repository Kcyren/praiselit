/**
 * Church profile + announcement slides. Entered by the user, saved on this device only
 * (IndexedDB meta table, included in backups). No account, works offline.
 */
import { create } from 'zustand';
import { db } from './db';

export interface ChurchProfile {
  name: string;
  tagline: string;
  /** Logo as a small PNG data URL (transparent background kept). */
  logo?: string;
  /** Brand colour (hex), used on welcome/announcement slides and print. */
  color: string;
  welcome: string;
  /** CCLI Church Copyright Licence number, printed with song credits. */
  ccli: string;
  /** Usual service start time "HH:MM" (24h), for the "Service starts in…" countdown. */
  serviceTime: string;
  /** Put a welcome slide (logo + name) first in every PowerPoint. */
  pptWelcome: boolean;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  /** Optional picture (JPEG data URL, max ~1600px). */
  image?: string;
  /** "cover" = picture fills the slide; "side" = picture beside the text. */
  layout: 'cover' | 'side';
  hidden?: boolean;
}

export interface LoopSettings {
  seconds: number;
  showWelcome: boolean;
  showCountdown: boolean;
  /** Play the slides designed in the slide editor (lib/welcomeDeck) instead of the announcement slides. */
  designed?: boolean;
}

export const EMPTY_PROFILE: ChurchProfile = {
  name: '',
  tagline: '',
  color: '#14233D',
  welcome: 'Welcome! We are glad you are here.',
  ccli: '',
  serviceTime: '',
  pptWelcome: false,
};

export const DEFAULT_LOOP: LoopSettings = { seconds: 8, showWelcome: true, showCountdown: true };

/** Meta keys (also listed in backup.ts so backups include them). */
export const CHURCH_KEYS = ['church', 'announcements', 'announceLoop'] as const;

interface ChurchState {
  loaded: boolean;
  profile: ChurchProfile;
  announcements: Announcement[];
  loop: LoopSettings;
  load: () => Promise<void>;
  saveProfile: (patch: Partial<ChurchProfile>) => Promise<void>;
  saveAnnouncements: (list: Announcement[]) => Promise<void>;
  saveLoop: (patch: Partial<LoopSettings>) => Promise<void>;
}

export const useChurch = create<ChurchState>()((set, get) => ({
  loaded: false,
  profile: EMPTY_PROFILE,
  announcements: [],
  loop: DEFAULT_LOOP,
  load: async () => {
    try {
      const [p, a, l] = await Promise.all(CHURCH_KEYS.map((k) => db.meta.get(k)));
      set({
        loaded: true,
        profile: { ...EMPTY_PROFILE, ...((p?.value as Partial<ChurchProfile>) ?? {}) },
        announcements: (a?.value as Announcement[]) ?? [],
        loop: { ...DEFAULT_LOOP, ...((l?.value as Partial<LoopSettings>) ?? {}) },
      });
    } catch {
      set({ loaded: true });
    }
  },
  saveProfile: async (patch) => {
    const profile = { ...get().profile, ...patch };
    set({ profile });
    await db.meta.put({ key: 'church', value: profile });
  },
  saveAnnouncements: async (announcements) => {
    set({ announcements });
    await db.meta.put({ key: 'announcements', value: announcements });
  },
  saveLoop: async (patch) => {
    const loop = { ...get().loop, ...patch };
    set({ loop });
    await db.meta.put({ key: 'announceLoop', value: loop });
  },
}));

/**
 * Next service start: a lineup's own date and time when given (and still ahead), otherwise the
 * church's usual service time today, or tomorrow once today's has passed. Null if not set.
 */
export function nextServiceStart(serviceTime: string, now = new Date(), scheduledAt?: string): Date | null {
  if (scheduledAt) {
    const d = parseLocalDateTime(scheduledAt);
    if (d && d > now) return d;
  }
  const m = /^(\d{1,2}):(\d{2})$/.exec(serviceTime);
  if (!m) return null;
  const d = new Date(now);
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  if (d <= now) d.setDate(d.getDate() + 1);
  return d;
}

/** "2026-12-06T09:00" (from a date-time picker) as a local Date. */
export function parseLocalDateTime(v: string | undefined): Date | null {
  if (!v) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(v);
  if (!m) {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0));
}

/** Shrink an uploaded picture. Logos stay PNG (transparency), photos become JPEG. */
export async function shrinkImage(file: File, max: number, kind: 'png' | 'jpeg'): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('That file is not a picture we can read.'));
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return kind === 'png' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Readable text colour on top of a brand colour. */
export function textOn(hex: string): string {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? '#111827' : '#FFFFFF';
}
