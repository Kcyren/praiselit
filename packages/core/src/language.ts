/** English or Tagalog? A quick guess from common little words (good enough for song lyrics). */

const TL = new Set([
  'ang', 'ng', 'mga', 'sa', 'ay', 'ko', 'mo', 'ka', 'ikaw', 'ako', 'kami', 'tayo', 'namin', 'natin', 'iyong', 'aking',
  'siya', 'niya', 'nila', 'hindi', 'na', 'pa', 'at', 'kay', 'kung', 'para', 'dahil', 'lamang', 'lang', 'din', 'rin',
  'panginoon', 'diyos', 'dios', 'hesus', 'jesus', 'pag-ibig', 'puso', 'buhay', 'salamat', 'purihin', 'sambahin', 'ama',
  'nang', 'ito', 'iyan', 'dito', 'doon', 'po', 'yan', 'ni', 'kanya', 'kaniya', 'walang', 'may', 'mayroon', 'ating',
]);
const EN = new Set([
  'the', 'and', 'you', 'your', 'i', 'my', 'me', 'is', 'are', 'of', 'to', 'in', 'we', 'our', 'he', 'his', 'him', 'lord',
  'god', 'love', 'will', 'all', 'be', 'for', 'with', 'that', 'this', 'on', 'it', 'so', 'how', 'great', 'holy', 'praise',
  'worship', 'jesus', 'name', 'heart', 'forever', 'grace', 'king', 'glory', 'there', 'what', 'who',
]);

export type SongLanguage = 'en' | 'tl';

export const LANGUAGE_LABELS: Record<SongLanguage, string> = { en: 'English', tl: 'Tagalog' };

export function guessLanguage(text: string): SongLanguage | undefined {
  const words = text
    .replace(/\{[^}]*\}|\[[^\]]*\]/g, ' ')
    .toLowerCase()
    .match(/[a-zñ'-]+/g);
  if (!words || words.length < 4) return undefined;
  let tl = 0;
  let en = 0;
  for (const w of words) {
    if (TL.has(w)) tl++;
    if (EN.has(w)) en++;
  }
  if (tl + en < 3) return undefined;
  // Taglish songs: whichever clearly wins; a tie leans Tagalog (English words are common in Tagalog songs).
  return tl >= en * 0.8 ? 'tl' : 'en';
}
