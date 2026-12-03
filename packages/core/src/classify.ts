/**
 * Praise (fast) or Worship (slow)? A small word-based classifier: it starts from typical
 * praise / worship words and learns from the songs the church already sorted in its library.
 * A folder or file name like "Fast Song" / "Slow Song" beats any guess (see typeFromPath).
 */
import type { SongRecord, SongType } from './types';
import { parseChordPro } from './chordpro';

const PRAISE_WORDS =
  'shout shouting dance dancing clap clapping jump celebrate celebration joy joyful rejoice rejoicing victory victorious mighty power powerful fire revival revive alive rise rising risen break breaking breakthrough walls free freedom win winning conquer conquered overcome overcomer march army battle warrior warriors nations shake shaking loud lift higher strong strength drum drums trumpet sound move moving run running fight roar stomp glorious awesome mountains echo great things city win born happy happiness party feet hands clapping marching soldier praise'.split(' ');
const WORSHIP_WORDS =
  'holy worthy worship bow bowed adore adoration presence near closer draw surrender surrendered grace cross lamb blood love beautiful wonderful honor kneel kneeling face gaze still quiet rest peace tears broken thirst thirsty longing sweet gentle whisper desire pure purity mercy throne incense majesty fall falling heart hearts embrace intimacy seek seeking wait waiting breathe forever adore redeemed redeemer sacrifice crucified humble clean'.split(' ');

const STOP = new Set(
  'the and you your are for with that this have has who what will all our out his her him its was were from they them then there their not but can into just like when where which while been being over only some than too very upon unto thee thou thy thine shall let are oh ooh yeah'.split(' '),
);

function words(song: { title: string; body: string }): Set<string> {
  const text = [
    song.title,
    ...parseChordPro(song.body).sections.flatMap((s) => s.lines).map((l) => (l.kind === 'lyric' ? l.text : '')),
  ].join(' ');
  return new Set(
    text
      .toLowerCase()
      .replace(/[’']/g, '')
      .split(/[^a-z]+/)
      .filter((w) => w.length >= 3 && !STOP.has(w)),
  );
}

export interface TypeModel {
  counts: Record<SongType, Map<string, number>>;
  docs: Record<SongType, number>;
}

/** Learn from songs whose type is already known (the church's own library). */
export function trainTypeModel(songs: Pick<SongRecord, 'title' | 'body' | 'type'>[]): TypeModel {
  const counts: TypeModel['counts'] = { praise: new Map(), worship: new Map() };
  const docs: TypeModel['docs'] = { praise: 0, worship: 0 };
  // Built-in starting knowledge, worth a few songs.
  for (const w of PRAISE_WORDS) counts.praise.set(w, 3);
  for (const w of WORSHIP_WORDS) counts.worship.set(w, 3);
  for (const s of songs) {
    docs[s.type]++;
    for (const w of words(s)) counts[s.type].set(w, (counts[s.type].get(w) ?? 0) + 1);
  }
  return { counts, docs };
}

export interface TypeGuess {
  type: SongType;
  /** 0.5 = coin toss, 1 = sure. */
  confidence: number;
  /** Words that pushed the guess this way. */
  because: string[];
}

const DEFAULT_MODEL = trainTypeModel([]);

/** Guess Praise or Worship from the song's words. */
export function guessSongType(song: { title: string; body: string }, model: TypeModel = DEFAULT_MODEL): TypeGuess {
  const base = 4; // smoothing: an unknown word says nothing
  const nP = model.docs.praise + base;
  const nW = model.docs.worship + base;
  let score = 0;
  const pulls: { w: string; s: number }[] = [];
  for (const w of words(song)) {
    const p = (model.counts.praise.get(w) ?? 0) + 0.5;
    const q = (model.counts.worship.get(w) ?? 0) + 0.5;
    if (p + q < 2) continue;
    const s = Math.log(p / nP) - Math.log(q / nW);
    score += s;
    pulls.push({ w, s });
  }
  const type: SongType = score >= 0 ? 'praise' : 'worship';
  const confidence = 1 / (1 + Math.exp(-Math.abs(score) / 2));
  const because = pulls
    .filter((x) => (type === 'praise' ? x.s > 0 : x.s < 0))
    .sort((a, b) => Math.abs(b.s) - Math.abs(a.s))
    .slice(0, 3)
    .map((x) => x.w);
  return { type, confidence, because };
}

/** "Fast Song/GREAT THINGS.docx" → praise; "Slow Songs" → worship. */
export function typeFromPath(path: string): SongType | null {
  const folders = path.toLowerCase();
  if (/\b(fast|praise|upbeat|up-?tempo|lively|celebration|opener)s?\b/.test(folders)) return 'praise';
  if (/\b(slow|worship|ballad|reflective|communion|altar)s?\b/.test(folders)) return 'worship';
  return null;
}
