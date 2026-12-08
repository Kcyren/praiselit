/**
 * Minimal Supabase REST client (no SDK needed for public reads → smaller, works offline-first).
 * Configure with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in apps/web/.env.local.
 * Without them, the app runs fully on the bundled public-domain hymns.
 */
import { stripAbcFontCodes, type SongRecord } from '@psalter/core';

/**
 * Built-in fallback: the church's public Supabase project. The anon key is public by design (it ships inside
 * the website's code anyway; the database rules decide what it may do). Without it, app builds made without
 * the .env settings (Codemagic Android, Windows) had no internet live sync and always said "No internet".
 */
const DEFAULT_SUPABASE_URL = 'https://zfqbycfdmcnyxvgfwlhk.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpmcWJ5Y2ZkbWNueXh2Z2Z3bGhrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyNjAzMDEsImV4cCI6MjExMTgzNjMwMX0.3pyOeXuTlHKJgSjlGjbiQMPmIKdNtnDF_N6pmCWtofQ';
export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || DEFAULT_SUPABASE_URL;
export const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || DEFAULT_SUPABASE_ANON_KEY;
export const supabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

async function rest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SUPABASE_ANON_KEY!,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export interface SongRow {
  id: string;
  title: string;
  artists: { name: string } | null;
  type: 'praise' | 'worship';
  key: string;
  tempo: number | null;
  time_sig: string | null;
  capo_needed: boolean;
  capo_fret: number | null;
  instruments: string[];
  themes: string[];
  scripture: string[];
  aliases: string[];
  ccli: string | null;
  copyright: string | null;
  year: number | null;
  arrangement: string | null;
  strumming: string | null;
  body: string;
  youtube_url: string | null;
  audio_url?: string | null;
  sync_points: { step: number; t: number }[];
  variant_of: string | null;
  variant_name: string | null;
  rights_note?: string | null;
  updated_at: string;
}

const u = <T,>(v: T | null): T | undefined => (v === null ? undefined : v);

export function rowToSong(r: SongRow): SongRecord {
  return {
    id: r.id,
    title: r.title,
    artist: r.artists?.name ?? 'Unknown',
    type: r.type,
    key: r.key,
    tempo: u(r.tempo),
    timeSig: u(r.time_sig),
    capoNeeded: r.capo_needed,
    capoFret: u(r.capo_fret),
    instruments: r.instruments,
    themes: r.themes,
    scripture: r.scripture,
    aliases: r.aliases,
    ccli: u(r.ccli),
    copyright: u(r.copyright),
    year: u(r.year),
    arrangement: u(r.arrangement),
    strumming: u(r.strumming),
    body: stripAbcFontCodes(r.body),
    youtubeUrl: u(r.youtube_url),
    audioUrl: r.audio_url ?? undefined,
    syncPoints: r.sync_points,
    variantOf: u(r.variant_of),
    variantName: u(r.variant_name),
    // e.g. "Words: Martin Luther, 1529 | Music: … | Source: The Open Hymnal Project" (drop the internal copyright note)
    credits: r.rights_note ? r.rights_note.replace(/\s*\|\s*copyright:[^|]*/i, '') : undefined,
    source: 'official',
    updatedAt: r.updated_at,
  };
}

/** Incremental sync: only songs changed since the last sync, plus deletions. */
export async function syncOfficialSongs(
  since?: string,
): Promise<{ upserts: SongRecord[]; deletes: string[]; syncedAt: string } | null> {
  if (!supabaseConfigured) return null;
  const syncedAt = new Date().toISOString();
  const filter = since ? `&updated_at=gt.${encodeURIComponent(since)}` : '';
  // The server returns at most 1,000 rows per request, so read in pages until a short page comes back.
  const rows = await allPages<SongRow>(`songs?select=*,artists(name)&status=eq.published${filter}&order=updated_at.asc,id.asc`);
  const tomb = since
    ? await allPages<{ id: string }>(`song_tombstones?select=id&deleted_at=gt.${encodeURIComponent(since)}&order=id.asc`)
    : [];
  return { upserts: rows.map(rowToSong), deletes: tomb.map((t) => t.id), syncedAt };
}

const PAGE = 500;

async function allPages<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const page = await rest<T[]>(`${path}&limit=${PAGE}&offset=${offset}`);
    out.push(...page);
    if (page.length < PAGE) return out;
  }
}

export interface SongRequestInput {
  title: string;
  artist?: string;
  type?: 'praise' | 'worship';
  key?: string;
  body?: string;
  link?: string;
  note?: string;
  has_permission: boolean;
}

export async function submitSongRequest(input: SongRequestInput): Promise<void> {
  if (!supabaseConfigured) throw new Error('Song requests need an internet connection to the Psalter server.');
  await rest('song_requests', { method: 'POST', body: JSON.stringify(input), headers: { Prefer: 'return=minimal' } });
}

export interface PublicBackground {
  id: string;
  name: string;
  url: string;
  thumb_url: string | null;
}

/** Admin-curated slide backgrounds (cached in localStorage for offline use of the list). */
export async function fetchBackgrounds(): Promise<PublicBackground[]> {
  const KEY = 'psalter-backgrounds';
  try {
    if (supabaseConfigured && navigator.onLine) {
      const list = await rest<PublicBackground[]>('backgrounds?select=id,name,url,thumb_url&order=created_at.desc');
      localStorage.setItem(KEY, JSON.stringify(list));
      return list;
    }
  } catch {
    /* fall back to cache */
  }
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as PublicBackground[];
  } catch {
    return [];
  }
}
