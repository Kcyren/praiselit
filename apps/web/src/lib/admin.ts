/** Admin-only data access (Supabase Auth + RLS: writes succeed only for rows in public.admins). */
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { SongRecord } from '@psalter/core';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured, rowToSong } from './supabase';

let client: SupabaseClient | null = null;
export async function adminClient(): Promise<SupabaseClient> {
  if (!supabaseConfigured) throw new Error('Supabase is not configured (set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY).');
  if (!client) {
    const { createClient } = await import('@supabase/supabase-js');
    client = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, { auth: { persistSession: true, storageKey: 'psalter-admin' } });
  }
  return client;
}

export async function getSession(): Promise<Session | null> {
  const sb = await adminClient();
  return (await sb.auth.getSession()).data.session;
}

export async function signIn(email: string, password: string): Promise<void> {
  const sb = await adminClient();
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

/** Create an account (it becomes an admin only after being added to public.admins). */
export async function signUp(email: string, password: string): Promise<{ needsConfirm: boolean }> {
  const sb = await adminClient();
  const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/admin` } });
  if (error) throw error;
  return { needsConfirm: !data.session };
}

export async function signOut(): Promise<void> {
  await (await adminClient()).auth.signOut();
}

export async function isAdmin(): Promise<boolean> {
  const sb = await adminClient();
  const { data, error } = await sb.rpc('is_admin');
  if (error) throw error;
  return data === true;
}

export type RightsStatus = 'unverified' | 'public_domain' | 'permission' | 'link_only';

export interface AdminSong extends SongRecord {
  status: 'published' | 'draft';
  rightsStatus: RightsStatus;
  rightsNote?: string;
  permissionFrom?: string;
  verifiedBy?: string;
  verifiedAt?: string;
}

export const slugify = (s: string): string =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

type Row = Parameters<typeof rowToSong>[0] & {
  status: 'published' | 'draft';
  rights_status: RightsStatus;
  rights_note: string | null;
  permission_from: string | null;
  verified_by: string | null;
  verified_at: string | null;
};

export async function listSongs(): Promise<AdminSong[]> {
  const sb = await adminClient();
  const { data, error } = await sb.from('songs').select('*, artists(name)').order('title');
  if (error) throw error;
  return (data as Row[]).map((r) => ({
    ...rowToSong(r),
    status: r.status,
    rightsStatus: r.rights_status,
    rightsNote: r.rights_note ?? undefined,
    permissionFrom: r.permission_from ?? undefined,
    verifiedBy: r.verified_by ?? undefined,
    verifiedAt: r.verified_at ?? undefined,
  }));
}

export async function saveSong(s: AdminSong, verifier: string): Promise<void> {
  const sb = await adminClient();
  const artistId = slugify(s.artist || 'unknown');
  const a = await sb.from('artists').upsert({ id: artistId, name: s.artist || 'Unknown' }, { onConflict: 'id' });
  if (a.error) throw a.error;
  const verifiedNow = s.rightsStatus !== 'unverified' && !s.verifiedAt;
  const row: Record<string, unknown> = {
    id: s.id,
    title: s.title,
    artist_id: artistId,
    type: s.type,
    key: s.key,
    tempo: s.tempo ?? null,
    time_sig: s.timeSig ?? null,
    capo_needed: !!s.capoNeeded,
    capo_fret: s.capoFret ?? null,
    instruments: s.instruments ?? [],
    themes: s.themes ?? [],
    scripture: s.scripture ?? [],
    aliases: s.aliases ?? [],
    ccli: s.ccli ?? null,
    copyright: s.copyright ?? null,
    year: s.year ?? null,
    arrangement: s.arrangement ?? null,
    strumming: s.strumming ?? null,
    body: s.body,
    youtube_url: s.youtubeUrl ?? null,
    audio_url: s.audioUrl ?? null,
    sync_points: s.syncPoints ?? [],
    variant_of: s.variantOf ?? null,
    variant_name: s.variantName ?? null,
    status: s.status,
    rights_status: s.rightsStatus,
    rights_note: s.rightsNote ?? null,
    permission_from: s.permissionFrom ?? null,
    verified_by: verifiedNow ? verifier : s.verifiedBy ?? null,
    verified_at: verifiedNow ? new Date().toISOString() : s.verifiedAt ?? null,
  };
  let { error } = await sb.from('songs').upsert(row);
  // Database not yet updated with migration 0004 (no audio_url column): save everything else.
  if (error?.code === '42703' || /audio_url/.test(error?.message ?? '')) {
    if (s.audioUrl) throw new Error('To save a Play-along recording, first run supabase/migrations/0004_audio.sql in the Supabase SQL Editor.');
    delete row.audio_url;
    ({ error } = await sb.from('songs').upsert(row));
  }
  if (error) throw error;
}

export async function deleteSong(id: string): Promise<void> {
  const { error } = await (await adminClient()).from('songs').delete().eq('id', id);
  if (error) throw error;
}

export interface SongRequest {
  id: string;
  title: string;
  artist: string | null;
  type: 'praise' | 'worship' | null;
  key: string | null;
  body: string | null;
  link: string | null;
  note: string | null;
  has_permission: boolean;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
}

export async function listRequests(): Promise<SongRequest[]> {
  const { data, error } = await (await adminClient()).from('song_requests').select('*').order('created_at', { ascending: false }).limit(200);
  if (error) throw error;
  return data as SongRequest[];
}

export async function setRequestStatus(id: string, status: SongRequest['status']): Promise<void> {
  const { error } = await (await adminClient()).from('song_requests').update({ status }).eq('id', id);
  if (error) throw error;
}

export interface Background {
  id: string;
  name: string;
  url: string;
  thumb_url: string | null;
}

export async function listBackgrounds(): Promise<Background[]> {
  const { data, error } = await (await adminClient()).from('backgrounds').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data as Background[];
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  return (await fetch(dataUrl)).blob();
}

/** Upload a compressed background (+ thumbnail) to the public `backgrounds` bucket. */
export async function uploadBackground(name: string, full: string, thumb: string): Promise<void> {
  const sb = await adminClient();
  const base = `${Date.now()}-${slugify(name) || 'bg'}`;
  const up = async (path: string, dataUrl: string) => {
    const { error } = await sb.storage.from('backgrounds').upload(path, await dataUrlToBlob(dataUrl), { contentType: 'image/jpeg', upsert: false });
    if (error) throw error;
    return sb.storage.from('backgrounds').getPublicUrl(path).data.publicUrl;
  };
  const url = await up(`${base}.jpg`, full);
  const thumbUrl = await up(`${base}-thumb.jpg`, thumb);
  const { error } = await sb.from('backgrounds').insert({ name, url, thumb_url: thumbUrl });
  if (error) throw error;
}

export async function deleteBackground(bg: Background): Promise<void> {
  const sb = await adminClient();
  const paths = [bg.url, bg.thumb_url].filter(Boolean).map((u) => u!.split('/backgrounds/').pop()!);
  await sb.storage.from('backgrounds').remove(paths);
  const { error } = await sb.from('backgrounds').delete().eq('id', bg.id);
  if (error) throw error;
}
