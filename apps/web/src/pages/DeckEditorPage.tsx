/**
 * Slide editor for a lineup, laid out like a desktop presentation app: tabs and a ribbon on top,
 * slide thumbnails on the left, the slide in the middle (type right on it), notes and a status bar
 * below. On phones the ribbon scrolls sideways, thumbnails become a strip under the slide and side
 * panels open from the bottom.
 */
import { Children, Fragment, cloneElement, createContext, isValidElement, useContext, type ReactElement, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext, arrayMove, horizontalListSortingStrategy, rectSortingStrategy, sortableKeyboardCoordinates, useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  X, Undo2, Redo2, Play, Download, Printer, Share2, Info, ClipboardPaste, Scissors, Copy, CopyPlus, Plus, Trash2, RotateCcw,
  Bold, Italic, Underline, Type, Eraser, AlignLeft, AlignCenter, AlignRight, AlignJustify, Superscript, Subscript, Strikethrough, Highlighter, List, ListOrdered,
  Shapes, Frame, BringToFront, SendToBack, Move, RectangleHorizontal as RectIcon, Triangle, Star, ArrowRight as ArrowShape, Slash, RectangleEllipsis, AlignVerticalJustifyCenter, AlignVerticalJustifyEnd,
  Rows3, Search, Replace, Music, Maximize2, Minimize2, StickyNote, PanelBottom, CalendarClock, Omega, Image, Palette, PaintBucket, Ratio,
  Presentation, MonitorPlay, Radio, EyeOff, Eye, WholeWord, Accessibility, LayoutGrid, BookOpenText, RectangleHorizontal,
  ZoomIn, ZoomOut, Maximize, Contrast, Crop, Keyboard, Smile, Pencil, ArrowDownUp, LifeBuoy, ChevronDown, Sparkles, Merge, Clock, Timer, Layers, PanelLeft,
  Check, CloudOff, FileText, Loader2, Minus, Square, ChevronUp, FileImage, FolderPlus, Clapperboard, Images, FolderOpen, Inbox, SlidersHorizontal, Blend, ChevronLeft, ChevronRight, AlertTriangle, Heading, SquareDashed, CaseSensitive,
  Plane, Feather, ArrowUpFromLine, ArrowDownToLine, ScanLine, ZoomIn as ZoomInIcon, Activity, Focus, ArrowLeft, ArrowRight, ArrowDown, UnfoldVertical, FoldVertical,
  MoveHorizontal, Columns2, Rows2, Circle, Bird, Aperture, Expand, Shrink, UnfoldHorizontal, MoveVertical, FlipHorizontal2, FlipVertical2,
  Wind, Spline, SunMedium, Rainbow, RotateCw, Fan, Disc3, Zap, Magnet, Squircle, Footprints, AudioWaveform, Lightbulb, HeartPulse, Heart, PartyPopper,
  Bell, Waves, Ghost, Vibrate, Gem, Sunrise, type LucideIcon,
} from 'lucide-react';
import { balancedChunks, breakLongLine, type SongRecord } from '@psalter/core';
import { uid, type Folder, type FolderItem } from '../lib/db';
import { customPart, draftChanged, draftGroup, draftRecord, knownPart, nextVerse, partFields, partLabel, partOf, partRun, PARTS, readParts, slidePartName } from '../lib/songSlides';
import { NewSongPrompt, SongPartsSheet, type SongEdit } from '../components/SongFromSlides';
import { useLibrary } from '../lib/library';
import { useChurch } from '../lib/church';
import { slideCredit } from '../lib/credits';
import { goBack } from '../lib/backStack';
import { isWelcomeDeck, useWelcomeLook } from '../lib/welcomeDeck';
import { WelcomePicks } from '../components/WelcomePicks';
import {
  BG_PRESETS, DEFAULT_STYLE, boxBase, boxText, fieldOf, fieldText, freeText, richOf, withLook, withRich, type Align, type Rich, type TextField, type TextLook, type BoxKey, type BoxLook, FONT_SIZES, SLIDE_FONTS, TEXT_ANIMS, TRANSITIONS, buildDeck, compressImage, cssBackground,
  effectiveDeck, itemsSignature, loadSlideStyle, resolveItems, saveSlideStyle, slideTooFull, songItem, styleFor, useSets,
  type DeckSlide, type FreeBox, type SlideBackground, type SlideStyle, type TextAnim, type SlideTransition, boxAspect, coverCrop, holdsPicture, type ShapeKind, type SlideShape, type BoxDeco, type Dash, type TextDir,
} from '../lib/sets';
import { DESIGNS } from '../lib/designs';
import { MSG_KINDS, insertMessage, isMessage, messageItem, sectionOf, syncMessage, type MessageDraft, type MsgKind } from '../lib/message';
import { MessageSheet, MsgIcon } from '../components/MessageSheet';
import { Sheet } from './SongPage';
import { SlideView, flushTyping, fontStack, readRows } from '../components/SlideView';
import { ColorPanel, GradientRow, IconPicker, QuickStylesPanel, ShapeGallery, type QuickStyle } from '../components/ObjectTools';
import type { LibShape } from '../lib/shapeLib';
import type { IconDef } from '../lib/icons';
import { CHAR_FIELDS, caseRanges, markCopied, cleanLook, formatRanges, fromClip, fromLines, plainRich, textClip, toLines, wordAt, type Fmt } from '../lib/richText';
import { SlideStage } from '../components/SlideStage';
import { DesignPanel } from '../components/SlideDesigner';
import { SongPicker } from '../components/SongPicker';
import { AddSongByTitle } from '../components/AddSongByTitle';
import { ShareSetSheet } from '../components/ShareSet';
import { Segmented } from '../components/ui';
import { BackgroundLibrary, LoopSettings } from '../components/BackgroundPanels';
import { textFxEase, transitionFx } from '../lib/fx';
import { fileBackground, useMedia } from '../lib/media';

type Tab = 'home' | 'shape' | 'insert' | 'design' | 'backgrounds' | 'transitions' | 'animations' | 'show' | 'review' | 'view' | 'help';
type Pane = null | 'library' | 'loop' | 'background' | 'find' | 'fonts' | 'words' | 'check' | 'shortcuts';
type View = 'normal' | 'sorter' | 'reading';
type Snap = { deck?: DeckSlide[]; style: SlideStyle; items: FolderItem[] };

const TABS: { id: Tab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'insert', label: 'Insert' },
  { id: 'design', label: 'Design' },
  { id: 'backgrounds', label: 'Backgrounds' },
  { id: 'transitions', label: 'Transitions' },
  { id: 'animations', label: 'Animations' },
  { id: 'show', label: 'Slide Show' },
  { id: 'review', label: 'Review' },
  { id: 'view', label: 'View' },
  { id: 'help', label: 'Help' },
];

/** Insert → Shapes. */
/** Text box styles (Insert → Text Box, Home → Styles): sizes are shares of the slide's font size. */
type TextKind = 'heading' | 'sub' | 'text';
const TEXT_KINDS: Record<TextKind, { label: string; sub: string; scale: number; bold: boolean }> = {
  heading: { label: 'Heading', sub: 'Big and bold', scale: 1.35, bold: true },
  sub: { label: 'Subheading', sub: 'Medium size', scale: 1, bold: false },
  text: { label: 'Text', sub: 'Normal words', scale: 0.75, bold: false },
};
const SHAPE_KINDS: [ShapeKind, string][] = [
  ['rect', 'Rectangle'], ['round', 'Rounded rectangle'], ['ellipse', 'Circle'], ['triangle', 'Triangle'], ['arrow', 'Arrow'], ['star', 'Star'], ['line', 'Line'], ['frame', 'Picture frame'],
];

const SYMBOLS = ['♪', '♫', '†', '✝', '✞', '☩', '♡', '♥', '★', '☆', '✦', '•', '·', '—', '–', '…', '“', '”', '‘', '’', '«', '»', '©', '®', '™', '°', '½', '¼', '×', '÷', '→', '←', '↑', '↓', 'é', 'ñ', 'ü', 'Ω', 'α', 'β', 'π', '∞', '¶', '§'];
const SWATCHES = ['#FFFFFF', '#F5F0E6', '#FDE68A', '#F2C46D', '#FCA5A5', '#F9A8D4', '#C4B5FD', '#93C5FD', '#86EFAC', '#111111', '#1F2937', '#7C2D12', '#1E3A8A', '#065F46', '#6B21A8', '#B91C1C'];
const LINE_SPACING = [1, 1.15, 1.3, 1.5, 1.75, 2];
const DURATIONS = [300, 500, 750, 1000, 1500, 2000];
const clone = (d: DeckSlide[]) => d.map((s) => ({ ...s, lines: [...s.lines], style: s.style ? { ...s.style } : undefined }));
const omit = <T extends object>(o: T, keys: string[]): T => {
  const n = { ...o } as Record<string, unknown>;
  for (const k of keys) delete n[k];
  return n as T;
};
/** What a box (heading or words) can have of its own. */
const BOX_FIELDS = ['bold', 'italic', 'underline', 'color', 'font', 'align', 'strike', 'mark'] as const;
/** Slide things the formatting buttons change on highlighted words only. */
const WORD_FIELDS = ['fontSize', ...CHAR_FIELDS, 'align', 'script', 'list'];
/** A change from the formatting buttons: the slide's look, and what only words and lines can have. */
type FmtPatch = Partial<SlideStyle> & { script?: 'super' | 'sub' | null; strike?: boolean; mark?: string | null; list?: 'bullet' | 'number' | null };

/**
 * What the formatting buttons change: the heading or words box of the slide ("head", "body"), or a text box
 * ("free:<id>"). Its words with their looks, how they look before any highlight, and how to keep new looks.
 */
function tgtOf(style: SlideStyle, s: DeckSlide, t: string): { text: string; rich: Rich; base: TextLook; set: (r: Rich, text?: string) => DeckSlide } | null {
  const st = styleFor(style, s);
  if (t.startsWith('free:')) {
    const fb = s.boxes?.find((b) => b.id === t.slice(5));
    if (!fb) return null;
    return {
      text: fb.text, rich: { looks: fb.looks, spans: fb.spans }, base: { ...freeText(st, fb), font: fb.font ?? st.font },
      set: (r, text) => ({ ...s, boxes: s.boxes!.map((b) => (b.id === fb.id ? { ...b, text: text ?? b.text, looks: r.looks?.some(Boolean) ? r.looks : undefined, spans: r.spans?.some((x) => x?.length) ? r.spans : undefined } : b)) }),
    };
  }
  if (t !== 'head' && t !== 'body') return null;
  const f = fieldOf(s.kind, t);
  const b = boxText(st, s.kind, t);
  return {
    text: fieldText(s, f), rich: richOf(s, f), base: { ...b, font: b.font ?? st.font },
    set: (r, text) => withRich(text === undefined ? s : f === 'lines' ? { ...s, lines: text.split('\n') } : { ...s, [f]: text }, f, r),
  };
}
/** A slide without any formatting of its own (its text boxes stay). */
const bare = (s: DeckSlide): DeckSlide => ({ ...s, style: undefined, fontScale: undefined, lineLooks: undefined, lineSpans: undefined, titleLooks: undefined, titleSpans: undefined, subLooks: undefined, subSpans: undefined });
/**
 * A formatting change on a slide's own style (or on the whole look): for one box (heading or words)
 * when one was clicked, else for the whole slide. A box's size is kept as "times its usual size", so
 * making the whole slide bigger later still keeps the heading bigger than the words.
 */
function restyle(own: Partial<SlideStyle>, patch: Partial<SlideStyle>, look: SlideStyle, kind: string, box: BoxKey | null): Partial<SlideStyle> {
  if (box) {
    const rest = { ...patch } as Record<string, unknown>;
    const b: Record<string, unknown> = { ...own[box] };
    if (patch.fontSize !== undefined) {
      b.scale = patch.fontSize / (look.fontSize * boxBase(kind, box, kind === 'title' && !!look.titleBox));
      delete rest.fontSize;
    }
    for (const k of BOX_FIELDS) if (k in rest) { if (rest[k] == null) delete b[k]; else b[k] = rest[k]; delete rest[k]; }
    return { ...own, ...(rest as Partial<SlideStyle>), [box]: b as BoxLook };
  }
  const o: Partial<SlideStyle> = { ...own, ...patch };
  // A line through, or a highlight colour, on the whole slide: the heading and the words.
  for (const k of ['strike', 'mark'] as const) {
    if (!(k in patch)) continue;
    const v = (patch as Record<string, unknown>)[k];
    delete (o as Record<string, unknown>)[k];
    for (const b of ['head', 'body'] as const) o[b] = v == null ? omit(o[b] ?? {}, [k]) : { ...o[b], [k]: v };
  }
  const cleared = BOX_FIELDS.filter((k) => k in patch);
  for (const k of ['head', 'body'] as const) if (o[k] && cleared.length) o[k] = omit(o[k]!, cleared);
  // Bold on the whole slide makes the words under a heading bold too (not just the heading).
  if ('bold' in patch) o.body = { ...o.body, bold: patch.bold };
  return o;
}

export function DeckEditorPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { sets, loaded, load } = useSets();
  const libLoaded = useLibrary((s) => s.byId.size > 0);
  const church = useChurch();
  useEffect(() => {
    if (!loaded) void load();
    if (!church.loaded) void church.load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);
  const folder = sets.find((s) => s.id === id);
  if (!loaded) return <div className="fixed inset-0 bg-bg" />;
  if (!folder)
    return (
      <div className="fixed inset-0 bg-bg grid place-items-center p-6 text-center">
        <div className="space-y-3">
          <p className="font-semibold">This lineup isn't on this device.</p>
          <Link to="/lineups" className="btn-soft">All lineups</Link>
        </div>
      </div>
    );
  void libLoaded;
  return <DeckEditor folder={folder} onClose={() => (isWelcomeDeck(folder) ? nav('/announcements') : goBack(nav, `/lineups/${folder.id}`))} />;
}

function DeckEditor({ folder, onClose }: { folder: Folder; onClose: () => void }) {
  const nav = useNavigate();
  const byId = useLibrary((s) => s.byId);
  const update = useSets((s) => s.update);
  const ccli = useChurch((s) => s.profile.ccli);

  // ---------------- style (theme for the whole deck) ----------------
  const [style, setStyleState] = useState<SlideStyle>(DEFAULT_STYLE);
  const [styleLoaded, setStyleLoaded] = useState(false);
  // The welcome loop has a look of its own: designing it never changes the lineups' slides.
  const welcome = isWelcomeDeck(folder);
  useEffect(() => {
    void (welcome ? useWelcomeLook.getState().load() : loadSlideStyle()).then((s) => {
      setStyleState(s);
      setStyleLoaded(true);
    });
  }, [welcome]);
  useEffect(() => {
    if (styleLoaded) (welcome ? useWelcomeLook.getState().save(style) : saveSlideStyle(style)).catch(() => useSets.setState({ saveState: 'error' }));
  }, [style, styleLoaded, welcome]);
  const styleRef = useRef(style);
  styleRef.current = style;

  // ---------------- deck ----------------
  const credit = useCallback((song: SongRecord) => slideCredit(song, ccli), [ccli]);
  const auto = useMemo(() => buildDeck(resolveItems(folder.items, byId), style, credit), [folder.items, byId, style, credit]);
  const deck = useMemo(() => effectiveDeck(folder, auto, { withHidden: true }), [folder, auto]);
  const saveState = useSets((s) => s.saveState);
  const pendingRef = useRef<DeckSlide[] | null>(null);
  if (pendingRef.current && folder.deck === pendingRef.current) pendingRef.current = null;
  const deckRef = useRef(deck);
  deckRef.current = pendingRef.current ?? deck;
  const cur = deckRef.current;
  const edited = !!(pendingRef.current ?? folder.deck)?.length;

  const [sel, setSel] = useState(0);
  const idx = Math.min(sel, Math.max(0, cur.length - 1));
  const slide = cur[idx];
  const look = styleFor(style, slide);
  /** Slides of one song, or of the whole Message, share this number. */
  const secOf = (item: number) => sectionOf(folder.items, item);
  const inMessage = !!slide && isMessage(folder.items[slide.itemIndex]);
  /** The song typed here that this slide belongs to (title slide + following slides), if any. */
  const draft = cur.length ? draftGroup(cur, idx) : undefined;

  // ---------------- undo / redo ----------------
  const past = useRef<Snap[]>([]);
  const future = useRef<Snap[]>([]);
  const [, bump] = useState(0);
  const itemsNow = () => useSets.getState().sets.find((s) => s.id === folder.id)?.items ?? folder.items;
  const snap = (): Snap => ({ deck: edited ? deckRef.current : undefined, style: styleRef.current, items: itemsNow() });
  /** Typing on one slide is one undo step. */
  const typing = useRef<{ k: number; at: number; wasEmpty: boolean } | null>(null);
  const pushHistory = () => {
    typing.current = null;
    past.current.push(snap());
    if (past.current.length > 80) past.current.shift();
    future.current = [];
    bump((n) => n + 1);
  };
  const writeDeck = (next: DeckSlide[] | undefined) => {
    if (!next) {
      pendingRef.current = null;
      void update(folder.id, { deck: undefined, deckSig: undefined });
      return;
    }
    // The Message entries of the lineup follow their slides.
    const was = itemsNow(), m = syncMessage(was, next);
    pendingRef.current = m.deck;
    deckRef.current = m.deck;
    void update(folder.id, { ...(m.items !== was ? { items: m.items } : {}), deck: m.deck, deckSig: itemsSignature(m.items) });
  };
  const restore = (s: Snap) => {
    setStyleState(s.style);
    // Message slides added or removed since: the lineup goes back with the slides.
    const songs = (l: FolderItem[]) => l.filter((i) => !isMessage(i)).map((i) => i.uid).join();
    const now = itemsNow();
    if (now !== s.items && (now.some(isMessage) || s.items.some(isMessage)) && songs(now) === songs(s.items)) {
      pendingRef.current = s.deck ?? null;
      if (s.deck) deckRef.current = s.deck;
      void update(folder.id, { items: s.items, deck: s.deck, deckSig: s.deck ? itemsSignature(s.items) : undefined });
    } else writeDeck(s.deck);
    bump((n) => n + 1);
  };
  const undo = () => {
    leaveText();
    const s = past.current.pop();
    if (!s) return;
    future.current.push(snap());
    restore(s);
  };
  const redo = () => {
    leaveText();
    const s = future.current.pop();
    if (!s) return;
    past.current.push(snap());
    restore(s);
  };

  /** Finish the text box being typed in (saves it). */
  const leaveText = () => {
    const a = document.activeElement as HTMLElement | null;
    if (a?.classList.contains('ps-edit')) a.blur();
  };
  const edit = (fn: (d: DeckSlide[]) => DeckSlide[], select?: number) => {
    flushTyping();
    pushHistory();
    writeDeck(fn(clone(deckRef.current)));
    if (select !== undefined) setSel(Math.max(0, select));
  };
  const setStyle = (next: SlideStyle | ((s: SlideStyle) => SlideStyle)) => {
    pushHistory();
    setStyleState(next);
  };

  /** Words typed on slide k. `done`: the text box was left, so part names typed with the words are read. */
  const typeOn = (k: number, p: Partial<DeckSlide>, done: boolean) => {
    const s = deckRef.current[k];
    if (!s) return;
    const t = typing.current;
    const wasEmpty = t?.k === k ? t.wasEmpty : !s.lines.some((l) => l.trim());
    let slides: DeckSlide[] = [{ ...s, ...p }];
    if (done && s.kind === 'lyrics' && p.lines) {
      slides = readParts({ ...s, ...p }, p.lines);
      // Words typed on an empty slide that are already a part of this song get that part's name.
      if (wasEmpty && slides.length === 1 && slides[0]!.label === s.label) {
        const it = folder.items[s.itemIndex];
        const song = it?.songId ? resolveItems([it], byId)[0]?.parsed?.sections ?? [] : [];
        const found = knownPart(p.lines, [
          ...deckRef.current.filter((d, n) => n !== k && d.kind === 'lyrics' && d.itemIndex === s.itemIndex),
          ...song.filter((x) => !x.unnamed).map((x) => ({ label: x.label, sectionCode: x.code, lines: x.lines.flatMap((l) => (l.kind === 'lyric' ? [l.text] : [])) })),
        ]);
        if (found) slides = [{ ...slides[0]!, ...found }];
      }
    }
    // Words typed with part names became several slides: their lines' own looks no longer fit.
    if (slides.length > 1) slides = slides.map((x) => ({ ...x, lineLooks: undefined, lineSpans: undefined }));
    const next: DeckSlide[] = clone(deckRef.current);
    next.splice(k, 1, ...slides);
    if (t?.k !== k || Date.now() - t.at > 5000) pushHistory();
    writeDeck(next);
    typing.current = done ? null : { k, at: Date.now(), wasEmpty };
    if (slides.length > 1) {
      setSel((n) => (n > k ? n + slides.length - 1 : n));
      say(`Made ${slides.length} slides: ${slides.map((x) => x.label).filter(Boolean).join(', ')}`);
    }
  };
  /** Name the part of slide k. Naming the first slide of a part renames its "continued" slides too. */
  const namePart = (k: number, part: Pick<DeckSlide, 'label' | 'sectionCode'>) => {
    const run = partRun(deckRef.current, k);
    const to = run.n === 1 && deckRef.current[k]?.label && deckRef.current[k]!.label !== 'Custom' ? run.start + run.of : k + 1;
    edit((d) => d.map((s, n) => (n >= k && n < to ? { ...s, ...part } : s)));
  };

  // ---------------- formatting: this slide or all slides ----------------
  const [scope, setScope] = useState<'slide' | 'song' | 'all'>('slide');
  // Several slides picked in the list (Ctrl+click, Shift+click): "This slide" formatting changes them all.
  const [picked, setPicked] = useState<number[]>([]);
  useEffect(() => setPicked([]), [cur.length]);
  const targets = picked.length > 1 ? picked.filter((k) => k < cur.length) : [idx];
  // The box clicked on the slide (heading or words): formatting changes only that box.
  const [focusBox, setFocusBox] = useState<BoxKey | null>(null);
  useEffect(() => setFocusBox(null), [idx]);
  // A text box placed anywhere on the slide (Insert → Text box), picked by clicking it.
  const [freeSel, setFreeSel] = useState<string | null>(null);
  useEffect(() => setFreeSel(null), [idx]);
  const freeBox = freeSel ? slide?.boxes?.find((b) => b.id === freeSel) : undefined;
  const chordSlide = !!slide?.lines.some((l) => l.includes('\n'));
  const boxOn = !freeBox && focusBox && slide && (slide.kind === 'note' || slide.kind === 'title' || (slide.kind === 'lyrics' && !chordSlide && focusBox === 'body')) ? focusBox : null;
  /** What the formatting buttons change: the clicked box or text box (null: the whole slide). */
  const tgt: string | null = freeBox ? `free:${freeBox.id}` : boxOn;
  /** Insert → Text box: a new box in the middle of the slide, ready to type in. */
  /** A new text box: a heading, a subheading or plain text (sizes from the slide's own font size). */
  const addTextBox = (kind: TextKind = 'text', text = '') => {
    if (!slide) return ops.add('note');
    const id = uid();
    const ts = textStyle(kind);
    const lines = text.split('\n').length;
    const fb: FreeBox = { id, text, x: kind === 'text' && text ? 0.15 : 0.3, y: Math.max(0.05, 0.42 - lines * 0.03), w: kind === 'text' && text ? 0.7 : 0.4, size: ts.fontSize, ...(ts.bold ? { bold: true } : {}) };
    edit((d) => { d[idx] = { ...d[idx]!, boxes: [...(d[idx]!.boxes ?? []), fb] }; return d; });
    setFreeSel(id);
    setFocusBox(null);
    if (!text) window.setTimeout(() => document.querySelector<HTMLElement>(`main [data-free="${id}"]`)?.focus(), 80);
  };
  const textStyle = (kind: TextKind) => ({ fontSize: Math.round(look.fontSize * TEXT_KINDS[kind].scale), bold: TEXT_KINDS[kind].bold });
  // Words highlighted in a box (heading, words or a text box): formatting changes only those words
  // (whole lines highlighted: those lines).
  const [selRanges, setSelRanges] = useState<{ tgt: string; ranges: { line: number; from: number; to: number }[] } | null>(null);
  useEffect(() => setSelRanges(null), [idx]);
  // The cursor in a box with nothing highlighted: the buttons change the word it is in, or the words typed next.
  const [caret, setCaret] = useState<{ tgt: string; line: number; col: number } | null>(null);
  useEffect(() => setCaret(null), [idx]);
  const [typingLook, setTypingLook] = useState<{ tgt: string; line: number; col: number; look: BoxLook; key: number } | null>(null);
  useEffect(() => {
    if (typingLook && (!caret || caret.tgt !== typingLook.tgt || caret.line !== typingLook.line || caret.col < typingLook.col)) setTypingLook(null);
  }, [caret, typingLook]);
  // A shape or picture frame picked on the slide.
  const [shapeSel, setShapeSel] = useState<string | null>(null);
  useEffect(() => setShapeSel(null), [idx]);
  const shape = shapeSel ? slide?.shapes?.find((s) => s.id === shapeSel) : undefined;
  // Cropping the picked shape's picture (Picture → Crop).
  const [cropSel, setCropSel] = useState<string | null>(null);
  const cropping = !!shape && cropSel === shape.id;
  useEffect(() => { if (cropSel && cropSel !== shapeSel) setCropSel(null); }, [cropSel, shapeSel]);
  useEffect(() => {
    const h = () => {
      const s = window.getSelection();
      const canvas = canvasRef.current;
      if (!canvas) return;
      // Esc in a box: no cursor anywhere; the box stays picked.
      if (!s || !s.rangeCount) { setCaret(null); return; }
      const r = s.getRangeAt(0);
      // A click on the ribbon or a panel leaves the highlight where it is.
      if (!canvas.contains(r.commonAncestorContainer)) return;
      const n = r.commonAncestorContainer;
      const el = (n instanceof Element ? n : n.parentElement)?.closest<HTMLElement>('[data-lined]');
      if (!el) { setCaret(null); return setSelRanges(null); }
      const tgt = el.dataset.free ? `free:${el.dataset.free}` : el.dataset.box;
      if (!tgt) { setCaret(null); return setSelRanges(null); }
      // The box with the highlight is the one the buttons change (also when the mouse was let go outside it).
      if (el.dataset.free) { setFreeSel(el.dataset.free); setFocusBox(null); } else { setFocusBox(tgt as BoxKey); setFreeSel(null); }
      setShapeSel(null);
      const rows = readRows(el);
      if (rows.anchor < 0 || rows.focus < 0) { setCaret(null); return setSelRanges(null); }
      if (s.isCollapsed) {
        const before = rows.text.slice(0, rows.anchor).split('\n');
        const at = { tgt, line: before.length - 1, col: before[before.length - 1]!.length };
        setCaret((c) => (c && c.tgt === at.tgt && c.line === at.line && c.col === at.col ? c : at));
        return setSelRanges(null);
      }
      setCaret(null);
      const a = Math.min(rows.anchor, rows.focus), b = Math.max(rows.anchor, rows.focus);
      const lines = rows.text.split('\n');
      const out: { line: number; from: number; to: number }[] = [];
      let p = 0;
      lines.forEach((l, i) => {
        const from = Math.max(a, p) - p, to = Math.min(b, p + l.length) - p;
        if (to > from) out.push({ line: i, from, to });
        p += l.length + 1;
      });
      // Everything highlighted: that's the whole box.
      const all = out.length === lines.length && out.every((x) => x.from === 0 && x.to === lines[x.line]!.length);
      setSelRanges(out.length && !all ? { tgt, ranges: out } : null);
    };
    document.addEventListener('selectionchange', h);
    return () => document.removeEventListener('selectionchange', h);
  }, []);
  const tgtNow = slide && tgt ? tgtOf(style, slide, tgt) : null;
  const tgtLines = tgtNow ? tgtNow.text.split('\n') : [];
  const ranges = selRanges && tgt && selRanges.tgt === tgt ? selRanges.ranges.filter((r) => r.line < tgtLines.length) : null;
  const wholeLine = (r: { line: number; from: number; to: number }) => r.from === 0 && r.to >= (tgtLines[r.line]?.length ?? 0);
  const lineSel = ranges?.length ? ranges.filter(wholeLine).map((r) => r.line) : null;
  const wordSel = ranges?.length ? ranges.filter((r) => !wholeLine(r)) : null;
  /** The cursor in the box the buttons change (nothing highlighted). */
  const caretNow = !ranges?.length && caret && tgt && caret.tgt === tgt && caret.line < tgtLines.length ? caret : null;
  /** The word the cursor is in, if it is inside one (PowerPoint changes that word). */
  const caretWord = caretNow ? wordAt(tgtLines[caretNow.line] ?? '', caretNow.col) : null;
  const typedLook = typingLook && caretNow && typingLook.tgt === tgt ? typingLook : null;
  /** What the font buttons show: the highlighted words or lines, the word at the cursor, the clicked box, or the slide. */
  const shown = (() => {
    const none = { script: undefined as TextLook['script'], strike: false, mark: undefined as string | undefined, list: undefined as BoxLook['list'] };
    if (!tgtNow) return { ...look, ...none };
    const own: Align = freeBox ? freeBox.align ?? 'center' : (boxOn && look[boxOn]?.align) || look.align;
    let t: TextLook = tgtNow.base, align = own, list: BoxLook['list'];
    const lines = toLines(tgtNow.text, tgtNow.rich.looks, tgtNow.rich.spans);
    const r0 = ranges?.[0];
    const L = r0 ? lines[r0.line] : caretNow ? lines[caretNow.line] : undefined;
    if (L) {
      const lt = withLook(tgtNow.base, L.look);
      t = r0 ? (wholeLine(r0) ? lt : withLook(lt, L.marks[r0.from])) : typedLook ? withLook(lt, typedLook.look) : withLook(lt, L.marks[Math.max(0, caretNow!.col - 1)] ?? L.marks[caretNow!.col]);
      align = L.look?.align ?? own;
      list = L.look?.list;
    }
    return { ...look, fontSize: Math.round(t.size * 10) / 10, bold: t.bold, italic: t.italic, underline: t.underline, color: t.color, font: t.font ?? look.font, align, script: t.script, strike: !!t.strike, mark: t.mark, list };
  })();
  /** Lines and words that had their own bold, italic… give way when the whole box or slide gets it. */
  const plainLines = (s: DeckSlide, patch: Partial<SlideStyle>, box: BoxKey | null): DeckSlide => {
    const f = BOX_FIELDS.filter((k) => k in patch);
    if (!f.length) return s;
    const fields: TextField[] = box ? [fieldOf(s.kind, box)] : ['title', 'subtitle', 'lines'];
    return fields.reduce((n, fl) => withRich(n, fl, plainRich(richOf(n, fl), f)), s);
  };
  const fmt = (patch: FmtPatch, scIn?: 'slide' | 'song' | 'all', wholeLine = false) => {
    const sc = scIn ?? scope;
    if (!slide && sc === 'slide') return;
    const scripted = 'script' in patch, listed = 'list' in patch;
    if ((scripted || listed) && !tgt) return say(scripted ? 'Highlight the numbers or words first, then press x² or x₂.' : 'Click in a box first (or highlight its lines), then press bullets or numbering.');
    const here = scIn === undefined || sc === 'slide';
    const f = Object.fromEntries(Object.entries(patch).filter(([k]) => WORD_FIELDS.includes(k))) as Fmt;
    // Only the cursor in a box (nothing highlighted), like PowerPoint: alignment and lists change its line; size, bold,
    // colour… change the word it is in, or (between words) the words typed next.
    let rg = here && tgt ? ranges : null;
    if (here && tgt && !rg?.length && caretNow && Object.keys(f).length) {
      const line = tgtLines[caretNow.line] ?? '';
      const onlyLine = wholeLine || Object.keys(f).every((k) => k === 'align' || k === 'list');
      if (onlyLine) rg = [{ line: caretNow.line, from: 0, to: line.length }];
      else if (caretWord) rg = [{ line: caretNow.line, ...caretWord }];
      else if (tgtNow) {
        const L = toLines(tgtNow.text, tgtNow.rich.looks, tgtNow.rich.spans)[caretNow.line];
        const lt = withLook(tgtNow.base, L?.look);
        const add: Record<string, unknown> = {};
        if (f.fontSize !== undefined) add.scale = f.fontSize / lt.size;
        for (const k of [...CHAR_FIELDS, 'script'] as const) if (k in f) add[k] = f[k] ?? undefined;
        const from = typedLook ? typedLook.look : L?.marks[caretNow.col - 1] ?? null;
        setTypingLook({ tgt, line: caretNow.line, col: caretNow.col, look: cleanLook({ ...from, ...(add as BoxLook) }) ?? {}, key: Date.now() });
        return;
      }
    }
    // Highlighted words or lines (in any box), the word at the cursor, or x² / bullets: only those change. Anything else is for the slide.
    if (tgt && (scripted || listed || rg?.length)) {
      const rest = omit(patch, WORD_FIELDS) as Partial<SlideStyle>;
      edit((d) => {
        const s = d[idx];
        const T = s && tgtOf(style, s, tgt);
        if (!s || !T) return d;
        const lines = toLines(T.text, T.rich.looks, T.rich.spans);
        // x² or bullets with nothing highlighted: the whole box.
        rg = rg?.length ? rg : lines.map((l, i) => ({ line: i, from: 0, to: l.text.length }));
        const out = fromLines(formatRanges(lines, rg, f, T.base));
        let n = T.set({ looks: out.looks, spans: out.spans });
        if (Object.keys(rest).length) n = { ...n, style: restyle(n.style ?? {}, rest, styleFor(style, n), n.kind, null) };
        d[idx] = n;
        return d;
      });
      return;
    }
    const keys = Object.keys(patch);
    const box = boxOn;
    if (freeBox) {
      // The picked text box: its size, bold, italic, underline, colour, font and alignment.
      const p: Partial<FreeBox> = {};
      if (patch.fontSize !== undefined) p.size = patch.fontSize;
      for (const k of ['bold', 'italic', 'underline', 'color', 'align', 'font', 'strike', 'mark'] as const) if (k in patch) (p as Record<string, unknown>)[k] = patch[k] ?? undefined;
      if (Object.keys(p).length) {
        // Its lines and words with their own bold… take the box's new one.
        const fields = [...CHAR_FIELDS.filter((k) => k in patch), ...('align' in patch ? ['align'] : [])];
        edit((d) => { d[idx] = { ...d[idx]!, boxes: d[idx]!.boxes?.map((b) => (b.id === freeBox.id ? { ...b, ...p, ...plainRich({ looks: b.looks, spans: b.spans }, fields) } : b)) }; return d; });
        return;
      }
    }
    if (sc === 'all') {
      pushHistory();
      setStyleState((s) => ({ ...s, ...restyle(s, patch, look, slide?.kind ?? 'lyrics', box), cover: s.cover ? omit(s.cover, keys) : undefined }) as SlideStyle);
      // The slides' own changes of the same thing give way to the whole look.
      const fields = [...BOX_FIELDS.filter((k) => k in patch), ...('fontSize' in patch ? ['scale'] : [])];
      const strip = (st: Partial<SlideStyle>): Partial<SlideStyle> => {
        if (box) return st[box] ? { ...st, [box]: omit(st[box]!, fields) } : st;
        const o = omit(st, keys);
        for (const k of ['head', 'body'] as const) if (o[k]) o[k] = omit(o[k]!, fields.filter((f) => f !== 'scale'));
        return o;
      };
      if (edited && deckRef.current.some((d) => d.style || d.lineLooks || d.lineSpans || d.titleLooks || d.titleSpans || d.subLooks || d.subSpans)) writeDeck(deckRef.current.map((d) => plainLines(d.style ? { ...d, style: strip(d.style) } : d, patch, box)));
    } else if (sc === 'song' && slide) {
      // Every slide of the song (or service item) this slide belongs to.
      const item = secOf(slide.itemIndex);
      edit((d) => d.map((s) => (secOf(s.itemIndex) === item ? plainLines({ ...s, style: restyle(s.style ?? {}, patch, styleFor(style, s), s.kind, box) }, patch, box) : s)));
    } else {
      edit((d) => {
        for (const k of targets) if (d[k]) d[k] = plainLines({ ...d[k]!, style: restyle(d[k]!.style ?? {}, patch, styleFor(style, d[k]), d[k]!.kind, box) }, patch, box);
        return d;
      });
    }
  };
  const scopeName = scope === 'all' ? 'all slides' : scope === 'song' ? (inMessage ? 'the message' : 'this song') : 'this slide';
  /** Put a background behind the words (with a text colour that reads on it). */
  const applyBg = (bg: SlideBackground, ink?: string) => fmt(ink ? { background: bg, color: ink } : { background: bg });
  const clearFormatting = () => {
    if (tgt && ranges?.length) {
      // Only the highlighted words and lines go back to how the box looks.
      return edit((d) => {
        const s = d[idx];
        const T = s && tgtOf(style, s, tgt);
        if (!s || !T) return d;
        const lines = toLines(T.text, T.rich.looks, T.rich.spans);
        for (const r of ranges) {
          const L = lines[r.line];
          if (!L) continue;
          if (wholeLine(r)) L.look = null;
          for (let i = r.from; i < Math.min(r.to, L.marks.length); i++) L.marks[i] = null;
        }
        const out = fromLines(lines);
        d[idx] = T.set({ looks: out.looks, spans: out.spans });
        return d;
      });
    }
    if (freeBox && scope === 'slide') {
      const { id, text, x, y, w, size } = freeBox;
      return edit((d) => { d[idx] = { ...d[idx]!, boxes: d[idx]!.boxes?.map((b) => (b.id === id ? { id, text, x, y, w, size } : b)) }; return d; });
    }
    if (scope === 'song' && slide) return edit((d) => d.map((s) => (secOf(s.itemIndex) === secOf(slide.itemIndex) ? bare(s) : s)));
    if (scope === 'all') return edit((d) => d.map(bare));
    edit((d) => {
      for (const k of targets) if (d[k]) d[k] = bare(d[k]!);
      return d;
    });
  };

  // ---------------- slide operations ----------------
  const blankOf = (kind: DeckSlide['kind'], at: DeckSlide | undefined): DeckSlide => ({
    kind,
    lines: kind === 'lyrics' ? [''] : kind === 'note' ? [''] : [],
    title: kind === 'title' || kind === 'note' ? '' : undefined,
    itemIndex: at?.itemIndex ?? 0,
    label: kind === 'lyrics' ? 'Custom' : undefined,
    sectionCode: kind === 'lyrics' ? '+' : undefined,
  });
  const fit = (s: DeckSlide): DeckSlide[] => {
    const lines = s.lines.flatMap((l) => (l.includes('\n') ? [l] : breakLongLine(l, 42)));
    return balancedChunks(lines, style.maxLines).map((chunk, k) => ({ ...s, lines: chunk, credit: k === 0 ? s.credit : undefined, fontScale: undefined }));
  };
  /** A slide in the Message: after the message slide you're on, else at its end (or a new section after everything). */
  const addMessage = (d: MessageDraft) => {
    leaveText();
    flushTyping();
    pushHistory();
    const item = messageItem(d);
    const was = itemsNow(), on = deckRef.current[idx];
    pendingRef.current = null;
    void update(folder.id, { items: insertMessage(was, item, on && was[on.itemIndex]?.uid) });
    const f = useSets.getState().sets.find((s) => s.id === folder.id)!;
    const all = effectiveDeck(f, buildDeck(resolveItems(f.items, byId), style, credit), { withHidden: true });
    setSel(Math.max(0, all.findIndex((s) => f.items[s.itemIndex]?.uid === item.uid)));
  };
  /**
   * A section of its own (Prayer List, an event, a Welcome loop slide…): a new lineup item with its
   * own name in the slide list, right after the part being edited (after the whole Message when in it).
   */
  const addSection = (add: FolderItem[], said?: string) => {
    if (!add.length) return;
    leaveText();
    flushTyping();
    pushHistory();
    const was = itemsNow(), on = deckRef.current[idx];
    let at = on ? on.itemIndex : was.length - 1;
    if (isMessage(was[at])) while (at + 1 < was.length && isMessage(was[at + 1])) at++;
    pendingRef.current = null;
    void update(folder.id, { items: [...was.slice(0, at + 1), ...add, ...was.slice(at + 1)] });
    const f = useSets.getState().sets.find((s) => s.id === folder.id)!;
    const all = effectiveDeck(f, buildDeck(resolveItems(f.items, byId), style, credit), { withHidden: true });
    setSel(Math.max(0, all.findIndex((s) => f.items[s.itemIndex]?.uid === add[0]!.uid)));
    setToast(said ?? `New section “${add[0]!.title}”. Type on its slide.`);
  };
  const ops = {
    add: (kind: DeckSlide['kind'] = 'lyrics') => {
      // On a message slide the new one stays in the message.
      if (inMessage && kind !== 'blank') return addMessage({ msg: kind === 'title' ? 'topic' : 'text', title: '', text: '' });
      const g = cur.length ? draftGroup(cur, idx) : undefined;
      edit((d) => {
        const s = blankOf(kind, d[idx]);
        // A new slide in a song typed here gets the next verse (change it with the Part button).
        if (kind === 'lyrics' && g) Object.assign(s, partFields(nextVerse(d.slice(g.start + 1, g.end))));
        // In a song from the Library it continues the part before it.
        else if (kind === 'lyrics' && d[idx]?.kind === 'lyrics' && d[idx]!.label && d[idx]!.label !== 'Custom') Object.assign(s, { label: d[idx]!.label, sectionCode: d[idx]!.sectionCode });
        d.splice(idx + 1, 0, s);
        return d;
      }, cur.length ? idx + 1 : 0);
      if (kind === 'title') {
        // The song before this title is complete: save it now, then ask about the new one.
        flushSongs();
        setAskSong(cur.length ? idx + 1 : 0);
      }
    },
    duplicate: () => (leaveText(), true) && slide && (inMessage && slide.kind === 'note'
      ? addMessage({ msg: folder.items[slide.itemIndex]!.msg!, title: deckRef.current[idx]!.title ?? '', text: deckRef.current[idx]!.lines.join('\n') })
      : edit((d) => { d.splice(idx + 1, 0, { ...d[idx]!, lines: [...d[idx]!.lines] }); return d; }, idx + 1)),
    /** Long part: move the second half of the words to a next slide with the same part ("Verse 1, continued"). */
    continueNext: () => {
      leaveText();
      const s = deckRef.current[idx];
      if (s?.kind !== 'lyrics') return;
      const part = { label: s.label, sectionCode: s.sectionCode };
      const words = s.lines.filter((l) => l.trim());
      const chunks = words.length < 2 ? [words, ['']] : slideTooFull(s, styleFor(style, s)) ? fit(s).map((x) => x.lines) : [words.slice(0, Math.ceil(words.length / 2)), words.slice(Math.ceil(words.length / 2))];
      edit((d) => {
        d.splice(idx, 1, ...chunks.map((lines, n) => ({ ...s, ...part, lines, credit: n ? undefined : s.credit, notes: n ? undefined : s.notes, fontScale: undefined })));
        return d;
      }, idx + 1);
    },
    remove: () => (leaveText(), true) && slide && edit((d) => { d.splice(idx, 1); return d; }, idx - (idx >= cur.length - 1 ? 1 : 0)),
    hide: () => slide && edit((d) => { d[idx] = { ...d[idx]!, hidden: !d[idx]!.hidden }; return d; }),
    move: (from: number, to: number) => edit((d) => arrayMove(d, from, to), to),
    split: () => (leaveText(), true) &&
      slide && slide.lines.length > 1 &&
      edit((d) => {
        const s = d[idx]!;
        const cut = Math.ceil(s.lines.length / 2);
        d.splice(idx, 1, { ...s, lines: s.lines.slice(0, cut) }, { ...s, lines: s.lines.slice(cut), credit: undefined, notes: undefined });
        return d;
      }, idx + 1),
    merge: () => (leaveText(), true) &&
      cur[idx + 1] &&
      edit((d) => {
        const a = d[idx]!, b = d[idx + 1]!;
        d.splice(idx, 2, { ...a, lines: [...a.lines, ...b.lines].filter((l, k, all) => l.trim() || all.length === 1) });
        return d;
      }),
    fitOne: () => slide && edit((d) => { d.splice(idx, 1, ...fit(d[idx]!)); return d; }),
    fitAll: () => edit((d) => d.flatMap((s) => (slideTooFull(s, styleFor(style, s)) ? fit(s) : [s]))),
    patch: (k: number, p: Partial<DeckSlide>) => edit((d) => { d[k] = { ...d[k]!, ...p }; return d; }),
    reset: () => {
      if (!confirm('Rebuild all slides from the songs? Your hand edits to the slides will be lost.')) return;
      pushHistory();
      writeDeck(undefined);
    },
  };

  // Clipboard (slides)
  const [clip, setClip] = useState<DeckSlide | null>(null);
  const slideClipAt = useRef(0);
  const copySlide = () => { if (!slide) return; slideClipAt.current = Date.now(); setClip({ ...slide, lines: [...slide.lines] }); markCopied([slide.title, ...slide.lines].filter(Boolean).join('\n')); };
  // (shapes are copied with copyShape, below)
  /** A copy of a text box on this slide (Ctrl+D, or Ctrl+V after copying a text box). */
  const pasteBox = (b: FreeBox) => {
    if (!slide) return;
    const id = uid();
    const near = slide.boxes?.some((x) => Math.abs(x.x - b.x) < 0.01 && Math.abs(x.y - b.y) < 0.01);
    const nb: FreeBox = { ...b, id, x: near ? Math.min(0.9, b.x + 0.03) : b.x, y: near ? Math.min(0.9, b.y + 0.05) : b.y };
    edit((d) => { d[idx] = { ...d[idx]!, boxes: [...(d[idx]!.boxes ?? []), nb] }; return d; });
    setFreeSel(id);
    setFocusBox(null);
  };
  /** Words copied on a slide, pasted with nothing to type in: a new text box with them, looks kept. */
  const pasteWords = () => {
    const r = textClip.rich;
    if (!r || !slide) return;
    const size = Math.round(r.lines.find((l) => l.marks.length)?.marks[0]?.size ?? look.fontSize * 0.75);
    const base: TextLook = { size, bold: false, italic: false, underline: false, color: look.color, font: look.font };
    const out = fromLines(fromClip(r.lines, base, cleanLook({ align: r.lines[0]?.align })));
    const id = uid();
    const fb: FreeBox = { id, text: out.text, x: 0.3, y: 0.42, w: 0.4, size, looks: out.looks.some(Boolean) ? out.looks : undefined, spans: out.spans.some((x) => x?.length) ? out.spans : undefined };
    edit((d) => { d[idx] = { ...d[idx]!, boxes: [...(d[idx]!.boxes ?? []), fb] }; return d; });
    setFreeSel(id);
    setFocusBox(null);
  };
  // ---------------- shapes and picture frames ----------------
  const setShapes = (fn: (l: SlideShape[]) => SlideShape[]) =>
    edit((d) => { const s = d[idx]; if (s) { const l = fn(s.shapes ?? []); d[idx] = { ...s, shapes: l.length ? l : undefined }; } return d; });
  const patchShape = (p: Partial<SlideShape>) => shape && setShapes((l) => l.map((s) => (s.id === shape.id ? { ...s, ...p } : s)));
  const pickShape = (id: string | null) => {
    setShapeSel(id);
    if (!id) return;
    setFocusBox(null);
    setFreeSel(null);
    setSelRanges(null);
    setCaret(null);
  };
  /** Insert → Shapes: a new shape in the middle of the slide, picked and ready to move. */
  const addShape = (kind: ShapeKind, extra?: Partial<SlideShape>) => {
    if (!slide) return say('Add a slide first.');
    flushTyping();
    const sq = kind === 'ellipse' || kind === 'star' || kind === 'triangle';
    const sh: SlideShape = {
      id: uid(), kind, x: 0.35, y: 0.3, w: 0.3, h: kind === 'line' ? 0.03 : sq ? 0.3 * (16 / 9) : 0.4,
      ...(kind === 'line' ? { line: '#FFFFFF', lineW: 3 } : kind === 'frame' ? {} : { fill: '#3B82F6' }),
      ...extra,
    };
    setShapes((l) => [...l, sh]);
    pickShape(sh.id);
    setTab('shape');
  };
  /** A picture: put into the picked frame or shape, or onto the slide in a new frame its own shape. */
  const shapePicRef = useRef<HTMLInputElement>(null);
  const picFor = useRef<string | null>(null);
  const choosePicture = (into: string | null) => { picFor.current = into; shapePicRef.current?.click(); };
  const placePicture = async (file: File) => {
    const image = await compressImage(file, 1600);
    const into = picFor.current;
    picFor.current = null;
    const img = await new Promise<HTMLImageElement>((res) => { const i = new window.Image(); i.onload = () => res(i); i.onerror = () => res(i); i.src = image; });
    const ar = img.width && img.height ? Math.round((img.width / img.height) * 10000) / 10000 : undefined;
    // Into a frame: the picture fills it (cut equally at the sides), and can be cropped or resized after.
    if (into) return setShapes((l) => l.map((s) => (s.id === into ? { ...s, image, ar, fit: s.fit ?? 'cover', crop: ar ? coverCrop(ar, boxAspect(s.w, s.h)) : undefined } : s)));
    let w = 0.4, h = w * (16 / 9) * ((img.height || 3) / (img.width || 4));
    if (h > 0.8) { w *= 0.8 / h; h = 0.8; }
    addShape('frame', { image, ar, crop: [0, 0, 0, 0], fit: 'cover', x: (1 - w) / 2, y: (1 - h) / 2, w, h });
  };
  /** Put the picked text box or shape at a side or the middle of the slide. */
  const placeOnSlide = (where: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => {
    const m = 0.04;
    const at = (x: number, y: number, w: number, h: number) =>
      where === 'left' ? { x: m } : where === 'right' ? { x: 1 - m - w } : where === 'center' ? { x: (1 - w) / 2 }
        : where === 'top' ? { y: m * 1.6 } : where === 'bottom' ? { y: 1 - m * 1.6 - h } : { y: (1 - h) / 2 };
    if (shape) return patchShape(at(shape.x, shape.y, shape.w, shape.h));
    if (freeBox) {
      const el = canvasRef.current?.querySelector<HTMLElement>(`[data-free="${freeBox.id}"]`);
      const hh = el ? el.offsetHeight / ((slideW * 9) / 16) : 0.1;
      const p = at(freeBox.x, freeBox.y, freeBox.w, hh);
      return edit((d) => { d[idx] = { ...d[idx]!, boxes: d[idx]!.boxes?.map((b) => (b.id === freeBox.id ? { ...b, ...p } : b)) }; return d; });
    }
    say('Click a text box or a shape first.');
  };
  const removeShape = () => { if (!shape) return; setShapes((l) => l.filter((s) => s.id !== shape.id)); setShapeSel(null); };
  // ---- the picked object: a shape, picture or icon, or a text box (Shape Format, right-click menu) ----
  const obj: (BoxDeco & { id: string }) | undefined = shape ?? freeBox;
  const patchFree = (p: Partial<FreeBox>) => freeBox && edit((d) => { d[idx] = { ...d[idx]!, boxes: d[idx]!.boxes?.map((b) => (b.id === freeBox.id ? { ...b, ...p } : b)) }; return d; });
  const patchObj = (p: Partial<BoxDeco>) => (shape ? patchShape(p) : freeBox ? patchFree(p) : say('Click a shape, picture or text box first.'));
  /** Layers: shapes behind the words, text boxes, shapes in front. Forward and backward go one step; front and back go all the way. */
  const order = (how: 'front' | 'back' | 'forward' | 'backward') => {
    if (freeBox) {
      return edit((d) => {
        const l = [...(d[idx]!.boxes ?? [])], i = l.findIndex((b) => b.id === freeBox.id);
        if (i < 0) return d;
        const [b] = l.splice(i, 1);
        l.splice(how === 'front' ? l.length : how === 'back' ? 0 : how === 'forward' ? Math.min(l.length, i + 1) : Math.max(0, i - 1), 0, b!);
        d[idx] = { ...d[idx]!, boxes: l };
        return d;
      });
    }
    if (!shape) return say('Click a shape or text box first.');
    setShapes((l0) => {
      const l = [...l0], i = l.findIndex((x) => x.id === shape.id);
      const [sh] = l.splice(i, 1);
      if (how === 'front') return [...l, { ...sh!, front: true }];
      if (how === 'back') return [{ ...sh!, front: undefined }, ...l];
      const same = (x: SlideShape) => !!x.front === !!sh!.front;
      if (how === 'forward') {
        const j = l.findIndex((x, k) => k >= i && same(x));
        if (j >= 0) { l.splice(j + 1, 0, sh!); return l; }
        if (!sh!.front) { const k = l.findIndex((x) => x.front); l.splice(k < 0 ? l.length : k, 0, { ...sh!, front: true }); return l; }
        l.splice(i, 0, sh!); return l;
      }
      const j = [...l.keys()].filter((k) => k < i && same(l[k]!)).pop();
      if (j !== undefined) { l.splice(j, 0, sh!); return l; }
      if (sh!.front) { const k = l.map((x) => !!x.front).lastIndexOf(false); l.splice(k + 1, 0, { ...sh!, front: undefined }); return l; }
      l.splice(i, 0, sh!); return l;
    });
  };
  const turnObj = (how: 'right' | 'left' | 'flipH' | 'flipV' | 'reset') => {
    if (!obj) return say('Click a shape, picture or text box first.');
    const r = obj.rot ?? 0;
    patchObj(how === 'right' ? { rot: (r + 90) % 360 || undefined } : how === 'left' ? { rot: (r + 270) % 360 || undefined }
      : how === 'flipH' ? { flipH: !obj.flipH || undefined } : how === 'flipV' ? { flipV: !obj.flipV || undefined } : { rot: undefined, flipH: undefined, flipV: undefined });
  };
  /** Insert → Shapes (the gallery): a shape from the library, in the middle of the slide, at its best width ÷ height. */
  const addLibShape = (l: LibShape) => {
    // PowerPoint's own shapes stay PowerPoint shapes (and rectangles and ovals can hold a picture).
    const native: Record<string, ShapeKind> = { 'rectangles-rectangle': 'rect', 'rectangles-rounded-rectangle': 'round', 'basic-shapes-oval': 'ellipse', 'basic-shapes-triangle': 'triangle', 'stars-and-banners-5-point-star': 'star', 'block-arrows-right-arrow': 'arrow', 'lines-line': 'line', 'lines-arrow': 'line', 'lines-double-arrow': 'line' };
    const k = native[l.id];
    if (k) return addShape(k, k === 'line' ? { head: l.head, tail: l.tail } : {});
    const w = l.open ? 0.3 : 0.22, h = Math.min(0.7, (w * 16) / 9 / (l.ratio ?? 1));
    addShape('path', {
      d: l.d, name: l.name, x: (1 - w) / 2, y: (1 - h) / 2, w, h,
      ...(l.open ? { open: true, line: '#FFFFFF', lineW: 3, fill: undefined, head: l.head, tail: l.tail } : { fill: '#4472C4', line: '#2F528F', lineW: 1 }),
    });
  };
  /** Insert → Icons: an icon, square on screen, white (change its colour with Fill). */
  const addIcon = (i: IconDef) => {
    const w = 0.12, h = (w * 16) / 9;
    addShape('icon', { d: i.d, name: i.name, x: (1 - w) / 2, y: (1 - h) / 2, w, h, fill: '#FFFFFF', lineW: 2 });
  };
  /** Right-click (or long-press) on the slide: a menu for what was clicked, like PowerPoint's, with a small format bar for words. */
  const [rmenu, setRmenu] = useState<{ x: number; y: number; kind: 'text' | 'shape' | 'slide'; word: string } | null>(null);
  const openCtx = (e: React.MouseEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest('button, input, select, textarea')) return;
    e.preventDefault();
    const sh = t.closest('[data-shape]')?.getAttribute('data-shape');
    const fr = t.closest('[data-free]')?.getAttribute('data-free');
    const bx = t.closest('[data-box]')?.getAttribute('data-box');
    if (sh) pickShape(sh);
    else if (fr) { setFreeSel(fr); setShapeSel(null); }
    else if (bx === 'head' || bx === 'body') { setFocusBox(bx); setShapeSel(null); }
    const sel = window.getSelection()?.toString().trim() ?? '';
    const word = sel || (t.closest('[contenteditable]') ? (wordAtPoint(e.clientX, e.clientY) ?? '') : '');
    setRmenu({ x: e.clientX, y: e.clientY, kind: sh ? 'shape' : fr || bx ? 'text' : 'slide', word: word.slice(0, 40) });
  };
  const applyQuickStyle = (q: QuickStyle) => {
    if (!obj) return say('Click a shape or text box first.');
    if (shape?.kind === 'icon') return patchShape({ fill: q.deco.line ?? q.deco.fill });
    patchObj(q.deco);
    if (freeBox && q.text) patchFree({ ...q.deco, color: q.text });
  };
  const copyShape = () => { if (!shape) return; textClip.shape = { ...shape }; textClip.box = null; textClip.rich = null; textClip.at = Date.now(); markCopied(''); say('Shape copied. Press Ctrl+V for a copy.'); };
  /** The whole picture again: no crop, the frame takes the picture's own shape (same width). */
  const resetPicture = () => {
    if (!shape?.image) return;
    setCropSel(null);
    const ar = shape.ar;
    if (!ar) return patchShape({ fit: 'contain', crop: undefined });
    const h = (shape.w * 16) / 9 / ar;
    patchShape({ fit: 'cover', crop: [0, 0, 0, 0], h, y: shape.y + (shape.h - h) / 2 });
  };
  const pasteShape = (s: SlideShape) => {
    const near = slide?.shapes?.some((x) => Math.abs(x.x - s.x) < 0.01 && Math.abs(x.y - s.y) < 0.01);
    const n = { ...s, id: uid(), x: near ? Math.min(0.9, s.x + 0.03) : s.x, y: near ? Math.min(0.9, s.y + 0.05) : s.y };
    setShapes((l) => [...l, n]);
    pickShape(n.id);
  };

  /** Ctrl+V on the slide: a copied shape, text box or words if they were copied last, else the copied slide. */
  /** Ctrl+V on the slide (not typing in a box): words or a picture copied outside Psalter become a new text box
   *  or picture; what was copied in Psalter pastes as before. */
  const pasteWait = useRef(0);
  const pasteOutside = useRef<(e: ClipboardEvent) => void>(() => undefined);
  pasteOutside.current = (e) => {
    const t = e.target as HTMLElement | null;
    if (t?.closest?.('input, textarea, select, [contenteditable="true"], [contenteditable=""]')) return;
    if (!pasteWait.current && !t?.closest?.('main')) return;
    pasteWait.current = 0;
    const cd = e.clipboardData;
    const pic = [...(cd?.files ?? [])].find((f) => f.type.startsWith('image/'));
    const text = (cd?.getData('text/plain') ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
    e.preventDefault();
    if (pic && slide) { picFor.current = null; void placePicture(pic); return; }
    if (text && slide && text !== (textClip.plain ?? '').trim()) { addTextBox('text', text); say('Pasted into a new text box.'); return; }
    pasteAny();
  };
  useEffect(() => {
    const h = (e: ClipboardEvent) => pasteOutside.current(e);
    document.addEventListener('paste', h);
    return () => document.removeEventListener('paste', h);
  }, []);
  const pasteAny = () => {
    if (textClip.at > slideClipAt.current && slide) {
      if (textClip.shape) return pasteShape(textClip.shape);
      if (textClip.box) return pasteBox(textClip.box);
      if (textClip.rich) return pasteWords();
    }
    pasteSlide();
  };
  const cutSlide = () => { leaveText(); copySlide(); ops.remove(); };
  const pasteSlide = () => clip && (inMessage && clip.kind !== 'blank'
    ? addMessage({ msg: 'text', title: clip.title ?? '', text: clip.lines.map((l) => l.split('\n').pop()!).join('\n') })
    : edit((d) => { d.splice(idx + 1, 0, { ...clip, lines: [...clip.lines], itemIndex: d[idx]?.itemIndex ?? clip.itemIndex }); return d; }, idx + 1));

  // Change case of the slide's words
  const changeCase = (mode: 'upper' | 'lower' | 'sentence' | 'title') => {
    const f = (t: string) =>
      mode === 'upper' ? t.toUpperCase()
        : mode === 'lower' ? t.toLowerCase()
          : mode === 'title' ? t.toLowerCase().replace(/(^|\s|["“(])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase())
            : t.toLowerCase().replace(/(^\s*\p{L})/u, (m) => m.toUpperCase());
    // Highlighted words, the word at the cursor, or the picked box: only those words (each letter keeps its look).
    if (tgt) {
      flushTyping();
      const rg = ranges?.length ? ranges : caretNow ? (caretWord ? [{ line: caretNow.line, ...caretWord }] : null) : tgtLines.map((l, i) => ({ line: i, from: 0, to: l.length }));
      if (!rg) return say('Put the cursor in a word, or highlight words, then change their case.');
      return edit((d) => {
        const s = d[idx];
        const T = s && tgtOf(style, s, tgt);
        if (!s || !T) return d;
        const out = fromLines(caseRanges(toLines(T.text, T.rich.looks, T.rich.spans), rg, f));
        d[idx] = T.set({ looks: out.looks, spans: out.spans }, out.text);
        return d;
      });
    }
    // Save what's being typed first, then change the saved words.
    (document.activeElement as HTMLElement | null)?.blur?.();
    const slide = deckRef.current[idx];
    if (!slide) return;
    ops.patch(idx, { lines: slide.lines.map((l) => (l.includes('\n') ? l : f(l))), title: slide.title ? f(slide.title) : slide.title, subtitle: slide.subtitle ? f(slide.subtitle) : slide.subtitle });
  };

  /** Put text where the cursor is on the slide; if no text box is active, add it as a new line. */
  const insertText = (t: string) => {
    const a = document.activeElement as HTMLElement | null;
    if (a?.classList.contains('ps-edit')) {
      document.execCommand('insertText', false, t);
      return;
    }
    if (!slide) return;
    if (slide.kind === 'title') ops.patch(idx, { subtitle: [slide.subtitle, t].filter(Boolean).join(' ') });
    else ops.patch(idx, { lines: [...slide.lines.filter((l) => l.trim()), t] });
  };

  // Add a song to the lineup (and its slides, if the slides were edited by hand).
  const addSong = (song: SongRecord) => {
    const items = [...folder.items, songItem(song.id)];
    const itemIndex = items.length - 1;
    if (!edited) {
      void update(folder.id, { items });
      return;
    }
    const lib = new Map(byId);
    lib.set(song.id, song);
    const extra = buildDeck(resolveItems([items[itemIndex]!], lib), style, credit).map((s) => ({ ...s, itemIndex }));
    pushHistory();
    const next = [...deckRef.current, ...extra];
    pendingRef.current = next;
    deckRef.current = next;
    void update(folder.id, { items, deck: next, deckSig: itemsSignature(items) });
    setSel(next.length - extra.length);
  };

  // ---------------- songs typed here (title slide + its slides → My Songs) ----------------
  const saveMine = useLibrary((s) => s.saveMine);
  const [askSong, setAskSong] = useState<number | null>(null);
  const [songSheet, setSongSheet] = useState(false);
  const byIdRef = useRef(byId);
  byIdRef.current = byId;
  /** Save every song typed in this deck that changed. */
  const flushSongs = () => {
    const d = deckRef.current;
    d.forEach((s, k) => {
      if (s.kind !== 'title' || !s.song) return;
      const old = byIdRef.current.get(s.song.id);
      const rec = draftRecord(d, k, old);
      if (rec && draftChanged(rec, old)) saveMine({ ...rec, updatedAt: new Date().toISOString() }).catch((e: Error) => say(e.message));
    });
  };
  const flushRef = useRef(flushSongs);
  flushRef.current = flushSongs;
  // Auto-save shortly after each change, and when the editor closes.
  useEffect(() => {
    const t = setTimeout(() => flushRef.current(), 700);
    return () => clearTimeout(t);
  }, [cur]);
  useEffect(() => () => flushRef.current(), []);

  /** Turn the title slide at `at` into a new song in My Songs (and in the lineup). */
  const makeSong = (at: number, v: { title: string; type: 'praise' | 'worship'; language: 'en' | 'tl' }) => {
    const id = `mine-${uid()}`;
    const d = clone(deckRef.current);
    if (!d[at]) return;
    d[at] = { ...d[at]!, title: v.title, song: { id, type: v.type, language: v.language } };
    const g = draftGroup(d, at)!;
    // The song goes into the lineup right after the item before it, so Lead/Live follow the slides.
    const insertAt = Math.min(folder.items.length, at > 0 ? d[at - 1]!.itemIndex + 1 : 0);
    const items = [...folder.items];
    items.splice(insertAt, 0, songItem(id));
    d.forEach((s, k) => {
      if (k >= g.start && k < g.end) s.itemIndex = insertAt;
      else if (s.itemIndex >= insertAt) s.itemIndex += 1;
    });
    pushHistory();
    pendingRef.current = d;
    deckRef.current = d;
    void update(folder.id, { items, deck: d, deckSig: itemsSignature(items) });
    const rec = draftRecord(d, at);
    setAskSong(null);
    if (rec)
      saveMine(rec)
        .then(() => say(`“${v.title}” is saved to My Songs. Slides you add after it become part of the song.`))
        .catch((e: Error) => say(e.message));
  };
  /** Only words, no title slide yet: put a title slide in front of them, then ask for the song's name. */
  const saveWordsAsSong = () => {
    leaveText();
    const d = deckRef.current;
    let start = idx;
    while (start > 0 && d[start - 1]!.kind === 'lyrics' && d[start - 1]!.itemIndex === d[idx]!.itemIndex) start--;
    if (d[start - 1]?.kind === 'title' && d[start - 1]!.itemIndex === d[idx]!.itemIndex) return setAskSong(start - 1);
    edit((x) => { x.splice(start, 0, blankOf('title', x[start])); return x; }, start);
    setAskSong(start);
  };

  /** Save from the Song & parts pop-up: the song's slides are rebuilt from its parts. */
  const saveSongParts = (v: SongEdit) => {
    const g = draftGroup(deckRef.current, idx);
    if (!g) return;
    edit((d) => {
      const t = d[g.start]!;
      const itemIndex = t.itemIndex;
      const old = d.slice(g.start + 1, g.end).filter((s) => s.kind === 'lyrics' || s.kind === 'note');
      const slides = v.parts.flatMap((p, k): DeckSlide[] => {
        const o = old[k];
        const lines = p.text.split('\n').map((x) => x.trimEnd()).filter(Boolean);
        const s: DeckSlide = { ...(o?.kind === 'lyrics' ? o : {}), kind: 'lyrics', itemIndex, lines: lines.length ? lines : [''], ...partFields(p.part), fontScale: undefined };
        return slideTooFull(s, styleFor(style, s)) ? fit(s) : [s];
      });
      d.splice(g.start, g.end - g.start, { ...t, title: v.title, subtitle: v.artist || undefined, song: { ...g.song, type: v.type, language: v.language } }, ...slides);
      return d;
    }, g.start);
    flushSongs();
    setSongSheet(false);
    say('Song saved to My Songs');
  };

  // ---------------- UI state ----------------
  const [tab, setTab] = useState<Tab>('home');
  const [fileOpen, setFileOpen] = useState(false);
  const [pane, setPane] = useState<Pane>(null);
  const [wide, setWide] = useState(false);
  const [view, setView] = useState<View>('normal');
  const [notesOpen, setNotesOpen] = useState(false);
  const [thumbs, setThumbs] = useState(true);
  const [zoom, setZoom] = useState(100);
  const [colour, setColour] = useState<'colour' | 'grey' | 'bw'>('colour');
  const [picker, setPicker] = useState<null | 'library' | 'title'>(null);
  const [share, setShare] = useState(false);
  /** "New slide": where should it go? */
  const [addOpen, setAddOpen] = useState(false);
  const [msgKind, setMsgKind] = useState<MsgKind | null>(null);
  /** "New section": its name being typed (null: closed). */
  const [sectionName, setSectionName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [preview, setPreview] = useState<null | { kind: 'transition' | 'animation'; n: number }>(null);
  const [printing, setPrinting] = useState(false);
  const picRef = useRef<HTMLInputElement>(null);
  const bgFileRef = useRef<HTMLInputElement>(null);
  const mediaFileRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const pendingFolder = useRef<string | undefined>(undefined);
  const [libTab, setLibTab] = useState<'loops' | 'looks' | 'files' | 'folders' | 'bins'>('loops');
  const openLib = (t: typeof libTab) => { setLibTab(t); setPane('library'); };
  const [dimLive, setDimLive] = useState<number | null>(null);
  const commitDim = () => {
    if (dimLive !== null) fmt({ dim: dimLive });
    setDimLive(null);
  };
  /** Add pictures/videos to My backgrounds; one file goes straight onto the slide. */
  const importMedia = async (files: File[], folder = pendingFolder.current) => {
    pendingFolder.current = undefined;
    if (!files.length) return;
    const big = files.find((f) => f.size > 400 * 1024 * 1024);
    if (big && !confirm(`“${big.name}” is very large. It will use a lot of space on this device. Add it anyway?`)) return;
    say(`Adding ${files.length} file${files.length === 1 ? '' : 's'}…`);
    const added = await useMedia.getState().addFiles(files, folder);
    if (added.length === 1) applyBg(fileBackground(added[0]!), '#FFFFFF');
    say(added.length ? `Added ${added.length} to My backgrounds${folder ? ` · ${folder}` : ''}` : 'No pictures or videos found');
    openLib(folder ? 'folders' : 'files');
  };
  const chooseFolder = () => {
    // Phones can't pick a folder: pick several files and name the folder instead.
    const canFolder = 'webkitdirectory' in document.createElement('input') && !window.matchMedia('(pointer: coarse)').matches;
    if (canFolder) folderRef.current?.click();
    else {
      const name = prompt('Name this folder (e.g. Christmas). Then pick the pictures or videos for it.');
      if (!name?.trim()) return;
      pendingFolder.current = name.trim();
      mediaFileRef.current?.click();
    }
  };
  const filter = colour === 'grey' ? 'grayscale(1)' : colour === 'bw' ? 'grayscale(1) contrast(2.2)' : undefined;
  const say = (t: string) => setToast(t);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const visibleIndex = cur.slice(0, idx).filter((d) => !d.hidden).length;
  const present = (from: 'start' | 'current', presenter = false) => {
    const q = new URLSearchParams();
    if (presenter) q.set('mode', 'presenter');
    if (from === 'current' && visibleIndex) q.set('start', String(visibleIndex));
    flushTyping();
    nav(`/present/${folder.id}${q.toString() ? `?${q}` : ''}`);
  };
  const download = async (kind: 'pptx' | 'pdf' = 'pptx') => {
    leaveText();
    setBusy(true);
    const name = folder.name || folder.service || 'Lineup';
    say(kind === 'pdf' ? 'Making the PDF…' : 'Making the PowerPoint…');
    try {
      if (kind === 'pdf') {
        const [{ deckPdf }, { safeName, saveFile }] = await Promise.all([import('../lib/deckPdf'), import('../lib/saveFile')]);
        await saveFile(await deckPdf(deckRef.current, style, (n, of) => say(`Making the PDF… slide ${n} of ${of}`)), `${safeName(name)}.pdf`);
        say('PDF saved to Downloads');
      } else {
        const { exportPptx } = await import('../lib/ppt');
        await exportPptx(deckRef.current, style, name, useChurch.getState().profile);
        say('PowerPoint saved to Downloads');
      }
    } catch (e) {
      console.error('Download failed:', e);
      say(`Could not save it: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };
  const print = () => {
    setPrinting(true);
    setFileOpen(false);
    setTimeout(() => window.print(), 400);
  };
  useEffect(() => {
    const done = () => setPrinting(false);
    window.addEventListener('afterprint', done);
    return () => window.removeEventListener('afterprint', done);
  }, []);
  const playPreview = (kind: 'transition' | 'animation') => setPreview({ kind, n: Date.now() });

  const tooFull = cur.map((d) => slideTooFull(d, styleFor(style, d)));
  const hiddenCount = cur.filter((d) => d.hidden).length;
  const issues = useMemo(() => {
    const out: { k: number; text: string }[] = [];
    cur.forEach((d, k) => {
      if (tooFull[k]) out.push({ k, text: 'Too much text to read from the back' });
      if ((d.kind === 'lyrics' || d.kind === 'note') && !d.lines.some((l) => l.trim()) && !d.title?.trim()) out.push({ k, text: 'Empty slide' });
      if (d.kind === 'title' && !d.title?.trim()) out.push({ k, text: 'Title slide without a title' });
    });
    folder.items.forEach((it, itemIndex) => {
      const s = it.songId ? byId.get(it.songId) : undefined;
      if (s && !s.body.trim()) {
        const k = cur.findIndex((d) => d.itemIndex === itemIndex);
        out.push({ k: Math.max(0, k), text: `“${s.title}” has no words yet (title slide only)` });
      }
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur, folder.items, byId, style]);

  // ---------------- keyboard ----------------
  const keysRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keysRef.current = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    const typing = t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'F5') { e.preventDefault(); present(e.shiftKey ? 'current' : 'start'); return; }
    if (e.key === 'Escape') {
      if (fileOpen) setFileOpen(false);
      else if (view === 'reading') setView('normal');
      else if (cropping) setCropSel(null);
      else if (shape && !typing) setShapeSel(null);
      else if (pane) setPane(null);
      return;
    }
    if (mod && e.key.toLowerCase() === 'f') { e.preventDefault(); setPane('find'); return; }
    if (mod && e.key.toLowerCase() === 'm') { e.preventDefault(); ops.add(); return; }
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); flushTyping(); say('Saved. Changes save by themselves.'); return; }
    // PowerPoint's formatting keys: also while typing in a box (then they change that box).
    if (mod && !e.altKey && slide) {
      const bigger = (e.shiftKey && (e.code === 'Period' || e.key === '>')) || (!e.shiftKey && (e.code === 'BracketRight' || e.key === ']'));
      const smaller = (e.shiftKey && (e.code === 'Comma' || e.key === '<')) || (!e.shiftKey && (e.code === 'BracketLeft' || e.key === '['));
      const n = shown.fontSize;
      const f: (Partial<SlideStyle> & { script?: 'super' | 'sub' | null }) | null = bigger ? { fontSize: e.code.startsWith('Bracket') ? n + 1 : FONT_SIZES.find((s) => s > n) ?? n + 8 }
        : smaller ? { fontSize: e.code.startsWith('Bracket') ? Math.max(6, n - 1) : [...FONT_SIZES].reverse().find((s) => s < n) ?? Math.max(6, n - 2) }
        // Ctrl+Shift+= raised (x²), Ctrl+= lowered (x₂), like PowerPoint. Pressed again: back to normal.
        : (e.code === 'Equal' || e.code === 'NumpadAdd') && tgt ? { script: e.shiftKey ? (shown.script === 'super' ? null : ('super' as const)) : (shown.script === 'sub' ? null : ('sub' as const)) }
        : e.shiftKey ? null
        : ({ b: { bold: !shown.bold }, i: { italic: !shown.italic }, u: { underline: !shown.underline }, l: { align: 'left' }, e: { align: 'center' }, r: { align: 'right' }, j: { align: 'justify' } } as Record<string, Partial<SlideStyle>>)[e.key.toLowerCase()] ?? null;
      if (f) { e.preventDefault(); flushTyping(); fmt(f); return; }
      // Ctrl+D on a text box: a copy of it.
      if (e.key.toLowerCase() === 'd' && freeBox) { e.preventDefault(); flushTyping(); pasteBox(freeBox); return; }
    }
    if (typing) return;
    if (shape) {
      // A picked shape: Delete, Ctrl+C / D, arrows move it (Shift: further), Esc lets go.
      const k = e.key, step = e.shiftKey ? 0.05 : 0.01;
      const nudge = k === 'ArrowLeft' ? { x: shape.x - step } : k === 'ArrowRight' ? { x: shape.x + step } : k === 'ArrowUp' ? { y: shape.y - step } : k === 'ArrowDown' ? { y: shape.y + step } : null;
      if (nudge && !mod) { e.preventDefault(); patchShape(nudge); return; }
      if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); removeShape(); return; }
      if (mod && k.toLowerCase() === 'c') { e.preventDefault(); copyShape(); return; }
      if (mod && k.toLowerCase() === 'd') { e.preventDefault(); pasteShape(shape); return; }
      if (k === 'Escape') { if (cropping) setCropSel(null); else setShapeSel(null); return; }
      if (k === 'Enter' && cropping) { setCropSel(null); return; }
    }
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); ops.duplicate(); return; }
    if (mod && e.key.toLowerCase() === 'c' && freeBox) {
      // A picked text box (not being typed in) is copied, not the slide.
      textClip.box = { ...freeBox };
      textClip.rich = null;
      textClip.shape = null;
      textClip.at = Date.now();
      markCopied(freeBox.text);
      say('Text box copied. Press Ctrl+V for a copy.');
      return;
    }
    if (mod && e.key.toLowerCase() === 'c') { copySlide(); return; }
    if (mod && e.key.toLowerCase() === 'x') { cutSlide(); return; }
    if (mod && e.key.toLowerCase() === 'v') {
      // The paste event says what was copied (words or a picture from outside Psalter); if none comes, paste ours.
      const at = Date.now();
      pasteWait.current = at;
      window.setTimeout(() => { if (pasteWait.current === at) { pasteWait.current = 0; pasteAny(); } }, 250);
      return;
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && freeBox) {
      // A picked text box (not being typed in) goes, not the slide.
      e.preventDefault();
      edit((d) => { const rest = d[idx]!.boxes?.filter((b) => b.id !== freeBox.id); d[idx] = { ...d[idx]!, boxes: rest?.length ? rest : undefined }; return d; });
      setFreeSel(null);
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); ops.remove(); return; }
    if (['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); setSel(Math.min(cur.length - 1, idx + 1)); }
    if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); setSel(Math.max(0, idx - 1)); }
    if (e.key === 'Home') setSel(0);
    if (e.key === 'End') setSel(cur.length - 1);
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keysRef.current(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  // ---------------- ribbon ----------------
  const ribbon = (() => {
    const scopeGroup = (
      <Group label="Apply to">
        <div className="flex flex-col gap-0.5">
          <SmallBtn icon={<RectangleHorizontal size={15} />} label={`${picked.length > 1 ? `${picked.length} slides` : 'This slide'}${shape ? ' · shape' : wordSel?.length ? ' · highlighted words' : lineSel?.length ? ` · ${lineSel.length} line${lineSel.length > 1 ? 's' : ''}` : caretNow ? (caretWord ? ' · word at cursor' : ' · next words typed') : freeBox ? ' · whole text box' : boxOn ? (boxOn === 'head' ? ' · whole heading' : ' · all the words') : ''}`} title="What the buttons change. Highlight words for just those; with only the cursor in a box, the word it is in; press Esc in a box for all of it." active={scope === 'slide' || !!ranges?.length} onClick={() => setScope('slide')} />
          <SmallBtn icon={<Music size={15} />} label={inMessage ? 'The message' : 'This song'} active={scope === 'song'} onClick={() => setScope('song')} />
          <SmallBtn icon={<Layers size={15} />} label="All slides" active={scope === 'all'} onClick={() => setScope('all')} />
        </div>
      </Group>
    );
    const newSlideMenu = (
      <Menu trigger={(open) => <BigBtn icon={<Plus size={22} />} label="New Slide" caret onClick={open} />}>
        {(close) => (
          <div className="p-1 w-56">
            {([['lyrics', 'Lyrics', 'Words of a song'], ['title', 'Title slide', 'Song name and artist'], ['note', 'Heading and text', 'Welcome, prayer, offering…'], ['blank', 'Blank', 'Black screen between songs']] as const).map(([k, l, sub]) => (
              <MenuRow key={k} label={l} sub={sub} onClick={() => { ops.add(k); close(); }} />
            ))}
            <div className="section-title px-3 pt-2 pb-1">Section of its own</div>
            <MenuRow label="New section…" sub="Its own name in the slide list: Prayer List, an event, Welcome loop slides" onClick={() => { setSectionName(''); close(); }} />
            <div className="section-title px-3 pt-2 pb-1">Message (its own section)</div>
            {MSG_KINDS.map((x) => <MenuRow key={x.kind} label={x.label} sub={x.hint} onClick={() => { setMsgKind(x.kind); close(); }} />)}
          </div>
        )}
      </Menu>
    );
    const shapesMenu = (big: boolean) => (
      <Menu trigger={(open) => big ? <BigBtn icon={<Shapes size={22} />} label="Shapes" caret onClick={open} title="Shapes: lines, arrows, stars, crosses, banners, callouts and more" /> : <SmallBtn icon={<Shapes size={15} />} label="Shapes" caret onClick={open} />}>
        {(close) => <ShapeGallery onPick={(l) => { addLibShape(l); close(); }} />}
      </Menu>
    );
    const iconsMenu = (big: boolean) => (
      <Menu trigger={(open) => big ? <BigBtn icon={<Smile size={22} />} label="Icons" caret onClick={open} title="Icons for sermons and church slides: praying hands, cross, Bible, phone and more" /> : <SmallBtn icon={<Smile size={15} />} label="Icons" caret onClick={open} />}>
        {(close) => <IconPicker onPick={(i) => { addIcon(i); close(); }} />}
      </Menu>
    );
    const isIcon = shape?.kind === 'icon';
    const isOpen = !!shape && (shape.kind === 'line' || !!shape.open);
    const fillMenu = obj && (
      <Menu trigger={(open) => <SmallBtn icon={<PaintBucket size={15} />} label={isIcon ? 'Icon Colour' : 'Shape Fill'} caret onClick={open} title={isIcon ? 'The icon\'s colour' : 'Fill colour, gradient or see-through'} />}>
        {(close) => (
          <ColorPanel value={obj.fill} onPick={(c) => { patchObj({ fill: c, grad: undefined }); close(); }} onNone={isIcon ? undefined : () => { patchObj({ fill: undefined, grad: undefined }); close(); }} noneLabel="No Fill">
            {!isIcon && !isOpen && (
              <>
                <GradientRow base={obj.fill ?? '#4472C4'} onPick={(g) => { patchObj(g); close(); }} />
                <label className="flex items-center gap-2 border-t border-line/50 pt-2 text-xs">
                  See-through
                  <input type="range" min={0} max={90} step={5} value={Math.round((obj.clear ?? 0) * 100)} onChange={(e) => patchObj({ clear: Number(e.target.value) / 100 || undefined })} className="flex-1" aria-label="How see-through the fill is" />
                  <span className="w-8 text-right">{Math.round((obj.clear ?? 0) * 100)}%</span>
                </label>
              </>
            )}
          </ColorPanel>
        )}
      </Menu>
    );
    const outlineMenu = obj && !isIcon && (
      <Menu trigger={(open) => <SmallBtn icon={<Pencil size={15} />} label="Shape Outline" caret onClick={open} title="Outline (border) colour, weight, dashes and arrows" />}>
        {(close) => (
          <ColorPanel value={obj.line} onPick={(c) => { patchObj({ line: c, lineW: obj.lineW ?? (freeBox ? 1.5 : 2) }); close(); }} onNone={isOpen ? undefined : () => { patchObj({ line: undefined }); close(); }} noneLabel="No Outline">
            <div className="border-t border-line/50 pt-2 space-y-2">
              <div className="text-xs font-semibold">Weight</div>
              <div className="flex flex-wrap gap-1">
                {[0.75, 1, 1.5, 2.25, 3, 4.5, 6].map((v) => (
                  <button key={v} type="button" onMouseDown={keepFocus} onClick={() => patchObj({ lineW: v, line: obj.line ?? '#FFFFFF' })}
                    className={`h-7 px-1.5 rounded-md text-xs ring-1 ${(obj.lineW ?? 2) === v ? 'ring-accent' : 'ring-line/50'}`}>{v} pt</button>
                ))}
              </div>
              <div className="text-xs font-semibold">Dashes</div>
              <div className="flex gap-1">
                {(['solid', 'dot', 'dash', 'dashdot', 'long'] as Dash[]).map((d) => (
                  <button key={d} type="button" aria-label={`Dashes: ${d}`} title={d === 'solid' ? 'Solid' : d === 'dot' ? 'Dots' : d === 'dash' ? 'Dashes' : d === 'dashdot' ? 'Dash dot' : 'Long dashes'} onMouseDown={keepFocus}
                    onClick={() => patchObj({ dash: d === 'solid' ? undefined : d, line: obj.line ?? '#FFFFFF' })}
                    className={`h-7 w-10 rounded-md ring-1 grid place-items-center ${(obj.dash ?? 'solid') === d ? 'ring-accent' : 'ring-line/50'}`}>
                    <svg width="28" height="4"><line x1="1" y1="2" x2="27" y2="2" stroke="currentColor" strokeWidth="2" strokeDasharray={d === 'dot' ? '2 3' : d === 'dash' ? '6 4' : d === 'dashdot' ? '6 3 2 3' : d === 'long' ? '11 4' : undefined} /></svg>
                  </button>
                ))}
              </div>
              {isOpen && shape && (
                <>
                  <div className="text-xs font-semibold">Arrows</div>
                  <div className="flex flex-wrap gap-1">
                    {([['None', 'none', 'none'], ['→ End', 'none', 'arrow'], ['← Start', 'arrow', 'none'], ['↔ Both', 'arrow', 'arrow']] as const).map(([l, hd, tl]) => (
                      <button key={l} type="button" onMouseDown={keepFocus} onClick={() => patchShape({ head: hd === 'none' ? undefined : hd, tail: tl === 'none' ? undefined : tl })}
                        className={`h-7 px-2 rounded-md text-xs ring-1 ${(shape.head ?? 'none') === hd && (shape.tail ?? 'none') === tl ? 'ring-accent' : 'ring-line/50'}`}>{l}</button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </ColorPanel>
        )}
      </Menu>
    );
    const effectsMenu = obj && (
      <Menu trigger={(open) => <SmallBtn icon={<Sparkles size={15} />} label="Shape Effects" caret onClick={open} title="Shadow, glow, soft edges and reflection" />}>
        {() => (
          <div className="p-2 w-64 space-y-2 text-sm">
            <div className="text-xs font-semibold">Preset</div>
            <div className="flex flex-wrap gap-1">
              {([['None', { shadow: undefined, glow: undefined, soft: undefined, reflect: undefined }], ['Lifted', { shadow: 'b' }], ['Glowing', { glow: { color: '#FFD966', size: 10 } }], ['Soft photo', { soft: 10 }], ['Mirror', { reflect: 0.5 }], ['Shadow + glow', { shadow: 'br', glow: { color: '#5B9BD5', size: 6 } }]] as [string, Partial<BoxDeco>][]).map(([l, p]) => (
                <button key={l} type="button" onMouseDown={keepFocus} onClick={() => patchObj(p)} className="h-7 px-2 rounded-md text-xs ring-1 ring-line/50 hover:ring-accent">{l}</button>
              ))}
            </div>
            <div className="text-xs font-semibold">Shadow</div>
            <div className="flex flex-wrap gap-1">
              {([['None', undefined], ['Bottom right', 'br'], ['Below', 'b'], ['All round', 'c'], ['Inside', 'inner']] as const).map(([l, v]) => (
                <button key={l} type="button" onMouseDown={keepFocus} onClick={() => patchObj({ shadow: v })} className={`h-7 px-2 rounded-md text-xs ring-1 ${obj.shadow === v ? 'ring-accent' : 'ring-line/50'}`}>{l}</button>
              ))}
            </div>
            <div className="text-xs font-semibold">Glow</div>
            <div className="flex flex-wrap gap-1 items-center">
              <button type="button" onMouseDown={keepFocus} onClick={() => patchObj({ glow: undefined })} className={`h-7 px-2 rounded-md text-xs ring-1 ${!obj.glow ? 'ring-accent' : 'ring-line/50'}`}>None</button>
              {(['#FFD966', '#5B9BD5', '#FFFFFF', '#ED7D31', '#70AD47', '#FF66CC']).map((c) => [5, 10, 18].map((n) => (
                <button key={c + n} type="button" aria-label={`Glow ${n} pt ${c}`} title={`${n} pt glow`} onMouseDown={keepFocus} onClick={() => patchObj({ glow: { color: c, size: n } })}
                  className="h-6 w-6 rounded-md ring-1 ring-line/50" style={{ background: '#333', boxShadow: `0 0 ${n / 2}px ${c}` }} />
              )))}
            </div>
            <div className="text-xs font-semibold">Soft Edges</div>
            <div className="flex flex-wrap gap-1">
              {[0, 2.5, 5, 10, 25].map((v) => (
                <button key={v} type="button" onMouseDown={keepFocus} onClick={() => patchObj({ soft: v || undefined })} className={`h-7 px-2 rounded-md text-xs ring-1 ${(obj.soft ?? 0) === v ? 'ring-accent' : 'ring-line/50'}`}>{v ? `${v} pt` : 'None'}</button>
              ))}
            </div>
            <div className="text-xs font-semibold">Reflection</div>
            <div className="flex flex-wrap gap-1">
              {([['None', 0], ['Tight', 0.3], ['Half', 0.55], ['Full', 0.9]] as const).map(([l, v]) => (
                <button key={l} type="button" onMouseDown={keepFocus} onClick={() => patchObj({ reflect: v || undefined })} className={`h-7 px-2 rounded-md text-xs ring-1 ${(obj.reflect ?? 0) === v ? 'ring-accent' : 'ring-line/50'}`}>{l}</button>
              ))}
            </div>
            <p className="text-[11px] text-muted">Soft edges and reflections show in Psalter and PDFs; PowerPoint keeps shadows and glows.</p>
          </div>
        )}
      </Menu>
    );
    const arrangeMenu = (
      <Menu trigger={(open) => <SmallBtn icon={<BringToFront size={15} />} label="Arrange" caret onClick={open} disabled={!obj} title="Order, align and turn the picked shape or text box" />}>
        {(close) => (
          <div className="p-1 w-60">
            <div className="px-3 pt-1 text-xs font-semibold text-muted">Order Objects</div>
            <MenuRow label="Bring to Front" onClick={() => { order('front'); close(); }} />
            <MenuRow label="Send to Back" onClick={() => { order('back'); close(); }} />
            <MenuRow label="Bring Forward" onClick={() => { order('forward'); close(); }} />
            <MenuRow label="Send Backward" onClick={() => { order('backward'); close(); }} />
            <div className="px-3 pt-2 text-xs font-semibold text-muted">Align on the slide</div>
            {([['left', 'Align Left'], ['center', 'Align Centre'], ['right', 'Align Right'], ['top', 'Align Top'], ['middle', 'Align Middle'], ['bottom', 'Align Bottom']] as const).map(([k, l]) => (
              <MenuRow key={k} label={l} onClick={() => { placeOnSlide(k); close(); }} />
            ))}
            <div className="px-3 pt-2 text-xs font-semibold text-muted">Rotate</div>
            <MenuRow label="Rotate Right 90°" onClick={() => turnObj('right')} />
            <MenuRow label="Rotate Left 90°" onClick={() => turnObj('left')} />
            <MenuRow label="Flip Vertical" onClick={() => turnObj('flipV')} />
            <MenuRow label="Flip Horizontal" onClick={() => turnObj('flipH')} />
            <MenuRow label="Straighten (no turn)" onClick={() => turnObj('reset')} />
            <div className="px-3 pt-2 text-xs font-semibold text-muted">Lock</div>
            <MenuRow label={obj?.locked ? 'Unlock' : 'Lock'} sub="Locked: can't be moved, sized or turned by mistake" onClick={() => { patchObj({ locked: !obj?.locked || undefined }); close(); }} />
          </div>
        )}
      </Menu>
    );
    const textDirMenu = (
      <Menu trigger={(open) => <SmallBtn icon={<ArrowDownUp size={15} />} label="Text Direction" caret onClick={open} disabled={!freeBox} title={freeBox ? 'Which way the words run in the text box' : 'Click a text box first'} />}>
        {(close) => (
          <div className="p-1 w-60">
            {([['h', 'Horizontal'], ['v90', 'Rotate all text 90°'], ['v270', 'Rotate all text 270°'], ['stack', 'Stacked']] as [TextDir, string][]).map(([k, l]) => (
              <MenuRow key={k} label={l} active={(freeBox?.dir ?? 'h') === k} onClick={() => { patchFree({ dir: k === 'h' ? undefined : k }); close(); }} />
            ))}
          </div>
        )}
      </Menu>
    );
    const quickStylesMenu = (
      <Menu trigger={(open) => <BigBtn icon={<Palette size={22} />} label="Quick" sub="Styles" caret onClick={open} disabled={!obj} title="Ready-made looks: fill, outline, gradient and shadow" />}>
        {(close) => <QuickStylesPanel onPick={(q) => { applyQuickStyle(q); close(); }} />}
      </Menu>
    );
    const positionMenu = (
      <Menu trigger={(open) => <SmallBtn icon={<Move size={15} />} label="Position" caret onClick={open} disabled={!shape && !freeBox} title="Put the picked text box or shape at a side of the slide" />}>
        {(close) => (
          <div className="p-1 w-52">
            {([['left', 'Left of the slide'], ['center', 'Centre (across)'], ['right', 'Right of the slide'], ['top', 'Top of the slide'], ['middle', 'Middle (up and down)'], ['bottom', 'Bottom of the slide']] as const).map(([k, l]) => (
              <MenuRow key={k} label={l} onClick={() => { placeOnSlide(k); close(); }} />
            ))}
          </div>
        )}
      </Menu>
    );
    switch (tab === 'shape' && !obj ? 'home' : tab) {
      case 'shape':
        return obj ? (
          <>
            <Group label="Insert Shapes">
              {shapesMenu(true)}
              {iconsMenu(true)}
              <BigBtn icon={<SquareDashed size={22} />} label="Text Box" onClick={() => addTextBox()} />
            </Group>
            <Group label="Shape Styles">
              {quickStylesMenu}
              <div className="flex flex-col gap-0.5">
                {fillMenu}
                {outlineMenu}
                {effectsMenu}
              </div>
            </Group>
            {shape && holdsPicture(shape.kind) && (
              <Group label="Picture">
                <BigBtn icon={<Image size={22} />} label={shape.image ? 'Change' : 'Picture'} sub={shape.image ? 'picture' : 'in the shape'} onClick={() => choosePicture(shape.id)} />
                <div className="flex flex-col gap-0.5">
                  <SmallBtn icon={<Crop size={15} />} label={cropping ? 'Done cropping' : 'Crop'} active={cropping} disabled={!shape.image || shape.fit === 'contain'} onClick={() => setCropSel(cropping ? null : shape.id)} title="Crop: drag the black handles to trim the picture's edges. Resizing (white handles) makes the whole picture smaller or bigger" />
                  <SmallBtn icon={<RotateCcw size={15} />} label="Reset picture" disabled={!shape.image} onClick={resetPicture} title="Show the whole picture again, uncropped, at its own shape" />
                  <SmallBtn icon={<Maximize size={15} />} label="Fill the frame" active={!!shape.image && (shape.fit ?? 'cover') === 'cover'} disabled={!shape.image} onClick={() => patchShape({ fit: 'cover', ...(shape.ar ? { crop: coverCrop(shape.ar, boxAspect(shape.w, shape.h)) } : {}) })} title="The picture covers the frame (its edges may be cut)" />
                </div>
                <div className="flex flex-col gap-0.5">
                  <SmallBtn icon={<Minimize2 size={15} />} label="Whole picture" active={shape.fit === 'contain'} disabled={!shape.image} onClick={() => { setCropSel(null); patchShape({ fit: 'contain' }); }} title="The whole picture shows inside the frame" />
                  <SmallBtn icon={<Trash2 size={15} />} label="Remove picture" disabled={!shape.image} onClick={() => patchShape({ image: undefined })} />
                </div>
              </Group>
            )}
            {freeBox && (
              <Group label="Text">
                <div className="flex flex-col gap-0.5">
                  {textDirMenu}
                  <SmallBtn icon={<Square size={15} />} label="Rounded corners" active={!!freeBox.radius} onClick={() => patchFree({ radius: freeBox.radius ? undefined : 0.35, ...(freeBox.fill || freeBox.line ? {} : { line: '#FFFFFF', lineW: 1.5 }) })} title="Round the corners of the box (gives it an outline if it has none)" />
                </div>
              </Group>
            )}
            <Group label="Arrange">
              <div className="flex flex-col gap-0.5">
                <SmallBtn icon={<BringToFront size={15} />} label="Bring Forward" onClick={() => order('forward')} title="One step forward (in front of the words when it gets there)" />
                <SmallBtn icon={<SendToBack size={15} />} label="Send Backward" onClick={() => order('backward')} title="One step back (behind the words when it gets there)" />
                {arrangeMenu}
              </div>
              <div className="flex flex-col gap-0.5">
                {positionMenu}
                <SmallBtn icon={<CopyPlus size={15} />} label="Duplicate" onClick={() => (shape ? pasteShape(shape) : freeBox && pasteBox(freeBox))} title="A copy of it (Ctrl+D)" />
                <SmallBtn icon={<Trash2 size={15} />} label="Delete" onClick={() => (shape ? removeShape() : freeBox && (edit((d) => { const rest = d[idx]!.boxes?.filter((b) => b.id !== freeBox.id); d[idx] = { ...d[idx]!, boxes: rest?.length ? rest : undefined }; return d; }), setFreeSel(null)))} title="Delete it (Delete key)" />
              </div>
            </Group>
          </>
        ) : null;
      case 'home':
        return (
          <>
            <Group label="Clipboard">
              <BigBtn icon={<ClipboardPaste size={22} />} label="Paste" onClick={pasteSlide} disabled={!clip} title="Paste slide (Ctrl+V)" />
              <div className="flex flex-col gap-0.5">
                <SmallBtn icon={<Scissors size={15} />} label="Cut" onClick={cutSlide} disabled={!slide} />
                <SmallBtn icon={<Copy size={15} />} label="Copy" onClick={copySlide} disabled={!slide} />
                <SmallBtn icon={<CopyPlus size={15} />} label="Duplicate" onClick={ops.duplicate} disabled={!slide} />
              </div>
            </Group>
            <Group label="Slides">
              {newSlideMenu}
              <div className="flex flex-col gap-0.5">
                <Menu trigger={(open) => <SmallBtn icon={<AlignVerticalJustifyCenter size={15} />} label="Layout" caret onClick={open} />}>
                  {(close) => (
                    <div className="p-1 w-56">
                      <MenuRow label="Words in the middle" active={look.valign === 'middle'} onClick={() => { fmt({ valign: 'middle' }); close(); }} />
                      <MenuRow label="Words at the bottom" sub="Lower third, for livestreams" active={look.valign === 'bottom'} onClick={() => { fmt({ valign: 'bottom' }); close(); }} />
                      <MenuRow label="Framed title box" sub="Title slides" active={!!look.titleBox} onClick={() => { fmt({ titleBox: !look.titleBox }); close(); }} />
                    </div>
                  )}
                </Menu>
                <SmallBtn icon={<RotateCcw size={15} />} label="Reset" onClick={ops.reset} disabled={!edited} title="Rebuild the slides from the songs" />
                <SmallBtn icon={<Trash2 size={15} />} label="Delete" onClick={ops.remove} disabled={!slide} />
              </div>
            </Group>
            {scopeGroup}
            <Group label="Font">
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-1">
                  <FontSelect value={shown.font} onChange={(f) => fmt({ font: f })} onMore={() => setPane('fonts')} />
                  <SizeBox value={shown.fontSize} onChange={(n) => fmt({ fontSize: n })} />
                  <IconBtn label="Increase font size (Ctrl+Shift+>)" onClick={() => fmt({ fontSize: FONT_SIZES.find((s) => s > shown.fontSize) ?? shown.fontSize + 8 })}><span className="text-[15px] font-bold leading-none">A<sup>+</sup></span></IconBtn>
                  <IconBtn label="Decrease font size (Ctrl+Shift+<)" onClick={() => fmt({ fontSize: [...FONT_SIZES].reverse().find((s) => s < shown.fontSize) ?? Math.max(6, shown.fontSize - 2) })}><span className="text-[12px] font-bold leading-none">A<sup>−</sup></span></IconBtn>
                  <IconBtn label="Clear formatting" onClick={clearFormatting}><Eraser size={16} /></IconBtn>
                </div>
                <div className="flex items-center gap-1">
                  <IconBtn label="Bold (Ctrl+B)" active={shown.bold} onClick={() => fmt({ bold: !shown.bold })}><Bold size={16} /></IconBtn>
                  <IconBtn label="Italic (Ctrl+I)" active={!!shown.italic} onClick={() => fmt({ italic: !shown.italic })}><Italic size={16} /></IconBtn>
                  <IconBtn label="Underline (Ctrl+U)" active={!!shown.underline} onClick={() => fmt({ underline: !shown.underline })}><Underline size={16} /></IconBtn>
                  <IconBtn label="Text shadow" active={look.shadow} onClick={() => fmt({ shadow: !look.shadow })}><span className="text-[15px] font-bold leading-none" style={{ textShadow: '1px 1px 0 rgba(0,0,0,.6), 2px 2px 2px rgba(0,0,0,.4)' }}>S</span></IconBtn>
                  <Menu trigger={(open) => <IconBtn label="Change case" caret onClick={open}><CaseSensitive size={17} /></IconBtn>}>
                    {(close) => (
                      <div className="p-1 w-52">
                        <MenuRow label="Sentence case." onClick={() => { changeCase('sentence'); close(); }} />
                        <MenuRow label="lowercase" onClick={() => { changeCase('lower'); close(); }} />
                        <MenuRow label="UPPERCASE" onClick={() => { changeCase('upper'); close(); }} />
                        <MenuRow label="Capitalise Each Word" onClick={() => { changeCase('title'); close(); }} />
                      </div>
                    )}
                  </Menu>
                  <IconBtn label="Strikethrough: a line through the words" active={shown.strike} onClick={() => fmt({ strike: !shown.strike })}><Strikethrough size={16} /></IconBtn>
                  <ColorMenu label="Text highlight colour" icon={<Highlighter size={14} />} value={shown.mark ?? '#FDE047'} onPick={(c) => fmt({ mark: c })} onNone={() => fmt({ mark: null })} noneLabel="No highlight colour" />
                  <IconBtn label="Superscript: small raised numbers, like x² (Ctrl+Shift+=)" active={shown.script === 'super'} onClick={() => fmt({ script: shown.script === 'super' ? null : 'super' })}><Superscript size={16} /></IconBtn>
                  <IconBtn label="Subscript: small lowered numbers, like x₂ (Ctrl+=)" active={shown.script === 'sub'} onClick={() => fmt({ script: shown.script === 'sub' ? null : 'sub' })}><Subscript size={16} /></IconBtn>
                  <ColorMenu label="Font colour" value={shown.color} onPick={(c) => fmt({ color: c })} />
                </div>
              </div>
            </Group>
            <Group label="Paragraph">
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-1">
                  <IconBtn label="Align left" active={shown.align === 'left'} onClick={() => fmt({ align: 'left' })}><AlignLeft size={16} /></IconBtn>
                  <IconBtn label="Centre" active={shown.align === 'center'} onClick={() => fmt({ align: 'center' })}><AlignCenter size={16} /></IconBtn>
                  <IconBtn label="Align right" active={shown.align === 'right'} onClick={() => fmt({ align: 'right' })}><AlignRight size={16} /></IconBtn>
                  <IconBtn label="Justify: both edges even (Ctrl+J)" active={shown.align === 'justify'} onClick={() => fmt({ align: 'justify' })}><AlignJustify size={16} /></IconBtn>
                  <IconBtn label="Bullets" active={shown.list === 'bullet'} onClick={() => fmt({ list: shown.list === 'bullet' ? null : 'bullet' })}><List size={16} /></IconBtn>
                  <IconBtn label="Numbering" active={shown.list === 'number'} onClick={() => fmt({ list: shown.list === 'number' ? null : 'number' })}><ListOrdered size={16} /></IconBtn>
                  <Menu trigger={(open) => <IconBtn label="Line spacing" caret onClick={open}><Rows3 size={16} /></IconBtn>}>
                    {(close) => (
                      <div className="p-1 w-40">
                        {LINE_SPACING.map((v) => <MenuRow key={v} label={v.toFixed(v % 1 ? 2 : 1)} active={(look.lineSpacing ?? 1.3) === v} onClick={() => { fmt({ lineSpacing: v }); close(); }} />)}
                      </div>
                    )}
                  </Menu>
                </div>
                <div className="flex items-center gap-1">
                  <IconBtn label="Words in the middle" active={look.valign === 'middle'} onClick={() => fmt({ valign: 'middle' })}><AlignVerticalJustifyCenter size={16} /></IconBtn>
                  <IconBtn label="Words at the bottom" active={look.valign === 'bottom'} onClick={() => fmt({ valign: 'bottom' })}><AlignVerticalJustifyEnd size={16} /></IconBtn>
                  <IconBtn label="Split slide in two" onClick={ops.split} disabled={!slide || slide.lines.length < 2}><Scissors size={16} /></IconBtn>
                  <IconBtn label="Merge with next slide" onClick={ops.merge} disabled={!cur[idx + 1]}><Merge size={16} /></IconBtn>
                </div>
              </div>
            </Group>
            <Group label="Styles">
              <Menu trigger={(open) => <BigBtn icon={<Heading size={22} />} label="Styles" caret onClick={open} title="Heading, Subheading or Text: for the highlighted lines, the line with the cursor, or the picked text box" />}>
                {(close) => (
                  <div className="p-1 w-60">
                    {(Object.keys(TEXT_KINDS) as TextKind[]).map((k) => (
                      <MenuRow key={k} label={TEXT_KINDS[k].label} sub={TEXT_KINDS[k].sub} onClick={() => { const t = textStyle(k); fmt({ fontSize: t.fontSize, bold: t.bold }, undefined, true); close(); }} />
                    ))}
                  </div>
                )}
              </Menu>
            </Group>
            <Group label="Drawing">
              <div className="flex flex-col gap-0.5">
                {shapesMenu(false)}
                {positionMenu}
                <SmallBtn icon={<Frame size={15} />} label="Picture" onClick={() => choosePicture(null)} title="Put a picture on the slide, in a frame you can move and size" />
              </div>
            </Group>
            <Group label="Editing">
              <div className="flex flex-col gap-0.5">
                <SmallBtn icon={<Search size={15} />} label="Find" onClick={() => setPane('find')} />
                <SmallBtn icon={<Replace size={15} />} label="Replace" onClick={() => setPane('find')} />
                <SmallBtn icon={<Sparkles size={15} />} label="Auto-fit" onClick={ops.fitAll} disabled={!tooFull.some(Boolean)} title="Split crowded slides into readable ones" />
              </div>
            </Group>
          </>
        );
      case 'insert':
        return (
          <>
            <Group label="Slides">{newSlideMenu}</Group>
            <Group label="Songs">
              <BigBtn icon={<Music size={22} />} label="Song" sub="from Library" onClick={() => setPicker('library')} />
              <BigBtn icon={<Type size={22} />} label="By title" sub="not in Library" onClick={() => setPicker('title')} />
            </Group>
            <Group label="Images">
              <BigBtn icon={<Image size={22} />} label="Picture" onClick={() => choosePicture(null)} title="Put a picture on the slide, in a frame you can move and size" />
              <BigBtn icon={<Frame size={22} />} label="Picture" sub="Frame" onClick={() => addShape('frame')} title="An empty picture frame: double-click it to put a picture in" />
              <BigBtn icon={<Images size={22} />} label="Background" sub="picture" onClick={() => picRef.current?.click()} title="Use a picture as the background" />
            </Group>
            <Group label="Illustrations">{shapesMenu(true)}{iconsMenu(true)}</Group>
            <Group label="Text">
              <Menu trigger={(open) => <BigBtn icon={<SquareDashed size={22} />} label="Text Box" caret onClick={open} title="A text box you can type in, move and widen anywhere on the slide" />}>
                {(close) => (
                  <div className="p-1 w-56">
                    {(Object.keys(TEXT_KINDS) as TextKind[]).map((k) => <MenuRow key={k} label={TEXT_KINDS[k].label} sub={TEXT_KINDS[k].sub} onClick={() => { addTextBox(k); close(); }} />)}
                  </div>
                )}
              </Menu>
              <BigBtn icon={<Heading size={22} />} label="Title" onClick={() => ops.add('title')} />
              <BigBtn icon={<PanelBottom size={22} />} label="Footer" onClick={() => {
                if (!slide) return;
                const t = prompt('Small text at the bottom of this slide (leave empty to remove):', slide.credit ?? '');
                if (t !== null) ops.patch(idx, { credit: t.trim() || undefined });
              }} />
              <BigBtn icon={<CalendarClock size={22} />} label="Date & Time" onClick={() => insertText(new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }))} />
            </Group>
            <Group label="Symbols">
              <Menu trigger={(open) => <BigBtn icon={<Omega size={22} />} label="Symbol" caret onClick={open} />}>
                {() => (
                  <div className="p-2 grid grid-cols-8 gap-1 w-72">
                    {SYMBOLS.map((s) => (
                      <button key={s} onMouseDown={(e) => e.preventDefault()} onClick={() => insertText(s)} className="h-8 rounded-md hover:bg-raised text-lg">{s}</button>
                    ))}
                  </div>
                )}
              </Menu>
            </Group>
          </>
        );
      case 'design':
        return (
          <>
            {scopeGroup}
            <Group label="Themes">
              <div className="flex gap-1.5 max-w-[min(70vw,640px)] overflow-x-auto no-scrollbar py-0.5">
                {[...BG_PRESETS.map((p) => ({ name: p.name, bg: p.bg, text: p.name === 'White' ? '#111111' : '#FFFFFF' })), ...DESIGNS.filter((d) => !d.cat).map((d) => ({ name: d.name, bg: { kind: 'design', id: d.id } as SlideBackground, text: d.text }))].map((t) => {
                  const on = JSON.stringify(look.background) === JSON.stringify(t.bg);
                  return (
                    <button key={`${t.bg.kind}-${t.name}`} title={t.name} onMouseDown={(e) => e.preventDefault()} onClick={() => fmt({ background: t.bg, color: t.text })}
                      className={`shrink-0 w-[78px] aspect-video rounded-md overflow-hidden ring-2 transition grid place-items-center ${on ? 'ring-accent' : 'ring-line/50 hover:ring-accent/60'}`}
                      style={{ background: cssBackground(t.bg) }}>
                      <span className="text-sm font-semibold drop-shadow" style={{ color: t.text, fontFamily: fontStack(look.font) }}>Aa</span>
                    </button>
                  );
                })}
              </div>
            </Group>
            <Group label="Variants">
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-1">
                  <span className="text-xs text-muted w-14">Fade</span>
                  {[0, 0.2, 0.35, 0.5, 0.7].map((v) => (
                    <IconBtn key={v} label={`Fade background ${Math.round(v * 100)}%`} active={Math.abs(look.dim - v) < 0.01} onClick={() => fmt({ dim: v })}>
                      <span className="text-[11px] font-semibold">{Math.round(v * 100)}</span>
                    </IconBtn>
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-xs text-muted w-14">Towards</span>
                  <SmallBtn icon={<Square size={14} className="fill-black" />} label="Dark" active={look.fade !== 'white'} onClick={() => fmt({ fade: 'black' })} />
                  <SmallBtn icon={<Square size={14} className="fill-white" />} label="Light" active={look.fade === 'white'} onClick={() => fmt({ fade: 'white' })} />
                </div>
              </div>
            </Group>
            <Group label="Customise">
              <BigBtn icon={<Ratio size={22} />} label="Slide Size" onClick={() => say('Widescreen 16:9: the shape of projectors and TVs.')} />
              <BigBtn icon={<PaintBucket size={22} />} label="Format" sub="Background" onClick={() => setPane('background')} />
            </Group>
          </>
        );
      case 'backgrounds':
        return (
          <>
            {scopeGroup}
            <Group label="Add">
              <ColorMenu label="Solid colour" value={look.background.kind === 'color' ? look.background.color : '#1E293B'} big onPick={(c) => applyBg({ kind: 'color', color: c })} />
              <GradientMenu value={look.background} onPick={(g) => applyBg(g)} />
              <BigBtn icon={<FileImage size={22} />} label="Picture" sub="or video" onClick={() => mediaFileRef.current?.click()} />
              <BigBtn icon={<FolderPlus size={22} />} label="Folder" onClick={chooseFolder} />
            </Group>
            <Group label="Library">
              <BigBtn icon={<Clapperboard size={22} />} label="Loops" active={pane === 'library' && libTab === 'loops'} onClick={() => openLib('loops')} />
              <BigBtn icon={<Images size={22} />} label="Looks" active={pane === 'library' && libTab === 'looks'} onClick={() => openLib('looks')} />
              <BigBtn icon={<FolderOpen size={22} />} label="My files" active={pane === 'library' && (libTab === 'files' || libTab === 'folders')} onClick={() => openLib('files')} />
              <BigBtn icon={<Inbox size={22} />} label="Bins" active={pane === 'library' && libTab === 'bins'} onClick={() => openLib('bins')} />
            </Group>
            <Group label="Adjust">
              <BigBtn icon={<SlidersHorizontal size={22} />} label="Loop" sub="settings" active={pane === 'loop'} disabled={look.background.kind !== 'loop'} onClick={() => setPane('loop')} />
              <div className="flex flex-col gap-1 justify-center">
                <label className="flex items-center gap-2 text-[12px] px-1" title="Fade the background so the words read better">
                  <span className="w-12 text-muted">Fade</span>
                  <input type="range" min={0} max={0.9} step={0.05} value={look.dim} onChange={(e) => setDimLive(Number(e.target.value))} onPointerUp={() => commitDim()} onKeyUp={() => commitDim()}
                    className="w-24 accent-[rgb(var(--accent))]" aria-label="Background fade" />
                  <span className="w-8 tabular-nums">{Math.round((dimLive ?? look.dim) * 100)}%</span>
                </label>
                <div className="ps-gallery flex gap-1">
                  <SmallBtn icon={<Square size={14} className="fill-black" />} label="Darker" active={look.fade !== 'white'} onClick={() => fmt({ fade: 'black' })} />
                  <SmallBtn icon={<Square size={14} className="fill-white" />} label="Lighter" active={look.fade === 'white'} onClick={() => fmt({ fade: 'white' })} />
                </div>
              </div>
            </Group>
          </>
        );
      case 'transitions': {
        const t = look.transition ?? 'fade';
        return (
          <>
            <Group label="Preview">
              <BigBtn icon={<Play size={22} />} label="Preview" onClick={() => playPreview('transition')} disabled={!slide} />
            </Group>
            {scopeGroup}
            <Group label="Transition to this slide">
              <FxGallery items={TRANSITIONS} value={t} icon={(v) => <TransitionIcon t={v} />} live={(v) => <TransitionLive t={v} />} what="transitions"
                onPick={(v) => { fmt({ transition: v }); setTimeout(() => playPreview('transition'), 30); }} />
            </Group>
            <Group label="Timing">
              <div className="flex flex-col gap-0.5">
                <label className="flex items-center gap-2 text-sm">
                  <Clock size={15} className="text-muted" /> Duration
                  <select className="h-8 rounded-md bg-raised px-1 text-sm" value={look.transitionMs ?? ''} onChange={(e) => fmt({ transitionMs: e.target.value ? Number(e.target.value) : undefined })}>
                    <option value="">Auto</option>
                    {DURATIONS.map((d) => <option key={d} value={d}>{(d / 1000).toFixed(2)}s</option>)}
                  </select>
                </label>
                <SmallBtn icon={<Layers size={15} />} label="Apply To All" onClick={() => { fmt({ transition: t, transitionMs: look.transitionMs }, 'all'); say('Transition applied to all slides'); }} />
              </div>
            </Group>
          </>
        );
      }
      case 'animations': {
        const a = look.textAnim ?? 'none';
        return (
          <>
            <Group label="Preview">
              <BigBtn icon={<Play size={22} />} label="Preview" onClick={() => playPreview('animation')} disabled={!slide || a === 'none'} />
            </Group>
            {scopeGroup}
            <Group label="Animation (the words)">
              <FxGallery items={TEXT_ANIMS} value={a} icon={(v) => <AnimIcon a={v} />} live={(v) => <AnimLive a={v} />} what="animations"
                onPick={(v) => { fmt({ textAnim: v }); if (v !== 'none') setTimeout(() => playPreview('animation'), 30); }} />
            </Group>
            <Group label="Effect Options">
              <div className="flex flex-col gap-0.5">
                <SmallBtn icon={<Square size={15} />} label="All at once" active={(look.textAnimBy ?? 'all') === 'all'} onClick={() => fmt({ textAnimBy: 'all' })} />
                <SmallBtn icon={<Rows3 size={15} />} label="By line" active={look.textAnimBy === 'line'} onClick={() => fmt({ textAnimBy: 'line' })} />
              </div>
            </Group>
            <Group label="Timing">
              <div className="flex flex-col gap-0.5">
                <label className="flex items-center gap-2 text-sm">
                  <Clock size={15} className="text-muted" /> <span className="w-14">Duration</span>
                  <select className="h-8 rounded-md bg-raised px-1 text-sm" value={look.textAnimMs ?? 600} onChange={(e) => fmt({ textAnimMs: Number(e.target.value) })}>
                    {[300, 600, 900, 1200, 2000].map((d) => <option key={d} value={d}>{(d / 1000).toFixed(2)}s</option>)}
                  </select>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Timer size={15} className="text-muted" /> <span className="w-14">Delay</span>
                  <select className="h-8 rounded-md bg-raised px-1 text-sm" value={look.textAnimDelay ?? 0} onChange={(e) => fmt({ textAnimDelay: Number(e.target.value) })}>
                    {[0, 250, 500, 1000, 2000].map((d) => <option key={d} value={d}>{(d / 1000).toFixed(2)}s</option>)}
                  </select>
                </label>
              </div>
              <SmallBtn icon={<Layers size={15} />} label="Apply To All" onClick={() => { fmt({ textAnim: a, textAnimBy: look.textAnimBy, textAnimMs: look.textAnimMs, textAnimDelay: look.textAnimDelay }, 'all'); say('Animation applied to all slides'); }} />
            </Group>
          </>
        );
      }
      case 'show':
        return (
          <>
            <Group label="Start Slide Show">
              <BigBtn icon={<Presentation size={22} />} label="From" sub="Beginning" onClick={() => present('start')} />
              <BigBtn icon={<Play size={22} />} label="From" sub="Current Slide" onClick={() => present('current')} />
              <BigBtn icon={<MonitorPlay size={22} />} label="Presenter" sub="View" onClick={() => present('current', true)} />
              {!welcome && <BigBtn icon={<Radio size={22} />} label="Lead" sub="Live" onClick={() => nav(`/live?set=${folder.id}`)} />}
            </Group>
            <Group label="Set Up">
              <BigBtn icon={slide?.hidden ? <Eye size={22} /> : <EyeOff size={22} />} label={slide?.hidden ? 'Show' : 'Hide'} sub="Slide" active={!!slide?.hidden} onClick={ops.hide} disabled={!slide} />
            </Group>
          </>
        );
      case 'review':
        return (
          <>
            <Group label="Proofing">
              <BigBtn icon={<WholeWord size={22} />} label="Word" sub="Count" onClick={() => setPane('words')} />
              <BigBtn icon={<Search size={22} />} label="Find &" sub="Replace" onClick={() => setPane('find')} />
            </Group>
            <Group label="Accessibility">
              <BigBtn icon={<Accessibility size={22} />} label="Check" sub={issues.length ? `${issues.length} to look at` : 'All good'} onClick={() => setPane('check')} />
            </Group>
          </>
        );
      case 'view':
        return (
          <>
            <Group label="Presentation Views">
              <BigBtn icon={<RectangleHorizontal size={22} />} label="Normal" active={view === 'normal'} onClick={() => setView('normal')} />
              <BigBtn icon={<LayoutGrid size={22} />} label="Slide" sub="Sorter" active={view === 'sorter'} onClick={() => setView('sorter')} />
              <BigBtn icon={<BookOpenText size={22} />} label="Reading" sub="View" active={view === 'reading'} onClick={() => setView('reading')} />
            </Group>
            <Group label="Show">
              <div className="flex flex-col gap-0.5">
                <SmallBtn icon={<StickyNote size={15} />} label="Notes" active={notesOpen} onClick={() => setNotesOpen((o) => !o)} />
                <SmallBtn icon={<PanelLeft size={15} />} label="Thumbnails" active={thumbs} onClick={() => setThumbs((o) => !o)} />
              </div>
            </Group>
            <Group label="Zoom">
              <BigBtn icon={<ZoomIn size={22} />} label="Zoom In" onClick={() => setZoom((z) => Math.min(200, z + 10))} />
              <BigBtn icon={<ZoomOut size={22} />} label="Zoom Out" onClick={() => setZoom((z) => Math.max(40, z - 10))} />
              <BigBtn icon={<Maximize size={22} />} label="Fit to" sub="Window" onClick={() => setZoom(100)} />
            </Group>
            <Group label="Colour / Greyscale">
              <div className="flex flex-col gap-0.5">
                <SmallBtn icon={<Palette size={15} />} label="Colour" active={colour === 'colour'} onClick={() => setColour('colour')} />
                <SmallBtn icon={<Contrast size={15} />} label="Greyscale" active={colour === 'grey'} onClick={() => setColour('grey')} />
                <SmallBtn icon={<Square size={15} />} label="Black and White" active={colour === 'bw'} onClick={() => setColour('bw')} />
              </div>
            </Group>
          </>
        );
      case 'help':
        return (
          <>
            <Group label="Help">
              <BigBtn icon={<Keyboard size={22} />} label="Keyboard" sub="Shortcuts" onClick={() => setPane('shortcuts')} />
              <BigBtn icon={<LifeBuoy size={22} />} label="Help &" sub="Guide" onClick={() => nav('/help')} />
            </Group>
          </>
        );
    }
  })();

  // ---------------- adaptive ribbon (groups fold into one button when the window is narrow) ----------------
  const ribbonRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLElement>(null);
  // Short windows (a laptop with the browser panel, a small Windows window) start with the ribbon tucked away so the
  // slide gets the room; clicking a tab then drops the ribbon over the slide (like PowerPoint's collapsed ribbon).
  const SHORT_H = 700;
  const [ribbonOpen, setRibbonOpenState] = useState(() => window.innerHeight >= SHORT_H);
  const ribbonPinned = useRef(false);
  const setRibbonOpen = (v: boolean | ((o: boolean) => boolean)) => { ribbonPinned.current = true; setRibbonOpenState(v); };
  const [peek, setPeek] = useState(false);
  useEffect(() => {
    const onResize = () => { if (!ribbonPinned.current) setRibbonOpenState(window.innerHeight >= SHORT_H); };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const showRibbon = ribbonOpen || peek;
  /** Bumped when the ribbon changes width, so the fold plan is made again. */
  const [ribbonW, setRibbonW] = useState(0);
  const foldKey = `${tab}|${view}|${showRibbon}|${ribbonW}`;
  /**
   * How each group shows (like PowerPoint): full, compact (small buttons without words) or folded into one
   * button. While planning, every group is drawn one way at a time to measure it: 'full', then 'compact', then 'folded'.
   */
  const [foldState, setFoldState] = useState<{ key: string; plan: GroupMode[] | GroupMode } | null>(null);
  // A plan made for another tab (or width) doesn't apply: measure again.
  const foldPlan: GroupMode[] | GroupMode = foldState?.key === foldKey ? foldState.plan : 'full';
  const setFoldPlan = (plan: GroupMode[] | GroupMode) => setFoldState({ key: foldKey, plan });
  const measured = useRef<{ full: number[]; compact: number[] }>({ full: [], compact: [] });
  const ribbonGroups = Children.toArray((ribbon as ReactElement<{ children: ReactNode }>)?.props?.children);
  const groupRank = (g: ReactNode) => FOLD_ORDER[(isValidElement(g) && (g.props as { label?: string }).label) || ''] ?? 0;
  const modeOf = (i: number): GroupMode => (typeof foldPlan === 'string' ? foldPlan : foldPlan[i] ?? 'full');
  const [tabsMore, setTabsMore] = useState(false);
  const checkTabs = () => {
    const el = tabsRef.current;
    setTabsMore(!!el && el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };
  useLayoutEffect(() => {
    const el = ribbonRef.current;
    if (!el) return;
    const kids = Array.from(el.children) as HTMLElement[];
    const widths = kids.map((k) => k.offsetWidth);
    const room = el.clientWidth - 8;
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    if (foldPlan === 'full') {
      measured.current.full = widths;
      return setFoldPlan(sum(widths) <= room ? widths.map(() => 'full' as const) : 'compact');
    }
    if (foldPlan === 'compact') {
      measured.current.compact = widths;
      return setFoldPlan('folded');
    }
    if (foldPlan === 'folded') {
      // One fixed order of shrink steps (like PowerPoint), taken one at a time until the ribbon fits:
      // first the least important groups drop their words, then they fold, least important first.
      // A narrower window only ever takes more steps, so nothing jumps back and forth while resizing.
      const { full, compact } = measured.current;
      const folded = widths;
      const w = { full, compact, folded } as Record<GroupMode, number[]>;
      const asc = ribbonGroups.map((g, i) => ({ i, p: groupRank(g) })).sort((a, b) => a.p - b.p || b.i - a.i).map((x) => x.i);
      const steps: { i: number; to: GroupMode }[] = [
        ...asc.filter((i) => (compact[i] ?? 0) < (full[i] ?? 0) - 4).map((i) => ({ i, to: 'compact' as const })),
        ...asc.map((i) => ({ i, to: 'folded' as const })),
      ];
      const plan: GroupMode[] = widths.map(() => 'full');
      const total = () => sum(plan.map((m, i) => w[m][i] ?? 0));
      for (const st of steps) {
        if (total() <= room) break;
        plan[st.i] = st.to;
      }
      return setFoldPlan(plan);
    }
    // Still too wide (content changed): fold the least important group that isn't folded yet.
    if (el.scrollWidth > el.clientWidth + 2) {
      const open = ribbonGroups.map((g, i) => ({ i, p: groupRank(g) })).filter((x) => foldPlan[x.i] !== 'folded').sort((a, b) => a.p - b.p || b.i - a.i);
      if (open[0]) setFoldPlan(foldPlan.map((m, i) => (i === open[0]!.i ? 'folded' : m)));
    }
  });
  useEffect(() => {
    const onResize = () => checkTabs();
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  // The ribbon changed width (window, side pane…): measure again and re-plan.
  useLayoutEffect(() => {
    const el = ribbonRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setRibbonW(Math.round(el.clientWidth / 2) * 2);
      checkTabs();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [view, showRibbon]);
  // A mouse (Windows, Mac) keeps the slim thumbnail rail even in a narrow window; touch phones get the strip.
  const [mouse, setMouse] = useState(() => window.matchMedia('(pointer: fine)').matches);
  useEffect(() => {
    const m = window.matchMedia('(pointer: fine)');
    const on = () => setMouse(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);

  // ---------------- layout ----------------
  const canvasRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 800, h: 450 });
  // Height of the slide column (phones: the slide is kept short enough to leave room for the slides under it).
  const mainRef = useRef<HTMLElement>(null);
  const [mainH, setMainH] = useState(0);
  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    setMainH(el.clientHeight);
    const ro = new ResizeObserver(() => setMainH(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const pad = el.clientWidth < 640 ? 16 : 24;
    if (el.clientWidth) setBox({ w: el.clientWidth - pad, h: el.clientHeight - pad });
    const ro = new ResizeObserver(([e]) => setBox({ w: e!.contentRect.width, h: e!.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [view]);
  // Phones held upright: the slide fills the width and the thumbnails sit right under it.
  // Narrow or portrait windows (phones, tablets held upright, a slim browser panel): the slide goes on top at full
  // width and the slides fill the space below as a grid. Wider windows: thumbnails in a column on the left.
  const [win, setWin] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const on = () => setWin({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  const phone = win.w < 640 || (win.w < 1024 && win.h > win.w * 1.15);
  // The box is already inside the canvas padding: the slide fills it (a few pixels kept for the shadow).
  // Stacked layout: at most ~55% of the column for the slide, so the song strip and some slides always show.
  const phoneMaxW = mainH ? Math.max(160, ((mainH * 0.55 - 20) * 16) / 9) : Infinity;
  const fitW = phone ? Math.max(160, Math.min(box.w - 4, phoneMaxW)) : Math.max(200, Math.min(box.w - 8, (box.h - 8) * (16 / 9)));
  const slideW = Math.round((fitW * zoom) / 100);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = (e: DragEndEvent) => {
    setPicked([]);
    if (!e.over || e.active.id === e.over.id) return;
    const from = Number(String(e.active.id).slice(1));
    const to = Number(String(e.over.id).slice(1));
    ops.move(from, to);
  };
  const ids = cur.map((_, k) => `s${k}`);
  const gridRef = useRef<HTMLDivElement>(null);
  // The grid follows the selected slide (picked from the song or part buttons, arrows, Next…).
  useEffect(() => {
    const el = gridRef.current?.querySelector(`[aria-label="Slide ${idx + 1}"]`) as HTMLElement | null;
    if (!el || !gridRef.current) return;
    const g = gridRef.current.getBoundingClientRect(), r = el.getBoundingClientRect();
    const bar = (gridRef.current.firstElementChild as HTMLElement | null)?.offsetHeight ?? 0;
    if (r.top < g.top + bar || r.bottom > g.bottom) gridRef.current.scrollBy({ top: r.top - g.top - bar - 28, behavior: 'smooth' });
  }, [idx]);
  const [ctx, setCtx] = useState<null | { x: number; y: number; k: number }>(null);
  const groupOf = (k: number) => {
    const it = folder.items[cur[k]?.itemIndex ?? -1];
    if (isMessage(it)) return 'Message';
    return (it?.kind === 'note' ? it.title : byId.get(it?.songId ?? '')?.title) ?? '';
  };
  const thumbProps = (k: number) => ({
    k, slide: cur[k]!, part: slidePartName(cur, k), style, active: k === idx, tooFull: tooFull[k]!, filter,
    group: k === 0 || secOf(cur[k]!.itemIndex) !== secOf(cur[k - 1]!.itemIndex) ? groupOf(k) : undefined,
    picked: picked.length > 1 && picked.includes(k),
    onPick: (e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }) => {
      if (e.shiftKey) {
        // Shift+click: every slide from the current one to this one.
        const a = Math.min(idx, k), b = Math.max(idx, k);
        return setPicked(Array.from({ length: b - a + 1 }, (_, n) => a + n));
      }
      if (e.ctrlKey || e.metaKey) {
        // Ctrl+click: add or take away this slide.
        const base = picked.length ? picked : [idx];
        const next = base.includes(k) ? base.filter((n) => n !== k) : [...base, k].sort((x, y) => x - y);
        setPicked(next);
        if (next.includes(k)) setSel(k);
        return;
      }
      setPicked([]);
      setSel(k);
    },
    onOpen: () => { setSel(k); setView('normal'); },
    onMenu: (x: number, y: number) => { setSel(k); setCtx({ x, y, k }); },
  });

  const previewTransition = preview?.kind === 'transition' && slide;

  return (
    <div className="fixed inset-0 z-40 bg-bg flex flex-col text-ink no-print overflow-hidden">
      {/* Title bar */}
      <header className="h-12 px-2 flex items-center gap-1 border-b border-line/60 shrink-0 bg-surface/60">
        <button className="icon-btn h-10 w-10" onClick={onClose} aria-label="Close editor"><X size={20} /></button>
        <IconBtn label="Undo (Ctrl+Z)" onClick={undo} disabled={!past.current.length}><Undo2 size={18} /></IconBtn>
        <IconBtn label="Redo (Ctrl+Y)" onClick={redo} disabled={!future.current.length}><Redo2 size={18} /></IconBtn>
        <div className="flex-1 min-w-0 px-2">
          <div className="text-sm font-semibold truncate">{folder.name || folder.service || 'Lineup'} · Slides</div>
          <button className={`text-[11px] truncate flex items-center gap-1 max-w-full ${saveState === 'error' ? 'text-danger font-semibold' : 'text-muted'}`} aria-live="polite" title="Changes save by themselves. Tap to save now."
            onClick={() => { flushTyping(); if (saveState === 'error') writeDeck(edited ? deckRef.current : undefined); else say('All changes are saved on this device'); }}>
            {saveState === 'saving' ? <><Loader2 size={12} className="animate-spin shrink-0" /> Saving…</>
              : saveState === 'error' ? <><CloudOff size={12} className="shrink-0" /> Not saved: device storage is full or blocked. Tap to try again</>
              : <><Check size={12} className="text-ok shrink-0" /> <span className="truncate">Saved<span className="hidden sm:inline">{edited ? ' · used in Present and LIVE' : ' · built from the songs'}</span></span></>}
          </button>
        </div>
        <Menu trigger={(open) => (
          <button className="btn-soft h-9 px-2.5 sm:px-3 text-sm" onMouseDown={(e) => e.preventDefault()} onClick={open} aria-label="Present">
            <Play size={16} /> <span className="hidden sm:inline">Present</span> <ChevronDown size={14} />
          </button>
        )}>
          {(close) => (
            <div className="p-1 w-72">
              <MenuRow label="From this slide" sub="Slides fill this screen (Shift+F5)" onClick={() => { close(); present('current'); }} />
              <MenuRow label="From the beginning" sub="F5" onClick={() => { close(); present('start'); }} />
              <MenuRow label="Presenter view" sub="Laptop + projector: you see controls, notes and the next slide; the projector shows only slides" onClick={() => { close(); present('current', true); }} />
            </div>
          )}
        </Menu>
        <Menu trigger={(open) => (
          <button className="btn-primary h-9 px-2.5 sm:px-3 text-sm" aria-label="Download" title="Download as PowerPoint or PDF" disabled={busy || !cur.length} onClick={open}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} <span className="hidden sm:inline">Download</span> <ChevronDown size={14} />
          </button>
        )}>
          {(close) => (
            <div className="p-1 w-64">
              <MenuRow label="PowerPoint (.pptx)" sub="You can still edit it in PowerPoint" onClick={() => { close(); void download('pptx'); }} />
              <MenuRow label="PDF" sub="Looks the same everywhere, easy to send" onClick={() => { close(); void download('pdf'); }} />
              <MenuRow label="Print" onClick={() => { close(); print(); }} />
            </div>
          )}
        </Menu>
      </header>

      {/* Tabs + ribbon */}
      <div className="relative shrink-0 z-30">
      <div className="relative shrink-0 border-b border-line/40 flex items-end">
      <nav ref={tabsRef} onScroll={checkTabs} className="flex-1 min-w-0 flex items-end gap-0.5 px-1 overflow-x-auto no-scrollbar" role="tablist">
        <button className="h-10 px-3 text-sm font-medium text-ink hover:bg-raised rounded-t-md shrink-0" onClick={() => setFileOpen(true)}>File</button>
        {[...TABS, ...(obj ? [{ id: 'shape' as Tab, label: 'Shape Format' }] : [])].map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => { setTab(t.id); if (!ribbonOpen) setPeek((p) => (tab === t.id ? !p : true)); }}
            className={`h-10 px-3 text-sm font-medium shrink-0 border-b-2 transition ${tab === t.id ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink'} ${t.id === 'shape' ? 'text-accent' : ''}`}>
            {t.label}
          </button>
        ))}
      </nav>
      {tabsMore && (
        <button className="h-10 w-8 grid place-items-center text-muted hover:text-ink border-l border-line/40 bg-bg shrink-0" aria-label="More tabs"
          onClick={() => tabsRef.current?.scrollBy({ left: 160, behavior: 'smooth' })}><ChevronRight size={16} /></button>
      )}
      {view !== 'reading' && (
        <button className="h-10 w-9 grid place-items-center text-muted hover:text-ink shrink-0" aria-label={ribbonOpen ? 'Hide the ribbon' : 'Keep the ribbon open'} title={ribbonOpen ? 'Hide the ribbon (more room for the slide; click a tab to open it)' : 'Keep the ribbon open'}
          onClick={() => { setPeek(false); setRibbonOpen((o) => !o); }}>{ribbonOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</button>
      )}
      </div>

      {/* Ribbon */}
      {view !== 'reading' && showRibbon && (
        <div className={ribbonOpen ? 'shrink-0 border-b border-line/60 bg-surface/50' : 'absolute left-0 right-0 top-full border-b border-line/60 bg-surface shadow-2xl'}>
          <div ref={ribbonRef} className="flex items-stretch overflow-x-auto no-scrollbar px-1 py-1.5 min-h-[84px] sm:min-h-[112px]">
            {ribbonGroups.map((g, i) => (isValidElement(g) ? cloneElement(g as ReactElement<{ mode?: GroupMode }>, { mode: modeOf(i) }) : g))}
          </div>
        </div>
      )}
      </div>

      {/* Body */}
      <div onPointerDown={() => peek && setPeek(false)} className="flex-1 min-h-0 flex flex-row">
        {view === 'normal' && thumbs && !phone && (
          <aside className={`w-[150px] lg:w-[190px] xl:w-[220px] shrink-0 border-r border-line/60 overflow-y-auto p-1.5 md:p-2`}>
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={ids} strategy={verticalListSortingStrategy}>
                <ol className="space-y-2">
                  {cur.map((_, k) => <Thumb key={k} {...thumbProps(k)} vertical />)}
                </ol>
              </SortableContext>
            </DndContext>
            <button className="mt-2 w-full aspect-video rounded-md border-2 border-dashed border-line text-muted hover:text-ink hover:border-accent/60 text-xs flex flex-col items-center justify-center" onClick={() => setAddOpen(true)}>
              <Plus size={16} /> New slide
            </button>
          </aside>
        )}

        <main ref={mainRef} className="flex-1 min-w-0 min-h-0 flex flex-col">
          {view === 'sorter' ? (
            <div className="flex-1 overflow-y-auto p-3 sm:p-6">
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                <SortableContext items={ids} strategy={rectSortingStrategy}>
                  <ol className="grid gap-4" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${Math.round(150 * zoom / 100)}px, 1fr))` }}>
                    {cur.map((_, k) => <Thumb key={k} {...thumbProps(k)} />)}
                  </ol>
                </SortableContext>
              </DndContext>
              <p className="text-xs text-muted mt-4 text-center">Drag to reorder. Double-click (or double-tap) a slide to edit it.</p>
            </div>
          ) : view === 'reading' ? (
            <ReadingView deck={cur.filter((d) => !d.hidden)} style={style} start={visibleIndex} filter={filter} onExit={() => setView('normal')} />
          ) : (
            <>
              {draft ? (
                <div className="shrink-0 flex items-center gap-2 px-2 sm:px-3 py-1.5 border-b border-line/50 bg-surface/50 text-sm min-w-0">
                  <Music size={15} className="text-accent shrink-0" />
                  <span className="truncate min-w-0"><b>{cur[draft.start]!.title || 'Untitled song'}</b> <span className="text-muted hidden sm:inline">· saved to My Songs as you type</span></span>
                  <button className="btn-soft h-8 px-2.5 text-xs shrink-0 ml-auto" onClick={() => setSongSheet(true)}>Song &amp; parts</button>
                </div>
              ) : slide?.kind === 'title' && !(folder.items[slide.itemIndex]?.songId && byId.get(folder.items[slide.itemIndex]!.songId!)?.title === slide.title) ? (
                <div className="shrink-0 flex items-center gap-2 px-2 sm:px-3 py-1.5 border-b border-line/50 bg-surface/50 text-sm">
                  <Music size={15} className="text-muted shrink-0" />
                  <span className="truncate text-muted min-w-0">A new song? Save it to My Songs and add its verses here.</span>
                  <button className="btn-soft h-8 px-2.5 text-xs shrink-0 ml-auto" onClick={() => setAskSong(idx)}>Save as a song</button>
                </div>
              ) : null}
              {slide?.kind === 'lyrics' && (
                <PartBar deck={cur} k={idx} onName={(p) => namePart(idx, p)} onContinue={ops.continueNext}
                  onSaveSong={!draft && !folder.items[slide.itemIndex]?.songId ? saveWordsAsSong : undefined} />
              )}
              <div ref={canvasRef} className={`${phone ? 'flex-none' : 'flex-1 min-h-[180px]'} overflow-auto bg-raised/40 grid justify-items-center p-2 sm:p-3`} style={{ alignItems: !phone && box.h > (slideW * 9) / 16 + 220 ? 'start' : 'center', paddingTop: !phone && box.h > (slideW * 9) / 16 + 220 ? 24 : undefined }} onFocusCapture={(e) => {
                  const t = e.target as HTMLElement;
                  const f = t.closest?.('[data-free]')?.getAttribute('data-free');
                  if (f) { setFreeSel(f); setFocusBox(null); setShapeSel(null); return; }
                  const b = t.closest?.('[data-box]')?.getAttribute('data-box');
                  if (b === 'head' || b === 'body') { setFocusBox(b); setFreeSel(null); setShapeSel(null); }
                }}
                // Pressing outside the boxes lets go of them (a highlight dragged out of a box keeps its box).
                onContextMenu={openCtx}
                onPointerDown={(e) => {
                  const t = e.target as HTMLElement;
                  if (e.button === 2) return;
                  if (t.closest('[data-lined], [data-shape], button, [role=separator], input, select, textarea')) return;
                  // Not the browser's own: it puts the cursor in the nearest box.
                  e.preventDefault();
                  (document.activeElement as HTMLElement)?.blur?.();
                  window.getSelection()?.removeAllRanges();
                  setTypingLook(null);
                  setFocusBox(null);
                  setFreeSel(null);
                  setSelRanges(null);
                  setCaret(null);
                  setShapeSel(null);
                }}>
                {slide ? (
                  <div className="relative shadow-2xl" style={{ width: slideW, filter }}>
                    {previewTransition ? (
                      <TransitionPreview key={preview!.n} from={cur[idx - 1]} to={slide} style={style} onDone={() => setPreview(null)} />
                    ) : (
                      <SlideView
                        key={`${idx}-${preview?.kind === 'animation' ? preview.n : 0}`}
                        slide={slide}
                        style={style}
                        animate={preview?.kind === 'animation'}
                        liveBg
                        marked={boxOn}
                        onSay={say}
                        typingLook={typingLook}
                        markedShape={shape?.id ?? null}
                        cropShape={cropping ? shape!.id : null}
                        onShapes={(shapes) => edit((d) => { d[idx] = { ...d[idx]!, shapes: shapes.length ? shapes : undefined }; return d; })}
                        onPickShape={pickShape}
                        onShapePicture={(id) => choosePicture(id)}
                        onAddText={() => addTextBox()}
                        markedFree={freeBox?.id ?? null}
                        onBoxes={(boxes, done) => {
                          if (!boxes.some((b) => b.id === freeSel)) setFreeSel(null);
                          if (boxes.length === (slide.boxes?.length ?? 0) && !done) return typeOn(idx, { boxes }, false);
                          edit((d) => { d[idx] = { ...d[idx]!, boxes: boxes.length ? boxes : undefined }; return d; });
                        }}
                        onBoxWidth={(b, width) => edit((d) => {
                          for (const k of targets) if (d[k]) d[k] = { ...d[k]!, style: { ...d[k]!.style, [b]: { ...d[k]!.style?.[b], width } } };
                          return d;
                        })}
                        onEdit={preview?.kind === 'animation' ? undefined : (p, done) => typeOn(idx, p, done)}
                      />
                    )}
                    {preview?.kind === 'animation' && <AnimDone ms={(look.textAnimMs ?? 600) + (look.textAnimDelay ?? 0) + (look.textAnimBy === 'line' ? slide.lines.length * 400 : 0) + 300} onDone={() => setPreview(null)} />}
                    {slide.hidden && <div className="absolute top-2 right-2 rounded-md bg-black/70 text-white text-xs font-semibold px-2 py-1 flex items-center gap-1"><EyeOff size={13} /> Hidden in the show</div>}
                    {tooFull[idx] && (
                      <button className="absolute top-2 left-2 rounded-md bg-black/75 text-amber-300 text-xs font-semibold px-2 py-1 flex items-center gap-1" onClick={ops.fitOne}>
                        <AlertTriangle size={13} /> Too much text · tap to auto-fit
                      </button>
                    )}
                    {slide.kind === 'lyrics' && slide.lines.some((l) => l.includes('\n')) && (
                      <div className="absolute bottom-2 left-2 rounded-md bg-black/70 text-white text-xs px-2 py-1">This slide shows chords; edit its words in the song.</div>
                    )}
                  </div>
                ) : (
                  <div className="text-center space-y-3">
                    <p className="text-muted">No slides yet. Add songs to the lineup, or start with a slide.</p>
                    <div className="flex gap-2 justify-center flex-wrap">
                      <button className="btn-soft" onClick={() => setPicker('library')}><Music size={16} /> Add a song</button>
                      <button className="btn-soft" onClick={() => setPicker('title')}><Type size={16} /> Song by title</button>
                      <button className="btn-soft" onClick={() => ops.add()}><Plus size={16} /> New slide</button>
                    </div>
                  </div>
                )}
              </div>

              {/* Narrow / portrait: all the slides in a grid under the slide, filling the space */}
              {phone && (
                <div ref={gridRef} className="flex-1 min-h-0 overflow-y-auto border-t border-line/60 px-2 pb-2">
                  <SongNav deck={cur} secOf={secOf} idx={idx} titleOf={groupOf}
                    onSong={(start) => {
                      setSel(start);
                      // Scroll only the slides box to the song's heading (just under the sticky song bar).
                      const g = gridRef.current, h = g?.querySelector(`[data-song-start="${start}"]`) as HTMLElement | null;
                      if (g && h) g.scrollBy({ top: h.getBoundingClientRect().top - g.getBoundingClientRect().top - ((g.firstElementChild as HTMLElement | null)?.offsetHeight ?? 0) - 6, behavior: 'smooth' });
                    }}
                    onPart={(at) => setSel(at)} />
                  {thumbs && (
                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                      <SortableContext items={ids} strategy={rectSortingStrategy}>
                        <ol className="grid gap-x-2 gap-y-2.5" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${win.w < 420 ? 96 : 118}px, 1fr))` }}>
                          {cur.map((_, k) => {
                            const p = thumbProps(k);
                            // The song's name as a heading across the whole row, then its slides.
                            return (
                              <Fragment key={k}>
                                {p.group && (
                                  <li data-song-start={k} className="col-span-full flex items-center gap-2 pt-2 first:pt-0 scroll-mt-24 min-w-0">
                                    <span className="h-5 min-w-5 px-1 rounded-full bg-accent/20 text-accent text-[11px] font-bold grid place-items-center">{songNumber(cur, k, secOf)}</span>
                                    <span className="text-xs font-semibold uppercase tracking-wide truncate">{p.group}</span>
                                  </li>
                                )}
                                <Thumb {...p} group={undefined} />
                              </Fragment>
                            );
                          })}
                          <li>
                            <button className="w-full aspect-video rounded-md border-2 border-dashed border-line text-muted text-[11px] flex flex-col items-center justify-center" onClick={() => setAddOpen(true)}>
                              <Plus size={14} /> New slide
                            </button>
                          </li>
                        </ol>
                      </SortableContext>
                    </DndContext>
                  )}
                  <p className="text-[11px] text-muted text-center mt-3 mb-1">{mouse ? 'Click the words on the slide to type. Drag a slide to move it.' : 'Tap the words on the slide to type. Hold a slide and drag to move it.'}</p>
                </div>
              )}

              {notesOpen && slide && <NotesPane key={idx} value={slide.notes ?? ''} onSave={(v) => ops.patch(idx, { notes: v || undefined })} />}
            </>
          )}
        </main>

        {pane && (
          <aside className={`fixed inset-x-0 bottom-0 z-50 ${wide && pane === 'library' ? 'max-h-[88vh]' : 'max-h-[70vh]'} rounded-t-2xl shadow-2xl lg:shadow-none lg:rounded-none lg:static lg:max-h-none ${wide && pane === 'library' ? 'lg:w-[min(760px,48vw)]' : 'lg:w-[340px]'} lg:shrink-0 transition-[width] bg-surface border-t lg:border-t-0 lg:border-l border-line/60 flex flex-col safe-bottom`}>
            <div className="h-12 px-3 flex items-center gap-2 border-b border-line/60 shrink-0">
              <div className="font-semibold flex-1">
                {pane === 'library' ? `Backgrounds · ${scopeName}` : pane === 'loop' ? `Loop · ${scopeName}` : pane === 'background' ? 'Format Background' : pane === 'find' ? 'Find & Replace' : pane === 'fonts' ? 'Fonts' : pane === 'words' ? 'Word Count' : pane === 'check' ? 'Check slides' : 'Keyboard shortcuts'}
              </div>
              {pane === 'library' && (
                <IconBtn label={wide ? 'Make the panel narrow' : 'Make the panel bigger'} active={wide} onClick={() => setWide((v) => !v)}>
                  {wide ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                </IconBtn>
              )}
              <IconBtn label="Close panel" onClick={() => setPane(null)}><X size={18} /></IconBtn>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              {pane === 'background' && (
                <>
                  <Segmented full value={scope} onChange={setScope} options={[{ value: 'slide', label: 'This slide' }, { value: 'all', label: 'All slides' }]} />
                  <DesignPanel
                    style={look}
                    up={(k, v) => fmt({ [k]: v } as Partial<SlideStyle>)}
                    setStyle={(u) => {
                      const next = typeof u === 'function' ? u(look) : u;
                      const { cover: _c, ...rest } = next;
                      fmt(rest);
                    }}
                    fileRef={bgFileRef}
                  />
                </>
              )}
              {pane === 'find' && <FindPane deck={cur} onGo={(k) => setSel(k)} onReplace={(fn) => edit((d) => d.map(fn))} />}
              {pane === 'fonts' && <FontsPane value={shown.font} onPick={(f) => fmt({ font: f })} />}
              {pane === 'words' && <WordCount deck={cur} songs={folder.items.filter((i) => i.kind === 'song').length} />}
              {pane === 'check' && (
                issues.length === 0 ? <p className="text-sm text-muted flex items-center gap-2"><Check size={16} className="text-ok" /> Every slide is easy to read.</p> : (
                  <ul className="space-y-1.5">
                    {issues.map((it, n) => (
                      <li key={n}>
                        <button className="w-full text-left card p-2.5 text-sm flex items-start gap-2 hover:border-accent/50" onClick={() => { setSel(it.k); setView('normal'); }}>
                          <AlertTriangle size={15} className="text-praise shrink-0 mt-0.5" />
                          <span className="flex-1"><b>Slide {it.k + 1}</b> · {it.text}</span>
                        </button>
                      </li>
                    ))}
                    {tooFull.some(Boolean) && <li><button className="btn-soft w-full h-10 text-sm" onClick={ops.fitAll}><Sparkles size={15} /> Auto-fit crowded slides</button></li>}
                  </ul>
                )
              )}
              {pane === 'shortcuts' && <Shortcuts />}
              {pane === 'library' && (
                <>
                  <Segmented full size="sm" value={scope} onChange={setScope} options={[{ value: 'slide', label: 'This slide' }, { value: 'song', label: 'This song' }, { value: 'all', label: 'All slides' }]} />
                  <BackgroundLibrary current={look.background} tab={libTab} onApply={applyBg} onEditLoop={() => setPane('loop')} onAddFiles={() => mediaFileRef.current?.click()} onAddFolder={chooseFolder} />
                </>
              )}
              {pane === 'loop' && (look.background.kind === 'loop' ? (
                <>
                  <Segmented full size="sm" value={scope} onChange={setScope} options={[{ value: 'slide', label: 'This slide' }, { value: 'song', label: 'This song' }, { value: 'all', label: 'All slides' }]} />
                  <LoopSettings bg={look.background} words={(slide?.kind === 'title' ? slide.title : slide?.lines.find((l) => l.trim())) || 'JESUS'} onChange={(b) => applyBg(b)} />
                </>
              ) : (
                <div className="text-sm text-muted space-y-3">
                  <p>This slide doesn’t have a loop yet.</p>
                  <button className="btn-soft w-full" onClick={() => openLib('loops')}><Clapperboard size={16} /> Pick a loop</button>
                </div>
              ))}
            </div>
          </aside>
        )}
      </div>

      {/* Status bar */}
      <footer className="h-9 px-2 flex items-center gap-2 border-t border-line/60 text-xs text-muted shrink-0 bg-surface/60 safe-bottom">
        <span className="shrink-0">Slide {cur.length ? idx + 1 : 0} of {cur.length}</span>
        {hiddenCount > 0 && <span className="hidden sm:flex items-center gap-1 shrink-0"><EyeOff size={12} /> {hiddenCount} hidden</span>}
        <button className="hidden sm:flex items-center gap-1 hover:text-ink shrink-0" onClick={() => setPane('check')}>
          <Accessibility size={13} /> {issues.length ? `Check: ${issues.length} to look at` : 'Accessibility: good to go'}
        </button>
        <div className="flex-1" />
        <button className={`flex items-center gap-1 px-1.5 h-7 rounded hover:text-ink ${notesOpen ? 'text-ink bg-raised' : ''}`} onClick={() => setNotesOpen((o) => !o)}><StickyNote size={14} /> Notes</button>
        <IconBtn small label="Normal" active={view === 'normal'} onClick={() => setView('normal')}><RectangleHorizontal size={14} /></IconBtn>
        <IconBtn small label="Slide Sorter" active={view === 'sorter'} onClick={() => setView('sorter')}><LayoutGrid size={14} /></IconBtn>
        <IconBtn small label="Reading View" active={view === 'reading'} onClick={() => setView('reading')}><BookOpenText size={14} /></IconBtn>
        <IconBtn small label="Slide Show (F5)" onClick={() => present('current')}><Presentation size={14} /></IconBtn>
        <IconBtn small label="Zoom out" onClick={() => setZoom((z) => Math.max(40, z - 10))}><Minus size={14} /></IconBtn>
        <input type="range" min={40} max={200} step={5} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="hidden md:block w-28 accent-[rgb(var(--accent))]" aria-label="Zoom" />
        <IconBtn small label="Zoom in" onClick={() => setZoom((z) => Math.min(200, z + 10))}><Plus size={14} /></IconBtn>
        <button className="w-10 text-right hover:text-ink" onClick={() => setZoom(100)} title="Fit to window">{zoom}%</button>
      </footer>

      {/* File (backstage) */}
      {fileOpen && (
        <div className="fixed inset-0 z-[60] bg-bg flex flex-col sm:flex-row">
          <div className="sm:w-56 shrink-0 bg-surface border-b sm:border-b-0 sm:border-r border-line/60 p-2 flex sm:flex-col gap-1 overflow-x-auto no-scrollbar">
            <button className="btn-ghost justify-start shrink-0" onClick={() => setFileOpen(false)}><ChevronLeft size={18} /> Back</button>
            <button className="btn-ghost justify-start shrink-0" onClick={() => { setFileOpen(false); void download(); }}><Download size={18} /> Save as PowerPoint</button>
            <button className="btn-ghost justify-start shrink-0" onClick={() => { setFileOpen(false); void download('pdf'); }}><FileText size={18} /> Save as PDF</button>
            <button className="btn-ghost justify-start shrink-0" onClick={print}><Printer size={18} /> Print</button>
            <button className="btn-ghost justify-start shrink-0" onClick={() => { setFileOpen(false); setShare(true); }}><Share2 size={18} /> Share</button>
            <button className="btn-ghost justify-start shrink-0" onClick={onClose}><X size={18} /> Close</button>
          </div>
          <div className="flex-1 overflow-y-auto p-6 sm:p-10 space-y-6">
            <h1 className="text-2xl font-semibold flex items-center gap-2"><Info size={22} /> Info</h1>
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm max-w-lg">
              <dt className="text-muted">Lineup</dt><dd>{[folder.service, folder.name].filter(Boolean).join(' · ') || 'Lineup'}</dd>
              <dt className="text-muted">Slides</dt><dd>{cur.length}{hiddenCount ? ` (${hiddenCount} hidden)` : ''}</dd>
              <dt className="text-muted">Songs</dt><dd>{folder.items.filter((i) => i.kind === 'song').length}</dd>
              <dt className="text-muted">Slides are</dt><dd>{edited ? 'edited by hand' : 'built from the songs automatically'}</dd>
              <dt className="text-muted">Saved</dt><dd>On this device, as you work</dd>
            </dl>
            {edited && <button className="btn-soft" onClick={() => { setFileOpen(false); ops.reset(); }}><RotateCcw size={16} /> Rebuild slides from the songs</button>}
          </div>
        </div>
      )}

      {/* Right-click menu on a thumbnail */}
      {ctx && (
        <div className="fixed inset-0 z-[70]" onClick={() => setCtx(null)} onContextMenu={(e) => { e.preventDefault(); setCtx(null); }}>
          <div className="absolute card p-1 w-52" style={{ left: Math.min(ctx.x, window.innerWidth - 220), top: Math.min(ctx.y, window.innerHeight - 300) }} onClick={(e) => e.stopPropagation()}>
            {[
              ['New Slide', () => ops.add()],
              ['Duplicate Slide', ops.duplicate],
              ['Copy', copySlide],
              ['Cut', cutSlide],
              ['Paste', pasteSlide],
              [cur[ctx.k]?.hidden ? 'Show Slide' : 'Hide Slide', ops.hide],
              ['Delete Slide', ops.remove],
            ].map(([l, fn]) => (
              <MenuRow key={l as string} label={l as string} onClick={() => { (fn as () => void)(); setCtx(null); }} />
            ))}
          </div>
        </div>
      )}

      {addOpen && (
        <Sheet title="New slide" onClose={() => setAddOpen(false)}>
          <div className="px-3 pb-2 space-y-2">
            {!inMessage && slide && <>
              <div className="section-title truncate">In “{groupOf(idx) || 'this song'}”</div>
              <div className="grid grid-cols-2 gap-2">
                <button className="btn-soft h-12" onClick={() => { setAddOpen(false); ops.add('lyrics'); }}><Music size={17} /> Lyrics</button>
                <button className="btn-soft h-12" onClick={() => { setAddOpen(false); ops.add('note'); }}><Type size={17} /> Heading & text</button>
              </div>
            </>}
            <div className="section-title pt-1">Section of its own</div>
            <button className="btn-soft h-12 w-full" onClick={() => { setAddOpen(false); setSectionName(''); }}><Plus size={17} /> New section (Prayer List, an event, Welcome loop…)</button>
            <div className="section-title pt-1">In the Message{folder.items.some(isMessage) ? '' : ' (a new section)'}</div>
            <div className="grid grid-cols-2 gap-2">
              {MSG_KINDS.map((x) => <button key={x.kind} className="btn-soft h-12" onClick={() => { setAddOpen(false); setMsgKind(x.kind); }}><MsgIcon kind={x.kind} size={17} /> {x.label}</button>)}
            </div>
            <div className="section-title pt-1">New song</div>
            <div className="grid grid-cols-2 gap-2">
              <button className="btn-soft h-12" onClick={() => { setAddOpen(false); setPicker('library'); }}><Music size={17} /> From Library</button>
              <button className="btn-soft h-12" onClick={() => { setAddOpen(false); setPicker('title'); }}><Type size={17} /> Song by title</button>
            </div>
          </div>
        </Sheet>
      )}
      {sectionName !== null && (
        <Sheet title="New section" onClose={() => setSectionName(null)}>
          <form className="px-3 pb-3 space-y-3" onSubmit={(e) => { e.preventDefault(); const n = sectionName.trim(); if (!n) return; setSectionName(null); addSection([{ uid: uid(), kind: 'note', title: n, text: '' }]); }}>
            <p className="text-sm text-muted">A part of the service with its own name in the slide list, apart from the songs. It goes after “{groupOf(idx) || 'this slide'}”.</p>
            <label className="block">
              <span className="text-sm font-semibold">Section name</span>
              <input autoFocus value={sectionName} onChange={(e) => setSectionName(e.target.value)} placeholder="Prayer List, Youth Camp, Offering…" className="input w-full mt-1" aria-label="Section name" />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {['Prayer List', 'Event', 'Announcements', 'Offering', 'Birthdays', 'Testimony', 'Thanksgiving'].map((n) => (
                <button key={n} type="button" className="px-3 h-8 rounded-full bg-raised text-sm hover:bg-accent/15" onClick={() => setSectionName(n)}>{n}</button>
              ))}
            </div>
            <button type="submit" className="btn-primary w-full" disabled={!sectionName.trim()}><Plus size={16} /> Add section</button>
            {!isWelcomeDeck(folder) && (
              <div className="pt-2 border-t border-line/60">
                <WelcomePicks style={style} onPick={(picks) => { setSectionName(null); addSection(picks.map((p) => p.item), picks.length > 1 ? `Added ${picks.length} Welcome loop slides.` : `Added “${picks[0]!.name}” from the Welcome loop.`); }} />
              </div>
            )}
          </form>
        </Sheet>
      )}
      {msgKind && <MessageSheet kind={msgKind} onClose={() => setMsgKind(null)} onSave={(d) => { setMsgKind(null); addMessage(d); }} />}

      {picker === 'library' && (
        <SongPicker title="Insert songs" onClose={() => setPicker(null)} inLineup={new Set(folder.items.flatMap((i) => (i.songId ? [i.songId] : [])))} onPick={addSong} />
      )}
      {picker === 'title' && <AddSongByTitle onClose={() => setPicker(null)} onAdded={addSong} />}
      {askSong !== null && cur[askSong]?.kind === 'title' && (
        <NewSongPrompt initialTitle={cur[askSong]!.title ?? ''} onSkip={() => setAskSong(null)} onSave={(v) => makeSong(askSong, v)} />
      )}
      {songSheet && draft && (
        <SongPartsSheet
          title={cur[draft.start]!.title ?? ''} artist={cur[draft.start]!.subtitle ?? ''} type={draft.song.type} language={draft.song.language}
          slides={cur.slice(draft.start + 1, draft.end)} focus={idx > draft.start ? idx - draft.start - 1 : undefined}
          onClose={() => setSongSheet(false)} onSave={saveSongParts}
        />
      )}
      {share && <ShareSetSheet folder={folder} onClose={() => setShare(false)} />}

      {rmenu && createPortal(
        <SlideContextMenu at={rmenu} onClose={() => setRmenu(null)}
          bar={rmenu.kind !== 'slide' ? (
            <div className="flex items-center gap-0.5 p-1">
              <IconBtn label="Bold" active={shown.bold} onClick={() => fmt({ bold: !shown.bold })}><span className="font-bold">B</span></IconBtn>
              <IconBtn label="Italic" active={shown.italic} onClick={() => fmt({ italic: !shown.italic })}><span className="italic font-serif">I</span></IconBtn>
              <IconBtn label="Underline" active={shown.underline} onClick={() => fmt({ underline: !shown.underline })}><span className="underline">U</span></IconBtn>
              <IconBtn label="Increase font size" onClick={() => fmt({ fontSize: FONT_SIZES.find((n) => n > shown.fontSize) ?? shown.fontSize + 8 })}><span className="text-[14px] font-bold leading-none">A<sup>+</sup></span></IconBtn>
              <IconBtn label="Decrease font size" onClick={() => fmt({ fontSize: [...FONT_SIZES].reverse().find((n) => n < shown.fontSize) ?? Math.max(6, shown.fontSize - 2) })}><span className="text-[11px] font-bold leading-none">A<sup>−</sup></span></IconBtn>
              <IconBtn label="Align left" active={shown.align === 'left'} onClick={() => fmt({ align: 'left' })}><AlignLeft size={15} /></IconBtn>
              <IconBtn label="Centre" active={shown.align === 'center'} onClick={() => fmt({ align: 'center' })}><AlignCenter size={15} /></IconBtn>
              <IconBtn label="Align right" active={shown.align === 'right'} onClick={() => fmt({ align: 'right' })}><AlignRight size={15} /></IconBtn>
              <ColorMenu label="Text highlight colour" icon={<Highlighter size={14} />} value={shown.mark ?? '#FDE047'} onPick={(c) => fmt({ mark: c })} onNone={() => fmt({ mark: null })} noneLabel="No highlight colour" />
              <ColorMenu label="Font colour" value={shown.color} onPick={(c) => fmt({ color: c })} />
            </div>
          ) : null}
          items={rmenu.kind === 'text' ? [
            { label: 'Cut', run: () => document.execCommand('cut') },
            { label: 'Copy', run: () => document.execCommand('copy') },
            { label: 'Paste', run: () => void navigator.clipboard?.readText().then((t) => t && document.execCommand('insertText', false, t)).catch(() => say('Press Ctrl+V to paste.')) },
            null,
            { label: 'Exit Edit Text', run: () => { (document.activeElement as HTMLElement)?.blur?.(); window.getSelection()?.removeAllRanges(); setCaret(null); setSelRanges(null); } },
            { label: 'Font…', run: () => { setTab('home'); window.setTimeout(() => document.querySelector<HTMLElement>('select[aria-label="Font"]')?.focus(), 60); } },
            { label: 'Paragraph…', run: () => setTab('home') },
            { label: 'Bullets', run: () => fmt({ list: shown.list === 'bullet' ? null : 'bullet' }) },
            { label: 'Numbering', run: () => fmt({ list: shown.list === 'number' ? null : 'number' }) },
            { label: 'UPPERCASE', run: () => changeCase('upper') },
            { label: 'Sentence case', run: () => changeCase('sentence') },
            null,
            ...(freeBox ? [
              { label: freeBox.locked ? 'Unlock' : 'Lock', run: () => patchFree({ locked: !freeBox.locked || undefined }) },
              { label: 'Text Direction: turn 90°', run: () => patchFree({ dir: freeBox.dir === 'v90' ? undefined : 'v90' }) },
            ] : []),
            ...(rmenu.word ? [{ label: `Find “${rmenu.word}” on all slides`, run: () => setPane('find') }] : []),
            { label: 'Format Shape…', run: () => (freeBox ? setTab('shape') : say('Format Shape is for text boxes and shapes. Use Home for the heading and words.')) },
          ] : rmenu.kind === 'shape' && shape ? [
            { label: 'Cut', run: () => { copyShape(); removeShape(); } },
            { label: 'Copy', run: copyShape },
            { label: 'Paste', run: pasteAny },
            { label: 'Duplicate', run: () => pasteShape(shape) },
            null,
            ...(holdsPicture(shape.kind) ? [{ label: shape.image ? 'Change Picture…' : 'Add Picture…', run: () => choosePicture(shape.id) }, ...(shape.image && shape.fit !== 'contain' ? [{ label: 'Crop', run: () => setCropSel(shape.id) }] : [])] : []),
            { label: 'Bring to Front', run: () => order('front') },
            { label: 'Send to Back', run: () => order('back') },
            { label: 'Bring Forward', run: () => order('forward') },
            { label: 'Send Backward', run: () => order('backward') },
            { label: 'Rotate Right 90°', run: () => turnObj('right') },
            { label: 'Flip Horizontal', run: () => turnObj('flipH') },
            { label: shape.locked ? 'Unlock' : 'Lock', run: () => patchShape({ locked: !shape.locked || undefined }) },
            null,
            { label: 'Format Shape…', run: () => setTab('shape') },
            { label: 'Delete', run: removeShape },
          ] : [
            { label: 'Paste', run: pasteAny },
            null,
            { label: 'Add Text Box', run: () => addTextBox() },
            { label: 'Shapes…', run: () => setTab('insert') },
            { label: 'Picture…', run: () => choosePicture(null) },
            null,
            { label: 'New Slide', run: () => ops.add() },
            { label: 'Duplicate Slide', run: () => ops.duplicate() },
            { label: 'Background…', run: () => setTab('backgrounds') },
          ]} />,
        document.body,
      )}
      <input ref={shapePicRef} type="file" accept="image/*" hidden onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (f) void placePicture(f);
      }} />
      <input ref={picRef} type="file" accept="image/*" hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (f) fmt({ background: { kind: 'image', dataUrl: await compressImage(f) }, dim: Math.max(look.dim, 0.35) });
      }} />
      <input ref={mediaFileRef} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = '';
        void importMedia(files);
      }} />
      <input ref={folderRef} type="file" multiple hidden {...({ webkitdirectory: '', directory: '' } as Record<string, string>)} onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = '';
        const name = (files[0] as File & { webkitRelativePath?: string })?.webkitRelativePath?.split('/')[0] || 'Folder';
        void importMedia(files, name);
      }} />
      <input ref={bgFileRef} type="file" accept="image/*" hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (f) fmt({ background: { kind: 'image', dataUrl: await compressImage(f) } });
      }} />

      {toast && (
        <div className="fixed bottom-14 left-1/2 -translate-x-1/2 z-[80] card px-4 py-2.5 text-sm flex items-center gap-2" role="status">
          <Check size={16} className="text-ok" /> {toast}
        </div>
      )}

      {printing && createPortal(
        <div className="print-only flex-col">
          {cur.filter((d) => !d.hidden).map((d, k) => (
            <div key={k} style={{ breakInside: 'avoid', pageBreakInside: 'avoid', marginBottom: 16, width: '100%' }}>
              <SlideView slide={d} style={style} />
              {d.notes && <p style={{ fontSize: 11, marginTop: 4 }}>{d.notes}</p>}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}

// ------------------------------------------------------------------ ribbon pieces

const GROUP_ICONS: Record<string, ReactNode> = {
  Clipboard: <ClipboardPaste size={22} />, Slides: <Plus size={22} />, 'Apply to': <Layers size={22} />, Font: <Type size={22} />,
  Paragraph: <AlignLeft size={22} />, Editing: <Search size={22} />, Songs: <Music size={22} />, Images: <Image size={22} />,
  Text: <SquareDashed size={22} />, Symbols: <Omega size={22} />, Themes: <Palette size={22} />, Variants: <Contrast size={22} />,
  Customise: <PaintBucket size={22} />, Preview: <Play size={22} />, 'Transition to this slide': <Sparkles size={22} />, Timing: <Clock size={22} />,
  'Animation (the words)': <Sparkles size={22} />, 'Effect Options': <Rows3 size={22} />, 'Start Slide Show': <Presentation size={22} />,
  'Set Up': <EyeOff size={22} />, Proofing: <WholeWord size={22} />, Accessibility: <Accessibility size={22} />,
  'Presentation Views': <LayoutGrid size={22} />, Show: <StickyNote size={22} />, Zoom: <ZoomIn size={22} />, 'Colour / Greyscale': <Contrast size={22} />,
  Help: <LifeBuoy size={22} />, Add: <Plus size={22} />, Library: <Images size={22} />, Adjust: <SlidersHorizontal size={22} />,
};
/** Higher keeps its full size longer when the ribbon runs out of room. */
const FOLD_ORDER: Record<string, number> = {
  'Apply to': -1, Font: 5, 'Transition to this slide': 4, 'Animation (the words)': 4, Preview: 3, Slides: 3, Clipboard: 2, Paragraph: 2,
};
const SHORT: Record<string, string> = { 'Transition to this slide': 'Transition', 'Animation (the words)': 'Animation', 'Colour / Greyscale': 'Colour', 'Start Slide Show': 'Start', 'Presentation Views': 'Views', 'Effect Options': 'Effects' };

type GroupMode = 'full' | 'compact' | 'folded';
/** Inside a compact group, small buttons show only their icon (the name is the tooltip). */
const CompactCtx = createContext(false);

/** A ribbon group. When the window narrows it first drops the words from its small buttons, then folds into one button. */
function Group({ label, children, mode = 'full' }: { label: string; children: ReactNode; mode?: GroupMode }) {
  if (mode === 'folded')
    return (
      <div className="flex shrink-0 border-r border-line/50 last:border-r-0 px-1">
        <Menu closeOnPick trigger={(open) => <BigBtn icon={GROUP_ICONS[label] ?? <Layers size={22} />} label={SHORT[label] ?? label} caret onClick={open} title={label} tall />}>
          {() => (
            <div className="p-2">
              <div className="text-[11px] text-muted px-1 pb-1.5">{label}</div>
              <div className="ps-folded flex flex-wrap items-center gap-1 max-w-[min(calc(100vw-40px),560px)]">{children}</div>
            </div>
          )}
        </Menu>
      </div>
    );
  return (
    <CompactCtx.Provider value={mode === 'compact'}>
      <div className="flex flex-col shrink-0 border-r border-line/50 last:border-r-0 px-2">
        <div className={`flex items-center gap-1 flex-1 ${mode === 'compact' ? 'ps-compact' : ''}`}>{children}</div>
        <div className="text-[10px] text-muted text-center mt-1 whitespace-nowrap">{label}</div>
      </div>
    </CompactCtx.Provider>
  );
}

const keepFocus = (e: React.MouseEvent) => e.preventDefault();

function BigBtn({ icon, label, sub, onClick, active, disabled, caret, title, tall }: {
  icon: ReactNode; label: string; sub?: string; onClick: () => void; active?: boolean; disabled?: boolean; caret?: boolean; title?: string;
  /** Fill the ribbon's height (a folded group). */
  tall?: boolean;
}) {
  return (
    <button onMouseDown={keepFocus} onClick={onClick} disabled={disabled} title={title ?? [label, sub].filter(Boolean).join(' ')}
      className={`min-w-[58px] ${tall ? 'h-full min-h-[60px] gap-1' : 'h-[60px]'} px-1.5 rounded-md flex flex-col items-center justify-center gap-0.5 text-[11px] leading-tight transition disabled:opacity-35 ${active ? 'bg-accent/15 ring-1 ring-accent/60 text-ink' : 'hover:bg-raised text-ink'}`}>
      <span className="text-accent">{icon}</span>
      <span className="whitespace-nowrap flex items-center">{label}{caret && !sub && <ChevronDown size={11} />}</span>
      {sub && <span className="whitespace-nowrap -mt-0.5 flex items-center">{sub}{caret && <ChevronDown size={11} />}</span>}
    </button>
  );
}

function SmallBtn({ icon, label, onClick, active, disabled, caret, title }: {
  icon: ReactNode; label: string; onClick: () => void; active?: boolean; disabled?: boolean; caret?: boolean; title?: string;
}) {
  const compact = useContext(CompactCtx);
  return (
    <button onMouseDown={keepFocus} onClick={onClick} disabled={disabled} title={title ?? label} aria-label={compact ? label : undefined}
      className={`h-7 ${compact ? 'px-1.5' : 'px-2'} rounded-md flex items-center gap-1.5 text-[12px] whitespace-nowrap transition disabled:opacity-35 ${active ? 'bg-accent/15 ring-1 ring-accent/60' : 'hover:bg-raised'}`}>
      <span className="text-accent">{icon}</span> {!compact && label} {caret && <ChevronDown size={11} />}
    </button>
  );
}

function IconBtn({ label, onClick, active, disabled, children, caret, small, className = '' }: {
  label: string; onClick: () => void; active?: boolean; disabled?: boolean; children: ReactNode; caret?: boolean; small?: boolean; className?: string;
}) {
  return (
    <button onMouseDown={keepFocus} onClick={onClick} disabled={disabled} aria-label={label} title={label} aria-pressed={active}
      className={`${small ? 'h-7 min-w-7' : 'h-9 min-w-9'} px-1 rounded-md grid grid-flow-col place-items-center gap-0.5 transition disabled:opacity-35 ${active ? 'bg-accent/15 ring-1 ring-accent/60 text-ink' : 'hover:bg-raised'} ${className}`}>
      {children}{caret && <ChevronDown size={10} />}
    </button>
  );
}

/** A drop-down that is not clipped by the sideways-scrolling ribbon (drawn over everything). */
const MenuCloseCtx = createContext<(() => void) | null>(null);

function Menu({ trigger, children, closeOnPick }: {
  trigger: (open: () => void) => ReactNode;
  children: (close: () => void) => ReactNode;
  /** Close after any button inside is used (folded ribbon groups), except ones that open another menu. */
  closeOnPick?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<null | { x: number; y: number }>(null);
  const open = () => {
    const r = ref.current?.getBoundingClientRect();
    if (r) setAt({ x: r.left, y: r.bottom + 4 });
  };
  const parentClose = useContext(MenuCloseCtx);
  const closeSelf = () => setAt(null);
  // Picking in a pop-up opened from another pop-up (e.g. More inside a folded group) closes both.
  const close = () => { setAt(null); parentClose?.(); };
  useEffect(() => {
    if (!at) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); closeSelf(); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [at]);
  // Keep the whole pop-up on screen (it can be wider than the button that opened it).
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!at) return setPos(null);
    const el = box.current;
    const w = el?.offsetWidth ?? 300, h = el?.offsetHeight ?? 200;
    const vw = window.innerWidth, vh = window.innerHeight;
    setPos({ left: Math.max(8, Math.min(at.x, vw - w - 8)), top: at.y + h > vh - 8 ? Math.max(8, vh - h - 8) : at.y });
  }, [at]);
  return (
    <span ref={ref} className="inline-flex" data-menu-trigger="">
      {trigger(open)}
      {at && createPortal(
        <div className="fixed inset-0 z-[90]" onMouseDown={close} onTouchStart={close}>
          <div ref={box} className="absolute card max-h-[min(70vh,560px)] max-w-[calc(100vw-16px)] overflow-auto" style={{ left: pos?.left ?? at.x, top: pos?.top ?? at.y, visibility: pos ? 'visible' : 'hidden' }}
            onMouseDown={(e) => { e.stopPropagation(); if (!/^(INPUT|SELECT|TEXTAREA|OPTION)$/.test((e.target as HTMLElement).tagName)) e.preventDefault(); }} onTouchStart={(e) => e.stopPropagation()}
            // An action that opens a dialog (e.g. a new title slide asking about the song) closes this pop-up, so the dialog isn't hidden under it.
            onClickCapture={(e) => {
              const btn = (e.target as HTMLElement).closest('button');
              const opensMenu = btn?.closest('[data-menu-trigger]') && btn.closest('[data-menu-trigger]') !== ref.current;
              if (closeOnPick && btn && !opensMenu) setTimeout(close, 0);
              else setTimeout(() => { if (document.querySelector('[role=dialog]')) close(); }, 60);
            }}>
            <MenuCloseCtx.Provider value={close}>{children(close)}</MenuCloseCtx.Provider>
          </div>
        </div>,
        document.body,
      )}
    </span>
  );
}

function MenuRow({ label, sub, onClick, active }: { label: string; sub?: string; onClick: () => void; active?: boolean }) {
  return (
    <button onMouseDown={keepFocus} onClick={onClick} className={`w-full text-left px-3 py-2 rounded-md hover:bg-raised flex items-center gap-2 ${active ? 'text-accent' : ''}`}>
      <span className="flex-1">
        <span className="block text-sm">{label}</span>
        {sub && <span className="block text-xs text-muted">{sub}</span>}
      </span>
      {active && <Check size={15} />}
    </button>
  );
}

function ColorMenu({ label, value, onPick, big, onNone, noneLabel, bigLabel, icon }: {
  label: string; value: string; onPick: (c: string) => void; big?: boolean;
  /** A "none" choice (no highlight, no fill…). */
  onNone?: () => void; noneLabel?: string; bigLabel?: string; icon?: ReactNode;
}) {
  return (
    <Menu trigger={(open) => big ? (
      <BigBtn icon={<span className="h-[22px] w-[22px] rounded-md ring-1 ring-line inline-block" style={{ background: value }} />} label={bigLabel ?? 'Colour'} caret onClick={open} title={label} />
    ) : (
      <IconBtn label={label} caret onClick={open}>
        <span className="flex flex-col items-center leading-none">{icon ?? <span className="text-[15px] font-bold">A</span>}<span className="h-1 w-4 rounded-sm" style={{ background: value }} /></span>
      </IconBtn>
    )}>
      {(close) => (
        <div className="p-2 w-56 space-y-2">
          {onNone && <button onMouseDown={keepFocus} onClick={() => { onNone(); close(); }} className="w-full text-left text-sm px-2 py-1 rounded-md hover:bg-raised">{noneLabel ?? 'None'}</button>}
          <div className="grid grid-cols-8 gap-1.5">
            {SWATCHES.map((c) => (
              <button key={c} aria-label={c} onMouseDown={keepFocus} onClick={() => { onPick(c); close(); }} className={`h-6 w-6 rounded ring-1 ${c.toLowerCase() === value.toLowerCase() ? 'ring-2 ring-accent' : 'ring-line'}`} style={{ background: c }} />
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer px-1">
            <input type="color" value={value} onChange={(e) => onPick(e.target.value)} className="h-7 w-9 bg-transparent" /> More colours…
          </label>
        </div>
      )}
    </Menu>
  );
}

const GRADIENTS: [string, string][] = [['#0E1726', '#24324D'], ['#3B1E54', '#D97B3F'], ['#022C43', '#0F7C8C'], ['#0B2318', '#2F5D45'], ['#1A1240', '#5B3FA8'], ['#3A2A0A', '#A9812F'], ['#111111', '#434343'], ['#4A0E1F', '#C2185B'], ['#0F2027', '#2C5364'], ['#232526', '#414345'], ['#1D2B64', '#F8CDDA'], ['#FC5C7D', '#6A82FB']];

function GradientMenu({ value, onPick }: { value: SlideBackground; onPick: (g: SlideBackground) => void }) {
  const cur = value.kind === 'gradient' ? value : { kind: 'gradient' as const, from: '#1A1240', to: '#5B3FA8', angle: 135 };
  const [g, setG] = useState(cur);
  return (
    <Menu trigger={(open) => (
      <BigBtn icon={<span className="h-[22px] w-[22px] rounded-md ring-1 ring-line inline-block" style={{ background: `linear-gradient(${cur.angle}deg, ${cur.from}, ${cur.to})` }} />} label="Gradient" caret onClick={() => { setG(cur); open(); }} />
    )}>
      {(close) => (
        <div className="p-3 w-72 space-y-3">
          <div className="grid grid-cols-6 gap-1.5">
            {GRADIENTS.map(([a, b]) => (
              <button key={a + b} aria-label={`${a} to ${b}`} className="aspect-square rounded-md ring-1 ring-line/60 hover:ring-accent"
                style={{ background: `linear-gradient(135deg, ${a}, ${b})` }} onClick={() => { const n = { kind: 'gradient' as const, from: a, to: b, angle: 135 }; setG(n); onPick(n); }} />
            ))}
          </div>
          <div className="h-14 rounded-lg ring-1 ring-line/60" style={{ background: `linear-gradient(${g.angle}deg, ${g.from}, ${g.to})` }} />
          <div className="flex items-center gap-2 text-sm">
            <label className="flex items-center gap-1.5">From <input type="color" value={g.from} onChange={(e) => setG({ ...g, from: e.target.value })} className="h-7 w-9 bg-transparent" /></label>
            <label className="flex items-center gap-1.5">To <input type="color" value={g.to} onChange={(e) => setG({ ...g, to: e.target.value })} className="h-7 w-9 bg-transparent" /></label>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Blend size={15} className="text-muted" /> Angle
            <input type="range" min={0} max={360} step={5} value={g.angle} onChange={(e) => setG({ ...g, angle: Number(e.target.value) })} className="flex-1 accent-[rgb(var(--accent))]" />
            <span className="w-9 text-right tabular-nums">{g.angle}°</span>
          </label>
          <button className="btn-primary w-full h-9 text-sm" onClick={() => { onPick(g); close(); }}>Use this gradient</button>
        </div>
      )}
    </Menu>
  );
}

const GROUP_LABEL: Record<string, string> = { app: 'Psalter fonts', sans: 'Sans serif', serif: 'Serif', display: 'Display', script: 'Handwriting & script', mono: 'Typewriter' };

function FontSelect({ value, onChange, onMore }: { value: string; onChange: (f: string) => void; onMore: () => void }) {
  const known = SLIDE_FONTS.some((f) => f.name === value);
  return (
    <select
      className="h-8 w-[132px] sm:w-[160px] rounded-md bg-raised border border-line/60 px-1.5 text-sm outline-none"
      value={value}
      style={{ fontFamily: fontStack(value) }}
      aria-label="Font"
      onChange={(e) => (e.target.value === '__more' ? onMore() : onChange(e.target.value))}
    >
      {!known && <option value={value}>{value}</option>}
      {Object.keys(GROUP_LABEL).map((g) => (
        <optgroup key={g} label={GROUP_LABEL[g]}>
          {SLIDE_FONTS.filter((f) => f.group === g).map((f) => <option key={f.name} value={f.name} style={{ fontFamily: fontStack(f.name) }}>{f.name}</option>)}
        </optgroup>
      ))}
      <option value="__more">More fonts (all on this device)…</option>
    </select>
  );
}

function SizeBox({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const n = Number(text);
    if (n >= 6 && n <= 400) onChange(Math.round(n * 2) / 2);
    else setText(String(value));
  };
  return (
    <span className="relative inline-flex">
      <input
        className="h-8 w-[58px] rounded-md bg-raised border border-line/60 pl-2 pr-5 text-sm outline-none"
        inputMode="decimal"
        value={text}
        aria-label="Font size"
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') commit(); }}
      />
      <select className="absolute right-0 top-0 h-8 w-5 opacity-0 cursor-pointer" value="" aria-label="Font sizes" onChange={(e) => e.target.value && onChange(Number(e.target.value))}>
        <option value="" />
        {FONT_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
      <ChevronDown size={12} className="absolute right-1 top-2.5 pointer-events-none text-muted" />
    </span>
  );
}

/** A ribbon gallery for a long list (transitions, animations): a few in the ribbon, the rest under More. */
function FxGallery({ items, value, icon, live, onPick, what }: {
  items: { value: string; label: string; hint?: string; group: string }[];
  value: string;
  icon: (v: string) => ReactNode;
  /** A looping preview shown while the pointer is over a choice. */
  live: (v: string) => ReactNode;
  onPick: (v: string) => void;
  what: string;
}) {
  const [q, setQ] = useState('');
  const [hot, setHot] = useState<string | null>(null);
  const ic = (v: string) => (hot === v ? live(v) : icon(v));
  const shown = items.slice(0, 7);
  const cur = items.find((x) => x.value === value);
  const row = cur && !shown.includes(cur) ? [...shown.slice(0, 6), cur] : shown;
  const groups = [...new Set(items.map((x) => x.group))];
  const match = (x: { label: string; group: string }) => !q.trim() || `${x.label} ${x.group}`.toLowerCase().includes(q.trim().toLowerCase());
  return (
    <div className="ps-gallery flex gap-1 items-stretch">
      {row.map((x) => (
        <span key={x.value} className="contents" onPointerEnter={(e) => e.pointerType === 'mouse' && setHot(x.value)} onPointerLeave={() => setHot(null)}>
          <BigBtn icon={ic(x.value)} label={x.label} title={x.hint} active={value === x.value} onClick={() => onPick(x.value)} />
        </span>
      ))}
      <Menu trigger={(open) => <BigBtn icon={<LayoutGrid size={22} />} label="More" sub={`${items.length}`} caret onClick={open} title={`All ${items.length} ${what}`} />}>
        {(close) => (
          <div className="p-2 w-[min(calc(100vw-40px),600px)] max-h-[min(70vh,520px)] overflow-y-auto overflow-x-hidden overscroll-contain">
            <p className="text-xs text-muted px-1 pb-1.5 hidden [@media(hover:hover)]:block">Point at one to see it move. Click to use it.</p>
            <label className="relative block mb-2">
              <Search size={14} className="absolute left-2.5 top-2.5 text-muted" />
              <input className="input h-9 pl-8 text-sm" placeholder={`Search ${what}`} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
            </label>
            {groups.map((g) => {
              const list = items.filter((x) => x.group === g && match(x));
              if (!list.length) return null;
              return (
                <section key={g} className="mb-2">
                  <h5 className="text-[11px] font-semibold uppercase tracking-wide text-muted px-1 pb-1">{g}</h5>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-1">
                    {list.map((x) => (
                      <button key={x.value} onMouseDown={keepFocus} title={x.hint ?? x.label} onClick={() => { onPick(x.value); close(); }}
                        onPointerEnter={(e) => e.pointerType === 'mouse' && setHot(x.value)} onPointerLeave={() => setHot(null)}
                        className={`h-[64px] rounded-md flex flex-col items-center justify-center gap-1 text-[11px] leading-tight px-1 transition ${value === x.value ? 'bg-accent/15 ring-1 ring-accent/60' : 'hover:bg-raised'}`}>
                        <span className="text-accent">{ic(x.value)}</span>
                        <span className="text-center line-clamp-2">{x.label}</span>
                      </button>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </Menu>
    </div>
  );
}

function TransitionIcon({ t }: { t: SlideTransition }) {
  const cls = 'block h-[22px] w-[30px] rounded-[3px] border border-current relative overflow-hidden';
  const fillC = 'absolute bg-current opacity-70';
  const shape = (() => {
    if (t === 'none') return <span className="absolute inset-0 grid place-items-center text-[10px]">—</span>;
    if (/^(fade|dissolve|soft-focus|morph|float-in)$/.test(t)) return <span className="absolute inset-0 bg-current opacity-40" />;
    if (t === 'fade-black') return <span className="absolute inset-0 bg-gradient-to-r from-black to-current opacity-70" />;
    if (t === 'fade-white') return <span className="absolute inset-0 bg-gradient-to-r from-white to-current opacity-70" />;
    if (/up$|ascend|sunrise/.test(t)) return <span className={`${fillC} inset-x-0 bottom-0 top-1/2`} />;
    if (/down$|descend|drop|uncover|bounce/.test(t)) return <span className={`${fillC} inset-x-0 top-0 bottom-1/2`} />;
    if (/^(push|cover|pan|reveal|gallery|conveyor|wave)$/.test(t)) return <span className={`${fillC} inset-y-0 left-1/2 right-0`} />;
    if (/wipe/.test(t)) return <span className="absolute inset-0 bg-gradient-to-r from-current to-transparent opacity-70" />;
    if (/^split$|curtains|stretch/.test(t)) return <span className={`${fillC} inset-y-0 left-[35%] right-[35%]`} />;
    if (/split-h|squeeze/.test(t)) return <span className={`${fillC} inset-x-0 top-[35%] bottom-[35%]`} />;
    if (/circle|iris|ripple/.test(t)) return <span className={`${fillC} left-1/2 top-1/2 h-3.5 w-3.5 -ml-[7px] -mt-[7px] rounded-full`} />;
    if (/diamond/.test(t)) return <span className={`${fillC} left-1/2 top-1/2 h-3 w-3 -ml-1.5 -mt-1.5 rotate-45`} />;
    if (t === 'blinds') return <span className="absolute inset-0 opacity-70" style={{ background: 'repeating-linear-gradient(currentColor 0 2px, transparent 2px 5px)' }} />;
    if (t === 'blinds-v') return <span className="absolute inset-0 opacity-70" style={{ background: 'repeating-linear-gradient(90deg, currentColor 0 2px, transparent 2px 5px)' }} />;
    if (/flip|cube|fall|peel|ferris/.test(t)) return <span className={`${fillC} inset-[4px] -skew-x-12`} />;
    if (/zoom|news/.test(t)) return <span className={`${fillC} inset-[5px] rounded-sm`} />;
    if (/spin|vortex|swirl|crush|airplane/.test(t)) return <span className={`${fillC} inset-[5px] rotate-12 rounded-sm`} />;
    if (/shake|glitch/.test(t)) return <span className="absolute inset-0 grid place-items-center text-[11px] font-bold leading-none">≋</span>;
    return <span className="absolute inset-0 grid place-items-center"><Sparkles size={12} /></span>;
  })();
  return <span className={cls}>{shape}</span>;
}

const ANIM_ICONS: Record<string, LucideIcon> = {
  appear: Eye, fade: Sunrise, fly: Plane, float: Feather, rise: ArrowUpFromLine, wipe: ScanLine, zoom: ZoomInIcon, bounce: Activity, blur: Focus,
  drop: ArrowDownToLine, 'slide-left': ArrowLeft, 'slide-right': ArrowRight, 'float-down': ArrowDown, 'wipe-down': UnfoldVertical, 'wipe-up': FoldVertical,
  'wipe-left': MoveHorizontal, split: Columns2, 'split-h': Rows2, circle: Circle, ascend: Bird, focus: Aperture, typewriter: Keyboard,
  grow: Expand, shrink: Shrink, expand: UnfoldHorizontal, compress: Minimize2, unfold: MoveVertical, stretch: Maximize2, swivel: FlipHorizontal2,
  flip: FlipVertical2, skew: Wind, curve: Spline, 'back-in': Undo2, glory: SunMedium, colour: Rainbow,
  spin: RotateCw, pinwheel: Fan, roll: Disc3, boomerang: RotateCcw, 'light-speed': Zap, elastic: Magnet, rubber: Squircle, 'drop-bounce': Footprints,
  glitch: AudioWaveform, flicker: Lightbulb,
  pulse: HeartPulse, heartbeat: Heart, tada: PartyPopper, swing: Bell, wobble: Waves, jello: Ghost, shake: Vibrate, shine: Gem,
};

function AnimIcon({ a }: { a: TextAnim }) {
  const I = ANIM_ICONS[a];
  return (
    <span className={`h-[22px] w-[22px] grid place-items-center ${a === 'none' ? 'opacity-50' : ''}`}>
      {a === 'none' ? <span className="text-sm leading-none">—</span> : I ? <I size={20} /> : <Sparkles size={20} />}
    </span>
  );
}

/** Live, looping mini previews shown while hovering a choice. */
function TransitionLive({ t }: { t: string }) {
  const fx = transitionFx(t);
  const run = (role: 'in' | 'out') => ((role === 'in' ? fx.in : fx.out) ? `ps-x-${fx.value}-${role}-n ${Math.max(700, fx.ms * 1.4)}ms ease-in-out infinite` : undefined);
  return (
    <span className="block h-[22px] w-[30px] rounded-[3px] border border-current relative overflow-hidden">
      <span className="absolute inset-0 bg-current opacity-25" style={{ animation: run('out'), zIndex: fx.outOnTop ? 2 : 1 }} />
      <span className="absolute inset-0 bg-current opacity-80" style={{ animation: run('in'), zIndex: fx.outOnTop ? 1 : 2 }} />
    </span>
  );
}
function AnimLive({ a }: { a: string }) {
  return (
    <span className="h-[22px] w-[30px] grid place-items-center overflow-hidden">
      <span className="text-[15px] font-bold leading-none" style={{ animation: a === 'none' ? undefined : `ps-t-${a} 1300ms ${textFxEase(a)} infinite` }}>Aa</span>
    </span>
  );
}

// ------------------------------------------------------------------ slides

/** V1, C, B, PC, Title… (nothing for unnamed parts). */
/** Above a lyric slide: which part it is, and "continue on the next slide" for long parts. */
function PartBar({ deck, k, onName, onContinue, onSaveSong }: {
  deck: DeckSlide[]; k: number; onName: (p: Pick<DeckSlide, 'label' | 'sectionCode'>) => void; onContinue: () => void; onSaveSong?: () => void;
}) {
  const s = deck[k]!;
  const p = partOf(s);
  const named = !!s.label && s.label !== 'Custom' && !/^P\d/.test(s.sectionCode ?? '');
  const run = partRun(deck, k);
  const before = deck[k - 1]?.kind === 'lyrics' && deck[k - 1]!.itemIndex === s.itemIndex ? deck[k - 1] : undefined;
  const value = p ? `${p.type}|${p.number ?? ''}` : named ? 'own' : '';
  const keep = (e: React.MouseEvent) => e.preventDefault();
  return (
    <div className="shrink-0 flex items-center gap-1.5 px-2 sm:px-3 py-1.5 border-b border-line/50 bg-surface/50 text-sm min-w-0 overflow-x-auto no-scrollbar">
      <label className="flex items-center gap-1.5 shrink-0">
        <span className="text-muted text-xs">Part</span>
        <select className="h-9 rounded-md bg-raised px-1.5 text-sm font-semibold max-w-[9rem]" aria-label="Part of the song" value={value}
          onChange={(e) => {
            const v = e.target.value;
            if (v === 'before') return before && onName({ label: before.label, sectionCode: before.sectionCode });
            if (v === 'new' || v === 'own') {
              const name = prompt('Name this part (e.g. Altar call, Spoken, Verse 7):', named && !p ? s.label : '');
              return name?.trim() ? onName(customPart(name)) : undefined;
            }
            const [type, n] = v.split('|');
            onName(partFields({ type: type as never, number: n ? Number(n) : undefined }));
          }}>
          <option value="" disabled>Name it…</option>
          {before?.label && before.label !== 'Custom' && before.label !== s.label && <option value="before">↳ Continue {before.label}</option>}
          {value === 'own' && <option value="own">{s.label}</option>}
          {PARTS.flatMap((x) => (x.numbered ? [1, 2, 3, 4, 5, 6].map((n) => ({ ...x, n })) : [{ ...x, n: undefined as number | undefined }])).map((x) => (
            <option key={`${x.type}|${x.n ?? ''}`} value={`${x.type}|${x.n ?? ''}`}>{x.label}{x.n ? ` ${x.n}` : ''}</option>
          ))}
          <option value="new">Other name…</option>
        </select>
      </label>
      {run.of > 1 && <span className="pill bg-accent/15 text-accent shrink-0">{run.n > 1 ? 'continued · ' : ''}{run.n} of {run.of}</span>}
      <button className="btn-soft h-9 px-2.5 text-xs shrink-0" onMouseDown={keep} onClick={onContinue} aria-label="Continue on next slide" title="Too long? Move the rest of the words to a next slide with the same part name">
        <Scissors size={14} /> Continue<span className="hidden sm:inline"> on next slide</span>
      </button>
      {onSaveSong && <button className="btn-soft h-9 px-2.5 text-xs shrink-0" onClick={onSaveSong}><Music size={14} /> Save as a song</button>}
    </div>
  );
}

function badgeOf(d: DeckSlide): string {
  if (d.kind === 'title') return 'Title';
  if (d.kind !== 'lyrics' || !d.sectionCode || d.sectionCode === '+' || /^P\d/.test(d.sectionCode)) return '';
  return d.sectionCode;
}

function Thumb({ k, slide, part, style, active, picked, tooFull, filter, onPick, onOpen, onMenu, vertical, strip, group }: {
  k: number; slide: DeckSlide; part?: string; style: SlideStyle; active: boolean; picked?: boolean; tooFull: boolean; filter?: string; group?: string;
  onPick: (e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }) => void; onOpen: () => void; onMenu: (x: number, y: number) => void; vertical?: boolean; strip?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: `s${k}` });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={`${strip ? 'shrink-0 w-24' : ''} ${isDragging ? 'z-10 relative opacity-80' : ''} ${vertical ? 'flex flex-wrap gap-x-1.5' : ''}`}>
      {vertical && group && <div className="w-full text-[10px] font-semibold uppercase tracking-wide text-muted truncate pl-5 pt-1 pb-1" title={group}>{group}</div>}
      {!vertical && !strip && group && <div className="text-[10px] font-semibold uppercase tracking-wide text-muted truncate mb-1" title={group}>{group}</div>}
      {vertical && <span className={`w-4 text-right text-xs pt-0.5 ${active ? 'text-accent font-semibold' : 'text-muted'} ${slide.hidden ? 'line-through' : ''}`}>{k + 1}</span>}
      <button
        {...attributes}
        {...listeners}
        onClick={onPick}
        onDoubleClick={onOpen}
        onContextMenu={(e) => { e.preventDefault(); onMenu(e.clientX, e.clientY); }}
        aria-label={`Slide ${k + 1}`}
        className={`relative block ${vertical ? 'flex-1 min-w-0' : 'w-full'} rounded-md overflow-hidden ring-2 transition touch-manipulation ${active ? 'ring-accent' : picked ? 'ring-accent/70' : 'ring-line/40 hover:ring-accent/50'}`}
        style={{ filter }}
      >
        <SlideView slide={slide} style={style} />
        {slide.hidden && <span className="absolute inset-0 bg-black/55 grid place-items-center text-white"><EyeOff size={16} /></span>}
        {picked && <span className="absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-accent text-white grid place-items-center"><Check size={11} strokeWidth={3} /></span>}
        {tooFull && <span className="absolute bottom-1 right-1 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-black/40" />}
        {badgeOf(slide) && <span className={`absolute top-0.5 right-0.5 rounded bg-black/70 text-white font-bold ${vertical ? "text-[8px] leading-3 px-0.5 md:text-[9px] md:leading-4 md:px-1" : "text-[9px] leading-4 px-1"}`}>{badgeOf(slide)}</span>}
        {!vertical && <span className="absolute bottom-0.5 left-1 text-[10px] font-semibold text-white drop-shadow">{k + 1}</span>}
      </button>
      {part && <div className={`text-[10px] leading-4 truncate ${vertical ? 'w-full pl-[22px]' : ''} ${active ? 'text-accent font-semibold' : 'text-muted'}`} title={part}>{part}</div>}
    </li>
  );
}

function TransitionPreview({ from, to, style, onDone }: { from?: DeckSlide; to: DeckSlide; style: SlideStyle; onDone: () => void }) {
  const [phase, setPhase] = useState<'a' | 'b'>('a');
  const t = styleFor(style, to);
  useEffect(() => {
    const a = setTimeout(() => setPhase('b'), 60);
    const b = setTimeout(onDone, (t.transitionMs ?? 520) + 900);
    return () => { clearTimeout(a); clearTimeout(b); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <SlideStage slide={phase === 'a' ? from : to} slideKey={phase} black={phase === 'a' && !from} style={style} animate />;
}

function AnimDone({ ms, onDone }: { ms: number; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

function ReadingView({ deck, style, start, filter, onExit }: { deck: DeckSlide[]; style: SlideStyle; start: number; filter?: string; onExit: () => void }) {
  const [i, setI] = useState(Math.min(start, Math.max(0, deck.length - 1)));
  const [dir, setDir] = useState<1 | -1>(1);
  const go = (d: 1 | -1) => { setDir(d); setI((x) => Math.max(0, Math.min(deck.length - 1, x + d))); };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); go(1); }
      if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); go(-1); }
    };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck.length]);
  return (
    <div className="flex-1 min-h-0 bg-black flex flex-col">
      <div className="flex-1 min-h-0 grid place-items-center p-2" onClick={() => go(1)}>
        <div className="w-full max-w-[calc((100vh-160px)*16/9)]" style={{ filter }}>
          <SlideStage slide={deck[i]} slideKey={String(i)} dir={dir} style={style} animate />
        </div>
      </div>
      <div className="h-11 flex items-center justify-center gap-3 text-white/80 text-sm">
        <button className="h-9 w-9 grid place-items-center rounded-md hover:bg-white/10" onClick={() => go(-1)} aria-label="Previous"><ChevronLeft size={18} /></button>
        <span>{deck.length ? i + 1 : 0} / {deck.length}</span>
        <button className="h-9 w-9 grid place-items-center rounded-md hover:bg-white/10" onClick={() => go(1)} aria-label="Next"><ChevronRight size={18} /></button>
        <button className="h-9 px-3 rounded-md hover:bg-white/10" onClick={onExit}>Exit</button>
      </div>
    </div>
  );
}

function NotesPane({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [text, setText] = useState(value);
  return (
    <div className="shrink-0 border-t border-line/60 bg-surface/40">
      <textarea
        className="w-full h-24 lg:h-28 bg-transparent px-4 py-2 text-sm outline-none resize-y"
        placeholder="Click to add notes (only you see these, in Presenter view and the PowerPoint)"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text !== value && onSave(text)}
        aria-label="Speaker notes"
      />
    </div>
  );
}

// ------------------------------------------------------------------ panes

function FindPane({ deck, onGo, onReplace }: { deck: DeckSlide[]; onGo: (k: number) => void; onReplace: (fn: (s: DeckSlide) => DeckSlide) => void }) {
  const [find, setFind] = useState('');
  const [rep, setRep] = useState('');
  const [mc, setMc] = useState(false);
  const rx = useMemo(() => (find ? new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), mc ? 'g' : 'gi') : null), [find, mc]);
  const text = (s: DeckSlide) => [s.title, s.subtitle, ...s.lines, s.notes].filter(Boolean).join(' \n ');
  const hits = rx ? deck.flatMap((s, k) => ((text(s).match(rx)?.length ?? 0) > 0 ? [{ k, n: text(s).match(rx)!.length, s }] : [])) : [];
  const total = hits.reduce((a, h) => a + h.n, 0);
  const swap = (t?: string) => (t && rx ? t.replace(rx, rep) : t);
  return (
    <div className="space-y-3">
      <input autoFocus className="input h-10 text-sm" placeholder="Find what" value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
      <input className="input h-10 text-sm" placeholder="Replace with" value={rep} onChange={(e) => setRep(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mc} onChange={(e) => setMc(e.target.checked)} /> Match case</label>
      <button className="btn-soft w-full h-10 text-sm" disabled={!total} onClick={() => onReplace((s) => ({ ...s, title: swap(s.title), subtitle: swap(s.subtitle), notes: swap(s.notes), lines: s.lines.map((l) => swap(l)!) }))}>
        <Replace size={15} /> Replace all ({total})
      </button>
      {find && <p className="text-xs text-muted">{total ? `${total} found on ${hits.length} slide${hits.length === 1 ? '' : 's'}` : 'Not found'}</p>}
      <ul className="space-y-1">
        {hits.map((h) => (
          <li key={h.k}>
            <button className="w-full text-left rounded-md px-2 py-1.5 hover:bg-raised text-sm" onClick={() => onGo(h.k)}>
              <b>Slide {h.k + 1}</b> <span className="text-muted">· {(h.s.title || h.s.lines.join(' / ')).slice(0, 60)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

declare global {
  interface Window { queryLocalFonts?: () => Promise<{ family: string }[]> }
}

function FontsPane({ value, onPick }: { value: string; onPick: (f: string) => void }) {
  const [q, setQ] = useState('');
  const [local, setLocal] = useState<string[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [custom, setCustom] = useState('');
  const loadLocal = async () => {
    if (!window.queryLocalFonts) {
      setMsg('This browser can’t list your fonts. Chrome or Edge on a computer can; or type the font name below.');
      return;
    }
    try {
      const fonts = await window.queryLocalFonts();
      setLocal([...new Set(fonts.map((f) => f.family))].sort((a, b) => a.localeCompare(b)));
    } catch {
      setMsg('Permission was not given. You can still type any font name below.');
    }
  };
  const names = [...new Set([...SLIDE_FONTS.map((f) => f.name), ...(local ?? [])])].filter((n) => n.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-3">
      <input className="input h-10 text-sm" placeholder="Search fonts" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
      {!local && <button className="btn-soft w-full h-10 text-sm" onClick={() => void loadLocal()}><Type size={15} /> Show all fonts on this device</button>}
      {msg && <p className="text-xs text-muted">{msg}</p>}
      <div className="flex gap-2">
        <input className="input h-10 text-sm" placeholder="Any font name, e.g. Poppins" value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && custom.trim()) onPick(custom.trim()); }} />
        <button className="btn-soft h-10 text-sm" disabled={!custom.trim()} onClick={() => onPick(custom.trim())}>Use</button>
      </div>
      <p className="text-xs text-muted">A font only shows if it’s installed on the device showing the slides. The PowerPoint keeps the font name.</p>
      <ul className="space-y-0.5">
        {names.map((n) => (
          <li key={n}>
            <button className={`w-full text-left px-2 py-1.5 rounded-md hover:bg-raised flex items-center gap-2 ${n === value ? 'text-accent' : ''}`} onClick={() => onPick(n)}>
              <span className="flex-1 truncate text-[15px]" style={{ fontFamily: fontStack(n) }}>{n}</span>
              {n === value && <Check size={15} />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function WordCount({ deck, songs }: { deck: DeckSlide[]; songs: number }) {
  const shown = deck.filter((d) => !d.hidden);
  const words = shown.reduce((a, d) => a + [d.title, d.subtitle, ...d.lines].join(' ').split(/\s+/).filter((w) => /\p{L}/u.test(w)).length, 0);
  const lines = shown.reduce((a, d) => a + d.lines.filter((l) => l.trim()).length, 0);
  const rows: [string, number][] = [['Slides', shown.length], ['Hidden slides', deck.length - shown.length], ['Songs', songs], ['Words', words], ['Lines', lines]];
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-y-2 text-sm">
      {rows.map(([k, v]) => <Fragment key={k}><dt className="text-muted">{k}</dt><dd className="font-semibold text-right">{v}</dd></Fragment>)}
    </dl>
  );
}

function Shortcuts() {
  const rows = [
    ['F5', 'Present from the beginning'], ['Shift + F5', 'Present from this slide'], ['Ctrl + M', 'New slide'], ['Ctrl + D', 'Duplicate slide'],
    ['Ctrl + C / X / V', 'Copy, cut, paste slide'], ['Delete', 'Delete slide'], ['Ctrl + Z', 'Undo'], ['Ctrl + Y', 'Redo'], ['Ctrl + F', 'Find & Replace'],
    ['Ctrl + Shift + > / <', 'Bigger / smaller text'], ['Ctrl + ] / [', 'Text one point bigger / smaller'], ['Ctrl + B / I / U', 'Bold, italic, underline'],
    ['Ctrl + L / E / R / J', 'Align left, centre, right, justify (both edges even)'], ['Ctrl + Shift + =', 'Superscript: small raised numbers (x²)'], ['Ctrl + =', 'Subscript: small lowered numbers (x₂)'],
    ['Cursor in a word', 'Bold, size, colour… change that word; between words, the words you type next'],
    ['Esc in a box', 'Stop typing: the buttons change the whole box (heading, words or text box)'],
    ['Shapes', 'Drag to move, drag the dots to size. Arrows nudge, Delete removes, Ctrl + D copies'],
    ['Highlight words or lines', 'Only those words get bigger, bold, a font, a colour, aligned…'],
    ['Ctrl + C / V in a box', 'Copy and paste words with their size, bold, font and colour'],
    ['Ctrl + C on a text box', 'With nothing highlighted: copy the whole box. Ctrl + V or Ctrl + D: a copy of it'],
    ['Ctrl + click / Shift + click', 'Pick several slides in the list'],
    ['↑ ↓ / Page Up, Page Down', 'Previous / next slide'], ['Home / End', 'First / last slide'], ['Esc', 'Close a panel or Reading view'],
  ];
  return (
    <div className="space-y-3">
      <ul className="space-y-1.5 text-sm">
        {rows.map(([k, v]) => (
          <li key={k} className="flex items-center gap-3"><kbd className="px-1.5 py-0.5 rounded bg-raised border border-line/60 text-xs font-mono shrink-0">{k}</kbd><span className="text-muted">{v}</span></li>
        ))}
      </ul>
      <p className="text-xs text-muted">On a phone: tap a slide to pick it, hold and drag to move it, tap the words on the slide to type.</p>
    </div>
  );
}

/** Songs (and other items) of the deck in order: where each starts. */
function deckSongs(deck: DeckSlide[], secOf: (item: number) => number): { start: number; item: number }[] {
  const out: { start: number; item: number }[] = [];
  deck.forEach((d, k) => { if (k === 0 || secOf(d.itemIndex) !== secOf(deck[k - 1]!.itemIndex)) out.push({ start: k, item: secOf(d.itemIndex) }); });
  return out;
}
function songNumber(deck: DeckSlide[], k: number, secOf: (item: number) => number): number {
  return deckSongs(deck, secOf).filter((x) => x.start <= k).length;
}

/**
 * Like Lead: every song one tap away, and the parts of the song you're on (T V1 C V2 C…).
 * Stays at the top of the slides while they scroll.
 */
function SongNav({ deck, secOf, idx, titleOf, onSong, onPart }: {
  deck: DeckSlide[]; secOf: (item: number) => number; idx: number; titleOf: (k: number) => string; onSong: (start: number) => void; onPart: (at: number) => void;
}) {
  const songs = deckSongs(deck, secOf);
  const item = deck[idx] && secOf(deck[idx]!.itemIndex);
  const active = songs.findIndex((x) => x.item === item && x.start <= idx);
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Only this box scrolls (scrollIntoView could slide the whole editor sideways).
    const box = strip.current, el = box?.children[active] as HTMLElement | undefined;
    if (box && el) {
      const l = el.offsetLeft - box.offsetLeft;
      if (l < box.scrollLeft || l + el.offsetWidth > box.scrollLeft + box.clientWidth) box.scrollLeft = l - (box.clientWidth - el.offsetWidth) / 2;
    }
  }, [active]);
  // The song's parts: a part over several slides shows once.
  const parts: { at: number; to: number; code: string; name: string }[] = [];
  deck.forEach((d, k) => {
    if (secOf(d.itemIndex) !== item || d.kind === 'blank') return;
    const code = d.kind === 'title' ? 'T' : d.kind === 'note' ? (parts.length || d.itemIndex !== secOf(d.itemIndex) ? `${parts.length + 1}` : deck[k + 1] && secOf(deck[k + 1]!.itemIndex) === item ? '1' : 'Txt') : badgeOf(d) || '•';
    const name = d.kind === 'title' ? 'Title' : d.kind === 'note' ? d.title || 'Text' : d.label && d.label !== 'Custom' ? partLabel(d) : 'Words';
    const last = parts[parts.length - 1];
    // Same part again, or an unnamed piece right after a part: it's still that part.
    if (last && last.to === k - 1 && (last.code === code || (code === '•' && last.code !== 'T'))) last.to = k;
    else parts.push({ at: k, to: k, code, name });
  });
  if (!deck.length) return null;
  const scrollSongs = (d: number) => strip.current?.scrollBy({ left: d * 220, behavior: 'smooth' });
  return (
    <div className="sticky top-0 z-10 -mx-2 px-2 pt-2 pb-2 mb-1 bg-bg/95 backdrop-blur border-b border-line/40 space-y-1.5">
      {songs.length > 1 && (
        <div className="flex items-center gap-1">
          <button className="icon-btn h-8 w-7 shrink-0" onClick={() => scrollSongs(-1)} aria-label="Earlier songs"><ChevronLeft size={16} /></button>
          <div ref={strip} className="flex-1 min-w-0 flex gap-1.5 overflow-x-auto no-scrollbar scroll-smooth" role="tablist" aria-label="Songs in this lineup"
            onWheel={(e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY; }}>
            {songs.map((x, i) => (
              <button key={x.start} role="tab" aria-selected={i === active} onClick={() => onSong(x.start)} title={titleOf(x.start)}
                className={`shrink-0 max-w-[11rem] h-8 px-3 rounded-full text-xs font-semibold truncate border transition active:scale-95 ${i === active ? 'bg-accent text-accent-ink border-accent' : 'bg-surface border-line/60 text-ink hover:border-accent/50'}`}>
                <span className="opacity-60 mr-1">{i + 1}</span>{titleOf(x.start) || 'Slides'}
              </button>
            ))}
          </div>
          <button className="icon-btn h-8 w-7 shrink-0" onClick={() => scrollSongs(1)} aria-label="Later songs"><ChevronRight size={16} /></button>
        </div>
      )}
      {parts.length > 1 && (
        <div className="flex flex-wrap gap-1" aria-label="Parts of this song">
          {parts.map((p) => {
            const now = idx >= p.at && idx <= p.to;
            return (
              <button key={p.at} title={p.name} aria-label={p.name} onClick={() => onPart(p.at)} aria-current={now || undefined}
                className={`h-7 min-w-9 px-2 rounded-md flex items-center justify-center gap-1.5 text-xs font-bold transition ${now ? 'bg-accent text-accent-ink' : 'bg-raised hover:bg-line/60 text-ink'}`}>
                {p.name === 'Title' && p.code === 'T' ? <Heading size={13} /> : p.code}
                {now && <span className="font-medium">{p.name}</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** The word under a point on the screen (right-click on words), or null. */
function wordAtPoint(x: number, y: number): string | null {
  const d = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
  const p = d.caretPositionFromPoint?.(x, y);
  const r = p ? null : document.caretRangeFromPoint?.(x, y);
  const node = p?.offsetNode ?? r?.startContainer, at = p?.offset ?? r?.startOffset ?? 0;
  if (!node || node.nodeType !== Node.TEXT_NODE) return null;
  const t = node.textContent ?? '';
  let a = at, z = at;
  while (a > 0 && /[\p{L}\p{N}'’-]/u.test(t[a - 1]!)) a--;
  while (z < t.length && /[\p{L}\p{N}'’-]/u.test(t[z]!)) z++;
  return t.slice(a, z) || null;
}

/** The right-click menu on the slide: a format bar for words on top, then what can be done with what was clicked. */
function SlideContextMenu({ at, items, bar, onClose }: {
  at: { x: number; y: number }; items: ({ label: string; run: () => void } | null)[]; bar: ReactNode; onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = box.current, w = el?.offsetWidth ?? 260, h = el?.offsetHeight ?? 300;
    setPos({ left: Math.max(8, Math.min(at.x, window.innerWidth - w - 8)), top: Math.max(8, Math.min(at.y - (bar ? 52 : 0), window.innerHeight - h - 8)) });
  }, [at, bar]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[85]" onMouseDown={onClose} onContextMenu={(e) => { e.preventDefault(); onClose(); }}>
      <div ref={box} role="menu" aria-label="Slide menu" className="absolute flex flex-col gap-1.5" style={{ left: pos?.left ?? at.x, top: pos?.top ?? at.y, visibility: pos ? 'visible' : 'hidden' }}
        onMouseDown={(e) => { e.stopPropagation(); if (!/^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement).tagName)) e.preventDefault(); }}>
        {bar && <div className="card w-fit">{bar}</div>}
        <div className="card py-1 w-64 max-h-[70vh] overflow-auto">
          {items.map((it, i) => it ? (
            <button key={i} type="button" role="menuitem" className="w-full text-left px-3 py-1.5 text-sm hover:bg-raised"
              onClick={() => { onClose(); it.run(); }}>{it.label}</button>
          ) : <div key={i} className="my-1 border-t border-line/50" />)}
        </div>
      </div>
    </div>
  );
}
