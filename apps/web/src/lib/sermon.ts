/**
 * Sermon notes → Message slides. Reads notes the way pastors write them:
 *   TITLE / POINT 1 / POINT 1 VERSE / POINT 3 MAIN VERSE / *1 Hari 18:21* / "the verse…" / a sentence.
 * The pastor's own wording is kept; nothing is looked up unless a verse has no words.
 */
import { findBibleRefs } from '@psalter/core';
import type { MessageDraft } from './message';

export interface SermonDraft extends MessageDraft {
  /** What the notes called it: "Title", "Heading", "Point 2", "Point 3 · main verse"… (for the check list). */
  label: string;
  main?: boolean;
}

const clean = (l: string) => l.replace(/^\s*[-•–]\s*/, '').replace(/^\*+\s*|\s*\*+$/g, '').replace(/\s+/g, ' ').trim();
const isRef = (l: string) => {
  const r = findBibleRefs(l)[0];
  return !!r && r.text.trim().length >= l.replace(/[()]/g, '').trim().length - 3;
};
const isQuote = (l: string) => /^["“'‘]/.test(l);
const shouty = (l: string) => l.length <= 90 && /\p{L}/u.test(l) && l === l.toUpperCase();

export function parseSermon(notes: string): SermonDraft[] {
  const out: SermonDraft[] = [];
  let cur: SermonDraft | null = null;
  let point = 0;
  const start = (d: SermonDraft) => { out.push(d); cur = d; return d; };
  const add = (d: SermonDraft, line: string) => { d.text = d.text ? `${d.text}\n${line}` : line; };

  for (const raw of notes.replace(/\r/g, '').split('\n')) {
    const line = clean(raw);
    if (!line) {
      // An empty line ends a heading, a sentence or a finished verse.
      const c = cur as SermonDraft | null;
      if (c && (c.msg === 'text' || (c.msg === 'verse' && c.text) || ((c.msg === 'topic' || c.msg === 'point') && c.title))) cur = null;
      continue;
    }
    const label = line.toUpperCase().replace(/[.:]+$/, '');
    let m: RegExpMatchArray | null;
    if (label === 'TITLE' || label === 'TOPIC' || label === 'PAKSA') { start({ msg: 'topic', title: '', text: '', label: 'Title' }); continue; }
    if ((m = label.match(/^POINT\s*(\d+)\s*(MAIN\s+)?VERSES?$/)) || (m = label.match(/^()(MAIN\s+)?VERSES?$/))) {
      const n = m[1] ? +m[1] : point;
      start({ msg: 'verse', title: '', text: '', label: `${n ? `Point ${n} · ` : ''}${m[2] ? 'main verse' : 'verse'}`, main: !!m[2] });
      continue;
    }
    if ((m = label.match(/^(?:POINT|PUNTO)\s*(\d+)$/))) { point = +m[1]!; start({ msg: 'point', title: '', text: '', label: `Point ${point}` }); continue; }

    const c = cur as SermonDraft | null;
    if (isRef(line)) {
      if (c?.msg === 'verse' && !c.title) c.title = line;
      else if (c?.msg === 'topic' && c.title) add(c, line);
      else start({ msg: 'verse', title: line, text: '', label: point ? `Point ${point} · verse` : 'Verse' });
      continue;
    }
    if (c && c.msg !== 'text' && !c.title && !(c.msg === 'verse' && isQuote(line))) { c.title = line; continue; }
    if (c && (c.msg === 'topic' || c.msg === 'point' || (c.msg === 'verse' && (!c.text || !isQuote(line))))) { add(c, line); continue; }
    if (c?.msg === 'text' && !shouty(line)) { add(c, line); continue; }
    // Something on its own: a heading in capitals, or a sentence of the pastor.
    if (shouty(line)) start({ msg: 'text', title: line, text: '', label: 'Heading' });
    else start({ msg: 'text', title: '', text: line, label: 'Text' });
  }
  return out.filter((d) => d.title.trim() || d.text.trim());
}
