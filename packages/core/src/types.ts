export type SongType = 'praise' | 'worship';

export type SectionType =
  | 'verse'
  | 'pre-chorus'
  | 'chorus'
  | 'bridge'
  | 'tag'
  | 'intro'
  | 'outro'
  | 'interlude'
  | 'instrumental'
  | 'ending'
  | 'other';

/** A chord anchored at a character position in the lyric text. */
export interface ChordAt {
  pos: number;
  chord: string;
}

export type Line =
  | { kind: 'lyric'; text: string; chords: ChordAt[] }
  | { kind: 'comment'; text: string }
  /** Mid-song modulation, e.g. `{key: A}` before the last chorus. */
  | { kind: 'key'; key: string };

export interface Section {
  type: SectionType;
  /** 1-based number for repeated section types (Verse 1, Verse 2). */
  number?: number;
  /** Human label, e.g. "Verse 1", "Chorus". */
  label: string;
  /** Short code for the quick-jump bar, e.g. "V1", "C", "B". */
  code: string;
  /** Lyrics with no label written above them ("Part" until the user names it). */
  unnamed?: boolean;
  lines: Line[];
}

export interface SongMeta {
  title?: string;
  artist?: string;
  key?: string;
  tempo?: number;
  time?: string;
  capo?: number;
  ccli?: string;
  copyright?: string;
  /** e.g. "Intro, V1, C, V2, C, B x2, C, Outro" */
  arrangement?: string;
  [extra: string]: string | number | undefined;
}

export interface ParsedSong {
  meta: SongMeta;
  sections: Section[];
}

export interface SyncPoint {
  step: number;
  /** Seconds into the video. */
  t: number;
}

/** A song record as stored in the library (official or user-made). */
export interface SongRecord {
  id: string;
  title: string;
  artist: string;
  type: SongType;
  /** "en", "tl" or another language code; missing = guessed from the words. */
  language?: string;
  key: string;
  tempo?: number;
  timeSig?: string;
  capoNeeded?: boolean;
  capoFret?: number;
  instruments?: string[];
  themes?: string[];
  scripture?: string[];
  aliases?: string[];
  ccli?: string;
  copyright?: string;
  year?: number;
  arrangement?: string;
  strumming?: string;
  /** Official YouTube upload (embedded with the visible YouTube player, never audio-only). */
  youtubeUrl?: string;
  /** Sing-along / reference recording (linked, e.g. a public-domain piano accompaniment). */
  audioUrl?: string;
  /** Section start times for play-along auto-scroll. `step` indexes the arrangement order. */
  syncPoints?: SyncPoint[];
  /** ChordPro body (sections + lines). */
  body: string;
  /** Set when this is a variant (same lyrics, different chords/arrangement). */
  variantOf?: string;
  variantName?: string;
  /** Full attribution (words, translator, music, source) shown under the song. */
  credits?: string;
  /** 'official' songs come from the admin library; 'mine' are local user songs. */
  source: 'official' | 'mine';
  /** For user forks: the official song id this was copied from. */
  forkedFrom?: string;
  updatedAt: string;
}
