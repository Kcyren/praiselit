/**
 * Hand-edited slides and the lineup they belong to.
 * Slides point at lineup items by position, so when songs are added, removed or reordered the slides
 * move with them. Songs added afterwards get automatic slides (see mergeDeck); nothing typed is lost.
 */
import type { Folder, FolderItem } from './db';
import { isMessage } from './message';
import type { DeckSlide } from './sets';

const sameContent = (a: FolderItem, b: FolderItem) =>
  a.songId === b.songId && a.kind === b.kind && a.title === b.title && a.text === b.text && a.msg === b.msg && a.perSlide === b.perSlide;

/** The lineup items that have slides in the edited deck (older lineups: all of them). */
export const deckItemIds = (f: Pick<Folder, 'items' | 'deckItems'>): string[] => f.deckItems ?? f.items.map((i) => i.uid);

/** The edited deck after the lineup changed to `items`. */
export function remapDeck(folder: Folder, items: FolderItem[]): Pick<Folder, 'deck' | 'deckItems'> {
  if (!folder.deck?.length) return {};
  const at = new Map(items.map((i, k) => [i.uid, k]));
  const known = new Set(deckItemIds(folder));
  // A different song, or a note with new words, gets fresh slides.
  const kept = new Set(folder.items.filter((i) => known.has(i.uid) && at.has(i.uid) && sameContent(i, items[at.get(i.uid)!]!)).map((i) => i.uid));
  const deck: DeckSlide[] = [];
  for (const s of folder.deck) {
    const item = folder.items[s.itemIndex];
    if (!item) deck.push({ ...s, itemIndex: Math.max(0, Math.min(items.length - 1, s.itemIndex)) });
    else if (kept.has(item.uid)) deck.push({ ...s, itemIndex: at.get(item.uid)! });
  }
  // Only when songs changed places: put the slides in the new order (each song's own slides stay in order).
  const was = folder.items.filter((i) => kept.has(i.uid)).map((i) => i.uid);
  const now = items.filter((i) => kept.has(i.uid)).map((i) => i.uid);
  if (was.join() !== now.join()) deck.sort((a, b) => a.itemIndex - b.itemIndex);
  return deck.length ? { deck, deckItems: [...kept] } : { deck: undefined, deckItems: undefined };
}

/** The edited slides, plus automatic slides for songs added since (in their place in the lineup). */
export function mergeDeck(folder: { deck?: DeckSlide[]; deckItems?: string[]; items?: FolderItem[] }, auto: DeckSlide[]): DeckSlide[] {
  const deck = folder.deck;
  if (!deck?.length) return auto;
  if (!folder.deckItems || !folder.items) return deck;
  const known = new Set(folder.deckItems);
  const added = folder.items.flatMap((i, k) => (known.has(i.uid) ? [] : [k]));
  if (!added.length) return deck;
  const out = [...deck];
  for (const k of added) {
    const slides = auto.filter((s) => s.itemIndex === k);
    if (!slides.length) continue;
    let pos = 0;
    out.forEach((s, n) => { if (s.itemIndex < k) pos = n + 1; });
    // A new message slide looks like the message slides around it (background, font…).
    const near = isMessage(folder.items[k]) ? [out[pos - 1], out[pos]].find((s) => s?.style && isMessage(folder.items![s.itemIndex])) : undefined;
    out.splice(pos, 0, ...(near ? slides.map((s) => ({ ...s, style: { ...near.style } })) : slides));
  }
  return out;
}
