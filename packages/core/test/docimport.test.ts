import { describe, expect, it } from 'vitest';
import {
  canonicalHeader, detectTitleLine, fingerprint, formatPastedSong, headerCompletions, isDoubleSpacedText,
  matchAgainstLibrary, parseChordPro, readChordLine, removeTitleLine, sheetToChordPro, splitSongSheet,
  type SongRecord,
} from '../src';

const GREAT_THINGS = `GREAT THINGS    Intro: F - (Gm) - Dm - ©
  F                                    Dm
Come let us worship our King come let us bow at His feet
    Bb          Bbsus/       F                     Dm7
He has done great things. See what our Savior has done. See how His love overcomes
    Bb                     Dm     C7
He has done great things. He has done great things
            F                         (C-Dm)
Chorus: Oh, Hero of Heaven You conquered the grave
              Dm
     You free every captive and break every chain
       A - Bb          Bbsus
      Oh God, You have done great things
        Bb         C           Dm        F/A
Bridge: Hallelujah God, Above it all   Hallelujah God, Unshakable
        Bb       C            Dm
     Hallelujah, You have done great things (2x) (Repeat Chorus)
Outro: F (Gm7) - Dm7(C7)`;

/** What a Google Docs copy looks like: an empty line after every line. */
const doubleSpaced = (s: string) => s.split('\n').join('\n\n');

describe('chord lines', () => {
  it('reads sheet-style chord lines', () => {
    expect(readChordLine('  F - (Gm) - Dm')?.chords.map((c) => c.chord)).toEqual(['F', 'Gm', 'Dm']);
    expect(readChordLine('(C-Dm)')?.chords.map((c) => c.chord)).toEqual(['C', 'Dm']);
    expect(readChordLine('Bb   Bbsus/   F')?.chords.map((c) => c.chord)).toEqual(['Bb', 'Bbsus', 'F']);
    expect(readChordLine('Gsus/Fmaj-C')?.chords.map((c) => c.chord)).toEqual(['Gsus', 'Fmaj', 'C']);
    expect(readChordLine('E/G# - F# - D#m - Bb/D')?.chords.map((c) => c.chord)).toEqual(['E/G#', 'F#', 'D#m', 'Bb/D']);
    expect(readChordLine('C/E Dm C Bb (Intro)')?.notes).toEqual(['Intro']);
    expect(readChordLine('Come let us worship')).toBeNull();
    expect(readChordLine('A mighty fortress')).toBeNull();
  });
});

describe('song sheets', () => {
  it('splits a sheet with a title, intro, inline labels and directions', () => {
    const [song] = splitSongSheet(GREAT_THINGS);
    expect(song!.title).toBe('Great Things');
    expect(song!.key).toBe('F');
    const p = parseChordPro(song!.body);
    expect(p.sections.map((s) => s.type)).toEqual(['intro', 'verse', 'chorus', 'bridge', 'outro']);
    const chorus = p.sections[2]!.lines[0]!;
    expect(chorus.kind === 'lyric' && chorus.text).toBe('Oh, Hero of Heaven You conquered the grave');
    expect(song!.body).toContain('{c: Repeat Chorus}');
  });

  it('handles double-spaced pastes the same way', () => {
    expect(isDoubleSpacedText(doubleSpaced(GREAT_THINGS))).toBe(true);
    expect(splitSongSheet(doubleSpaced(GREAT_THINGS))[0]!.body).toBe(splitSongSheet(GREAT_THINGS)[0]!.body);
  });

  it('skips day/date headings and finds every song', () => {
    const sheet = `MONDAY\nMay 4, 2026\n\nLORD, YOU ARE GOOD\nE       B\nLord, You are good\nAnd Your mercy endureth\n\nFOREVER\nA\nGive thanks to the Lord\nHis love endures forever`;
    expect(splitSongSheet(sheet).map((s) => s.title)).toEqual(['Lord, You Are Good', 'Forever']);
  });

  it('paste & auto-format pulls out the title and key', () => {
    const r = formatPastedSong(doubleSpaced(GREAT_THINGS));
    expect(r.title).toBe('Great Things');
    expect(r.key).toBe('F');
    expect(r.otherSongs).toBe(0);
  });
});

describe('editor helpers', () => {
  it('turns typed labels into section headers', () => {
    expect(canonicalHeader('verse 2')).toBe('[Verse 2]');
    expect(canonicalHeader('Chorus:')).toBe('[Chorus]');
    expect(canonicalHeader('pre chorus')).toBe('[Pre-Chorus]');
    expect(canonicalHeader('V3')).toBe('[Verse 3]');
    expect(canonicalHeader('Chorus: Oh Hero')).toBeNull();
    expect(canonicalHeader('Amazing grace')).toBeNull();
  });

  it('suggests section names while typing', () => {
    expect(headerCompletions('ch', '')).toEqual(['Chorus']);
    expect(headerCompletions('ver', '[Verse 1]\nla')).toEqual(['Verse 2']);
    expect(headerCompletions('pre', '')).toEqual(['Pre-Chorus']);
    expect(headerCompletions('Amazing grace', '')).toEqual([]);
  });

  it('keeps [Verse 1] labels in the chords-above box', () => {
    const p = parseChordPro(sheetToChordPro('[Verse 1]\nG        C\nAmazing grace\n\n[Chorus]\nD\nHow sweet'));
    expect(p.sections.map((s) => s.label)).toEqual(['Verse 1', 'Chorus']);
  });

  it('offers to move a title line out of the lyrics', () => {
    const found = detectTitleLine(GREAT_THINGS)!;
    expect(found.title).toBe('Great Things');
    expect(removeTitleLine(GREAT_THINGS, found).startsWith('[Intro]\nF Gm Dm\n')).toBe(true);
  });
});

describe('duplicates', () => {
  const rec = (id: string, body: string): SongRecord => ({ id, title: id, artist: '', type: 'praise', key: 'G', body, source: 'mine', updatedAt: '' });
  const base = '{verse 1}\n[G]Amazing grace how [C]sweet the sound that [G]saved a wretch like me\n[G]I once was lost but [D]now am found was blind but now I see';
  const lib = [{ song: rec('a', base), fp: fingerprint(base) }];

  it('same words and chords is a duplicate, even with an intro written out', () => {
    expect(matchAgainstLibrary(`{intro}\n[G] [C]\n\n${base}`, 'x', lib).status).toBe('duplicate');
  });
  it('same words in another key is a new chord version', () => {
    const inA = base.replace(/\[G\]/g, '[A]').replace(/\[C\]/g, '[D]').replace(/\[D\]now/, '[E]now');
    expect(matchAgainstLibrary(inA, 'x', lib)).toMatchObject({ status: 'variant', match: { id: 'a' } });
  });
  it('different words is new', () => {
    expect(matchAgainstLibrary('[G]Holy holy holy Lord God almighty early in the morning', 'x', lib).status).toBe('new');
  });
});
