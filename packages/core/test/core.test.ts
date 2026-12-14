import { describe, expect, it } from 'vitest';
import {
  SEED_SONGS,
  SongIndex,
  balancedChunks,
  breakLongLine,
  buildSlides,
  capoOptions,
  chordToNashville,
  importChordsOverLyrics,
  isChordLine,
  parseChordPro,
  resolveArrangement,
  serializeChordPro,
  songToPlainText,
  toNashville,
  toSegments,
  transposeChord,
  transposeKey,
  transposeSong,
  typedHeader,
} from '../src';

describe('transpose', () => {
  it('transposes simple and complex chords', () => {
    expect(transposeChord('G', 2)).toBe('A');
    expect(transposeChord('Am7', 3)).toBe('Cm7');
    expect(transposeChord('G/B', 2)).toBe('A/C#');
    expect(transposeChord('Cmaj7', 1, 'Db')).toBe('Dbmaj7');
    expect(transposeChord('Dsus4', -2, 'C')).toBe('Csus4');
    expect(transposeChord('N.C.', 3)).toBe('N.C.');
  });
  it('spells with flats in flat keys', () => {
    expect(transposeChord('D', 1, 'Eb')).toBe('Eb');
    expect(transposeChord('A#', 0, 'F')).toBe('Bb');
  });
  it('transposes keys with conventional names', () => {
    expect(transposeKey('G', 1)).toBe('Ab');
    expect(transposeKey('E', 2)).toBe('F#');
    expect(transposeKey('Am', 3)).toBe('Cm');
    expect(transposeKey('C', -1)).toBe('B');
  });
  it('transposes a song and its modulations', () => {
    const song = parseChordPro('{key: G}\n{verse 1}\n[G]Hello [D/F#]world\n{key: A}\n[A]Up a step');
    const t = transposeSong(song, 2);
    expect(t.meta.key).toBe('A');
    const lines = t.sections[0]!.lines;
    expect(lines[0]).toMatchObject({ kind: 'lyric', chords: [{ chord: 'A' }, { chord: 'E/G#' }] });
    expect(lines[1]).toEqual({ kind: 'key', key: 'B' });
    expect(lines[2]).toMatchObject({ chords: [{ chord: 'B' }] });
  });
});

describe('nashville', () => {
  it('converts chords relative to key', () => {
    expect(['C', 'G', 'Am', 'F'].map((c) => chordToNashville(c, 'C'))).toEqual(['1', '5', '6m', '4']);
    expect(chordToNashville('D/F#', 'G')).toBe('5/7');
    expect(chordToNashville('Bb', 'C')).toBe('b7');
  });
  it('converts a song', () => {
    const s = toNashville(parseChordPro('{key: D}\n[D]A [Bm]b [G]c [A]d'));
    const l = s.sections[0]!.lines[0]!;
    expect(l.kind === 'lyric' && l.chords.map((c) => c.chord)).toEqual(['1', '6m', '4', '5']);
  });
});

describe('capo', () => {
  it('suggests open shapes', () => {
    expect(capoOptions('A')).toContainEqual({ shapeKey: 'G', capo: 2 });
    expect(capoOptions('Bb')[0]).toEqual({ shapeKey: 'A', capo: 1 });
  });
});

describe('chordpro parser', () => {
  it('reads part names typed as plain text', () => {
    const s = parseChordPro('I Stanza:\nline one\n\nChorus 2x\nsing\n\nII Stanza:\nline two\n\n**BRIDGE**\nlast');
    expect(s.sections.map((x) => x.code)).toEqual(['V1', 'C', 'V2', 'B']);
    expect(s.sections.map((x) => x.lines.filter((l) => l.kind === 'lyric' && l.text).length)).toEqual([1, 1, 1, 1]);
  });
  it('does not take lyrics for part names', () => {
    for (const l of ['I', 'Verse by verse', 'First', 'In the bridge', 'Sing the chorus again']) expect(typedHeader(l)).toBeNull();
    expect(typedHeader('2nd Chorus:')).toEqual({ type: 'chorus', number: 2 });
  });
  const src = `{title: Test}
{key: G}
{arrangement: V1, C, V2, C x2}

{verse 1}
A[G]mazing [C]grace
how sweet

{chorus}
[D]Sing it

{verse}
Second verse
`;
  it('parses meta, sections, codes', () => {
    const s = parseChordPro(src);
    expect(s.meta).toMatchObject({ title: 'Test', key: 'G' });
    expect(s.sections.map((x) => x.code)).toEqual(['V1', 'C', 'V2']);
    expect(s.sections[0]!.lines[0]).toEqual({
      kind: 'lyric',
      text: 'Amazing grace',
      chords: [
        { pos: 1, chord: 'G' },
        { pos: 8, chord: 'C' },
      ],
    });
  });
  it('round-trips', () => {
    const s = parseChordPro(src);
    expect(parseChordPro(serializeChordPro(s))).toEqual(s);
  });
  it('supports start_of / end_of environments with blank lines', () => {
    const s = parseChordPro('{start_of_chorus}\nLine one\n\nLine two\n{end_of_chorus}');
    expect(s.sections).toHaveLength(1);
    expect(s.sections[0]!.lines).toHaveLength(2);
  });
  it('keeps plain lyrics split by blank lines as unnamed parts (no invented Verse numbers)', () => {
    const s = parseChordPro('one\ntwo\n\nthree');
    expect(s.sections.map((x) => x.label)).toEqual(['Part', 'Part']);
  });
  it('resolves arrangement with repeats', () => {
    const steps = resolveArrangement(parseChordPro(src));
    expect(steps.map((s) => `${s.code}x${s.repeat}`)).toEqual(['V1x1', 'Cx1', 'V2x1', 'Cx2']);
  });
  it('builds render segments', () => {
    const l = parseChordPro('Oh [G]happy [C]day').sections[0]!.lines[0] as never;
    expect(toSegments(l)).toEqual([
      { chord: null, text: 'Oh ' },
      { chord: 'G', text: 'happy ' },
      { chord: 'C', text: 'day' },
    ]);
  });
  it('renders chords over lyrics as plain text', () => {
    expect(songToPlainText(parseChordPro('{verse 1}\nOh [G]happy [C]day'), true)).toBe(
      '[Verse 1]\n   G     C\nOh happy day\n',
    );
  });
});

describe('importer', () => {
  it('detects chord lines', () => {
    expect(isChordLine('G    D/F#   Em  C')).toBe(true);
    expect(isChordLine('A mighty fortress')).toBe(false);
    expect(isChordLine('| G | C | x2')).toBe(true);
  });
  it('merges chords above lyrics and converts headers', () => {
    const pasted = `Verse 1:
G          C        G
Amazing grace how sweet the sound

Chorus (x2)
D       G
Sing it out loud
Intro
G  C  D`;
    const { chordpro, sections } = importChordsOverLyrics(pasted);
    expect(chordpro).toBe(
      '{verse 1}\n[G]Amazing gra[C]ce how sw[G]eet the sound\n\n{chorus}\n{c: x2}\n[D]Sing it [G]out loud\n\n{intro}\n[G] [C] [D]\n',
    );
    expect(sections).toEqual(['verse 1', 'chorus', 'intro']);
  });
});

describe('slides', () => {
  it('balances chunks', () => {
    expect(balancedChunks([1, 2, 3, 4, 5, 6], 4).map((c) => c.length)).toEqual([3, 3]);
    expect(balancedChunks([1, 2, 3, 4, 5], 4).map((c) => c.length)).toEqual([3, 2]);
  });
  it('breaks long lines near the middle, preferring commas', () => {
    expect(breakLongLine('Short line', 42)).toEqual(['Short line']);
    expect(breakLongLine('Holy, holy, holy, merciful and mighty, God in three persons', 42)).toEqual([
      'Holy, holy, holy, merciful and mighty,',
      'God in three persons',
    ]);
    const parts = breakLongLine('Holy holy holy merciful and mighty, God in three persons blessed', 42);
    expect(parts.every((p) => p.length <= 42)).toBe(true);
  });
  it('builds slides following arrangement', () => {
    const song = parseChordPro('{arrangement: V1, C, C}\n{verse 1}\na\nb\nc\nd\ne\nf\n{chorus}\nx\ny');
    const slides = buildSlides(song, { followArrangement: true });
    expect(slides.map((s) => `${s.sectionCode}:${s.lines.length}`)).toEqual(['V1:3', 'V1:3', 'C:2', 'C:2']);
  });
});

describe('seed + search', () => {
  it('seeds hymns with chords copied into later verses', () => {
    expect(SEED_SONGS.length).toBeGreaterThanOrEqual(12);
    const grace = parseChordPro(SEED_SONGS.find((s) => s.id === 'amazing-grace')!.body);
    const v2 = grace.sections[1]!.lines[0]!;
    expect(v2.kind === 'lyric' && v2.chords.length).toBe(3);
  });
  const index = new SongIndex(SEED_SONGS);
  it('finds by title prefix', () => {
    expect(index.search('amaz')[0]?.id).toBe('amazing-grace');
  });
  it('finds by alias', () => {
    expect(index.search('peace like a river')[0]?.id).toBe('it-is-well');
  });
  it('finds by lyric line and reports it', () => {
    const hit = index.search('wretch like me')[0];
    expect(hit?.id).toBe('amazing-grace');
    expect(hit?.matchedIn).toBe('lyrics');
    expect(hit?.lyricLine).toContain('wretch');
  });
  it('ignores apostrophes', () => {
    expect(index.search('twas grace').map((h) => h.id)).toContain('amazing-grace');
  });
});

import { progressInStep, setSyncPoint, stepAtTime, youtubeId } from '../src';
describe('media', () => {
  it('parses youtube ids', () => {
    expect(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://example.com')).toBeNull();
  });
  it('follows the video with sync points', () => {
    let pts = setSyncPoint([], 0, 10);
    pts = setSyncPoint(pts, 1, 40);
    expect(stepAtTime(pts, 5)).toBe(-1);
    expect(stepAtTime(pts, 25)).toBe(0);
    expect(stepAtTime(pts, 41)).toBe(1);
    expect(progressInStep(pts, 25)).toBe(0.5);
  });
});

import { guitarVoicing, spellChord } from '../src';
describe('chord diagrams', () => {
  it('spells chords for piano', () => {
    expect(spellChord('C')!.notes).toEqual([0, 4, 7]);
    expect(spellChord('Am7')!.notes).toEqual([9, 0, 4, 7]);
    expect(spellChord('D/F#')!.notes[0]).toBe(6);
    expect(spellChord('G/B')!.notes).toEqual([11, 7, 2]);
  });
  it('finds open and barre voicings', () => {
    expect(guitarVoicing('G')!.frets).toEqual([3, 2, 0, 0, 3, 3]);
    expect(guitarVoicing('F#m')).toMatchObject({ baseFret: 2, barre: 2, frets: [2, 4, 4, 2, 2, 2] });
    expect(guitarVoicing('Bb')).toMatchObject({ baseFret: 1, frets: [-1, 1, 3, 3, 3, 1] });
    expect(guitarVoicing('C#m7')!.baseFret).toBe(4);
  });
});

import { checkFlow } from '../src';
describe('flow checker', () => {
  it('marks related keys smooth', () => {
    expect(checkFlow({ key: 'G' }, { key: 'D' }).level).toBe('smooth');
    expect(checkFlow({ key: 'C' }, { key: 'Am' }).level).toBe('smooth');
  });
  it('flags jarring jumps and suggests a key + pivot', () => {
    const a = checkFlow({ key: 'G' }, { key: 'F#' });
    expect(a.level).toBe('rough');
    expect(a.pivot?.[0]).toBe('C#');
    expect(a.suggestKey).toBeDefined();
  });
  it('treats a step-up lift as ok, and notes tempo jumps', () => {
    expect(checkFlow({ key: 'G' }, { key: 'A' }).message).toContain('whole step');
    expect(checkFlow({ key: 'G', tempo: 70 }, { key: 'G', tempo: 130 }).level).toBe('ok');
  });
});

import { TUNINGS, detectPitch, frequencyToNote, nearestString } from '../src';
describe('tuner', () => {
  const tone = (f: number, sr = 44100, n = 4096) => {
    const b = new Float32Array(n);
    // guitar-ish: fundamental + harmonics
    for (let i = 0; i < n; i++) b[i] = 0.5 * Math.sin((2 * Math.PI * f * i) / sr) + 0.3 * Math.sin((4 * Math.PI * f * i) / sr) + 0.15 * Math.sin((6 * Math.PI * f * i) / sr);
    return b;
  };
  it.each([82.41, 110, 146.83, 196, 246.94, 329.63, 440, 41.2])('detects %f Hz within 1%%', (f) => {
    const got = detectPitch(tone(f, 44100, f < 60 ? 8192 : 4096), 44100)!;
    expect(Math.abs(got - f) / f).toBeLessThan(0.01);
  });
  it('returns null for silence', () => {
    expect(detectPitch(new Float32Array(4096), 44100)).toBeNull();
  });
  it('names notes and cents', () => {
    expect(frequencyToNote(440)).toMatchObject({ name: 'A', octave: 4, cents: 0 });
    expect(frequencyToNote(445).cents).toBe(20);
    expect(frequencyToNote(82.41)).toMatchObject({ name: 'E', octave: 2 });
  });
  it('finds the nearest guitar string', () => {
    const g = TUNINGS.find((t) => t.id === 'guitar-standard')!;
    expect(nearestString(g, 196)).toEqual({ index: 3, cents: 0 });
    expect(nearestString(g, 112)!.index).toBe(1);
  });
});

import { setChordAt, sheetToChordPro, toChordsAboveText } from '../src';
describe('chords-above editing', () => {
  it('round-trips chords-above text back into the same song', () => {
    for (const s of SEED_SONGS) {
      const parsed = parseChordPro(s.body);
      const back = parseChordPro(importChordsOverLyrics(toChordsAboveText(parsed)).chordpro);
      const flat = (p: typeof parsed) => p.sections.flatMap((x) => x.lines).filter((l) => l.kind === 'lyric') as { text: string; chords: { pos: number; chord: string }[] }[];
      const a = flat(parsed), b = flat(back);
      expect(b.map((l) => l.text)).toEqual(a.map((l) => l.text));
      expect(b.map((l) => l.chords.map((c) => c.chord))).toEqual(a.map((l) => l.chords.map((c) => c.chord)));
      // Chords closer together than their own width shift right by a few characters in chord-sheet form.
      a.forEach((l, i) => l.chords.forEach((c, k) => expect(Math.abs(b[i]!.chords[k]!.pos - c.pos)).toBeLessThanOrEqual(4)));
      expect(back.sections.map((x) => x.code)).toEqual(parsed.sections.map((x) => x.code));
    }
  });
  it('round-trips through the editor converter (sheetToChordPro) too', () => {
    for (const s of SEED_SONGS) {
      const parsed = parseChordPro(s.body);
      const back = parseChordPro(sheetToChordPro(toChordsAboveText(parsed)));
      const flat = (p: typeof parsed) => p.sections.flatMap((x) => x.lines).filter((l) => l.kind === 'lyric') as { text: string; chords: { pos: number; chord: string }[] }[];
      const a = flat(parsed), b = flat(back);
      expect(b.map((l) => l.text.trim()), s.title).toEqual(a.map((l) => l.text.trim()));
      expect(b.map((l) => l.chords.map((c) => c.chord)), s.title).toEqual(a.map((l) => l.chords.map((c) => c.chord)));
      expect(back.sections.map((x) => x.code), s.title).toEqual(parsed.sections.map((x) => x.code));
    }
  });
  it('sets, replaces and removes a chord at a position', () => {
    let s = parseChordPro('{verse 1}\nAmazing grace');
    s = setChordAt(s, 0, 0, 8, 'C');
    s = setChordAt(s, 0, 0, 0, 'G');
    s = setChordAt(s, 0, 0, 8, 'Cmaj7');
    expect(serializeChordPro(s, { includeMeta: false })).toContain('[G]Amazing [Cmaj7]grace');
    s = setChordAt(s, 0, 0, 0, null);
    expect(serializeChordPro(s, { includeMeta: false })).toContain('Amazing [Cmaj7]grace');
  });
});

describe('importer headers', () => {
  it('treats [Chorus] and [Bridge] as headers, not chords', () => {
    const { chordpro } = importChordsOverLyrics('[Chorus]\nG     C\nSing it\n[Bridge]\nD\nHigher');
    expect(chordpro).toBe('{chorus}\n[G]Sing i[C]t\n\n{bridge}\n[D]Higher\n');
  });
});

import { bassPositions, guitarVoicings } from '../src';
describe('chord voicings & bass', () => {
  it('gives several ways to play G, lowest first', () => {
    const v = guitarVoicings('G');
    expect(v[0]).toMatchObject({ label: 'Open', frets: [3, 2, 0, 0, 3, 3] });
    expect(v.map((x) => x.label)).toEqual(expect.arrayContaining(['Barre, E shape · fret 3', 'Barre, A shape · fret 10']));
    expect(v.find((x) => x.label.startsWith('Barre, E'))!.frets).toEqual([3, 5, 5, 4, 3, 3]);
  });
  it('gives barre options for chords with no open shape', () => {
    const v = guitarVoicings('F#m');
    expect(v.length).toBeGreaterThanOrEqual(2);
    expect(v[0]!.frets).toEqual([2, 4, 4, 2, 2, 2]);
  });
  it('finds bass roots and a root-5-octave pattern', () => {
    const b = bassPositions('G')!;
    expect(b.pattern).toEqual([{ string: 0, fret: 3, role: 'R' }, { string: 1, fret: 5, role: '5' }, { string: 2, fret: 5, role: '8' }]);
    expect(b.roots).toContainEqual({ string: 2, fret: 5, role: 'R' });
    expect(bassPositions('D/F#')!.root).toBe('F#');
  });
});
