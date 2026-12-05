/**
 * Bible references in English and Tagalog: "John 3:16-18", "Jn 3:16", "Juan 3:16", "1 Cor 13:4-7",
 * "Mga Awit 23" (whole chapter). Book numbers follow the usual 66-book order (0 = Genesis).
 */

/** [English name, Tagalog name (Ang Biblia 1905), extra short forms]. */
export const BIBLE_BOOKS: [string, string, string[]][] = [
  ['Genesis', 'Genesis', ['gen', 'gn']],
  ['Exodus', 'Exodo', ['exod', 'exo', 'ex']],
  ['Leviticus', 'Levitico', ['lev', 'lv']],
  ['Numbers', 'Mga Bilang', ['num', 'nm', 'bilang']],
  ['Deuteronomy', 'Deuteronomio', ['deut', 'dt']],
  ['Joshua', 'Josue', ['josh', 'jos']],
  ['Judges', 'Mga Hukom', ['judg', 'jdg', 'hukom']],
  ['Ruth', 'Ruth', ['rut']],
  ['1 Samuel', '1 Samuel', ['1 sam', '1 sm']],
  ['2 Samuel', '2 Samuel', ['2 sam', '2 sm']],
  ['1 Kings', '1 Mga Hari', ['1 kgs', '1 ki', '1 hari']],
  ['2 Kings', '2 Mga Hari', ['2 kgs', '2 ki', '2 hari']],
  ['1 Chronicles', '1 Mga Cronica', ['1 chron', '1 chr', '1 cronica']],
  ['2 Chronicles', '2 Mga Cronica', ['2 chron', '2 chr', '2 cronica']],
  ['Ezra', 'Ezra', ['ezr']],
  ['Nehemiah', 'Nehemias', ['neh']],
  ['Esther', 'Esther', ['esth', 'est']],
  ['Job', 'Job', []],
  ['Psalms', 'Mga Awit', ['psalm', 'ps', 'psa', 'pss', 'awit', 'salmo', 'mga salmo']],
  ['Proverbs', 'Mga Kawikaan', ['prov', 'prv', 'pr', 'kawikaan']],
  ['Ecclesiastes', 'Eclesiastes', ['eccl', 'eccles', 'ecc', 'qoh']],
  ['Song of Solomon', 'Ang Awit ng mga Awit', ['song of songs', 'song', 'sos', 'canticles', 'awit ng mga awit', 'awit ni solomon']],
  ['Isaiah', 'Isaias', ['isa']],
  ['Jeremiah', 'Jeremias', ['jer']],
  ['Lamentations', 'Mga Panaghoy', ['lam', 'panaghoy']],
  ['Ezekiel', 'Ezekiel', ['ezek', 'eze', 'ezk']],
  ['Daniel', 'Daniel', ['dan', 'dn']],
  ['Hosea', 'Oseas', ['hos']],
  ['Joel', 'Joel', ['jl']],
  ['Amos', 'Amos', ['am']],
  ['Obadiah', 'Obadias', ['obad', 'ob']],
  ['Jonah', 'Jonas', ['jnh']],
  ['Micah', 'Mikas', ['mic']],
  ['Nahum', 'Nahum', ['nah']],
  ['Habakkuk', 'Habacuc', ['hab']],
  ['Zephaniah', 'Zefanias', ['zeph', 'zep']],
  ['Haggai', 'Hagai', ['hag']],
  ['Zechariah', 'Zacarias', ['zech', 'zec']],
  ['Malachi', 'Malakias', ['mal']],
  ['Matthew', 'Mateo', ['matt', 'mat', 'mt']],
  ['Mark', 'Marcos', ['mrk', 'mk', 'mar']],
  ['Luke', 'Lucas', ['luk', 'lk']],
  ['John', 'Juan', ['jhn', 'jn']],
  ['Acts', 'Ang Mga Gawa', ['act', 'gawa', 'mga gawa']],
  ['Romans', 'Mga Taga Roma', ['rom', 'rm', 'roma']],
  ['1 Corinthians', '1 Mga Taga Corinto', ['1 cor', '1 co', '1 corinto']],
  ['2 Corinthians', '2 Mga Taga Corinto', ['2 cor', '2 co', '2 corinto']],
  ['Galatians', 'Galacia', ['gal', 'mga taga galacia']],
  ['Ephesians', 'Efeso', ['eph', 'mga taga efeso']],
  ['Philippians', 'Filipos', ['phil', 'php', 'mga taga filipos']],
  ['Colossians', 'Colosas', ['col', 'mga taga colosas']],
  ['1 Thessalonians', '1 Mga Taga Tesalonica', ['1 thess', '1 thes', '1 th', '1 tesalonica']],
  ['2 Thessalonians', '2 Mga Taga Tesalonica', ['2 thess', '2 thes', '2 th', '2 tesalonica']],
  ['1 Timothy', '1 Timoteo', ['1 tim', '1 tm']],
  ['2 Timothy', '2 Timoteo', ['2 tim', '2 tm']],
  ['Titus', 'Tito', ['tit']],
  ['Philemon', 'Filemon', ['phlm', 'philem', 'phm']],
  ['Hebrews', 'Mga Hebreo', ['heb', 'hebreo']],
  ['James', 'Santiago', ['jas', 'jm']],
  ['1 Peter', '1 Pedro', ['1 pet', '1 pe', '1 pt']],
  ['2 Peter', '2 Pedro', ['2 pet', '2 pe', '2 pt']],
  ['1 John', '1 Juan', ['1 jn', '1 jhn', '1 jo']],
  ['2 John', '2 Juan', ['2 jn', '2 jhn', '2 jo']],
  ['3 John', '3 Juan', ['3 jn', '3 jhn', '3 jo']],
  ['Jude', 'Judas', ['jud']],
  ['Revelation', 'Apocalipsis', ['rev', 'revelations', 'rv', 'pahayag', 'apoc']],
];

export interface BibleRef {
  book: number;
  chapter: number;
  /** Missing = the whole chapter. */
  from?: number;
  to?: number;
  /** Where it was found in the text. */
  index: number;
  text: string;
}

const norm = (s: string) => s.toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

let table: { names: Map<string, { book: number; full: boolean }>; re: RegExp } | null = null;

function build() {
  const names = new Map<string, { book: number; full: boolean }>();
  const add = (name: string, book: number, full: boolean) => {
    const n = norm(name);
    if (!n || names.has(n)) return;
    names.set(n, { book, full });
  };
  BIBLE_BOOKS.forEach(([en, tl, short], book) => {
    add(en, book, true);
    add(tl, book, true);
    // "1 Mga Hari" → "1 Hari"; "Mga Taga Roma" → "Roma"
    add(tl.replace(/\b(ang |mga taga |mga )/gi, ''), book, true);
    for (const s of short) add(s, book, s.length > 4);
  });
  // Numbered books also as "1st John", "I John", "First John".
  for (const [n, { book, full }] of [...names]) {
    const m = /^([123]) (.+)$/.exec(n);
    if (!m) continue;
    const words = { 1: ['1st', 'i', 'first', 'unang'], 2: ['2nd', 'ii', 'second', 'ikalawang'], 3: ['3rd', 'iii', 'third', 'ikatlong'] }[Number(m[1]) as 1 | 2 | 3];
    for (const w of words) add(`${w} ${m[2]}`, book, full);
    add(`${m[1]}${m[2]}`, book, full); // "1cor"
  }
  const alts = [...names.keys()].sort((a, b) => b.length - a.length).map((n) => esc(n).replace(/ /g, '\\.?\\s*'));
  const re = new RegExp(
    `(?<![\\p{L}\\d])(${alts.join('|')})\\.?\\s*(\\d{1,3})(?:\\s*[:.]\\s*(\\d{1,3})(?:\\s*[-–—]\\s*(\\d{1,3}))?)?(?![\\d:])`,
    'giu',
  );
  return { names, re };
}

/** Every Bible reference in a piece of text. Short forms (Jn, Ps…) need a verse: "Jn 3:16". */
export function findBibleRefs(text: string): BibleRef[] {
  table ??= build();
  const out: BibleRef[] = [];
  table.re.lastIndex = 0;
  for (const m of text.matchAll(table.re)) {
    const hit = table.names.get(norm(m[1]!.replace(/\s+/g, ' ')));
    if (!hit) continue;
    const chapter = Number(m[2]);
    const from = m[3] ? Number(m[3]) : undefined;
    let to = m[4] ? Number(m[4]) : undefined;
    if (!chapter) continue;
    if (from === undefined && !hit.full) continue; // "is 4", "am 5": not a reference
    if (from !== undefined && to !== undefined && to < from) to = undefined;
    out.push({ book: hit.book, chapter, from, to, index: m.index ?? 0, text: m[0] });
  }
  return out;
}

/** "John 3:16-18" (or "Juan 3:16-18" with lang 'tl'). */
export function formatBibleRef(r: Pick<BibleRef, 'book' | 'chapter' | 'from' | 'to'>, lang: 'en' | 'tl' = 'en'): string {
  const b = BIBLE_BOOKS[r.book];
  const name = b ? (lang === 'tl' ? b[1] : b[0]) : '?';
  const v = r.from !== undefined ? `:${r.from}${r.to !== undefined && r.to !== r.from ? `-${r.to}` : ''}` : '';
  return `${name} ${r.chapter}${v}`;
}

/** Tidy verse text from the data files ("the LORD ." → "the LORD."). */
export function cleanVerse(t: string): string {
  return t.replace(/\s+([.,;:!?’”)])/g, '$1').replace(/\s{2,}/g, ' ').trim();
}
