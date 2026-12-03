/**
 * The song library: official songs (seeded offline, then synced from Supabase when
 * configured) + the user's own songs. Exposes a search index and live hooks.
 */
import { create } from 'zustand';
import { SEED_SONGS, SongIndex, type SongRecord } from '@psalter/core';
import { db } from './db';
import { syncOfficialSongs } from './supabase';

interface LibraryState {
  ready: boolean;
  songs: SongRecord[];
  byId: Map<string, SongRecord>;
  index: SongIndex;
  syncing: boolean;
  lastSync?: string;
  storageError?: string;
  load: () => Promise<void>;
  sync: () => Promise<void>;
  saveMine: (song: SongRecord) => Promise<void>;
  removeMine: (id: string) => Promise<void>;
}

function build(songs: SongRecord[]) {
  const sorted = [...songs].sort((a, b) => a.title.localeCompare(b.title));
  return { songs: sorted, byId: new Map(sorted.map((s) => [s.id, s])), index: new SongIndex(sorted) };
}

export const useLibrary = create<LibraryState>()((set, get) => ({
  ready: false,
  songs: [],
  byId: new Map(),
  index: new SongIndex(),
  syncing: false,

  load: async () => {
    try {
      let songs = await db.songs.toArray();
      if (!songs.some((s) => s.source === 'official')) {
        await db.songs.bulkPut(SEED_SONGS);
        songs = await db.songs.toArray();
      }
      const lastSync = (await db.meta.get('lastSync'))?.value as string | undefined;
      set({ ...build(songs), ready: true, lastSync });
      void get().sync();
    } catch (e) {
      // Private mode / storage blocked: still usable with the built-in hymns.
      console.error('Local database unavailable, using built-in songs:', e);
      set({ ...build(SEED_SONGS), ready: true, storageError: String(e) });
    }
  },

  sync: async () => {
    if (get().syncing || !navigator.onLine) return;
    set({ syncing: true });
    try {
      const since = get().lastSync;
      const result = await syncOfficialSongs(since);
      if (result) {
        if (result.upserts.length) await db.songs.bulkPut(result.upserts);
        if (result.deletes.length) await db.songs.bulkDelete(result.deletes);
        await db.meta.put({ key: 'lastSync', value: result.syncedAt });
        set({ ...build(await db.songs.toArray()), lastSync: result.syncedAt });
      }
    } catch (e) {
      console.warn('Library sync failed (offline is fine):', e);
    } finally {
      set({ syncing: false });
    }
  },

  saveMine: async (song) => {
    await db.songs.put({ ...song, source: 'mine', updatedAt: new Date().toISOString() });
    set(build(await db.songs.toArray()));
  },

  removeMine: async (id) => {
    const s = get().byId.get(id);
    if (!s || s.source !== 'mine') return;
    await db.songs.delete(id);
    set(build(await db.songs.toArray()));
  },
}));

/** Deterministic "Song of the Day". */
export function songOfTheDay(songs: SongRecord[], date = new Date()): SongRecord | undefined {
  if (!songs.length) return undefined;
  const d = Math.floor(date.getTime() / 86_400_000);
  return songs[(d * 2654435761) % songs.length];
}
