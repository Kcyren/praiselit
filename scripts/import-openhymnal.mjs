// Import public-domain hymns from The Open Hymnal Project (openhymnal.org) ABC collection.
// Usage: node scripts/import-openhymnal.mjs <path-to-OpenHymnal.abc>
// Output: supabase/seed-openhymnal-<n>.sql (chunks) + scripts/.out/openhymnal.json (for review)
// Only tunes whose header says "copyright: public domain" are kept. Lyrics only (no chords).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const src = process.argv[2];
if (!src) throw new Error('Pass the path to OpenHymnal*.abc');
const text = readFileSync(src, 'latin1');

// Titles already in Psalter's seed (avoid duplicates).
const EXISTING = ['amazing grace', 'holy holy holy', 'it is well with my soul', 'when peace like a river', 'blessed assurance',
  'come thou fount of every blessing', 'doxology', 'praise god from whom all blessings flow', 'joyful joyful we adore thee',
  'to god be the glory', 'be thou my vision', 'what a friend we have in jesus', 'nothing but the blood', 'when i survey the wondrous cross'];
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
const slug = (s) => norm(s).replace(/ /g, '-');

function joinSyllables(line) {
  let out = '';
  const tokens = line.replace(/~/g, ' ~ ').split(/\s+/).filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    let t = tokens[i];
    if (t === '~') { out += ' '; continue; }
    // '*' (held note), '_' (extender) and '|' (bar) carry no text: keep any pending syllable join.
    if (t === '*' || t === '_' || t === '|') continue;
    t = t.replace(/\\-/g, '\u0000').replace(/[*_]+$/, '').replace(/^[*_]+/, '');
    const cont = t.endsWith('-');
    t = t.replace(/-/g, '').replace(/_/g, '').replace(/\u0000/g, '-');
    out += t + (cont ? '' : ' ');
  }
  // A word split across two music lines ("fall-" … "ing"): mark it so the lines are joined without a space.
  if (/\S$/.test(out) && /-\s*$/.test(line.replace(/[*_|\s]+$/, ''))) out += '\u0001';
  return out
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

  // Lyric blocks: consecutive w: lines (one per verse) under each phrase of the melody.
  const blocks = [];
  let cur = null;
  for (const l of lines) {
    if (l.startsWith('w:')) {
      if (!cur) { cur = []; blocks.push(cur); }
      cur.push(joinSyllables(l.slice(2)));
    } else if (cur && !l.startsWith('%')) cur = null;
  }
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
  const allVerses = [...verses.filter((v) => v.length), ...extraVerses.filter((v) => v.length)].map(reflow);
  if (!allVerses.length) { skipped.push(`${title} (no lyrics)`); continue; }

  const body = [];
  allVerses.forEach((v, i) => { body.push(`{verse ${i + 1}}`, ...v, ''); });
  // A refrain that repeats the same text every verse is written once as the chorus.
  const uniqueRefrain = [...new Set(refrain.map((r) => r.replace(//g, '')))];
  if (uniqueRefrain.length) body.push('{chorus}', ...uniqueRefrain, '');
  const arrangement = uniqueRefrain.length ? allVerses.map((_, i) => `V${i + 1}, C`).join(', ') : undefined;

  const allText = [title, ...allVerses.flat(), ...uniqueRefrain].join(' ');
  const hits = (t) => (t.match(PRAISE) ?? []).length;
  const praiseScore = hits(title) * 3 + hits(allVerses[0].join(' ')) + hits(allText) / 3;
  const themes = THEMES.filter(([, re]) => re.test(allText)).map(([t]) => t).slice(0, 4);
  // "verses 1-3, Tobias Clausnitzer, 1663." / "Henry F. Lyte, 1847" / "Anonymous circa 1597."
  const w2 = words
    .replace(/\b(verses?|stanzas?|sts?\.)\s*[\d\s,\-–&:]+(?:and\s+\d+)?[,:]?\s*/gi, '')
    .replace(/^(by|text by)\s+/i, '');
  const author = (/^(.+?)(?:,|;|\s+circa\b|\s+c\.\s*\d|\s*\(\d|\.\s+Translat|\.\s*$)/.exec(w2)?.[1] ?? w2).trim() || 'Traditional';
  const translator = /Translat\w*(?:\s+by)?\s+(.+?)(?:,\s*\d{4}|\s+circa\b|,|\.\s*$)/i.exec(words)?.[1]?.trim();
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
    rights_note: `Words: ${words || 'unknown'} | Music: ${music || 'unknown'} | ${copyright} | Source: The Open Hymnal Project (openhymnal.org)`,
    arrangement,
    body: body.join('\n').trim() + '\n',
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
const CHUNK = 90;
const files = [];
for (let i = 0; i < songs.length; i += CHUNK) {
  const part = songs.slice(i, i + CHUNK);
  const out = [`-- Open Hymnal Project import, part ${files.length + 1}. Public-domain hymns (lyrics only). Generated by scripts/import-openhymnal.mjs`, 'begin;'];
  for (const a of [...new Set(part.map((s) => s.artist))]) out.push(`insert into public.artists (id, name) values (${q(artistSlug(a))}, ${q(a)}) on conflict (id) do nothing;`);
  for (const s of part) {
    out.push(`insert into public.songs (id, title, artist_id, type, key, tempo, time_sig, themes, copyright, year, arrangement, body, status, rights_status, rights_note, verified_by, verified_at) values (${[
      s.id, s.title, artistSlug(s.artist), s.type, s.key, s.tempo, s.time_sig, s.themes, s.copyright, s.year, s.arrangement, s.body, 'published', 'public_domain', s.rights_note, 'Open Hymnal import',
    ].map(q).join(', ')}, now()) on conflict (id) do nothing;`);
  }
  out.push(`insert into public.song_packs (id, name, description, sort) values ('open-hymnal', 'Open Hymnal Classics', 'Public-domain hymns from The Open Hymnal Project', 1) on conflict (id) do nothing;`);
  part.forEach((s, k) => out.push(`insert into public.song_pack_items (pack_id, song_id, sort) values ('open-hymnal', ${q(s.id)}, ${i + k}) on conflict do nothing;`));
  out.push('commit;');
  const name = `supabase/seed-openhymnal-${files.length + 1}.sql`;
  writeFileSync(name, out.join('\n') + '\n');
  files.push(name);
}
console.log(`Imported ${songs.length} songs, skipped ${skipped.length}. Praise: ${songs.filter((s) => s.type === 'praise').length}, Worship: ${songs.filter((s) => s.type === 'worship').length}`);
console.log('Files:', files.join(', '));
