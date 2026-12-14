/**
 * Songs typed straight into the slide editor: a title slide marked as a new song, plus the slides
 * after it (up to the next title slide), saved to My Songs as one song.
 */
import { matchHeader, resolveSectionType, sectionCode, sectionLabel, type SectionType, type SongRecord } from '@psalter/core';
import type { DeckSlide } from './sets';

export type DraftSong = NonNullable<DeckSlide['song']>;

/** The parts a slide can be (in the order a song usually runs). */
export const PARTS: { type: SectionType; label: string; numbered: boolean }[] = [
  { type: 'intro', label: 'Intro', numbered: false },
  { type: 'verse', label: 'Verse', numbered: true },
  { type: 'pre-chorus', label: 'Pre-Chorus', numbered: true },
  { type: 'chorus', label: 'Chorus', numbered: false },
  { type: 'bridge', label: 'Bridge', numbered: true },
  { type: 'tag', label: 'Tag', numbered: false },
  { type: 'interlude', label: 'Interlude', numbered: false },
  { type: 'instrumental', label: 'Instrumental', numbered: false },
  { type: 'ending', label: 'Ending', numbered: false },
  { type: 'outro', label: 'Outro', numbered: false },
];

export interface Part {
  type: SectionType;
  number?: number;
}

/** "Verse 2" → verse 2; "Chorus" → chorus; anything else (e.g. "Custom") → undefined. */
export function partOf(s: DeckSlide): Part | undefined {
  const m = /^(.*?)\s*(\d+)?$/.exec((s.label ?? '').trim());
  const type = m?.[1] ? resolveSectionType(m[1]) : undefined;
  if (!type || type === 'other') return undefined;
  return { type, number: m?.[2] ? Number(m[2]) : PARTS.find((p) => p.type === type)?.numbered ? 1 : undefined };
}

/** Where slide k sits in its part: a long verse runs over several slides in a row (1 of 2, 2 of 2…). */
export function partRun(deck: DeckSlide[], k: number): { start: number; n: number; of: number } {
  const s = deck[k];
  if (s?.kind !== 'lyrics' || !s.label) return { start: k, n: 1, of: 1 };
  const same = (d?: DeckSlide) => d?.kind === 'lyrics' && d.itemIndex === s.itemIndex && d.label === s.label && (d.sectionCode === s.sectionCode || !/^P\d/.test(s.sectionCode ?? ''));
  let start = k, end = k;
  while (same(deck[start - 1])) start--;
  while (same(deck[end + 1])) end++;
  return { start, n: k - start + 1, of: end - start + 1 };
}

/** The part's name. Parts nobody named yet are "Part 1", "Part 2"… */
export function partLabel(s: Pick<DeckSlide, 'label' | 'sectionCode'>): string {
  const n = s.label === 'Part' ? /^P(\d+)$/.exec(s.sectionCode ?? '') : null;
  return n ? `Part ${n[1]}` : s.label ?? '';
}

/** "Verse 1", or "Verse 1 (continued)" on its next slides. */
export function slidePartName(deck: DeckSlide[], k: number): string {
  const s = deck[k];
  if (!s?.label || s.label === 'Custom') return '';
  return partRun(deck, k).n > 1 ? `${partLabel(s)} (continued)` : partLabel(s);
}

/** A part with a name of its own ("Altar call" → AC). */
export function customPart(name: string): Pick<DeckSlide, 'label' | 'sectionCode'> {
  const label = name.trim().slice(0, 30);
  const p = partOf({ label } as DeckSlide);
  if (p) return partFields(p);
  return { label, sectionCode: label.split(/\s+/).map((w) => w[0]!.toUpperCase()).join('').slice(0, 3) };
}

/**
 * Part names typed or pasted with the words ("Verse 2", "[Chorus]", "Bridge:") become the slide's part,
 * and each new name starts a new slide. No names in the words: one slide, unchanged.
 */
export function readParts(slide: DeckSlide, lines: string[]): DeckSlide[] {
  const out: DeckSlide[] = [];
  let cur: DeckSlide = { ...slide, lines: [] };
  let named = false;
  const hasWords = (s: DeckSlide) => s.lines.some((l) => l.trim());
  for (const line of lines) {
    const h = matchHeader(line);
    if (!h) {
      cur.lines.push(line);
      continue;
    }
    if (hasWords(cur) || named) {
      out.push(cur);
      cur = { ...slide, lines: [], credit: undefined, notes: undefined };
    }
    const m = /^\{([a-z-]+)(?: (\d+))?\}$/.exec(h.directive);
    Object.assign(cur, customPart(`${m?.[1] ?? ''}${m?.[2] ? ` ${m[2]}` : ''}`));
    named = true;
  }
  out.push(cur);
  if (!named) return [{ ...slide, lines }];
  // Empty rows left around the names.
  return out.map((s) => {
    const l = [...s.lines];
    while (l.length > 1 && !l[0]!.trim()) l.shift();
    while (l.length > 1 && !l[l.length - 1]!.trim()) l.pop();
    return { ...s, lines: l.length ? l : [''] };
  });
}

const plain = (lines: string[]) => lines.map((l) => (l.split('\n').pop() ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()).filter(Boolean);
/** The part these words already have somewhere else (the same chorus typed again, or the song's own verse). */
export function knownPart(lines: string[], others: { label?: string; sectionCode?: string; lines: string[] }[]): Pick<DeckSlide, 'label' | 'sectionCode'> | undefined {
  const a = plain(lines);
  if (!a.length) return undefined;
  const hit = others.find((o) => {
    if (!o.label || !o.sectionCode || o.sectionCode === '+') return false;
    const b = plain(o.lines);
    return b.length > 0 && (b.join(' ').includes(a.join(' ')) || (a[0] === b[0] && a[0]!.length > 8));
  });
  return hit && { label: hit.label, sectionCode: hit.sectionCode };
}

export const partKey = (p: Part) => `${p.type}${p.number ?? ''}`;
export const partName = (p: Part) => sectionLabel(p.type, p.number);
/** Slide fields for a part (what shows on the badge: V1, C, PC…). */
export const partFields = (p: Part): Pick<DeckSlide, 'label' | 'sectionCode'> => ({ label: partName(p), sectionCode: sectionCode(p.type, p.number) });

/** [start, end) of the song a slide belongs to, if it sits under a title slide marked as a new song. */
export function draftGroup(deck: DeckSlide[], i: number): { start: number; end: number; song: DraftSong } | undefined {
  let start = Math.min(i, deck.length - 1);
  while (start >= 0 && deck[start]!.kind !== 'title') start--;
  const song = deck[start]?.song;
  if (start < 0 || !song) return undefined;
  let end = start + 1;
  // A service item (offering) or the Message after the song is not part of the song.
  const other = (s: DeckSlide) => s.kind === 'note' && s.itemIndex !== deck[start]!.itemIndex;
  while (end < deck.length && deck[end]!.kind !== 'title' && !other(deck[end]!)) end++;
  return Math.min(i, deck.length - 1) < end ? { start, end, song } : undefined;
}

/** The next part for a new slide added to a song: the verse after the last one. */
export function nextVerse(slides: DeckSlide[]): Part {
  const n = slides.reduce((m, s) => { const p = partOf(s); return p?.type === 'verse' ? Math.max(m, p.number ?? 1) : m; }, 0);
  return { type: 'verse', number: n + 1 };
}

/** ChordPro words for the song (a repeated part is written once; the order goes in the arrangement). */
export function songFromSlides(slides: DeckSlide[]): { body: string; arrangement?: string } {
  const sections: { key: string; part: Part; lines: string[] }[] = [];
  const order: string[] = [];
  let prev: { key: string; part: Part; firstTime: boolean } | undefined;
  let repeated = false;
  for (const s of slides) {
    if (s.kind !== 'lyrics' && s.kind !== 'note') continue;
    const lines = s.lines.map((l) => (l.includes('\n') ? l.split('\n').pop()! : l)).map((l) => l.trim()).filter(Boolean);
    // A slide with no part continues the part before it (or starts verse 1).
    const part = partOf(s) ?? prev?.part ?? { type: 'verse' as const, number: 1 };
    const key = partKey(part);
    if (key === prev?.key) {
      // The same part split over several slides: one section (unless it's a repeat of an earlier one).
      if (prev.firstTime) sections[sections.length - 1]!.lines.push(...lines);
      continue;
    }
    order.push(key);
    const firstTime = !sections.some((x) => x.key === key);
    prev = { key, part, firstTime };
    if (firstTime) sections.push({ key, part, lines });
    else repeated = true;
  }
  // Parts with no words yet aren't written (the song saves again once they're typed).
  const filled = sections.filter((x) => x.lines.length);
  const body = filled
    .map(({ part, lines }) => [`{${part.type}${part.number && PARTS.find((p) => p.type === part.type)?.numbered ? ` ${part.number}` : ''}}`, ...lines].join('\n'))
    .join('\n\n');
  const codes = order.flatMap((k) => { const x = filled.find((f) => f.key === k); return x ? [sectionCode(x.part.type, x.part.number)] : []; });
  return { body, arrangement: repeated ? codes.join(', ') : undefined };
}

/** The My Songs record for a draft song (keeps anything else already saved on it). */
export function draftRecord(deck: DeckSlide[], start: number, existing?: SongRecord): SongRecord | undefined {
  const g = draftGroup(deck, start);
  if (!g) return undefined;
  const t = deck[g.start]!;
  const { body, arrangement } = songFromSlides(deck.slice(g.start + 1, g.end));
  return {
    ...existing,
    id: g.song.id,
    title: (t.title ?? '').trim() || 'Untitled song',
    artist: (t.subtitle ?? '').trim(),
    type: g.song.type,
    language: g.song.language,
    key: existing?.key ?? 'G',
    body,
    arrangement,
    source: 'mine',
    updatedAt: existing?.updatedAt ?? new Date().toISOString(),
  } as SongRecord;
}

/** True when saving would change the stored song. */
export function draftChanged(a: SongRecord, b: SongRecord | undefined): boolean {
  return !b || a.title !== b.title || a.artist !== b.artist || a.body !== b.body || a.type !== b.type || a.language !== b.language || (a.arrangement ?? '') !== (b.arrangement ?? '');
}
