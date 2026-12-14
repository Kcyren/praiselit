import { describe, expect, it } from 'vitest';
import {
  canonicalHeader, normalizeNewlines, renumberSections, detectTitleLine, findRepeatedPart, fingerprint, formatPastedSong, guessSongType, trainTypeModel, typeFromPath, headerCompletions, isDoubleSpacedText,
  matchAgainstLibrary, parseChordPro, readChordLine, removeTitleLine, sheetToChordPro, splitSongSheet, toChordsAboveText,
  layoutLines, stripAbcFontCodes, type PosLine, type SongRecord,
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
    expect(p.sections.map((s) => s.type)).toEqual(['intro', 'other', 'chorus', 'bridge', 'outro']);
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

  it('finds every song in a song book with ordinary (not CAPS) titles', () => {
    const book = [
      'River of Mercy', '', 'Key: G', '', 'Verse 1', 'G          C        D', 'River of mercy flowing down', 'G          Em       D', 'Washing my heart in grace profound', '',
      'Chorus', 'C        G', 'Flow, flow, river of life', 'C        D        G', 'Carry me home tonight', '',
      'Lamp Unto My Path', '', 'Key: D', '', 'Verse 1', 'D          G', 'Your word is a lamp unto my path', 'Bm         A', 'A light that will forever last', '',
      'Morning Song', 'Verse 1', 'C          F', 'Every morning new mercies rise', 'Am         G', 'Painting glory across the skies', '',
      'Chorus', 'F      C', 'Hallelujah, sing it again', 'F      G', 'Morning has come',
    ].join('\n');
    const songs = splitSongSheet(book);
    expect(songs.map((s) => s.title)).toEqual(['River of Mercy', 'Lamp Unto My Path', 'Morning Song']);
    expect(songs[0]!.body).not.toMatch(/Key: G/);
    expect(formatPastedSong(book).otherSongs).toBe(2);
  });
  it('drops ABC font codes from imported hymns', () => {
    expect(stripAbcFontCodes('{verse 6}\n[Gm][Cm]$1D$2 To [Ab]God the Father')).toBe('{verse 6}\n[Gm][Cm]To [Ab]God the Father');
    expect(stripAbcFontCodes('Costs $5 a copy')).toBe('Costs $5 a copy');
  });
  it('does not split a song at a lone line before Verse 2 or Chorus', () => {
    const song = ['Verse 1', 'G      C', 'Holy holy holy', 'G      D', 'Lord God Almighty', '', 'Jesus Jesus', '', 'Chorus', 'C      G', 'Worthy is the Lamb', '', 'Verse 2', 'G      C', 'Early in the morning'].join('\n');
    expect(splitSongSheet(song)).toHaveLength(1);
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

  it('keeps a chord-only line apart from the plain lyric under it', () => {
    const body = '{verse 1}\n[F] [C]\nAmazing grace how sweet\n[G]That saved a wretch';
    const back = parseChordPro(sheetToChordPro(toChordsAboveText(parseChordPro(body))));
    const lines = back.sections[0]!.lines as { text: string; chords: { chord: string }[] }[];
    expect(lines.map((l) => [l.text.trim(), l.chords.map((c) => c.chord).join(' ')])).toEqual([
      ['', 'F C'],
      ['Amazing grace how sweet', ''],
      ['That saved a wretch', 'G'],
    ]);
  });

  it('offers to move a title line out of the lyrics', () => {
    const found = detectTitleLine(GREAT_THINGS)!;
    expect(found.title).toBe('Great Things');
    expect(removeTitleLine(GREAT_THINGS, found).startsWith('[Intro]\nF Gm Dm\n')).toBe(true);
  });
});

describe('page layout', () => {
  /** A line of text at a position, 6 units per character. */
  const at = (top: number, ...parts: [number, string][]): PosLine => ({
    top, h: 10, page: 1,
    // Like the real readers: separate text runs on one line get a space between them.
    chars: parts.flatMap(([x, s], i) => [...(i ? [{ ch: ' ', x: x - 6 }] : []), ...[...s].map((ch, k) => ({ ch, x: x + k * 6 }))]),
  });

  it('reads side-by-side columns one after the other', () => {
    const text = layoutLines([
      at(0, [0, 'Verse II:'], [300, 'Verse III:']),
      at(12, [0, 'With a mighty hand'], [300, 'From the rising sun']),
      at(24, [0, 'His love endures'], [300, 'His love endures too']),
      at(36, [0, 'For the life reborn'], [300, 'By the grace of God']),
    ]);
    expect(text.split('\n')).toEqual([
      'Verse II:', 'With a mighty hand', 'His love endures', 'For the life reborn', '',
      'Verse III:', 'From the rising sun', 'His love endures too', 'By the grace of God',
    ]);
  });

  it('keeps one column with a wide gap on a single line together', () => {
    const text = layoutLines([
      at(0, [0, 'We worship You'], [200, 'Hallelujah']),
      at(12, [0, 'You are good, You are good all the time']),
    ]);
    expect(text.split('\n')[0]).toBe('We worship You Hallelujah');
  });

  it('puts chords at the start of the word they were printed over', () => {
    // F lands on the "o" of Come, Bb on the "a" of has: both move to the start of the word.
    const body = splitSongSheet('GREAT THINGS\n F\nCome let us worship\n    Bb\nHe has done great things')[0]!.body;
    expect(body).toContain('[F]Come');
    expect(body).toContain('He [Bb]has');
  });

  it('leaves chords exactly where they are typed in the editor', () => {
    expect(sheetToChordPro(' G\nAmazing grace')).toContain('A[G]mazing');
  });
});

describe('spotting the chorus', () => {
  const song = [
    '[Verse 1]', 'G', 'You moved the mountains told the wind', 'C', 'You cast out demons bid the soul be filled',
    '', 'Now we proclaim in Jesus name', 'Walls fall down in Jesus name',
    '', '[Verse 2]', 'You crushed the darkness made a fool of death', 'Oh King Jesus you make royals of slaves',
    '', 'Now we proclaim in Jesus name', 'Walls fall down in Jesus name',
  ].join('\n');

  it('finds lines that come back later', () => {
    const r = findRepeatedPart(song)!;
    expect(r.lineCount).toBe(2);
    expect(r.firstLine).toBe('Now we proclaim in Jesus name');
    expect(r.occurrences.map((o) => o.start)).toEqual([6, 13]);
  });
  it('stays quiet once it is labelled, and ignores back-to-back repeats', () => {
    expect(findRepeatedPart(song.replace('\nNow we proclaim', '\n[Chorus]\nNow we proclaim'))).toBeNull();
    expect(findRepeatedPart('Holy holy holy\nLord God almighty\nHoly holy holy\nLord God almighty')).toBeNull();
  });
});

describe('praise or worship', () => {
  it('guesses from the words', () => {
    expect(guessSongType({ title: 'Shout', body: '[G]Shout for joy, dance and clap your hands, victory is ours' }).type).toBe('praise');
    expect(guessSongType({ title: 'Worthy', body: '[G]Holy, worthy, we bow before Your throne in Your presence' }).type).toBe('worship');
  });
  it('learns from the library', () => {
    const lib = [
      { title: 'A', body: 'banana banana mango', type: 'praise' as const },
      { title: 'B', body: 'banana kiwi', type: 'praise' as const },
      { title: 'C', body: 'cabbage lettuce', type: 'worship' as const },
    ];
    expect(guessSongType({ title: 'X', body: 'banana mango' }, trainTypeModel(lib)).type).toBe('praise');
  });
  it('reads folder names', () => {
    expect(typeFromPath('Fast Song/GREAT THINGS.docx')).toBe('praise');
    expect(typeFromPath('Drive/Slow Songs/Above All.pdf')).toBe('worship');
    expect(typeFromPath('Conference Song Sheet/May 2026.pdf')).toBeNull();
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

describe('labels the user way', () => {
  it('splits text pasted from PowerPoint (vertical tabs) into lines', () => {
    const pasted = 'Amazing grace how sweet the sound\u000bThat saved a wretch like me\u2028I once was lost';
    expect(normalizeNewlines(pasted).split('\n')).toHaveLength(3);
    expect(parseChordPro(pasted).sections[0]!.lines).toHaveLength(3);
    expect(sheetToChordPro(pasted).trim().split('\n')).toHaveLength(3);
  });
  it('does not invent Verse labels on import', () => {
    const body = formatPastedSong('Line one of part\nline two\n\nLine three here\nline four').body;
    expect(body).not.toMatch(/\{verse/);
    expect(parseChordPro(body).sections.map((s) => s.label)).toEqual(['Part', 'Part']);
  });
  it('one verse is just Verse; two become Verse 1 and Verse 2; chorus never numbered', () => {
    expect(parseChordPro('{verse}\na\n\n{chorus}\nb').sections.map((s) => s.label)).toEqual(['Verse', 'Chorus']);
    expect(renumberSections('[Verse 1]\na\n\n[Chorus]\nb')).toBe('[Verse]\na\n\n[Chorus]\nb');
    expect(renumberSections('[Verse]\na\n\n[chorus]\nb\n\n[verse]\nc')).toBe('[Verse 1]\na\n\n[Chorus]\nb\n\n[Verse 2]\nc');
    expect(renumberSections('[Verse 3]\na\n\n[Verse 3]\nc\n\n[Chorus 2]\nd')).toBe('[Verse 1]\na\n\n[Verse 2]\nc\n\n[Chorus]\nd');
  });
  it('round-trips unnamed parts through the chords-above editor without adding labels', () => {
    const above = toChordsAboveText(parseChordPro('[G]one\ntwo\n\nthree'));
    expect(above).not.toMatch(/\[Part\]/);
    expect(parseChordPro(sheetToChordPro(above)).sections).toHaveLength(2);
  });
});

describe('lyrics without chords, and very short songs', () => {
  const titles = (t: string) => splitSongSheet(t).map((s) => s.title);
  it('keeps a song with a single line of words', () => {
    expect(titles('SOLO FILE SONG\nVerse 1:\nG     C\nOnly one in this file\n')).toEqual(['Solo File Song']);
    expect(titles('Just one line of words')).toEqual(['Just one line of words']);
    expect(titles('MORNING SONG\nG   C\nWake up and sing\n\nEVENING SONG\nC   G\nRest in the Lord')).toEqual(['Morning Song', 'Evening Song']);
  });
  it('takes a title on its own line out of the words', () => {
    const [s] = splitSongSheet('My Song Title\n\nhere are the words\nof the first verse\n\nand these are the words\nof the second one');
    expect(s!.title).toBe('My Song Title');
    expect(s!.body).not.toMatch(/My Song Title/);
  });
  it('splits several songs with ordinary titles', () => {
    const one = 'the first line here\nthe second line here\n\nanother part of it\nwith two lines';
    expect(titles(`Song One\n\n${one}\n\nSong Two\n\n${one}`)).toEqual(['Song One', 'Song Two']);
    expect(titles(`Song One\n${one}\n\n\nSong Two\n${one}`)).toEqual(['Song One', 'Song Two']);
    expect(titles(`1. Song One\n${one}\n---\n2. Song Two\n${one}`)).toEqual(['Song One', 'Song Two']);
  });
  it('does not split a song at a repeated or lone lyric line', () => {
    const t = 'you are worthy of it all\nfrom you are all things\n\nPraise The Lord\n\nand to you are all things\nyou deserve the glory\n\nPraise The Lord\n\nworthy of it all\nworthy of it all';
    expect(titles(t)).toHaveLength(1);
    expect(titles('Worthy Of It All\n\nyou are worthy\nof it all\n\nHallelujah\n\nday and night\nnight and day\n\nPraise The Lord\n\nall the saints\nbow down\n\nPraise The Lord\n\namen\namen')).toHaveLength(1);
  });
});
