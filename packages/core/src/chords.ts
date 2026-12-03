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

const D_SHAPES: Record<string, number[]> = {
  maj: [-1, -1, 0, 2, 3, 2], m: [-1, -1, 0, 2, 3, 1], '7': [-1, -1, 0, 2, 1, 2], m7: [-1, -1, 0, 2, 1, 1],
  maj7: [-1, -1, 0, 2, 2, 2], sus4: [-1, -1, 0, 2, 3, 3], sus2: [-1, -1, 0, 2, 3, 0],
};

export interface NamedVoicing extends GuitarVoicing {
  /** e.g. "Open", "Barre · E shape" */
  label: string;
  /** Fret where the hand sits (1 = first position). */
  position: number;
}

/**
 * Several ways to play one chord (e.g. G: open, barre at 3rd fret, barre at 10th fret…),
 * ordered from lowest position to highest.
 */
export function guitarVoicings(chord: string): NamedVoicing[] {
  const c = parseChord(chord);
  if (!c) return [];
  const out: NamedVoicing[] = [];
  const add = (v: GuitarVoicing, label: string) => {
    const key = v.frets.join(',');
    if (out.some((o) => o.frets.join(',') === key)) return;
    const fretted = v.frets.filter((f) => f > 0);
    out.push({ ...v, label, position: fretted.length ? Math.min(...fretted) : 0 });
  };
  const name = c.root + c.quality + (c.bass ? '/' + c.bass : '');
  const open = OPEN[name] ?? OPEN[(ENHARMONIC[c.root] ?? c.root) + c.quality + (c.bass ? '/' + c.bass : '')];
  if (open) {
    const isBarre = open.every((f) => f !== 0 && f !== -1);
    add({ frets: open, baseFret: 1, barre: isBarre ? Math.min(...open) : undefined }, isBarre ? `Barre · fret ${Math.min(...open)}` : 'Open');
  }
  if (c.bass && !open) {
    // Slash chord without a stored shape: offer the plain chord shapes.
    return guitarVoicings(c.root + c.quality).map((v) => ({ ...v, label: `${v.label} (bass ${c.bass} optional)` }));
  }
  if (!c.bass) {
    const root = noteIndex(c.root)!;
    const fam = shapeFamily(c.quality);
    const movable = (shapes: Record<string, number[]>, stringRoot: number, label: string) => {
      const shape = shapes[fam];
      if (!shape) return;
      let fret = (root - stringRoot + 12) % 12;
      if (fret === 0) fret = 12; // open version is covered by the open shapes
      const frets = shape.map((f) => (f < 0 ? -1 : f + fret));
      if (Math.max(...frets) > 17) return;
      add({ frets, barre: fret, baseFret: fret }, `${label} · fret ${fret}`);
    };
    movable(E_SHAPES, 4, 'Barre, E shape');
    movable(A_SHAPES, 9, 'Barre, A shape');
    movable(D_SHAPES, 2, 'D shape');
  }
  return out.sort((a, b) => a.position - b.position);
}

/** Standard tunings (low → high) as pitch classes, with friendly names. */
export const GUITAR_STRINGS = [
  { name: 'E', long: 'Low E (6th, thickest)' }, { name: 'A', long: 'A (5th)' }, { name: 'D', long: 'D (4th)' },
  { name: 'G', long: 'G (3rd)' }, { name: 'B', long: 'B (2nd)' }, { name: 'e', long: 'High e (1st, thinnest)' },
];
const BASS_OPEN = [4, 9, 2, 7]; // E A D G

export interface BassNote {
  string: number; // 0 = low E … 3 = G
  fret: number;
  role: 'R' | '5' | '8' | '3';
}

/** Bass: the chord's root (or slash bass) on every string, plus an easy root–5th–octave pattern. */
export function bassPositions(chord: string): { root: string; roots: BassNote[]; pattern: BassNote[] } | null {
  const c = parseChord(chord);
  if (!c) return null;
  const rootName = c.bass ?? c.root;
  const pc = noteIndex(rootName)!;
  const roots: BassNote[] = [];
  BASS_OPEN.forEach((open, s) => {
    for (let f = 0; f <= 12; f++) if ((open + f) % 12 === pc) roots.push({ string: s, fret: f, role: 'R' });
  });
  // Pattern: root on E string if within frets 0–7, else on A string.
  const eFret = (pc - 4 + 12) % 12;
  const aFret = (pc - 9 + 12) % 12;
  const [s, f] = eFret <= 7 ? [0, eFret] : [1, aFret];
  const pattern: BassNote[] = [
    { string: s, fret: f, role: 'R' },
    { string: s + 1, fret: f + 2, role: '5' },
    { string: s + 2, fret: f + 2, role: '8' },
  ];
  return { root: rootName, roots, pattern };
}
