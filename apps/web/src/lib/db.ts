/** Local offline database (IndexedDB). Nothing here ever leaves the device. */
import Dexie, { type Table } from 'dexie';
import type { SongRecord } from '@psalter/core';
import type { DeckSlide } from './sets';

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
  /** Part of the Message (the pastor's section), and what it is. */
  msg?: 'topic' | 'point' | 'verse' | 'text';
  /** Lines per slide for long lists. */
  perSlide?: number;
  /** Ready-made slides this item shows as they are (a copy of a Welcome loop slide, with its look). */
  slides?: DeckSlide[];
}

export interface Folder {
  id: string;
  /** Title or theme, e.g. "Great Is Thy Faithfulness" (the service name is separate). */
  name: string;
  /** Service, e.g. "Sunday Service", "Youth Night". */
  service?: string;
  /** Local date-time "YYYY-MM-DDTHH:mm" when the service starts. */
  scheduledAt?: string;
  /** At the start time, projector screens leave the welcome loop and show the first slide (default on). */
  autoStart?: boolean;
  items: FolderItem[];
  /** Hand-edited slides (overrides the automatic deck until reset). */
  deck?: import('./sets').DeckSlide[];
  /** Signature of the items when the deck was edited, to detect stale edits. */
  deckSig?: string;
  /** The items (uid) the edited slides cover. Songs added later get automatic slides. */
  deckItems?: string[];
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
  /** Downloaded Bible translations (see lib/bible.ts). */
  bibles!: Table<{ id: string; names: string[]; chapters: string[][][]; savedAt: string }, string>;
  /** Create: videos and designs (see lib/create). */
  projects!: Table<import('./create/model').Project, string>;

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
    this.version(2).stores({ bibles: 'id' });
    this.version(3).stores({ projects: 'id, updatedAt' });
  }
}

export const db = new PsalterDB();

export const uid = (): string =>
  (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36));
