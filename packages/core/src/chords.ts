/** Chord spelling (piano) and guitar voicings (open shapes + movable barre shapes). */
import { noteIndex, parseChord } from './music';

/** Intervals (semitones from root) for common qualities. */
const QUALITY_INTERVALS: [RegExp, number[]][] = [
  [/^(maj7|M7|Δ7?)$/, [0, 4, 7, 11]],
  [/^(maj9|M9)$/, [0, 4, 7, 11, 14]],
  [/^(m7b5|ø7?)$/, [0, 3, 6, 10]],
  [/^(m|min|-)7$/, [0, 3, 7, 10]],
  [/^(m|min|-)9$/, [0, 3, 7, 10, 14]],
  [/^(m|min|-)6$/, [0, 3, 7, 9]],
  [/^(m|min|-)(add9|2)$/, [0, 2, 3, 7]],
  [/^(m|min|-)$/, [0, 3, 7]],
  [/^(dim7|°7)$/, [0, 3, 6, 9]],
  [/^(dim|°)$/, [0, 3, 6]],
  [/^(aug|\+)$/, [0, 4, 8]],
  [/^7sus4?$/, [0, 5, 7, 10]],
  [/^sus4?$/, [0, 5, 7]],
  [/^sus2$/, [0, 2, 7]],
  [/^(add9|add2|2)$/, [0, 2, 4, 7]],
  [/^6$/, [0, 4, 7, 9]],
  [/^6\/?9$/, [0, 4, 7, 9, 14]],
  [/^7$/, [0, 4, 7, 10]],
  [/^9$/, [0, 4, 7, 10, 14]],
  [/^5$/, [0, 7]],
  [/^$/, [0, 4, 7]],
];

export interface ChordSpelling {
  root: number;
  bass?: number;
  intervals: number[];
  /** Pitch classes 0..11 (bass first when slash chord). */
  notes: number[];
  /** True when the quality wasn't recognized and we fell back to a triad. */
  simplified: boolean;
}

export function spellChord(chord: string): ChordSpelling | null {
  const c = parseChord(chord);
  if (!c) return null;
  const root = noteIndex(c.root)!;
  const q = c.quality.replace(/[()]/g, '');
  const hit = QUALITY_INTERVALS.find(([re]) => re.test(q));
  const intervals = hit ? hit[1] : /^(m|min|-)/.test(q) ? [0, 3, 7] : [0, 4, 7];
  const notes = intervals.map((i) => (root + i) % 12);
  const bass = c.bass ? noteIndex(c.bass)! : undefined;
  if (bass !== undefined && !notes.includes(bass)) notes.unshift(bass);
  else if (bass !== undefined) notes.splice(notes.indexOf(bass), 1), notes.unshift(bass);
  return { root, bass, intervals, notes, simplified: !hit };
}

/** Guitar voicing: fret per string low E → high e. -1 = muted, 0 = open. */
export interface GuitarVoicing {
  frets: number[];
  /** Barre fret, when the shape is played with a barre. */
  barre?: number;
  baseFret: number;
}

const OPEN: Record<string, number[]> = {
  C: [-1, 3, 2, 0, 1, 0], Cmaj7: [-1, 3, 2, 0, 0, 0], C7: [-1, 3, 2, 3, 1, 0], Cadd9: [-1, 3, 2, 0, 3, 0],
  'C/G': [3, 3, 2, 0, 1, 0], 'C/E': [0, 3, 2, 0, 1, 0], Csus2: [-1, 3, 0, 0, 1, 0], Csus4: [-1, 3, 3, 0, 1, 1],
  D: [-1, -1, 0, 2, 3, 2], Dm: [-1, -1, 0, 2, 3, 1], D7: [-1, -1, 0, 2, 1, 2], Dmaj7: [-1, -1, 0, 2, 2, 2],
  Dm7: [-1, -1, 0, 2, 1, 1], Dsus2: [-1, -1, 0, 2, 3, 0], Dsus4: [-1, -1, 0, 2, 3, 3], 'D/F#': [2, 0, 0, 2, 3, 2],
  E: [0, 2, 2, 1, 0, 0], Em: [0, 2, 2, 0, 0, 0], E7: [0, 2, 0, 1, 0, 0], Em7: [0, 2, 2, 0, 3, 0],
  Esus4: [0, 2, 2, 2, 0, 0], Emaj7: [0, 2, 1, 1, 0, 0],
  F: [1, 3, 3, 2, 1, 1], Fmaj7: [-1, -1, 3, 2, 1, 0],
  G: [3, 2, 0, 0, 3, 3], G7: [3, 2, 0, 0, 0, 1], 'G/B': [-1, 2, 0, 0, 3, 3], Gsus4: [3, 3, 0, 0, 1, 3],
  Gmaj7: [3, 2, 0, 0, 0, 2], Gadd9: [3, 0, 0, 2, 0, 3],
  A: [-1, 0, 2, 2, 2, 0], Am: [-1, 0, 2, 2, 1, 0], A7: [-1, 0, 2, 0, 2, 0], Am7: [-1, 0, 2, 0, 1, 0],
  Asus2: [-1, 0, 2, 2, 0, 0], Asus4: [-1, 0, 2, 2, 3, 0], Amaj7: [-1, 0, 2, 1, 2, 0],
  B7: [-1, 2, 1, 2, 0, 2],
};

/** Movable shapes relative to the barre fret. */
const E_SHAPES: Record<string, number[]> = {
  maj: [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], '7': [0, 2, 0, 1, 0, 0], m7: [0, 2, 0, 0, 0, 0],
  maj7: [0, -1, 1, 1, 0, -1], sus4: [0, 2, 2, 2, 0, 0], '5': [0, 2, 2, -1, -1, -1],
};
const A_SHAPES: Record<string, number[]> = {
  maj: [-1, 0, 2, 2, 2, 0], m: [-1, 0, 2, 2, 1, 0], '7': [-1, 0, 2, 0, 2, 0], m7: [-1, 0, 2, 0, 1, 0],
  maj7: [-1, 0, 2, 1, 2, 0], sus4: [-1, 0, 2, 2, 3, 0], sus2: [-1, 0, 2, 2, 0, 0], '5': [-1, 0, 2, 2, -1, -1],
};

function shapeFamily(quality: string): string {
  const q = quality.replace(/[()]/g, '');
  if (/^(maj7|M7)$/.test(q)) return 'maj7';
  if (/^(m|min|-)7/.test(q)) return 'm7';
  if (/^(m|min|-)/.test(q)) return 'm';
  if (/^7/.test(q) || /^9$/.test(q)) return '7';
  if (/^sus4?$/.test(q)) return 'sus4';
  if (/^sus2$/.test(q)) return 'sus2';
  if (q === '5') return '5';
  return 'maj';
}

const ENHARMONIC: Record<string, string> = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#' };

export function guitarVoicing(chord: string): GuitarVoicing | null {
  const c = parseChord(chord);
  if (!c) return null;
  const name = c.root + c.quality + (c.bass ? '/' + c.bass : '');
  const open = OPEN[name] ?? OPEN[(ENHARMONIC[c.root] ?? c.root) + c.quality + (c.bass ? '/' + c.bass : '')];
  if (open) return { frets: open, baseFret: 1, barre: open.every((f) => f !== 0 && f !== -1) ? Math.min(...open) : undefined };
  if (c.bass) return guitarVoicing(c.root + c.quality); // fall back to the chord without bass

  const root = noteIndex(c.root)!;
  const fam = shapeFamily(c.quality);
  const eFret = (root - 4 + 12) % 12 || 12; // root on low E string
  const aFret = (root - 9 + 12) % 12 || 12; // root on A string
  const candidates: GuitarVoicing[] = [];
  const mk = (shape: number[] | undefined, fret: number) =>
    shape && candidates.push({ frets: shape.map((f) => (f < 0 ? -1 : f + fret)), barre: fret, baseFret: fret });
  mk(E_SHAPES[fam], eFret);
  mk(A_SHAPES[fam], aFret);
  candidates.sort((a, b) => a.baseFret - b.baseFret);
  return candidates[0] ?? null;
}
