/** Local offline database (IndexedDB). Nothing here ever leaves the device. */
import Dexie, { type Table } from 'dexie';
import type { SongRecord } from '@psalter/core';

export interface FolderItem {
  uid: string;
  kind: 'song' | 'note';
  songId?: string;
  /** Semitone offset applied for this set only. */
  transpose?: number;
  showChords?: boolean;
  singer?: string;
  /** Transition note shown between this item and the next. */
  transition?: string;
  /** For 'note' items (Welcome, Offering, Sermon…). */
  title?: string;
  text?: string;
  minutes?: number;
  /** Linked reusable slide page (My slide pages): its title/text are used live. title/text keep a copy. */
  pageId?: string;
  /** Lines per slide for long lists. */
  perSlide?: number;
}

export interface Folder {
  id: string;
  name: string;
  scheduledAt?: string;
  items: FolderItem[];
  /** Hand-edited slides (overrides the automatic deck until reset). */
  deck?: import('./sets').DeckSlide[];
  /** Signature of the items when the deck was edited, to detect stale edits. */
  deckSig?: string;
  createdAt: string;
  updatedAt: string;
}

export interface HistoryEntry {
  songId: string;
  openedAt: string;
}

export interface PlayLog {
  id?: number;
  songId: string;
  date: string;
}

class PsalterDB extends Dexie {
  songs!: Table<SongRecord, string>;
  favorites!: Table<{ songId: string; addedAt: string }, string>;
  history!: Table<HistoryEntry, string>;
  folders!: Table<Folder, string>;
  playLog!: Table<PlayLog, number>;
  meta!: Table<{ key: string; value: unknown }, string>;

  constructor() {
    super('psalter');
    this.version(1).stores({
      songs: 'id, title, artist, type, source, updatedAt',
      favorites: 'songId, addedAt',
      history: 'songId, openedAt',
      folders: 'id, name, scheduledAt, updatedAt',
      playLog: '++id, songId, date',
      meta: 'key',
    });
  }
}

export const db = new PsalterDB();

export const uid = (): string =>
  (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36));
