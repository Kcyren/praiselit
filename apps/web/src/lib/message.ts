/**
 * The Message: the pastor's own section of a lineup (topic, points, Bible verses), apart from the songs.
 * Each entry is a lineup item with `msg`; together they show as one section, whatever song comes last.
 */
import { uid, type FolderItem } from './db';
import type { DeckSlide } from './sets';

export type MsgKind = NonNullable<FolderItem['msg']>;

export const MSG_KINDS: { kind: MsgKind; label: string; hint: string; heading: string; words: string }[] = [
  { kind: 'topic', label: 'Topic', hint: 'The title of the message', heading: 'e.g. Faith that moves', words: 'A short line under it (optional)' },
  { kind: 'point', label: 'Point', hint: 'One point on one slide', heading: 'e.g. 1. Trust God first', words: 'Details, one line each (optional)' },
  { kind: 'verse', label: 'Bible verse', hint: 'Type John 3:16 and the words come in', heading: 'e.g. John 3:16', words: 'The words of the verse' },
  { kind: 'text', label: 'Text', hint: 'Anything else: a quote, a prayer', heading: 'Heading (optional)', words: 'The words on the slide' },
];
export const msgLabel = (k?: MsgKind) => MSG_KINDS.find((x) => x.kind === k)?.label ?? 'Text';

export const isMessage = (i?: Pick<FolderItem, 'msg'>) => !!i?.msg;

export interface MessageDraft { msg: MsgKind; title: string; text: string }

export const messageItem = (d: MessageDraft): FolderItem => ({ uid: uid(), kind: 'note', msg: d.msg, title: d.title.trim(), text: d.text.trim() });

/** An entry that came over the network from the pastor's phone: only what we expect, at a sane size. */
export function readDraft(v: unknown): MessageDraft | null {
  const d = v as Partial<MessageDraft> | null;
  if (!d || typeof d.title !== 'string' || typeof d.text !== 'string' || !MSG_KINDS.some((k) => k.kind === d.msg)) return null;
  const out = { msg: d.msg!, title: d.title.slice(0, 200), text: d.text.slice(0, 6000) };
  return out.title.trim() || out.text.trim() ? out : null;
}

/** Put an entry in the Message: after `afterUid` when that's a message entry, else at its end. No message yet: a new section at the end. */
export function insertMessage(items: FolderItem[], item: FolderItem, afterUid?: string): FolderItem[] {
  let at = items.findIndex((i) => i.uid === afterUid && isMessage(i));
  if (at < 0) items.forEach((i, k) => { if (isMessage(i)) at = k; });
  if (at < 0) at = items.length - 1;
  return [...items.slice(0, at + 1), item, ...items.slice(at + 1)];
}

/**
 * Many entries at once (pasted sermon notes), in order: after the Message's last entry, or in place of
 * all of it (`replace`). With no Message yet they make a new section at the end.
 */
export function addToMessage(items: FolderItem[], drafts: MessageDraft[], replace: boolean): FolderItem[] {
  let list = items;
  let after: string | undefined;
  if (replace && items.some(isMessage)) {
    const at = items.findIndex(isMessage);
    // Keep the place of the Message: the new entries go where the old ones started.
    const placeholder: FolderItem = { uid: uid(), kind: 'note', msg: 'text', title: '', text: '' };
    list = [...items.slice(0, at), placeholder, ...items.slice(at).filter((i) => !isMessage(i))];
    after = placeholder.uid;
    for (const d of drafts) { const it = messageItem(d); list = insertMessage(list, it, after); after = it.uid; }
    return list.filter((i) => i !== placeholder);
  }
  for (const d of drafts) { const it = messageItem(d); list = insertMessage(list, it, after); after = it.uid; }
  return list;
}

/** Where a song or service item goes when it has no better place: before the message. */
export function beforeMessage(items: FolderItem[]): number {
  const k = items.findIndex(isMessage);
  return k < 0 ? items.length : k;
}

export interface LineupBlock {
  /** Its first item and how many items it has (a song is 1, the message is all its entries). */
  first: number;
  count: number;
  message: boolean;
}

/** The lineup as people see it: every song or service item, and the Message as one. */
export function lineupBlocks(items: Pick<FolderItem, 'msg'>[]): LineupBlock[] {
  const out: LineupBlock[] = [];
  items.forEach((i, k) => {
    const last = out[out.length - 1];
    if (isMessage(i) && last?.message) last.count++;
    else out.push({ first: k, count: 1, message: isMessage(i) });
  });
  return out;
}
export const blockAt = (blocks: LineupBlock[], item: number) => blocks.findIndex((b) => item >= b.first && item < b.first + b.count);

/** A number that is the same for every slide of one song, or of the whole message. */
export const sectionOf = (items: Pick<FolderItem, 'msg'>[], item: number): number => {
  let k = item;
  if (isMessage(items[k])) while (k > 0 && isMessage(items[k - 1])) k--;
  return k;
};

const MAX_LINES = 6, MAX_CHARS = 210;

/** Cut a long line at a sentence, a comma or at least a space. */
function cutLine(line: string): string[] {
  if (line.length <= MAX_CHARS) return [line];
  const part = line.slice(0, MAX_CHARS);
  const at = Math.max(...['. ', '; ', '? ', '! ', ': '].map((s) => part.lastIndexOf(s) + 1));
  const comma = part.lastIndexOf(', ') + 1, space = part.lastIndexOf(' ');
  const cut = at > MAX_CHARS * 0.4 ? at : comma > MAX_CHARS * 0.4 ? comma : space > 0 ? space : MAX_CHARS;
  return [line.slice(0, cut).trim(), ...cutLine(line.slice(cut).trim())];
}

/** The slides of one entry: as many words as people can read from the back, the rest on the next slide. */
export function messageSlides(i: Pick<FolderItem, 'msg' | 'title' | 'text'>, itemIndex: number): DeckSlide[] {
  const groups: string[][] = [[]];
  let size = 0;
  for (const l of (i.text ?? '').split('\n').map((x) => x.trim()).filter(Boolean).flatMap(cutLine)) {
    const g = groups[groups.length - 1]!;
    if (g.length && (g.length >= MAX_LINES || size + l.length > MAX_CHARS)) { groups.push([l]); size = l.length; }
    else { g.push(l); size += l.length; }
  }
  const title = i.title ?? '';
  return groups.map((lines, k) => ({
    kind: 'note' as const,
    title: groups.length > 1 && title ? `${title} (${k + 1}/${groups.length})` : title,
    lines, itemIndex,
    // Read from the back row: bigger than a normal text slide.
    fontScale: i.msg === 'topic' ? 1.3 : 1.2,
  }));
}

const plainTitle = (t = '') => t.replace(/\s*\(\d+\/\d+\)$/, '');

/**
 * After the slides were changed in the slide editor: the message entries follow (words, order, removed ones),
 * so the lineup, LIVE and the pastor's phone show the same thing as the slides.
 */
export function syncMessage(items: FolderItem[], deck: DeckSlide[]): { items: FolderItem[]; deck: DeckSlide[] } {
  if (!items.some(isMessage)) return { items, deck };
  const slides = new Map<number, DeckSlide[]>();
  for (const s of deck) if (isMessage(items[s.itemIndex])) slides.set(s.itemIndex, [...(slides.get(s.itemIndex) ?? []), s]);
  const order = [...slides.keys()];
  const entry = (k: number): FolderItem => {
    const i = items[k]!, notes = slides.get(k)!.filter((s) => s.kind === 'note');
    if (!notes.length) return i;
    const auto = messageSlides(i, k);
    if (auto.length === notes.length && auto.every((a, n) => a.title === notes[n]!.title && a.lines.join('\n') === notes[n]!.lines.join('\n'))) return i;
    const { pageId: _p, ...rest } = i;
    return { ...rest, title: plainTitle(notes[0]!.title), text: notes.flatMap((s) => s.lines).filter((l) => l.trim()).join('\n') };
  };
  // Message places are refilled in the order of the slides; entries without slides are gone.
  const from: number[] = [], next: FolderItem[] = [];
  let n = 0;
  items.forEach((i, k) => {
    if (!isMessage(i)) { from.push(k); next.push(i); return; }
    const src = order[n++];
    if (src !== undefined) { from.push(src); next.push(entry(src)); }
  });
  if (next.length === items.length && next.every((i, k) => i === items[k])) return { items, deck };
  const to = new Map(from.map((k, at) => [k, at]));
  return { items: next, deck: deck.map((s) => (to.get(s.itemIndex) === s.itemIndex ? s : { ...s, itemIndex: to.get(s.itemIndex) ?? Math.min(s.itemIndex, Math.max(0, next.length - 1)) })) };
}
