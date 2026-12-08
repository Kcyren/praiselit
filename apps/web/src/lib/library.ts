/**
 * The song library: the user's own songs + (only if they turn it on) the free public-domain
 * hymn pack (built-in starter hymns, then synced from Supabase). New installs start empty.
 */
import { create } from 'zustand';
import { SEED_SONGS, SongIndex, stripAbcFontCodes, type SongRecord } from '@psalter/core';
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
  /** The free public-domain hymn pack is on for this device. */
  hymns: boolean;
  load: () => Promise<void>;
  sync: () => Promise<void>;
  saveMine: (song: SongRecord) => Promise<void>;
  removeMine: (id: string) => Promise<void>;
  /** Download the free hymn pack (works offline with the built-in hymns, the rest arrive when online). */
  enableHymns: () => Promise<void>;
  /** Remove the hymn pack from this device (the user's own songs stay). */
  removeHymns: () => Promise<void>;
}

function build(songs: SongRecord[]) {
  // Hymns synced before the font-code fix still carry "$1D$2": clean them on the way in.
  const sorted = songs.map((s) => (s.source === 'official' && s.body.includes('$') ? { ...s, body: stripAbcFontCodes(s.body) } : s)).sort((a, b) => a.title.localeCompare(b.title));
  return { songs: sorted, byId: new Map(sorted.map((s) => [s.id, s])), index: new SongIndex(sorted) };
}

export const useLibrary = create<LibraryState>()((set, get) => ({
  ready: false,
  songs: [],
  byId: new Map(),
  index: new SongIndex(),
  syncing: false,
  hymns: false,

  load: async () => {
    try {
      let songs = await db.songs.toArray();
      const saved = (await db.meta.get('hymns'))?.value as 'on' | 'off' | undefined;
      const hasHymns = songs.some((s) => s.source === 'official');
      // Devices that already had the hymns (before the pack became optional) keep them.
      const hymns = saved ? saved === 'on' : hasHymns;
      // Remember the choice now, so a hymn received from a friend later doesn't switch the whole pack on.
      if (!saved) await db.meta.put({ key: 'hymns', value: hymns ? 'on' : 'off' });
      // Pack switched on (e.g. by restoring a backup) but no hymns here yet: start from the built-in ones.
      if (hymns && !hasHymns) {
        await db.songs.bulkPut(SEED_SONGS);
        await db.meta.delete('lastSync');
        songs = await db.songs.toArray();
      }
      const lastSync = (await db.meta.get('lastSync'))?.value as string | undefined;
      set({ ...build(songs), ready: true, lastSync, hymns });
      if (hymns) void get().sync();
    } catch (e) {
      // Private mode / storage blocked: the app still opens (songs can't be saved).
      console.error('Local database unavailable:', e);
      set({ ...build([]), ready: true, storageError: String(e) });
    }
  },

  enableHymns: async () => {
    await db.meta.put({ key: 'hymns', value: 'on' });
    await db.meta.delete('lastSync');
    await db.songs.bulkPut(SEED_SONGS);
    set({ ...build(await db.songs.toArray()), hymns: true, lastSync: undefined });
    await get().sync();
  },

  removeHymns: async () => {
    const ids = (await db.songs.toArray()).filter((s) => s.source === 'official').map((s) => s.id);
    await db.songs.bulkDelete(ids);
    await db.meta.put({ key: 'hymns', value: 'off' });
    await db.meta.delete('lastSync');
    set({ ...build(await db.songs.toArray()), hymns: false, lastSync: undefined });
  },

  sync: async () => {
    if (get().syncing || !navigator.onLine || !get().hymns) return;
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
