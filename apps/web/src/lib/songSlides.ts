/**
 * Songs typed straight into the slide editor: a title slide marked as a new song, plus the slides
 * after it (up to the next title slide), saved to My Songs as one song.
 */
import { resolveSectionType, sectionCode, sectionLabel, type SectionType, type SongRecord } from '@psalter/core';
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
  while (end < deck.length && deck[end]!.kind !== 'title') end++;
  return { start, end, song };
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
