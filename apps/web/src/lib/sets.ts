/** Set lists ("folders"): stored on-device in IndexedDB. */
import { create } from 'zustand';
import {
  buildSlides, isLooseChord, parseChordPro, transposeChord, transposeKey, transposeSong, type ParsedSong, type SongRecord,
} from '@psalter/core';
import { db, uid, type Folder, type FolderItem } from './db';
import { renderDesign } from './designs';
import { renderLoopStill, type LoopParams } from './loops';
import { chunkLines, usePages } from './pages';
import { mergeDeck, remapDeck } from './deckSync';
import { messageSlides } from './message';
import { useLibrary } from './library';
import { onOthers, tellOthers } from './sync';

/** Whether the last change is safely stored on this device. */
export type SaveState = 'saved' | 'saving' | 'error';

/** A row of chords above the words, moved to another key; each chord stays above its word. */
function shiftChordRow(row: string, steps: number, key?: string): string {
  let out = '';
  for (const m of row.matchAll(/\S+/g)) {
    const gap = Math.max(out ? 1 : 0, m.index - out.length);
    out += ' '.repeat(gap) + (isLooseChord(m[0]) ? transposeChord(m[0], steps, key) : m[0]);
  }
  return out;
}

/** A change applied to a lineup. Changing the songs keeps the hand-edited slides with their songs. */
function applyPatch(cur: Folder, patch: Partial<Folder>): Folder {
  const next: Folder = { ...cur, ...patch, updatedAt: new Date().toISOString() };
  if (patch.items && !('deck' in patch) && cur.deck?.length) {
    const inStep = cur.deckSig === itemsSignature(cur.items);
    Object.assign(next, remapDeck(cur, patch.items));
    // A new key also changes the chords written on the edited slides.
    const was = new Map(cur.items.map((i) => [i.uid, i.transpose ?? 0]));
    next.deck = next.deck?.map((s) => {
      const i = patch.items![s.itemIndex], steps = i && was.has(i.uid) ? (i.transpose ?? 0) - was.get(i.uid)! : 0;
      if (!steps || !s.lines.some((l) => l.includes('\n'))) return s;
      const song = i!.songId ? useLibrary.getState().byId.get(i!.songId) : undefined, key = song && transposeKey(song.key, i!.transpose ?? 0);
      return { ...s, lines: s.lines.map((l) => { const at = l.indexOf('\n'); return at < 0 ? l : shiftChordRow(l.slice(0, at), steps, key) + l.slice(at); }) };
    });
    if (!next.deck) next.deckSig = undefined;
    else if (inStep) next.deckSig = itemsSignature(patch.items);
  }
  // Slides just saved from the editor cover every song in the lineup.
  if ('deck' in patch) next.deckItems = patch.deck?.length ? next.items.map((i) => i.uid) : undefined;
  return next;
}

/** Writes still going to disk, per lineup (a lineup isn't re-read in the middle of them). */
const writing = new Map<string, number>();

interface SetsState {
  loaded: boolean;
  saveState: SaveState;
  /** Read one lineup again (another window changed it). */
  reload: (id: string) => Promise<void>;
  sets: Folder[];
  load: () => Promise<void>;
  create: (name: string, opts?: { scheduledAt?: string; items?: FolderItem[]; service?: string; autoStart?: boolean }) => Promise<Folder>;
  update: (id: string, patch: Partial<Folder>) => Promise<void>;
  updateItems: (id: string, fn: (items: FolderItem[]) => FolderItem[]) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** Copy a lineup. nextWeek: same name, date moved 7 days later (or next Sunday). */
  duplicate: (id: string, opts?: { nextWeek?: boolean }) => Promise<Folder | undefined>;
}

export const useSets = create<SetsState>()((set, get) => ({
  loaded: false,
  saveState: 'saved',
  sets: [],
  load: async () => {
    const sets = await db.folders.orderBy('updatedAt').reverse().toArray();
    set({ sets, loaded: true });
  },
  create: async (name, opts) => {
    const now = new Date().toISOString();
    const folder: Folder = { id: uid(), name, service: opts?.service, scheduledAt: opts?.scheduledAt, autoStart: opts?.autoStart, items: opts?.items ?? [], createdAt: now, updatedAt: now };
    await db.folders.put(folder);
    set({ sets: [folder, ...get().sets] });
    tellOthers({ what: 'lineup', id: folder.id });
    return folder;
  },
  update: async (id, patch) => {
    const cur = get().sets.find((s) => s.id === id);
    if (!cur) return;
    // On screen first, then to disk: quick changes one after another all build on the latest lineup.
    const next = applyPatch(cur, patch);
    set({ sets: get().sets.map((s) => (s.id === id ? next : s)), saveState: 'saving' });
    writing.set(id, (writing.get(id) ?? 0) + 1);
    const { updatedAt } = next;
    const change: Partial<Folder> = { ...patch, updatedAt };
    if (patch.items || 'deck' in patch) Object.assign(change, { deck: next.deck, deckSig: next.deckSig, deckItems: next.deckItems });
    let ok = true;
    try {
      // Only what changed is written, so another open window's changes to this lineup are kept.
      await db.transaction('rw', db.folders, async () => {
        const disk = await db.folders.get(id);
        await db.folders.put({ ...(disk ?? next), ...change });
      });
      tellOthers({ what: 'lineup', id });
    } catch (e) {
      ok = false;
      console.error('Lineup could not be saved:', e);
    }
    const left = (writing.get(id) ?? 1) - 1;
    if (left > 0) writing.set(id, left);
    else writing.delete(id);
    if (!ok) set({ saveState: 'error' });
    else if (!writing.size && get().saveState === 'saving') set({ saveState: 'saved' });
  },
  reload: async (id) => {
    if (writing.has(id)) return void setTimeout(() => void get().reload(id), 120);
    const disk = await db.folders.get(id);
    if (writing.has(id) || !get().loaded) return;
    const has = get().sets.some((s) => s.id === id);
    if (!disk) set({ sets: get().sets.filter((s) => s.id !== id) });
    else set({ sets: has ? get().sets.map((s) => (s.id === id ? disk : s)) : [disk, ...get().sets] });
  },
  updateItems: async (id, fn) => {
    const cur = get().sets.find((s) => s.id === id);
    if (cur) await get().update(id, { items: fn(cur.items) });
  },
  remove: async (id) => {
    await db.folders.delete(id);
    set({ sets: get().sets.filter((s) => s.id !== id) });
    tellOthers({ what: 'lineup', id });
  },
  duplicate: async (id, opts) => {
    const cur = get().sets.find((s) => s.id === id);
    if (!cur) return undefined;
    const items = cur.items.map((i) => ({ ...i, uid: uid() }));
    if (opts?.nextWeek) {
      return get().create(cur.name, { items, service: cur.service, autoStart: cur.autoStart, scheduledAt: weekAfter(cur.scheduledAt) });
    }
    return get().create(`${cur.name} (copy)`, { items, service: cur.service, autoStart: cur.autoStart, scheduledAt: cur.scheduledAt });
  },
}));

onOthers((m) => {
  if (m.what === 'lineup') void useSets.getState().reload(m.id);
});

const pad2 = (n: number) => String(n).padStart(2, '0');
/** Local "YYYY-MM-DDTHH:mm" for a date-time picker. */
export function toLocalInput(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** The same time one week later (or next Sunday 9:00 when there is no date). Never in the past. */
export function weekAfter(scheduledAt?: string): string {
  const m = scheduledAt ? /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(scheduledAt) : null;
  const now = new Date();
  if (!m) {
    const d = new Date();
    d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
    d.setHours(9, 0, 0, 0);
    return toLocalInput(d);
  }
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  do d.setDate(d.getDate() + 7);
  while (d < now);
  return toLocalInput(d);
}

export function songItem(songId: string): FolderItem {
  return { uid: uid(), kind: 'song', songId, transpose: 0, showChords: true };
}

export function noteItem(title: string, text = '', minutes?: number): FolderItem {
  return { uid: uid(), kind: 'note', title, text, minutes };
}

/** A lineup item linked to a saved slide page (keeps a copy in case the page is deleted or shared). */
export function pageItem(page: { id: string; title: string; text: string; perSlide: number }): FolderItem {
  return { uid: uid(), kind: 'note', pageId: page.id, title: page.title, text: page.text, perSlide: page.perSlide };
}

/** A note item with its linked page's current content applied. */
export function liveNote(item: FolderItem): FolderItem {
  const page = item.pageId ? usePages.getState().byId.get(item.pageId) : undefined;
  return page ? { ...item, title: page.title, text: page.text, perSlide: page.perSlide } : item;
}

export const NOTE_PRESETS = ['Welcome', 'Opening Prayer', 'Scripture Reading', 'Announcements', 'Offering', 'Sermon', 'Communion', 'Altar Call', 'Benediction'];

export interface ResolvedItem {
  item: FolderItem;
  song?: SongRecord;
  parsed?: ParsedSong;
  key?: string;
}

/** Song items with their transposed, parsed content. */
export function resolveItems(items: FolderItem[], byId: Map<string, SongRecord>): ResolvedItem[] {
  return items.map((item) => {
    if (item.kind === 'note') return { item: liveNote(item) };
    if (item.kind !== 'song' || !item.songId) return { item };
    const song = byId.get(item.songId);
    if (!song) return { item };
    const p = parseChordPro(song.body);
    p.meta.key ??= song.key;
    p.meta.arrangement ??= song.arrangement;
    const t = item.transpose ?? 0;
    return { item, song, parsed: transposeSong(p, t), key: transposeKey(song.key, t) };
  });
}

// ---------------- Slides ----------------

export type SlideBackground =
  | { kind: 'color'; color: string }
  | { kind: 'gradient'; from: string; to: string; angle: number }
  | { kind: 'image'; dataUrl: string }
  /** Built-in artistic design drawn on canvas (see designs.ts). */
  | { kind: 'design'; id: string }
  /** Motion loop drawn live (see loops.ts); its settings travel with it. */
  | { kind: 'loop'; id: string; params: LoopParams }
  /** A video from My backgrounds on this device (other devices show the still). */
  | { kind: 'video'; id: string; name?: string; thumb: string };

export interface SlideStyle {
  background: SlideBackground;
  /** Background transparency 0..0.9: fades the background towards `fade` colour for readability. */
  dim: number;
  /** Colour the background fades into (transparency). */
  fade?: 'black' | 'white';
  /** Different look for title/cover slides (mix themes). Unset fields fall back to the main style. */
  cover?: Partial<Omit<SlideStyle, 'cover'>>;
  /** Title slides: put the song name in a framed dark box (like a classic presentation cover). */
  titleBox?: boolean;
  /** Any font name: the built-in four, a common system font, or one installed on this device. */
  font: string;
  /** Point size on a 13.33in-wide slide. */
  fontSize: number;
  color: string;
  bold: boolean;
  shadow: boolean;
  uppercase: boolean;
  align: Align;
  valign: 'middle' | 'bottom';
  maxLines: number;
  titleSlides: boolean;
  blankBetween: boolean;
  includeChords: boolean;
  credits: boolean;
  /** How one slide changes to the next (like PowerPoint transitions). */
  transition?: SlideTransition;
  /** Transition length in ms (unset = the transition's own speed). */
  transitionMs?: number;
  italic?: boolean;
  underline?: boolean;
  /** Line height multiplier for the words (default 1.3). */
  lineSpacing?: number;
  /** How the words come in when a slide appears (Animations). */
  textAnim?: TextAnim;
  /** Animate the words all together or one line after another. */
  textAnimBy?: 'all' | 'line';
  /** Animation length in ms. */
  textAnimMs?: number;
  /** Wait before the words come in, in ms. */
  textAnimDelay?: number;
  /** The heading (title) box, when it is set apart from the rest of the slide. */
  head?: BoxLook;
  /** The words box (text under a heading, a subtitle, song words), when it is set apart. */
  body?: BoxLook;
}

/** A text box placed anywhere on a slide. Place and width are shares of the slide's width and height. */
/** Outline dashes, like PowerPoint's. */
export type Dash = 'solid' | 'dot' | 'dash' | 'dashdot' | 'long';
/** Shadow: down-right, straight below, all round, or inside the box. */
export type ShadowKind = 'br' | 'b' | 'c' | 'inner';
/** The look of a text box, shape or picture frame itself: fill, border, effects, turn and flip. */
export interface BoxDeco {
  /** Fill colour (unset: none). */
  fill?: string;
  /** Gradient fill: from `fill` to this colour, at this angle (degrees). */
  grad?: { to: string; angle: number };
  /** Outline colour and width in points (unset: no outline). */
  line?: string;
  lineW?: number;
  dash?: Dash;
  /** How see-through the fill is (0 = solid, 1 = clear). */
  clear?: number;
  /** Rounded corners (text boxes): a share of the shorter side. */
  radius?: number;
  shadow?: ShadowKind;
  shadowColor?: string;
  glow?: { color: string; size: number };
  /** Soft edges, in points. */
  soft?: number;
  /** A reflection below: how much of it shows (0.2 to 1). */
  reflect?: number;
  /** Turned this many degrees clockwise. */
  rot?: number;
  flipH?: boolean;
  flipV?: boolean;
  /** Locked: stays where it is (can't be moved, sized or turned by mistake). */
  locked?: boolean;
}

/** Turned and flipped: the CSS transform (or undefined when neither). */
export function decoTransform(d: BoxDeco): string | undefined {
  const t = [d.rot ? `rotate(${d.rot}deg)` : '', d.flipH || d.flipV ? `scale(${d.flipH ? -1 : 1}, ${d.flipV ? -1 : 1})` : ''].filter(Boolean).join(' ');
  return t || undefined;
}

/** Hex colour plus see-through share as rgba(). */
export function withAlpha(hex: string, clear = 0): string {
  if (!clear || !/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${Math.round((1 - clear) * 100) / 100})`;
}

/** Where words run in a text box: across, turned 90° or 270°, or one letter under another. */
export type TextDir = 'h' | 'v90' | 'v270' | 'stack';

export interface FreeBox extends Omit<BoxDeco, 'fill'> {
  /** Fill behind the whole box (unset: none). */
  fill?: string;
  /** Where the words run. */
  dir?: TextDir;
  id: string;
  text: string;
  x: number;
  y: number;
  w: number;
  /** Point size on a 13.33in-wide slide. */
  size: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
  align?: Align;
  font?: string;
  strike?: boolean;
  /** Highlight colour behind the words. */
  mark?: string;
  /** Lines highlighted and given a look of their own, by line. */
  looks?: (BoxLook | null)[];
  /** Words highlighted inside a line with a look of their own, by line. */
  spans?: (Span[] | null)[];
}

export type ShapeKind = 'rect' | 'round' | 'ellipse' | 'triangle' | 'arrow' | 'star' | 'line' | 'frame' | 'path' | 'icon';
/** A shape or picture frame on a slide. Place and size are shares of the slide's width and height. */
export interface SlideShape extends BoxDeco {
  id: string;
  kind: ShapeKind;
  x: number; y: number; w: number; h: number;
  /** Library shapes: the outline as an SVG path in a 100 × 100 box (`open`: a line, not filled). Icons: in a 24 × 24 box, drawn as lines. */
  d?: string;
  open?: boolean;
  /** Its name in the shape or icon library. */
  name?: string;
  /** Lines and arrows: arrow heads at the start and end. */
  head?: 'none' | 'arrow' | 'dot';
  tail?: 'none' | 'arrow' | 'dot';
  /** A picture inside (frames, rectangles, rounded rectangles, circles). */
  image?: string;
  /** The picture fills the frame (cut to fit) or shows whole. */
  fit?: 'cover' | 'contain';
  /** In front of the words (unset: behind them). */
  front?: boolean;
  /** The picture's own width ÷ height. */
  ar?: number;
  /** The part of the picture shown: shares cut off its left, top, right and bottom. Resizing keeps the
   *  picture's shape (it gets smaller or bigger); cropping trims its edges. */
  crop?: [number, number, number, number];
}
/** Shapes that can hold a picture. */
export const holdsPicture = (k: ShapeKind) => k === 'frame' || k === 'rect' || k === 'round' || k === 'ellipse';

/** A slide is 16:9: a box's width ÷ height on screen. */
export const boxAspect = (w: number, h: number) => (w * 16) / (h * 9);

/** The crop that fills a frame with a picture, cutting what sticks out equally on both sides. */
export function coverCrop(ar: number, frameAr: number): [number, number, number, number] {
  if (!(ar > 0) || !(frameAr > 0)) return [0, 0, 0, 0];
  const r = (v: number) => Math.round(v * 10000) / 10000;
  if (ar > frameAr) { const cut = r((1 - frameAr / ar) / 2); return [cut, 0, cut, 0]; }
  const cut = r((1 - ar / frameAr) / 2);
  return [0, cut, 0, cut];
}

/** The part of a shape's picture to show (shares of the picture), or null to fit it the old way. */
export function pictureCrop(s: SlideShape): [number, number, number, number] | null {
  if (!s.image || s.fit === 'contain' || !s.crop) return null;
  return s.crop;
}

/** Where the words sit across a box or line. Justify: both edges even (lines that wrap). */
export type Align = 'left' | 'center' | 'right' | 'justify';

/**
 * A look of its own: for a box (heading or words), a highlighted line, or highlighted words.
 * Size is "times the usual size". Unset things come from around it.
 */
export interface BoxLook {
  scale?: number; bold?: boolean; italic?: boolean; underline?: boolean; color?: string;
  /** Font of its own. */
  font?: string;
  /** Boxes and lines: where the words sit. */
  align?: Align;
  /** Highlighted words: small and raised (x²) or lowered (x₂). */
  script?: 'super' | 'sub';
  /** A line through the words. */
  strike?: boolean;
  /** Highlight colour behind the words (like a marker pen). */
  mark?: string;
  /** Lines: a bullet (•) or a number in front. */
  list?: 'bullet' | 'number';
  /** How wide the box is, as a share of the slide's width (dragged in the editor). Unset: as wide as its words. */
  width?: number;
}

/** How words look, worked out: size in points, bold, italic, underline, colour, font. */
export interface TextLook { size: number; bold: boolean; italic: boolean; underline: boolean; color: string; font?: string; script?: 'super' | 'sub'; strike?: boolean; mark?: string }

/** A look on top of another (a line on its box, words on their line). */
export function withLook(t: TextLook, l?: BoxLook | null): TextLook {
  if (!l) return t;
  return {
    size: t.size * (l.scale ?? 1), bold: l.bold ?? t.bold, italic: l.italic ?? t.italic, underline: l.underline ?? t.underline,
    color: l.color ?? t.color, font: l.font ?? t.font, script: l.script ?? t.script, strike: l.strike ?? t.strike, mark: l.mark ?? t.mark,
  };
}

/** The text of a slide that can have looks of its own: heading, subtitle, or the words. */
export type TextField = 'title' | 'subtitle' | 'lines';
/** Looks of the lines of one text, and of the highlighted words in them. */
export interface Rich { looks?: (BoxLook | null)[]; spans?: (Span[] | null)[] }
/** Which text a box holds: the heading, or the words (a title slide's subtitle). */
export const fieldOf = (kind: string, box: BoxKey): TextField => (box === 'head' ? 'title' : kind === 'title' ? 'subtitle' : 'lines');
export const fieldText = (s: DeckSlide, f: TextField): string => (f === 'lines' ? s.lines.join('\n') : s[f] ?? '');
export function richOf(s: DeckSlide, f: TextField): Rich {
  return f === 'lines' ? { looks: s.lineLooks, spans: s.lineSpans } : f === 'title' ? { looks: s.titleLooks, spans: s.titleSpans } : { looks: s.subLooks, spans: s.subSpans };
}
/** The slide with these looks for one of its texts (nothing stored when there are none). */
export function withRich(s: DeckSlide, f: TextField, r: Rich): DeckSlide {
  const looks = r.looks?.some(Boolean) ? r.looks : undefined, spans = r.spans?.some((x) => x?.length) ? r.spans : undefined;
  if (f === 'lines') return { ...s, lineLooks: looks, lineSpans: spans };
  if (f === 'title') return { ...s, titleLooks: looks, titleSpans: spans };
  return { ...s, subLooks: looks, subSpans: spans };
}
/** How a text box's words look before anything is highlighted. */
export function freeText(style: SlideStyle, b: FreeBox): TextLook {
  return { size: b.size, bold: !!b.bold, italic: !!b.italic, underline: !!b.underline, color: b.color ?? style.color, font: b.font, strike: b.strike, mark: b.mark };
}
export type BoxKey = 'head' | 'body';

/** Words inside a line (from, to: places in the line) with a look of their own. */
export interface Span { from: number; to: number; look: BoxLook }

/** A line cut into its pieces: words with no look of their own, and highlighted words with theirs. */
export function linePieces(text: string, spans?: Span[] | null): [string, BoxLook | null][] {
  if (!spans?.length) return [[text, null]];
  const out: [string, BoxLook | null][] = [];
  let p = 0;
  for (const s of [...spans].sort((a, b) => a.from - b.from)) {
    const a = Math.max(p, Math.min(s.from, text.length)), b = Math.min(text.length, s.to);
    if (a > p) out.push([text.slice(p, a), null]);
    if (b > a) out.push([text.slice(a, b), s.look]);
    p = Math.max(p, b);
  }
  if (p < text.length) out.push([text.slice(p), null]);
  return out;
}

/** How highlighted words look: their line, changed by their own look. */
export function spanText(style: SlideStyle, kind: string, line?: BoxLook | null, span?: BoxLook | null, box: BoxKey = 'body'): TextLook {
  return withLook(lineText(style, kind, line, box), span);
}

/** How one line of the words looks: the words box, changed by the line's own look. */
export function lineText(style: SlideStyle, kind: string, look?: BoxLook | null, box: BoxKey = 'body'): TextLook {
  return withLook(boxText(style, kind, box), look);
}

/** A box's usual size, as a share of the slide's font size. */
export function boxBase(kind: string, box: BoxKey, boxed = false): number {
  if (kind === 'title') return box === 'head' ? (boxed ? 1.2 : 1.35) : boxed ? 0.55 : 0.6;
  if (kind === 'note') return box === 'head' ? 1.2 : 0.75;
  return 1;
}

/** How one box of a slide looks: size in points (before the slide's auto-fit), bold, italic, underline, colour. */
export function boxText(style: SlideStyle, kind: string, box: BoxKey): TextLook {
  const b = style[box] ?? {};
  const boxed = kind === 'title' && !!style.titleBox;
  return {
    size: style.fontSize * boxBase(kind, box, boxed) * (b.scale ?? 1),
    bold: b.bold ?? (box === 'head' || kind === 'lyrics' ? style.bold : false),
    italic: b.italic ?? !!style.italic,
    underline: b.underline ?? !!style.underline,
    color: b.color ?? style.color,
    font: b.font,
    strike: b.strike,
    mark: b.mark,
  };
}

/** Fonts offered in the font list. The first four ship with the app; the rest are common on Windows, Mac and phones. */
export const SLIDE_FONTS: { name: string; group: 'app' | 'sans' | 'serif' | 'display' | 'script' | 'mono' }[] = [
  ...['Inter', 'Montserrat', 'Lora', 'Arial'].map((name) => ({ name, group: 'app' as const })),
  ...['Arial Black', 'Arial Narrow', 'Calibri', 'Calibri Light', 'Candara', 'Century Gothic', 'Corbel', 'Franklin Gothic Medium', 'Gill Sans MT', 'Helvetica', 'Helvetica Neue', 'Lucida Sans', 'Microsoft Sans Serif', 'Open Sans', 'Roboto', 'Segoe UI', 'Segoe UI Light', 'Segoe UI Semibold', 'Tahoma', 'Trebuchet MS', 'Verdana', 'Aptos', 'Avenir', 'Avenir Next', 'Futura', 'Optima', 'San Francisco', 'system-ui'].map((name) => ({ name, group: 'sans' as const })),
  ...['Baskerville', 'Book Antiqua', 'Bookman Old Style', 'Cambria', 'Century', 'Constantia', 'Didot', 'Garamond', 'Georgia', 'Hoefler Text', 'Palatino Linotype', 'Rockwell', 'Sitka', 'Times New Roman'].map((name) => ({ name, group: 'serif' as const })),
  ...['Bahnschrift', 'Cooper Black', 'Copperplate', 'Impact', 'Showcard Gothic', 'Stencil', 'Algerian', 'Broadway', 'Haettenschweiler'].map((name) => ({ name, group: 'display' as const })),
  ...['Brush Script MT', 'Comic Sans MS', 'Ink Free', 'Lucida Handwriting', 'Segoe Print', 'Segoe Script', 'Snell Roundhand', 'Bradley Hand', 'Edwardian Script ITC', 'Freestyle Script', 'Kristen ITC', 'Monotype Corsiva'].map((name) => ({ name, group: 'script' as const })),
  ...['Consolas', 'Courier New', 'Lucida Console', 'Menlo', 'Monaco', 'Cascadia Code'].map((name) => ({ name, group: 'mono' as const })),
];

export const FONT_SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 54, 60, 66, 72, 80, 88, 96, 120];

/** Word animation id (see lib/fx.ts: TEXT_FX). */
export type TextAnim = string;
/** Slide transition id (see lib/fx.ts: TRANSITION_FX). */
export type SlideTransition = string;
export { TEXT_ANIMS, TRANSITIONS } from './fx';

export const BG_PRESETS: { name: string; bg: SlideBackground }[] = [
  { name: 'Midnight', bg: { kind: 'gradient', from: '#0E1726', to: '#24324D', angle: 135 } },
  { name: 'Sunrise', bg: { kind: 'gradient', from: '#3B1E54', to: '#D97B3F', angle: 160 } },
  { name: 'Ocean', bg: { kind: 'gradient', from: '#022C43', to: '#0F7C8C', angle: 135 } },
  { name: 'Forest', bg: { kind: 'gradient', from: '#0B2318', to: '#2F5D45', angle: 135 } },
  { name: 'Royal', bg: { kind: 'gradient', from: '#1A1240', to: '#5B3FA8', angle: 135 } },
  { name: 'Gold', bg: { kind: 'gradient', from: '#3A2A0A', to: '#A9812F', angle: 135 } },
  { name: 'Black', bg: { kind: 'color', color: '#000000' } },
  { name: 'White', bg: { kind: 'color', color: '#FFFFFF' } },
];

/** The style a given slide should use (title slides can have their own cover theme; any slide can have its own formatting). */
export function styleFor(style: SlideStyle, slide?: { kind: string; style?: Partial<SlideStyle> }): SlideStyle {
  const base = slide?.kind === 'title' && style.cover ? { ...style, ...style.cover, cover: style.cover } : style;
  if (!slide?.style) return base;
  const out = { ...base, ...slide.style, cover: style.cover };
  if (slide.style.head) out.head = { ...base.head, ...slide.style.head };
  if (slide.style.body) out.body = { ...base.body, ...slide.style.body };
  return out;
}

export const DEFAULT_STYLE: SlideStyle = {
  background: BG_PRESETS[0]!.bg,
  dim: 0.35,
  font: 'Inter',
  fontSize: 40,
  color: '#FFFFFF',
  bold: true,
  shadow: false,
  uppercase: false,
  align: 'center',
  valign: 'middle',
  maxLines: 4,
  titleSlides: true,
  blankBetween: false,
  includeChords: false,
  credits: true,
  transition: 'fade',
};

export async function loadSlideStyle(): Promise<SlideStyle> {
  const saved = (await db.meta.get('slideStyle'))?.value as Partial<SlideStyle> | undefined;
  // Once: the text shadow that every lineup used to get by itself is taken off (it can be put back with S).
  if (saved?.shadow && !(await db.meta.get('noAutoShadow'))) {
    saved.shadow = false;
    await db.meta.put({ key: 'slideStyle', value: saved });
  }
  if (!(await db.meta.get('noAutoShadow'))) await db.meta.put({ key: 'noAutoShadow', value: true });
  return { ...DEFAULT_STYLE, ...saved };
}

export async function saveSlideStyle(style: SlideStyle): Promise<void> {
  await db.meta.put({ key: 'slideStyle', value: style });
  tellOthers({ what: 'style' });
}

export interface DeckSlide {
  kind: 'title' | 'lyrics' | 'note' | 'blank';
  lines: string[];
  title?: string;
  subtitle?: string;
  credit?: string;
  label?: string;
  /** Index into the set's items, for navigation / live sync. */
  itemIndex: number;
  sectionCode?: string;
  /** Automatic slides: which part of the song (its number in the song). */
  section?: number;
  /** Per-slide text size multiplier (hand edits). */
  fontScale?: number;
  /** This slide's own formatting (font, colour, background, transition…), on top of the deck's style. */
  style?: Partial<SlideStyle>;
  /** Text boxes added on the slide (Insert → Text box), placed anywhere. */
  boxes?: FreeBox[];
  /** Shapes and picture frames on the slide (Insert → Shapes, Picture). */
  shapes?: SlideShape[];
  /** Heading-and-text slides: lines highlighted and given a look of their own (bigger, bold…), by line. */
  lineLooks?: (BoxLook | null)[];
  /** Heading-and-text slides: words highlighted inside a line with a look of their own, by line. */
  lineSpans?: (Span[] | null)[];
  /** The heading's lines and words with a look of their own. */
  titleLooks?: (BoxLook | null)[];
  titleSpans?: (Span[] | null)[];
  /** A title slide's subtitle: lines and words with a look of their own. */
  subLooks?: (BoxLook | null)[];
  subSpans?: (Span[] | null)[];
  /** Hidden slides stay in the editor but are skipped when presenting and leading. */
  hidden?: boolean;
  /** Speaker notes: shown to the presenter only. */
  notes?: string;
  /** A title slide typed in the editor as a new song: it and the slides after it (to the next title) are saved to My Songs. */
  song?: { id: string; type: 'praise' | 'worship'; language: 'en' | 'tl' };
}

/** Changes when songs/keys/order change, so we can warn that hand-edited slides are out of date. */
export function itemsSignature(items: FolderItem[]): string {
  return items
    .map((i) => {
      const n = i.kind === 'note' ? liveNote(i) : i;
      const id = n.songId ?? `${n.title}~${n.text ?? ''}~${n.perSlide ?? ''}`;
      return `${id}:${n.transpose ?? 0}:${n.showChords !== false}`;
    })
    .join('|');
}

/** The deck to show/export: hand-edited if present, otherwise automatic. */
export function effectiveDeck(folder: { deck?: DeckSlide[]; deckItems?: string[]; items?: FolderItem[] }, auto: DeckSlide[], opts?: { withHidden?: boolean }): DeckSlide[] {
  const deck = mergeDeck(folder, auto);
  return opts?.withHidden ? deck : deck.filter((d) => !d.hidden);
}

/** Too much text for comfortable reading from the back row. */
export function slideTooFull(s: DeckSlide, style: SlideStyle): boolean {
  if (s.kind !== 'lyrics') return false;
  const scale = s.fontScale ?? 1;
  const maxChars = Math.round(44 / scale);
  return s.lines.length > Math.max(style.maxLines, Math.floor(5 / scale)) || s.lines.some((l) => !l.includes('\n') && l.length > maxChars);
}

export function buildDeck(resolved: ResolvedItem[], style: SlideStyle, credit: (s: SongRecord) => string): DeckSlide[] {
  const deck: DeckSlide[] = [];
  resolved.forEach((r, itemIndex) => {
    if (r.item.msg) return void deck.push(...messageSlides(r.item, itemIndex));
    if (r.item.kind === 'note' && r.item.slides?.length) return void deck.push(...r.item.slides.map((s) => ({ ...s, itemIndex })));
    if (r.item.kind === 'note') {
      // Long lists (prayer requests, names…) continue on the next slide.
      const parts = chunkLines(r.item.text ?? '', r.item.perSlide ?? 6);
      const title = r.item.title ?? '';
      parts.forEach((lines, k) =>
        deck.push({ kind: 'note', title: parts.length > 1 ? `${title} (${k + 1}/${parts.length})` : title, lines, itemIndex }),
      );
      return;
    }
    if (!r.song || !r.parsed) return;
    // A song added by title only (no words yet) still gets its title slide.
    if (style.titleSlides || !r.parsed.sections.length)
      deck.push({ kind: 'title', title: r.song.title, subtitle: r.song.artist, credit: style.credits ? credit(r.song) : undefined, lines: [], itemIndex });
    const slides = buildSlides(r.parsed, { maxLines: style.maxLines, followArrangement: !!r.parsed.meta.arrangement, includeChords: style.includeChords && r.item.showChords !== false });
    slides.forEach((s, i) =>
      deck.push({
        kind: 'lyrics',
        lines: style.uppercase ? s.lines.map((l) => l.toUpperCase()) : s.lines,
        label: s.sectionLabel,
        sectionCode: s.sectionCode,
        section: s.section,
        credit: !style.titleSlides && i === 0 && style.credits ? credit(r.song!) : undefined,
        itemIndex,
      }),
    );
    if (style.blankBetween && itemIndex < resolved.length - 1) deck.push({ kind: 'blank', lines: [], itemIndex });
  });
  return deck;
}

/** Downscale + JPEG-compress an uploaded background so it stays light on storage. */
export async function compressImage(file: File, max = 1920): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const bgCache = new WeakMap<SlideBackground, string>();

/** CSS background for on-screen slides (cached: picture backgrounds are long strings). */
export function cssBackground(bg: SlideBackground): string {
  const hit = bgCache.get(bg);
  if (hit) return hit;
  const css = cssBackgroundUncached(bg);
  bgCache.set(bg, css);
  return css;
}

function cssBackgroundUncached(bg: SlideBackground): string {
  if (bg.kind === 'color') return bg.color;
  if (bg.kind === 'gradient') return `linear-gradient(${bg.angle}deg, ${bg.from}, ${bg.to})`;
  if (bg.kind === 'design') return `center / cover no-repeat url(${renderDesign(bg.id, 1280)})`;
  if (bg.kind === 'loop') return `center / cover no-repeat url(${renderLoopStill(bg.id, bg.params, 960)})`;
  if (bg.kind === 'video') return `#000 center / cover no-repeat url(${bg.thumb})`;
  return `center / cover no-repeat url(${bg.dataUrl})`;
}

// ---------------- My Themes (saved on this device only) ----------------

export interface MyTheme {
  id: string;
  name: string;
  style: SlideStyle;
  createdAt: string;
}

export async function loadMyThemes(): Promise<MyTheme[]> {
  return ((await db.meta.get('myThemes'))?.value as MyTheme[] | undefined) ?? [];
}

export async function saveMyThemes(themes: MyTheme[]): Promise<void> {
  await db.meta.put({ key: 'myThemes', value: themes });
}

/** A theme file friends can import (.psaltertheme): JSON with the style, image included. */
export function themeFile(t: MyTheme): File {
  const data = JSON.stringify({ psalterTheme: 1, name: t.name, style: t.style });
  return new File([data], `${t.name.replace(/[\/:*?"<>|]+/g, '-') || 'theme'}.psaltertheme`, { type: 'application/json' });
}

export async function readThemeFile(file: File): Promise<MyTheme> {
  const json = JSON.parse(await file.text()) as { psalterTheme?: number; name?: string; style?: Partial<SlideStyle> };
  if (json.psalterTheme !== 1 || !json.style) throw new Error('This is not a Psalter theme file.');
  return { id: uid(), name: json.name || 'Imported theme', style: { ...DEFAULT_STYLE, ...json.style }, createdAt: new Date().toISOString() };
}
