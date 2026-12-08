// Import public-domain hymns from The Open Hymnal Project (openhymnal.org) ABC collection.
// Usage: node scripts/import-openhymnal.mjs <path-to-OpenHymnal.abc>
// Output: supabase/seed-openhymnal-<n>.sql (chunks) + scripts/.out/openhymnal.json (for review)
// Only tunes whose header says "copyright: public domain" are kept. Lyrics only (no chords).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { chordWindowFor, chordTimeline, parseKeyField, parseVoiceLine } from './abc-harmony.mjs';
import { fillChordsFromFirst, parseChordPro, serializeChordPro } from '../packages/core/src/chordpro';

let chordsMade = 0;
const keyAccidentals = (sig) => {
  const acc = {};
  if (sig > 0) ['F', 'C', 'G', 'D', 'A', 'E', 'B'].slice(0, sig).forEach((l) => (acc[l] = 1));
  if (sig < 0) ['B', 'E', 'A', 'D', 'G', 'C', 'F'].slice(0, -sig).forEach((l) => (acc[l] = -1));
  return acc;
};

const src = process.argv[2];
if (!src) throw new Error('Pass the path to OpenHymnal*.abc');
const text = readFileSync(src, 'latin1');

// Titles already in Psalter's seed (avoid duplicates).
const EXISTING = ['amazing grace', 'holy holy holy', 'it is well with my soul', 'when peace like a river', 'blessed assurance',
  'come thou fount of every blessing', 'doxology', 'praise god from whom all blessings flow', 'joyful joyful we adore thee',
  'to god be the glory', 'be thou my vision', 'what a friend we have in jesus', 'nothing but the blood', 'when i survey the wondrous cross'];
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
const slug = (s) => norm(s).replace(/ /g, '-');

/**
 * Turn an ABC lyric line into text. When the melody notes are given, every syllable is matched to its note
 * (one note per syllable; "*" and "_" hold a note) and chord changes are written in front of their syllable.
 */
function joinSyllables(line, notes = null, chordOf = null, chordAt = null) {
  let out = '';
  let ni = 0;
  let pending = null;
  let first = true;
  let lastChord = null;
  // "Op-en" is two syllables on two notes; "1.~Op-" is one note (~ joins words on a single note).
  const tokens = line.replace(/\\-/g, '\u0000').replace(/-(?=\S)/g, '- ').split(/\s+/).filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    let t = tokens[i];
    if (t === '|') continue;
    const note = notes ? notes[ni++] : null;
    const ch = note && chordOf ? chordOf.get(note) : undefined;
    // '*' (held note) and '_' (extender) carry no text: keep any pending syllable join, and carry the chord forward.
    if (t === '*' || t === '_') {
      if (ch) pending = ch;
      continue;
    }
    t = t.replace(/[*_]+$/, '').replace(/^[*_]+/, '');
    const cont = t.endsWith('-');
    t = t.replace(/-/g, '').replace(/_/g, '').replace(/\u0000/g, '-').replace(/~/g, ' ');
    let c = ch ?? pending;
    pending = null;
    if (c && c === lastChord) c = undefined; // never repeat the chord that is already playing
    if (c) lastChord = c;
    // Every line starts with a chord, even if the harmony hasn't changed since the previous line.
    if (!c && first && note && chordAt) c = chordAt(note.t);
    first = false;
    if (c) {
      const m = /^(\d+\.\s*)(.*)$/.exec(t);
      t = m ? `${m[1]}[${c}]${m[2]}` : `[${c}]${t}`;
    }
    out += t + (cont ? '' : ' ');
  }
  // A word split across two music lines ("fall-" … "ing"): mark it so the lines are joined without a space.
  if (/\S$/.test(out) && /-\s*$/.test(line.replace(/[*_|\s]+$/, ''))) out += '\u0001';
  return out
    // ABC font switches: "$1D$2 To God…" is a "D" (doxology) marker in another font; drop it and stray codes.
    .replace(/\$\d[^\s$[\]]{0,4}\$\d[ \t]*/g, '')
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    // Suffix fragments are never words on their own: re-join source typos like "believ ing".
    .replace(/(\w) (ing|ings|ed|ly|ness|tion|tions|ty)\b/g, '$1$2')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
}

const stripNum = (s) => s.replace(/^\s*\d+\.\s*/, '');

/** Re-break a verse into singable lines at sentence/clause ends (music phrases often split mid-sentence). */
function reflow(lines) {
  // \u0001 marks a word split across two music lines ("fall-" | "ing") → join without a space.
  const text = lines.join(' ').replace(/\u0001\s*/g, '').replace(/\s+/g, ' ').trim();
  // Clauses, then greedily merge short ones so lines are ~25–48 characters ("Hark! How the heav'nly anthem…").
  const clauses = text.split(/(?<=[;:.!?,])\s+/);
  const parts = [];
  let curLine = '';
  for (const c of clauses) {
    if (curLine && (curLine + ' ' + c).length > 48 && curLine.length >= 22) {
      parts.push(curLine);
      curLine = c;
    } else curLine = curLine ? `${curLine} ${c}` : c;
  }
  if (curLine) parts.push(curLine);
  const out = [];
  for (const p of parts) {
    let rest = p;
    while (rest.length > 52) {
      const mid = rest.length / 2;
      let best = -1;
      let score = Infinity;
      for (let i = 12; i < rest.length - 12; i++) {
        if (rest[i] !== ' ') continue;
        const sc = Math.abs(i - mid) + (rest[i - 1] === ',' ? 0 : 30);
        if (sc < score) { score = sc; best = i; }
      }
      if (best < 0) break;
      out.push(rest.slice(0, best).trim());
      rest = rest.slice(best + 1).trim();
    }
    if (rest) out.push(rest);
  }
  return out;
}

/** Remove chords that repeat the one already playing (except at the start of a line) and leftovers right before a change. */
function tidyChords(lines) {
  let playing = null;
  return lines.map((line) => {
    // "[A][D]Awake" or "[A]A[D]wake": a carried-over chord directly before a change adds nothing.
    let l = line.replace(/^\[([^\]]+)\](.{0,2}?)\[([^\]]+)\]/, (_m, _a, mid, b) => `${mid}[${b}]`);
    let first = true;
    l = l.replace(/\[([^\]]+)\]/g, (m, c, offset) => {
      const atStart = first && offset === 0;
      first = false;
      if (c === playing && !atStart) return '';
      playing = c;
      return m;
    });
    return l;
  });
}

function parseKey(k) {
  const m = /^([A-G][b#]?)\s*(m|min|minor|aeo|dor)?/i.exec(k.trim());
  if (!m) return 'C';
  return m[1] + (m[2] ? 'm' : '');
}

const THEMES = [
  // Christmas needs two nativity words (Crown Him mentions Bethlehem once but isn't a carol).
  ['Christmas', /\b(christmas|bethlehem|manger|noel|nowell|shepherds|wise men|magi|newborn)\b[\s\S]*\b(christmas|bethlehem|manger|noel|nowell|shepherds|wise men|magi|newborn|born|star|angels)\b/i],
  ['Easter', /\b(risen|resurrection|easter|rose again|tomb)\b/i],
  ['Cross', /\b(cross|calvary|crucified|blood)\b/i],
  ['Communion', /\b(bread of|the cup|supper|table|feast)\b/i],
  ['Holy Spirit', /\b(holy spirit|holy ghost|spirit of god|breath of god|comforter)\b/i],
  ['Grace', /\bgrace\b/i],
  ['Prayer', /\b(prayer|pray)\b/i],
  ['Thanksgiving', /\b(thank|thanks|harvest|gratitude)\b/i],
  ['Trinity', /\b(trinity|three in one|father, son)\b/i],
  ['Heaven', /\b(heaven|glory land|zion|jerusalem|home above)\b/i],
  ['Morning', /\bmorning\b/i],
  ['Evening', /\b(evening|night|day is ending|sun is set)\b/i],
];
const PRAISE = /\b(praise|rejoice|joy|joyful|glad|sing|alleluia|hallelujah|hosanna|king|triumph|victory|glory|crown|exalt|shout)\b/gi;

// Optional 2nd argument: the saved HTML listing of https://openhymnal.org/Mp3/ → link each hymn's piano recording.
const mp3Index = process.argv[3] ? readFileSync(process.argv[3], 'utf8') : '';
const mp3Files = [...mp3Index.matchAll(/href="([^"]+\.mp3)"/g)].map((m) => m[1]);
const mp3For = (title) => {
  const want = norm(title).replace(/ /g, '');
  const hit = mp3Files.find((f) => norm(decodeURIComponent(f).split('-')[0].replace(/_/g, ' ')).replace(/ /g, '') === want);
  return hit ? `https://openhymnal.org/Mp3/${hit}` : undefined;
};
let audioLinked = 0;

const tunes = text.split(/^X:/m).slice(1);
const songs = [];
const skipped = [];

for (const raw of tunes) {
  const lines = raw.split(/\r?\n/);
  const field = (k) => lines.filter((l) => l.startsWith(k + ':')).map((l) => l.slice(k.length + 1).replace(/%.*$/, '').trim());
  const title = field('T')[0];
  if (!title) continue;
  const credits = field('C');
  const copyright = credits.find((c) => /^copyright/i.test(c)) ?? '';
  if (!/public domain/i.test(copyright)) { skipped.push(`${title} (${copyright || 'no copyright line'})`); continue; }
  if (EXISTING.some((e) => norm(title).startsWith(e))) { skipped.push(`${title} (already in Psalter)`); continue; }

  const words = (credits.find((c) => /^words/i.test(c)) ?? '').replace(/^words:\s*/i, '').trim();
  const music = (credits.find((c) => /^music/i.test(c)) ?? '').replace(/^music:\s*/i, '').trim();
  const key = parseKey(field('K')[0] ?? 'C');
  const meter = (field('M')[0] ?? '4/4').split(/\s/)[0];
  const q = /Q:\s*\d+\/\d+\s*=\s*(\d+)/.exec(raw);
  const tempo = q ? Number(q[1]) : undefined;

  // Read the four voices (soprano, alto, tenor, bass) with exact note times, and the lyric blocks:
  // consecutive w: lines (one per verse) under each phrase of the melody.
  const keyInfo = parseKeyField(field('K')[0] ?? 'C');
  const unit = (() => { const l = (field('L')[0] ?? '1/4').replace(/\s/g, ''); const [a, b] = l.split('/').map(Number); return a / (b || 1); })();
  const voices = {};
  const states = {};
  const rawBlocks = [];
  let melodyLine = null;
  let cur = null;
  for (const l of lines) {
    const vm = /^\[V: ?(S\dV\d|S\d)\]\s*(.*)$/.exec(l);
    if (vm) {
      const v = vm[1];
      states[v] ??= { t: 0, L: unit, acc: keyAccidentals(keyInfo.sig), tiePending: false, lastMidi: -1 };
      const notes = parseVoiceLine(vm[2], states[v]);
      (voices[v] ??= []).push(...notes);
      if (v === 'S1V1' || v === 'S1') melodyLine = notes.filter((n) => !n.rest && !n.tieCont);
      cur = null;
      continue;
    }
    if (l.startsWith('w:')) {
      if (!cur) { cur = []; rawBlocks.push(cur); }
      cur.push({ raw: l.slice(2), notes: melodyLine });
    } else if (cur && !l.startsWith('%')) cur = null;
  }

  // Chords from the four-part harmony (only when all four voices are written out).
  let chordOf = null;
  let chordAt = null;
  const satb = ['S1V1', 'S1V2', 'S2V1', 'S2V2'].map((v) => voices[v]);
  if (satb.every((v) => v && v.length)) {
    const beat = chordWindowFor(meter);
    const timeline = chordTimeline(satb, keyInfo, beat);
    const melody = satb[0].filter((n) => !n.rest && !n.tieCont);
    chordOf = new Map();
    for (const { t: tc, chord } of timeline) {
      const onBeat = melody.find((n) => n.t >= tc - 1e-9 && n.t < tc + beat - 1e-9);
      const sounding = melody.find((n) => n.t <= tc + 1e-9 && n.t + n.d > tc + 1e-9);
      const target = onBeat ?? sounding;
      if (target && !chordOf.has(target)) chordOf.set(target, chord);
      else if (onBeat) chordOf.set(onBeat, chord);
    }
    chordAt = (t) => {
      let c = null;
      for (const e of timeline) if (e.t <= t + 1e-9) c = e.chord; else break;
      return c;
    };
    chordsMade++;
  }
  const blocks = rawBlocks.map((b) => b.map((x) => joinSyllables(x.raw, chordOf ? x.notes : null, chordOf, chordAt)));
  const maxV = Math.max(0, ...blocks.map((b) => b.length));
  if (maxV === 0) { skipped.push(`${title} (no lyrics)`); continue; }

  const verses = Array.from({ length: maxV }, () => []);
  const refrain = [];
  for (const b of blocks) {
    if (b.length === 1 && maxV > 1) { const t = stripNum(b[0]); if (t) refrain.push(t); continue; }
    b.forEach((ln, i) => { const t = stripNum(ln); if (t) verses[i].push(t); });
  }
  // Extra verses printed below the music (W: lines).
  let extra = [];
  const extraVerses = [];
  for (const l of lines) {
    if (!l.startsWith('W:')) continue;
    const t = l.slice(2).trim();
    if (!t || /^\d+\.\s*/.test(t)) { if (extra.length) extraVerses.push(extra); extra = []; }
    if (t) extra.push(stripNum(joinSyllables(t)));
  }
  if (extra.length) extraVerses.push(extra);
  const allVerses = [...verses.filter((v) => v.length), ...extraVerses.filter((v) => v.length)].map((v) => tidyChords(reflow(v)));
  if (!allVerses.length) { skipped.push(`${title} (no lyrics)`); continue; }

  let body = [];
  allVerses.forEach((v, i) => { body.push(`{verse ${i + 1}}`, ...v, ''); });
  // A refrain that repeats the same text every verse is written once as the chorus.
  const uniqueRefrain = tidyChords([...new Set(refrain.map((r) => r.replace(//g, '')))]);
  if (uniqueRefrain.length) body.push('{chorus}', ...uniqueRefrain, '');
  const arrangement = uniqueRefrain.length ? allVerses.map((_, i) => `V${i + 1}, C`).join(', ') : undefined;
  // Extra verses printed below the music have no notes: give them verse 1's chords, word by word.
  if (chordOf) body = serializeChordPro(fillChordsFromFirst(parseChordPro(body.join('\n'))), { includeMeta: false }).split('\n');

  const noChords = (s) => s.replace(/\[[^\]]*\]/g, '');
  const allText = noChords([title, ...allVerses.flat(), ...uniqueRefrain].join(' '));
  const hits = (t) => (t.match(PRAISE) ?? []).length;
  const praiseScore = hits(title) * 3 + hits(noChords(allVerses[0].join(' '))) + hits(allText) / 3;
  const themes = THEMES.filter(([, re]) => re.test(allText)).map(([t]) => t).slice(0, 4);
  // "verses 1-3, Tobias Clausnitzer, 1663." / "Henry F. Lyte, 1847" / "Anonymous circa 1597."
  // A verse list is numbers only: "verses 1-2, 15th Century" must keep "15th".
  const VERSES = /\b(?:verses?|stanzas?|sts?\.|vv?\.)\s*\d+(?:\s*[-–]\s*\d+)?(?:\s*(?:,|&|and)\s*\d+(?:\s*[-–]\s*\d+)?(?!\w))*[,:]?\s*/gi;
  const w2 = words.replace(VERSES, '').replace(/^(by|text by)\s+/i, '');
  const author = tidyName((/^(.+?)(?:,\s*\d|,\s*(?=[a-z])|;|\s+circa\b|\s+c\.\s*\d|\.\s+Translat|\.\s*$)/i.exec(w2)?.[1] ?? w2)) || 'Traditional';
  const translatorRaw = /Translat\w*(?:\s+by)?\s+(.+?)(?:,\s*\d{4}|\s+circa\b|,|\.\s*$)/i.exec(words)?.[1]?.trim();
  const translator = translatorRaw ? tidyName(translatorRaw, false) : undefined;
  const year = Number(/\b(1[0-9]{3})\b/.exec(words)?.[1]) || undefined;
  if (year && year >= 1929) { skipped.push(`${title} (words ${year}; outside our pre-1929 safety rule)`); continue; }

  songs.push({
    id: slug(title).slice(0, 60),
    title: title.replace(/\s+/g, ' '),
    artist: translator ? `${author} (tr. ${translator})` : author,
    type: praiseScore >= 4 ? 'praise' : 'worship',
    key,
    tempo,
    time_sig: meter,
    year,
    themes,
    copyright: 'Public Domain',
    rights_note: `Words: ${words || 'unknown'} | Music: ${music || 'unknown'} | ${copyright} | Source: The Open Hymnal Project (openhymnal.org)${chordOf ? ' | Chords: worked out from the hymn\'s four-part harmony; please check before performing' : ''}`,
    arrangement,
    body: body.join('\n').trim() + '\n',
    audio_url: (() => { const u = mp3For(title); if (u) audioLinked++; return u; })(),
  });
}

// De-duplicate ids.
const seen = new Map();
for (const s of songs) {
  const n = (seen.get(s.id) ?? 0) + 1;
  seen.set(s.id, n);
  if (n > 1) s.id = `${s.id}-${n}`;
}

mkdirSync('scripts/.out', { recursive: true });
writeFileSync('scripts/.out/openhymnal.json', JSON.stringify({ songs, skipped }, null, 1));

const q = (v) => (v === undefined || v === null ? 'null' : typeof v === 'number' ? String(v) : Array.isArray(v) ? `array[${v.map(q).join(', ')}]::text[]` : `'${String(v).replace(/'/g, "''")}'`);
const artistSlug = (a) => slug(a).slice(0, 60) || 'traditional';

/** "v. 1 ancient Latin.  v.2-3 Martin Luther" → "Ancient Latin & Martin Luther"; drops life dates and repeats. */
function tidyName(s, capital = true) {
  const n = s
    .replace(/^(?:verses?|words|text)\s+by\s+/i, '')
    .replace(/\.?\s+(?:expanded|modified|altered|adapted)\s+by\s+/gi, ' & ')
    .replace(/\b(?:v|vv)\.\s*\d+(?:\s*[-–]\s*\d+)?\s*/gi, '')
    .replace(/\s*\((?:circa\s*)?\d{3,4}\s*[-–]\s*\d{3,4}\)/gi, '')
    .replace(/\.\s+(?:stanzas?\s*[\d\s,\-–]*)?translated\b.*$/i, '')
    .replace(/\.\s+Paraphrased by\s+(.+?)(?:,\s*\d{4}.*)?$/i, ' (para. $1)')
    .replace(/\.\s{2,}(?=\S)/g, ' & ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.,;:]$/, '');
  return capital ? n.charAt(0).toUpperCase() + n.slice(1) : n;
}
const CHUNK = 90;
const files = [];
for (let i = 0; i < songs.length; i += CHUNK) {
  const part = songs.slice(i, i + CHUNK);
  const out = [`-- Open Hymnal Project import, part ${files.length + 1}. Public-domain hymns with chords. Generated by scripts/import-openhymnal.mjs`, 'begin;'];
  // Safe to run more than once; makes sure the audio column exists (same as migration 0004).
  out.push('alter table public.songs add column if not exists audio_url text;');
  for (const a of [...new Set(part.map((s) => s.artist))]) out.push(`insert into public.artists (id, name) values (${q(artistSlug(a))}, ${q(a)}) on conflict (id) do update set name = excluded.name;`);
  for (const s of part) {
    out.push(`insert into public.songs (id, title, artist_id, type, key, tempo, time_sig, themes, copyright, year, arrangement, body, audio_url, status, rights_status, rights_note, verified_by, verified_at) values (${[
      s.id, s.title, artistSlug(s.artist), s.type, s.key, s.tempo, s.time_sig, s.themes, s.copyright, s.year, s.arrangement, s.body, s.audio_url, 'published', 'public_domain', s.rights_note, 'Open Hymnal import',
    ].map(q).join(', ')}, now()) on conflict (id) do update set body = excluded.body, key = excluded.key, artist_id = excluded.artist_id, rights_note = excluded.rights_note, arrangement = excluded.arrangement, audio_url = excluded.audio_url;`);
  }
  out.push(`insert into public.song_packs (id, name, description, sort) values ('open-hymnal', 'Open Hymnal Classics', 'Public-domain hymns from The Open Hymnal Project', 1) on conflict (id) do update set name = excluded.name;`);
  part.forEach((s, k) => out.push(`insert into public.song_pack_items (pack_id, song_id, sort) values ('open-hymnal', ${q(s.id)}, ${i + k}) on conflict do nothing;`));
  out.push('commit;');
  const name = `supabase/seed-openhymnal-${files.length + 1}.sql`;
  writeFileSync(name, out.join('\n') + '\n');
  files.push(name);
}
console.log(`With chords from harmony: ${chordsMade}, with piano audio: ${audioLinked}`);
console.log(`Imported ${songs.length} songs, skipped ${skipped.length}. Praise: ${songs.filter((s) => s.type === 'praise').length}, Worship: ${songs.filter((s) => s.type === 'worship').length}`);
console.log('Files:', files.join(', '));
