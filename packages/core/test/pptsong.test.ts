import { describe, expect, it } from 'vitest';
import { parseChordPro, slidesToSongBody } from '../src';

describe('slidesToSongBody (PowerPoint import)', () => {
  it('keeps unlabeled slides as unnamed parts', () => {
    const body = slidesToSongBody([
      { lines: ['Amazing grace how sweet the sound', 'That saved a wretch like me'] },
      { lines: ['I once was lost but now am found', 'Was blind but now I see'] },
    ]);
    const p = parseChordPro(body);
    expect(p.sections).toHaveLength(2);
    expect(p.sections.every((s) => s.unnamed)).toBe(true);
  });

  it('numbers verses only when there are two, never the chorus', () => {
    const body = slidesToSongBody([
      { label: 'verse', lines: ['First verse line one', 'First verse line two'] },
      { label: 'chorus', lines: ['Chorus line one here', 'Chorus line two here'] },
      { label: 'verse', lines: ['Second verse line one', 'Second verse line two'] },
      { label: 'chorus', lines: ['Chorus line one here', 'Chorus line two here'] },
    ]);
    const p = parseChordPro(body);
    expect(p.sections.map((s) => s.label)).toEqual(['Verse 1', 'Chorus', 'Verse 2', 'Chorus']);
  });

  it('joins a "continues" slide onto the part before', () => {
    const body = slidesToSongBody([
      { label: 'verse', lines: ['Line one of the verse', 'Line two of the verse'] },
      { continues: true, lines: ['Line three of the verse', 'Line four of the verse'] },
    ]);
    const p = parseChordPro(body);
    expect(p.sections).toHaveLength(1);
    expect(p.sections[0]!.label).toBe('Verse');
    expect(p.sections[0]!.lines.filter((l) => l.kind === 'lyric')).toHaveLength(4);
  });
});
