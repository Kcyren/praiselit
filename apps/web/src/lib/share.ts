import { webOrigin } from './platform';
/** Offline set sharing: the whole set (incl. personal songs) compressed into a link / QR / file. */
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import type { SongRecord } from '@psalter/core';
import type { Folder, FolderItem } from './db';
import { liveNote, type DeckSlide, type SlideStyle } from './sets';

export interface SharedSet {
  v: 1;
  name: string;
  service?: string;
  scheduledAt?: string;
  autoStart?: boolean;
  /** Welcome loop for projector screens before the service (announcements travel with the lineup). */
  loop?: {
    seconds: number;
    /** `deck` + `style`: a slide designed in the slide editor (older apps show its title only). */
    slides: { title: string; body: string; image?: string; layout: 'cover' | 'side'; deck?: import('./sets').DeckSlide; style?: import('./sets').SlideStyle }[];
    welcome?: string;
  };
  items: Omit<FolderItem, 'uid'>[];
  /** Personal songs embedded so teammates get them too. */
  songs: SongRecord[];
  /** A single shared song (not a set): import adds the song only. */
  single?: boolean;
  /** A whole personal song collection: import adds the songs only. */
  library?: boolean;
  /** Leader's church (Church profile): shown on the livestream overlay. */
  church?: { name: string; color: string; countdown?: boolean; serviceTime?: string; services?: import('./church').ServiceSlot[] };
  /** Live only: the leader's slide look and the exact slides. */
  style?: Partial<SlideStyle>;
  deck?: DeckSlide[];
  lineupId?: string;
  /** Background pictures were too big to send; screens on the leader's own device read them from the lineup. */
  trimmed?: boolean;
}

/** Share one song. Songs travel in full: the receiver may not have the optional hymn pack. */
export function packSong(song: SongRecord): SharedSet {
  return {
    v: 1,
    name: song.title,
    items: [{ kind: 'song', songId: song.id, transpose: 0, showChords: true }],
    songs: [song],
    single: true,
  };
}

export function packSet(folder: Folder, byId: Map<string, SongRecord>): SharedSet {
  const songs = folder.items
    .map((i) => (i.songId ? byId.get(i.songId) : undefined))
    .filter((s): s is SongRecord => !!s);
  const unique = [...new Map(songs.map((s) => [s.id, s])).values()];
  return {
    v: 1,
    name: folder.name,
    service: folder.service,
    scheduledAt: folder.scheduledAt,
    autoStart: folder.autoStart,
    // Linked slide pages travel with their current text (the receiver doesn't have the page).
    items: folder.items.map((i) => {
      const { uid: _uid, ...rest } = i.kind === 'note' ? liveNote(i) : i;
      return rest;
    }),
    songs: unique,
  };
}

export function encodeSet(set: SharedSet): string {
  return compressToEncodedURIComponent(JSON.stringify(set));
}

export function decodeSet(data: string): SharedSet | null {
  try {
    const json = decompressFromEncodedURIComponent(data);
    const parsed = json ? (JSON.parse(json) as SharedSet) : null;
    return parsed?.v === 1 && Array.isArray(parsed.items) ? parsed : null;
  } catch {
    return null;
  }
}

export function shareUrl(encoded: string): string {
  return `${webOrigin()}/import#${encoded}`;
}

/** QR codes reliably hold ~2,300 characters at medium error correction. */
export const QR_LIMIT = 2300;

/** Share every personal song at once ("My Songs"). */
export function packLibrary(songs: SongRecord[]): SharedSet {
  const mine = songs.filter((s) => s.source === 'mine');
  return { v: 1, name: `My Songs (${mine.length})`, items: [], songs: mine, library: true };
}
