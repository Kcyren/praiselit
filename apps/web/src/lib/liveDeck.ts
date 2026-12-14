/**
 * The slides in LIVE: always the same ones as in the slide editor and Present (edited by hand or automatic).
 * The leader steps through them one by one; every slide also knows which part of the song it is, so musicians' chord charts and
 * older followers (who only know "song 2, chorus") stay in step.
 */
import type { ParsedSong, SongRecord } from '@psalter/core';
import { slideCredit } from './credits';
import { partLabel } from './songSlides';
import { buildDeck, effectiveDeck, resolveItems, type DeckSlide, type ResolvedItem, type SlideStyle } from './sets';
import type { Folder } from './db';
import type { LivePos } from './live';

export interface LivePart {
  item: number;
  section: number;
  title: boolean;
  slide: DeckSlide;
}

/** The slides people see (no hidden slides, no private notes). Undefined = the lineup has nothing to show. */
export function liveDeck(folder: Folder, byId: Map<string, SongRecord>, style: SlideStyle, ccli?: string): DeckSlide[] | undefined {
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
      // Automatic slides know their part exactly (a chorus written twice in a row).
      if (slide.section !== undefined && sections[slide.section]?.code === slide.sectionCode) section = slide.section;
      else if (slide.sectionCode !== prev?.code) {
        const after = sections.findIndex((s, i) => s.code === slide.sectionCode && (!prev || i > prev.section));
        const any = after >= 0 ? after : sections.findIndex((s) => s.code === slide.sectionCode);
        if (any >= 0) section = any;
        // A part named in the slide editor only: it's still the same place in the song.
        else if (slide.section !== undefined && sections[slide.section]) section = slide.section;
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

/** The slide to go to from a song that has none: the nearest one after (or before) it. */
export function slideNear(parts: LivePart[], item: number, d: 1 | -1): number {
  if (d === 1) return parts.findIndex((p) => p.item > item);
  for (let i = parts.length - 1; i >= 0; i--) if (parts[i]!.item < item) return i;
  return -1;
}

/** The move to one slide. */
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

/** The part on the screen now, if it's one that can be repeated. */
export function partNow(list: RepeatPart[], pos: LivePos, slide: DeckSlide | undefined): RepeatPart | undefined {
  if (pos.loop || (slide ? slide.kind !== 'lyrics' : pos.title)) return undefined;
  return slide
    ? list.find((r) => r.code === slide.sectionCode && r.label === partLabel(slide))
    : list.find((r) => r.move.section === pos.section);
}

/** The message everyone gets with the jump: "↺ REPEAT CHORUS", "↺ BACK TO VERSE 1", "→ GO TO BRIDGE". */
export function cueText(r: RepeatPart, now: RepeatPart | undefined, pos: LivePos, at: number): string {
  if (r === now) return `↺ REPEAT ${r.label.toUpperCase()}`;
  const ahead = r.move.slide !== undefined && at >= 0 ? r.move.slide > at : (r.move.section ?? 0) > pos.section || !!pos.title;
  return `${ahead ? '→ GO TO' : '↺ BACK TO'} ${r.label.toUpperCase()}`;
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
      add(s.sectionCode, partLabel(s), moveTo(parts, i)!);
    });
    if (out.length) return out;
  }
  parsed?.sections.forEach((s, section) => add(s.unnamed ? `${section + 1}` : s.code, s.unnamed ? `Part ${section + 1}` : s.label, { item, section, title: false, black: false }));
  return out;
}
