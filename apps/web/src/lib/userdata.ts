/** Favorites, history and play log: kept in IndexedDB, mirrored in memory for snappy UI. */
import { create } from 'zustand';
import { db } from './db';

interface UserDataState {
  favorites: Set<string>;
  history: { songId: string; openedAt: string }[];
  lastPlayed: Map<string, string>;
  load: () => Promise<void>;
  toggleFavorite: (songId: string) => Promise<void>;
  recordOpen: (songId: string) => Promise<void>;
  logPlayed: (songIds: string[], date?: string) => Promise<void>;
  clearHistory: () => Promise<void>;
}

export const useUserData = create<UserDataState>()((set, get) => ({
  favorites: new Set(),
  history: [],
  lastPlayed: new Map(),

  load: async () => {
    const [favs, hist, plays] = await Promise.all([
      db.favorites.toArray(),
      db.history.orderBy('openedAt').reverse().limit(100).toArray(),
      db.playLog.toArray(),
    ]);
    const lastPlayed = new Map<string, string>();
    for (const p of plays) if ((lastPlayed.get(p.songId) ?? '') < p.date) lastPlayed.set(p.songId, p.date);
    set({ favorites: new Set(favs.map((f) => f.songId)), history: hist, lastPlayed });
  },

  toggleFavorite: async (songId) => {
    const favorites = new Set(get().favorites);
    if (favorites.has(songId)) {
      favorites.delete(songId);
      await db.favorites.delete(songId);
    } else {
      favorites.add(songId);
      await db.favorites.put({ songId, addedAt: new Date().toISOString() });
    }
    set({ favorites });
  },

  recordOpen: async (songId) => {
    const entry = { songId, openedAt: new Date().toISOString() };
    await db.history.put(entry);
    set({ history: [entry, ...get().history.filter((h) => h.songId !== songId)].slice(0, 100) });
  },

  logPlayed: async (songIds, date = new Date().toISOString().slice(0, 10)) => {
    await db.playLog.bulkAdd(songIds.map((songId) => ({ songId, date })));
    const lastPlayed = new Map(get().lastPlayed);
    for (const id of songIds) if ((lastPlayed.get(id) ?? '') < date) lastPlayed.set(id, date);
    set({ lastPlayed });
  },

  clearHistory: async () => {
    await db.history.clear();
    set({ history: [] });
  },
}));

export function daysSince(date: string | undefined): number | undefined {
  if (!date) return undefined;
  return Math.floor((Date.now() - new Date(date).getTime()) / 86_400_000);
}
