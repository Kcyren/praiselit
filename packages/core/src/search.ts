/** Offline full-text search over title, artist, aliases, themes and lyric lines. */
import MiniSearch from 'minisearch';
import type { SongRecord } from './types';
import { parseChordPro } from './chordpro';

export interface SearchDoc {
  id: string;
  title: string;
  artist: string;
  aliases: string;
  themes: string;
  lyrics: string;
  type: string;
}

export function songToSearchDoc(song: SongRecord): SearchDoc {
  const parsed = parseChordPro(song.body);
  const lyrics = parsed.sections
    .flatMap((s) => s.lines)
    .map((l) => (l.kind === 'lyric' ? l.text : ''))
    .join('\n');
  return {
    id: song.id,
    title: song.title,
    artist: song.artist,
    aliases: (song.aliases ?? []).join(' | '),
    themes: (song.themes ?? []).join(' '),
    lyrics,
    type: song.type,
  };
}

/** Strip accents/punctuation so "Its" finds "It's" and "Senor" finds "Señor". */
export function normalize(term: string): string {
  return term
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’'`]/g, '')
    .toLowerCase();
}

export interface SongSearchHit {
  id: string;
  score: number;
  /** Which field matched best: shows "matched lyric" hints in the UI. */
  matchedIn: 'title' | 'artist' | 'aliases' | 'themes' | 'lyrics';
  /** The lyric line that matched, when the hit came from lyrics. */
  lyricLine?: string;
}

export class SongIndex {
  private ms: MiniSearch<SearchDoc>;
  private docs = new Map<string, SearchDoc>();

  constructor(songs: SongRecord[] = []) {
    this.ms = new MiniSearch<SearchDoc>({
      fields: ['title', 'artist', 'aliases', 'themes', 'lyrics'],
      storeFields: ['id'],
      processTerm: (t) => normalize(t) || null,
      searchOptions: {
        boost: { title: 4, aliases: 3, artist: 2, themes: 1.5, lyrics: 1 },
        prefix: true,
        fuzzy: (term) => (term.length > 4 ? 0.2 : false),
        combineWith: 'AND',
      },
    });
    this.addAll(songs);
  }

  addAll(songs: SongRecord[]): void {
    for (const s of songs) this.upsert(s);
  }

  upsert(song: SongRecord): void {
    const doc = songToSearchDoc(song);
    if (this.docs.has(doc.id)) this.ms.discard(doc.id);
    this.docs.set(doc.id, doc);
    this.ms.add(doc);
  }

  remove(id: string): void {
    if (this.docs.delete(id)) this.ms.discard(id);
  }

  search(query: string, limit = 50): SongSearchHit[] {
    const q = query.trim();
    if (!q) return [];
    return this.ms.search(q).slice(0, limit).map((r) => {
      const fields = Object.values(r.match).flat() as SongSearchHit['matchedIn'][];
      const order: SongSearchHit['matchedIn'][] = ['title', 'aliases', 'artist', 'themes', 'lyrics'];
      const matchedIn = order.find((f) => fields.includes(f)) ?? 'lyrics';
      const hit: SongSearchHit = { id: r.id as string, score: r.score, matchedIn };
      if (matchedIn === 'lyrics') {
        const terms = r.terms.map(normalize);
        const line = this.docs
          .get(r.id as string)
          ?.lyrics.split('\n')
          .find((l) => terms.every((t) => normalize(l).includes(t)));
        if (line) hit.lyricLine = line;
      }
      return hit;
    });
  }
}
