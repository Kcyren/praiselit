/** Note names, chord parsing, transposition, capo and Nashville helpers. */

const NOTE_INDEX: Record<string, number> = {
  C: 0, 'B#': 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, Fb: 4, 'E#': 5, F: 5,
  'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11, Cb: 11,
};

const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

/** Conventional spelling for each major key (index = semitone). */
const MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
/** Conventional spelling for each minor key (index = semitone). */
const MINOR_KEYS = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'] as const;

const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm', 'Abm']);

export const ALL_MAJOR_KEYS: readonly string[] = MAJOR_KEYS;
export const ALL_MINOR_KEYS: readonly string[] = MINOR_KEYS;

export function noteIndex(note: string): number | undefined {
  return NOTE_INDEX[note];
}

export function noteName(index: number, preferFlats = false): string {
  const i = ((index % 12) + 12) % 12;
  return (preferFlats ? FLATS : SHARPS)[i]!;
}

export interface ParsedChord {
  root: string;
  /** Everything between root and slash bass: "m7", "sus4", "maj7", "" … */
  quality: string;
  bass?: string;
}

const CHORD_RE = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/;

export function parseChord(chord: string): ParsedChord | null {
  const m = CHORD_RE.exec(chord.trim());
  if (!m) return null;
  const [, root, quality = '', bass] = m;
  if (noteIndex(root!) === undefined) return null;
  return bass ? { root: root!, quality, bass } : { root: root!, quality };
}

export function isMinorQuality(quality: string): boolean {
  return /^(m(?!aj)|min|-)/.test(quality);
}

/** Parse a key like "G", "F#", "Bbm", "C#m" into tonic index + mode. */
export function parseKey(key: string): { tonic: number; minor: boolean } | null {
  const c = parseChord(key);
  if (!c) return null;
  return { tonic: noteIndex(c.root)!, minor: isMinorQuality(c.quality) };
}

export function usesFlats(key: string | undefined): boolean {
  if (!key) return false;
  return FLAT_KEYS.has(key.trim());
}

export function transposeKey(key: string, semitones: number): string {
  const k = parseKey(key);
  if (!k) return key;
  const i = (((k.tonic + semitones) % 12) + 12) % 12;
  return k.minor ? MINOR_KEYS[i]! : MAJOR_KEYS[i]!;
}

/** Semitone distance (0..11) from key a up to key b. */
export function keyDistance(a: string, b: string): number {
  const ka = parseKey(a);
  const kb = parseKey(b);
  if (!ka || !kb) return 0;
  return (((kb.tonic - ka.tonic) % 12) + 12) % 12;
}

/**
 * Transpose one chord. Pass the *target* key to get correct sharp/flat spelling.
 * Unknown tokens (N.C., x2, |) are returned unchanged.
 */
export function transposeChord(chord: string, semitones: number, targetKey?: string): string {
  const c = parseChord(chord);
  if (!c) return chord;
  const flats = targetKey ? usesFlats(targetKey) : c.root.includes('b');
  const root = noteName(noteIndex(c.root)! + semitones, flats);
  const bass = c.bass ? '/' + noteName(noteIndex(c.bass)! + semitones, flats) : '';
  return root + c.quality + bass;
}

const NNS_DEGREES = ['1', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7'] as const;

/** Convert a chord to a Nashville number relative to `key` (C, G, Am, F in C → 1, 5, 6m, 4). */
export function chordToNashville(chord: string, key: string): string {
  const c = parseChord(chord);
  const k = parseKey(key);
  if (!c || !k) return chord;
  const deg = (i: number) => NNS_DEGREES[(((i - k.tonic) % 12) + 12) % 12]!;
  const quality = c.quality.replace(/^min/, 'm').replace(/^-/, 'm');
  const bass = c.bass ? '/' + deg(noteIndex(c.bass)!) : '';
  return deg(noteIndex(c.root)!) + quality + bass;
}

export interface CapoOption {
  capo: number;
  /** The open-chord key shape played with this capo. */
  shapeKey: string;
}

const MAJOR_SHAPES = ['C', 'G', 'D', 'A', 'E'];
const MINOR_SHAPES = ['Am', 'Em', 'Dm'];

/** Capo options so a guitarist can play `key` using friendly open shapes. */
export function capoOptions(key: string, maxFret = 7): CapoOption[] {
  const k = parseKey(key);
  if (!k) return [];
  const shapes = k.minor ? MINOR_SHAPES : MAJOR_SHAPES;
  return shapes
    .map((shapeKey) => ({ shapeKey, capo: keyDistance(shapeKey, key) }))
    .filter((o) => o.capo <= maxFret)
    .sort((a, b) => a.capo - b.capo);
}

/** Loose chord-token test used by the chords-over-lyrics importer. */
const CHORD_TOKEN_RE =
  /^\(?[A-G][#b]?(?:maj|min|m|M|dim|aug|sus|add|\+|°|ø|[0-9]|\(|\)|b|#)*(?:\/[A-G][#b]?)?\)?$/;

export function isChordToken(token: string): boolean {
  return CHORD_TOKEN_RE.test(token);
}
