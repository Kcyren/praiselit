/**
 * Live with hand-edited slides. The leader steps through the edited slides exactly as they are in the
 * slide editor; every slide also knows which part of the song it is, so musicians' chord charts and
 * older followers (who only know "song 2, chorus") stay in step.
 */
import type { ParsedSong, SongRecord } from '@psalter/core';
import { slideCredit } from './credits';
import { buildDeck, effectiveDeck, resolveItems, type DeckSlide, type ResolvedItem, type SlideStyle } from './sets';
import type { Folder } from './db';
import type { LivePos } from './live';

export interface LivePart {
  item: number;
  section: number;
  title: boolean;
  slide: DeckSlide;
}

/** The slides people see for an edited lineup (no hidden slides, no private notes). Undefined = not edited. */
export function editedDeck(folder: Folder, byId: Map<string, SongRecord>, style: SlideStyle, ccli?: string): DeckSlide[] | undefined {
  if (!folder.deck?.length) return undefined;
  const auto = buildDeck(resolveItems(folder.items, byId), style, (s) => slideCredit(s, ccli));
  const deck = effectiveDeck(folder, auto).map(({ notes: _n, song: _s, hidden: _h, ...s }) => s);
  return deck.length ? deck : undefined;
}

/** Which song part each slide shows. */
export function liveParts(deck: DeckSlide[] | undefined, resolved: ResolvedItem[]): LivePart[] {
  if (!deck) return [];
  const last = new Map<number, { section: number; code?: string }>();
  return deck.map((slide) => {
    const item = slide.itemIndex;
    const sections = resolved[item]?.parsed?.sections ?? [];
    const prev = last.get(item);
    let section = prev?.section ?? 0;
    if (slide.kind === 'lyrics' && slide.sectionCode) {
      if (slide.sectionCode !== prev?.code) {
        const after = sections.findIndex((s, i) => s.code === slide.sectionCode && (!prev || i > prev.section));
        const any = after >= 0 ? after : sections.findIndex((s) => s.code === slide.sectionCode);
        if (any >= 0) section = any;
      }
      last.set(item, { section, code: slide.sectionCode });
    }
    return { item, section, title: slide.kind === 'title', slide };
  });
}

/** The slide for a live position (also when only the song and part are known). -1 = this song has no slides. */
export function slideAt(parts: LivePart[], pos: LivePos): number {
  const here = pos.slide === undefined ? undefined : parts[pos.slide];
  if (here && here.item === pos.item && here.section === pos.section && here.title === !!pos.title) return pos.slide!;
  const tries: ((p: LivePart) => boolean)[] = [
    (p) => p.section === pos.section && p.title === !!pos.title,
    (p) => p.section === pos.section && !p.title,
    () => true,
  ];
  for (const f of tries) {
    const i = parts.findIndex((p) => p.item === pos.item && f(p));
    if (i >= 0) return i;
  }
  return -1;
}

/** The move to one slide of the edited deck. */
export function moveTo(parts: LivePart[], i: number): Partial<LivePos> | undefined {
  const p = parts[i];
  return p && { item: p.item, section: p.section, title: p.title, slide: i, black: false };
}

/** The words on a slide, without chord rows. */
export function slideWords(s: DeckSlide | undefined): string[] {
  if (!s) return [];
  if (s.kind === 'title') return [s.title ?? ''];
  return [...(s.kind === 'note' && s.title ? [s.title] : []), ...s.lines.map((l) => l.split('\n').pop()!)].filter((l) => l.trim());
}

export interface RepeatPart {
  code: string;
  label: string;
  /** Where to go. */
  move: Partial<LivePos>;
  chorus: boolean;
}

/** The parts of a song that can be repeated, once each, in song order (V1, PC, C, V2…). */
export function repeatParts(item: number, parsed: ParsedSong | undefined, parts: LivePart[]): RepeatPart[] {
  const out: RepeatPart[] = [];
  const add = (code: string, label: string, move: Partial<LivePos>) => {
    if (!out.some((x) => x.code === code && x.label === label)) out.push({ code, label, move, chorus: /^C/.test(code) && /chorus|koro|refrain/i.test(label) });
  };
  if (parts.length) {
    parts.forEach((p, i) => {
      const s = p.slide;
      if (p.item !== item || s.kind !== 'lyrics' || !s.sectionCode || s.sectionCode === '+' || !s.label) return;
      add(s.sectionCode, s.label, moveTo(parts, i)!);
    });
    if (out.length) return out;
  }
  parsed?.sections.forEach((s, section) => add(s.unnamed ? `${section + 1}` : s.code, s.unnamed ? `Part ${section + 1}` : s.label, { item, section, title: false, black: false }));
  return out;
}
