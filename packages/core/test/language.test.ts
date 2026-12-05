import { describe, expect, it } from 'vitest';
import { guessLanguage } from '../src';

describe('guessLanguage', () => {
  it('tells English from Tagalog', () => {
    expect(guessLanguage('Amazing grace how sweet the sound that saved a wretch like me')).toBe('en');
    expect(guessLanguage('Purihin ang Panginoon, sambahin ang kanyang pangalan sa buong mundo')).toBe('tl');
    expect(guessLanguage('[G]Ikaw ang aking [C]Diyos, ikaw ang aking buhay')).toBe('tl');
  });
  it('says nothing when unsure', () => {
    expect(guessLanguage('Hallelujah')).toBeUndefined();
  });
});
