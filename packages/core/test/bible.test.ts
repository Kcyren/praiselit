import { describe, expect, it } from 'vitest';
import { cleanVerse, findBibleRefs, formatBibleRef } from '../src';

const one = (t: string) => {
  const r = findBibleRefs(t);
  return r.map((x) => formatBibleRef(x));
};

describe('findBibleRefs', () => {
  it('finds English references', () => {
    expect(one('Read John 3:16-18 today')).toEqual(['John 3:16-18']);
    expect(one('1 Cor 13:4-7 and Ps 23:1')).toEqual(['1 Corinthians 13:4-7', 'Psalms 23:1']);
    expect(one('Psalm 23')).toEqual(['Psalms 23']);
    expect(one('Rev. 21:4')).toEqual(['Revelation 21:4']);
    expect(one('First John 4:8')).toEqual(['1 John 4:8']);
    expect(one('Jn 3:16')).toEqual(['John 3:16']);
  });

  it('finds Tagalog references', () => {
    expect(one('Juan 3:16')).toEqual(['John 3:16']);
    expect(one('Mga Awit 23:1-3')).toEqual(['Psalms 23:1-3']);
    expect(one('Roma 8:28')).toEqual(['Romans 8:28']);
    expect(one('1 Mga Taga Corinto 13:4')).toEqual(['1 Corinthians 13:4']);
    expect(formatBibleRef({ book: 42, chapter: 3, from: 16 }, 'tl')).toBe('Juan 3:16');
  });

  it('ignores ordinary words', () => {
    expect(one('There is 4 of us and I am 5 years old')).toEqual([]);
    expect(one('Song 2 starts at 10:30')).toEqual([]);
    expect(one('Matthew')).toEqual([]);
  });

  it('cleans verse text', () => {
    expect(cleanVerse('the LORD . And dust thou art , and')).toBe('the LORD. And dust thou art, and');
  });
});
