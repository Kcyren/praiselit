import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { textFxEase } from '../lib/fx';
import { boxAspect, boxText, decoTransform, coverCrop, freeText, holdsPicture, pictureCrop, linePieces, richOf, withLook, withRich, cssBackground, styleFor, type SlideShape, type Align, type BoxKey, type BoxLook, type DeckSlide, type FreeBox, type Span, type SlideStyle, type TextField, type TextLook } from '../lib/sets';
import { fromClip, fromLines, markCopied, replaceRange, sliceLines, textClip, toClip, toLines, type ClipLine } from '../lib/richText';
import { isLive, renderDesign } from '../lib/designs';
import { uid } from '../lib/db';
import { LiveBackground } from './LiveBackground';
import { DASH_CSS, SHAPE_POINTS, arrowHead, dashArray, effectFilter, fillCss, innerShadow, pathEnds, shapePath, softAndReflect } from '../lib/shapeDraw';
import { LoopCanvas, VideoBackground } from './LoopCanvas';

const FONT_STACK: Record<string, string> = {
  Inter: 'Inter, system-ui, sans-serif',
  Lora: 'Lora, Georgia, serif',
  Montserrat: 'Montserrat, Inter, sans-serif',
  Arial: 'Arial, Helvetica, sans-serif',
};

export { SHAPE_POINTS };

/** CSS font-family for a slide font (any installed font name works; falls back to a sans-serif). */
export function fontStack(font: string): string {
  return FONT_STACK[font] ?? `"${font.replace(/"/g, '')}", Inter, system-ui, sans-serif`;
}

/** Words animation (Animations tab). Keyframes come from lib/fx.ts (ps-t-*). */
function textAnimation(style: SlideStyle, order: number): CSSProperties | undefined {
  const a = style.textAnim ?? 'none';
  if (a === 'none') return undefined;
  const ms = style.textAnimMs ?? (a === 'appear' ? 1 : 600);
  const delay = (style.textAnimDelay ?? 0) + (style.textAnimBy === 'line' ? order * Math.max(180, ms * 0.6) : 0);
  const ease = textFxEase(a);
  return { animation: `ps-t-${a} ${ms}ms ${ease} ${delay}ms both` };
}

/** The text being typed right now, if it isn't saved yet. */
let unsaved: (() => void) | null = null;
/** Save what is being typed this moment (before leaving, presenting, closing the window…). */
export function flushTyping(): void {
  const f = unsaved;
  unsaved = null;
  f?.();
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushTyping);
  document.addEventListener('visibilitychange', () => document.hidden && flushTyping());
}

/**
 * Text typed on the slide itself (editor). Uncontrolled while typing. Saved by itself a moment after
 * each change, when the box loses focus, and when the slide goes away (the phone's back button…).
 * `done`: the person left the box (not just a pause in typing).
 */
function EditText({ value, onSave, className, style, placeholder, box, marked, looks, lineCss, freeId, spans, spanCss, base, onCopyWhole, typingLook }: {
  /** Bold, italic… set with only the cursor in the box (between words): the next words typed get this look. */
  typingLook?: { look: BoxLook; key: number } | null;
  /** How the box's words look (to copy and paste words with their size, bold, font…). */
  base?: TextLook;
  /** Ctrl+C with nothing highlighted: copy the whole box. */
  onCopyWhole?: () => void;
  /** Highlighted words with a look of their own, by line. */
  spans?: (Span[] | null)[];
  spanCss?: (line: BoxLook | null | undefined, span: BoxLook) => CSSProperties;
  /** A text box placed anywhere (Insert → Text box). */
  freeId?: string;
  value: string; onSave: (v: string, done: boolean, looks?: (BoxLook | null)[], spans?: (Span[] | null)[]) => void; className?: string; style?: CSSProperties; placeholder?: string;
  /** Lines with a look of their own: the box holds one line per row, each with its own size, bold… */
  looks?: (BoxLook | null)[];
  lineCss?: (look: BoxLook | null | undefined) => CSSProperties;
  /** Which box this is (the editor sets the size, bold… of just this box when it was clicked). */
  box?: BoxKey;
  /** This box is the one the formatting buttons change: keep its outline. */
  marked?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const save = useRef(onSave);
  save.current = onSave;
  const text = useRef(value);
  const dirty = useRef(false);
  const timer = useRef(0);
  const lined = !!lineCss;
  const looksRef = useRef(looks);
  looksRef.current = looks;
  const cssRef = useRef(lineCss);
  cssRef.current = lineCss;
  const spansRef = useRef(spans);
  spansRef.current = spans;
  const spanCssRef = useRef(spanCss);
  spanCssRef.current = spanCss;
  const baseRef = useRef(base);
  baseRef.current = base;
  const paint = (d: HTMLElement, c: CSSProperties) => {
    d.style.fontSize = typeof c.fontSize === 'number' ? `${c.fontSize}px` : '';
    d.style.fontWeight = c.fontWeight !== undefined ? String(c.fontWeight) : '';
    d.style.fontStyle = c.fontStyle ? String(c.fontStyle) : '';
    d.style.textDecoration = c.textDecoration ? String(c.textDecoration) : '';
    d.style.color = c.color ? String(c.color) : '';
    d.style.fontFamily = c.fontFamily ? String(c.fontFamily) : '';
    d.style.textAlign = c.textAlign ? String(c.textAlign) : '';
    d.style.verticalAlign = c.verticalAlign ? String(c.verticalAlign) : '';
    d.style.backgroundColor = c.backgroundColor ? String(c.backgroundColor) : '';
    d.style.display = c.display ? String(c.display) : '';
    d.style.listStyleType = c.listStyleType ? String(c.listStyleType) : '';
    d.style.listStylePosition = c.listStylePosition ? String(c.listStylePosition) : '';
  };
  /** Put a line's words in its row: plain words, and highlighted words in a SPAN with their look. */
  const fillRow = (d: HTMLElement, l: string, sp: Span[] | null | undefined, look: BoxLook | null | undefined) => {
    if (!l) { d.replaceChildren(document.createElement('br')); return; }
    d.replaceChildren(...linePieces(l, sp).map(([t, sl]) => {
      if (!sl) return document.createTextNode(t);
      const s = document.createElement('span');
      s.textContent = t;
      s.dataset.look = JSON.stringify(sl);
      paint(s, spanCssRef.current?.(look, sl) ?? {});
      return s;
    }));
  };
  /** Give each row its look (its own size, bold…), without touching the words (so a highlight stays). */
  const dress = (d: HTMLElement, look: BoxLook | null | undefined) => {
    paint(d, cssRef.current?.(look) ?? {});
    if (look) d.dataset.look = JSON.stringify(look);
    else delete d.dataset.look;
    d.querySelectorAll<HTMLElement>('span[data-look]').forEach((s) => paint(s, spanCssRef.current?.(look, JSON.parse(s.dataset.look!) as BoxLook) ?? {}));
  };
  /** The looks of the rows as they are now (a new row made with Enter keeps the look of the row it came from). */
  const readLooks = (): (BoxLook | null)[] | undefined => {
    const el = ref.current;
    if (!lined || !el) return undefined;
    const kids = [...el.children] as HTMLElement[];
    const n = text.current.split('\n').length;
    if (kids.length !== n || kids.some((k) => k.tagName !== 'DIV')) return looksRef.current;
    return kids.map((k) => (k.dataset.look ? (JSON.parse(k.dataset.look) as BoxLook) : null));
  };
  /** The highlighted words of each row as they are now (typing inside them keeps them together). */
  const readSpans = (): (Span[] | null)[] | undefined => {
    const el = ref.current;
    if (!lined || !el) return undefined;
    const kids = [...el.children] as HTMLElement[];
    if (kids.length !== text.current.split('\n').length || kids.some((k) => k.tagName !== 'DIV')) return spansRef.current;
    return kids.map((k) => { const s = rowSpans(k); return s.length ? s : null; });
  };
  /** Make the rows again from what the box shows (after a paste or odd typing), keeping each row's look and the cursor. */
  const tidy = (): string => {
    const el = ref.current!;
    const r = readRows(el);
    const v = r.text;
    if (tidyRows(el, v ? v.split('\n').length : 0)) return v;
    const focused = document.activeElement === el;
    write(v);
    if (focused) placeCaret(el, r.anchor, r.focus);
    return v;
  };
  const write = (v: string) => {
    const el = ref.current;
    if (!el) return;
    if (!lined) { el.innerText = v; return; }
    el.replaceChildren(...(v ? v.split('\n') : []).map((l, i) => {
      const d = document.createElement('div');
      fillRow(d, l, spansRef.current?.[i], looksRef.current?.[i]);
      dress(d, looksRef.current?.[i]);
      return d;
    }));
  };
  const pending = useRef<() => void>(() => save.current(text.current, false, readLooks(), readSpans()));
  const finish = useRef(() => {
    window.clearTimeout(timer.current);
    if (unsaved === pending.current) unsaved = null;
    if (!dirty.current) return;
    dirty.current = false;
    save.current(text.current, true, readLooks(), readSpans());
  });
  useEffect(() => () => finish.current(), []);
  /** Copy (or cut) the highlighted words with their looks. */
  const copy = (e: React.ClipboardEvent, cut: boolean) => {
    const el = ref.current, b = baseRef.current;
    if (!el || !lined || !b) return;
    const r = readRows(el);
    if (r.anchor < 0 || r.focus < 0 || r.anchor === r.focus) return;
    const a = Math.min(r.anchor, r.focus), z = Math.max(r.anchor, r.focus);
    const plain = r.text.slice(a, z);
    textClip.rich = { text: plain, lines: toClip(sliceLines(toLines(r.text, readLooks(), readSpans()), a, z), b) };
    textClip.box = null;
    textClip.shape = null;
    textClip.at = Date.now();
    textClip.plain = plain;
    e.preventDefault();
    e.clipboardData.setData('text/plain', plain);
    if (cut) document.execCommand('delete');
  };
  /** Paste words copied in the editor with their own size, bold, font, colour… */
  const pasteRich = (clip: ClipLine[]) => {
    const el = ref.current!, b = baseRef.current!;
    const r = readRows(el);
    const cur = toLines(r.text, readLooks(), readSpans());
    let a = Math.min(r.anchor, r.focus), z = Math.max(r.anchor, r.focus);
    if (a < 0) a = z = r.text.length;
    const line = r.text.slice(0, a).split('\n').length - 1;
    commit(replaceRange(cur, a, z, fromClip(clip, b, cur[line]?.look ?? null)));
  };
  /** Show and keep words changed by the editor itself (a paste with looks, words typed with a look set first). */
  const commit = (res: { lines: ReturnType<typeof toLines>; caret: number }) => {
    const el = ref.current!;
    const out = fromLines(res.lines);
    looksRef.current = out.looks;
    spansRef.current = out.spans;
    text.current = out.text;
    write(out.text);
    placeCaret(el, res.caret, res.caret);
    dirty.current = true;
    save.current(out.text, false, out.looks, out.spans);
  };
  // A look set with only the cursor in the box: the words typed next (right there) get it.
  const typing = useRef<{ look: BoxLook; at: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!typingLook || !el || !lined) { typing.current = null; return; }
    const r = readRows(el);
    if (r.anchor < 0) return;
    typing.current = { look: typingLook.look, at: r.anchor };
    // Keep typing in the box after a button on the ribbon.
    if (document.activeElement !== el) { el.focus(); placeCaret(el, r.anchor, r.anchor); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typingLook?.key]);
  useEffect(() => {
    const el = ref.current;
    if (!el || !lined) return;
    const h = (e: InputEvent) => {
      const p = typing.current;
      if (!p || e.inputType !== 'insertText' || !e.data) return;
      const r = readRows(el);
      if (r.anchor !== p.at || r.focus !== p.at) { typing.current = null; return; }
      e.preventDefault();
      const res = replaceRange(toLines(r.text, readLooks(), readSpans()), p.at, p.at, [{ text: e.data, look: null, marks: Array.from(e.data, () => p.look) }]);
      commit(res);
      typing.current = { look: p.look, at: res.caret };
    };
    el.addEventListener('beforeinput', h);
    return () => el.removeEventListener('beforeinput', h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (ref.current && document.activeElement !== ref.current && ref.current.innerText.replace(/\n$/, '') !== value) write(value);
  }, [value]);
  // Rows keep their looks up to date (also while typing, so a highlighted line can be made bigger again and again).
  useEffect(() => {
    const el = ref.current;
    if (!lined || !el) return;
    const kids = [...el.children] as HTMLElement[];
    const n = value ? value.split('\n').length : 0;
    if (!tidyRows(el, n)) {
      if (document.activeElement !== el) write(value);
      else if (readRows(el).text === value) tidy();
    }
    // Highlighted words changed by a button or key: their rows are made again, the highlight kept.
    const rows = [...el.children] as HTMLElement[];
    const lines = value ? value.split('\n') : [];
    if (rows.length === lines.length && readRows(el).text === value) {
      const stale = rows.map((k, i) => JSON.stringify(rowSpans(k)) !== JSON.stringify(cleanSpans(lines[i]!, spansRef.current?.[i])));
      if (stale.some(Boolean)) {
        const r = readRows(el);
        const had = el.contains(window.getSelection()?.anchorNode ?? null);
        rows.forEach((k, i) => { if (stale[i]) fillRow(k, lines[i]!, spansRef.current?.[i], looksRef.current?.[i]); });
        if (had) placeCaret(el, r.anchor, r.focus);
      }
    }
    ([...el.children] as HTMLElement[]).forEach((k, i) => dress(k, looksRef.current?.[i]));
  });
  return (
    <div
      ref={ref}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline
      spellCheck
      data-placeholder={placeholder}
      data-box={box}
      data-free={freeId}
      className={`ps-edit pointer-events-auto ${marked ? 'outline-dashed outline-1 outline-white/70' : 'outline-none'} cursor-text select-text rounded-sm hover:outline-dashed hover:outline-1 hover:outline-white/40 focus:outline-dashed focus:outline-1 focus:outline-white/70 min-w-[2em] ${className ?? ''}`}
      style={{ whiteSpace: 'pre-wrap', ...style }}
      data-lined={lined || undefined}
      onInput={(e) => {
        text.current = lined ? tidy() : e.currentTarget.innerText.replace(/\n$/, '');
        dirty.current = true;
        unsaved = pending.current;
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => unsaved === pending.current && flushTyping(), 500);
      }}
      onBlur={() => { typing.current = null; finish.current(); }}
      onCopy={(e) => copy(e, false)}
      onCut={(e) => copy(e, true)}
      // Words copied in the editor keep their looks; words from elsewhere come in as plain text, line by line.
      onPaste={(e) => {
        const t = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
        if (!t) return;
        e.preventDefault();
        const clip = textClip.rich;
        if (lined && baseRef.current && clip && clip.text.replace(/\r\n?/g, '\n') === t) return pasteRich(clip.lines);
        document.execCommand('insertText', false, t);
      }}
      // The editor's formatting keys (Ctrl+B, Ctrl+Shift+>, Ctrl+J, Ctrl+=…) still work while typing; other keys stay in the box.
      onKeyDown={(e) => {
        const mod = e.ctrlKey || e.metaKey;
        if (mod && e.code === 'KeyC' && onCopyWhole && window.getSelection()?.isCollapsed) { e.preventDefault(); e.stopPropagation(); onCopyWhole(); return; }
        // Esc: stop typing; the box stays picked, so the buttons change all of it (like PowerPoint).
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); window.getSelection()?.removeAllRanges(); e.currentTarget.blur(); return; }
        if (!(mod && /^(Key[BIULERJD]|Period|Comma|BracketLeft|BracketRight|Equal|NumpadAdd)$/.test(e.code))) e.stopPropagation();
      }}
    />
  );
}

/**
 * The words of a box as lines, and where the highlight starts and ends in them. Pasting or typing can leave
 * loose words and line breaks in the box; this reads them the way they look.
 */
export function readRows(el: HTMLElement): { text: string; anchor: number; focus: number } {
  const sel = window.getSelection();
  let out = '';
  let anchor = -1, focus = -1;
  let breakNext = false;
  const at = (node: Node, offset: number) => {
    if (sel?.anchorNode === node && sel.anchorOffset === offset && anchor < 0) anchor = out.length;
    if (sel?.focusNode === node && sel.focusOffset === offset && focus < 0) focus = out.length;
  };
  const newline = () => { out += '\n'; breakNext = false; };
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const t = (node as Text).data.replace(/\r/g, '');
      if (t && breakNext && out) newline();
      if (sel?.anchorNode === node && anchor < 0) anchor = out.length + Math.min(sel.anchorOffset, t.length);
      if (sel?.focusNode === node && focus < 0) focus = out.length + Math.min(sel.focusOffset, t.length);
      out += t;
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    if (node.tagName === 'BR') {
      // The last BR of a row only holds the row open; it isn't a line of its own.
      const last = !node.nextSibling;
      if (!last) newline();
      else if (breakNext && out) newline();
      return;
    }
    const block = /^(DIV|P|LI|H\d)$/.test(node.tagName);
    if (block && out) newline();
    node.childNodes.forEach((c, i) => { at(node, i); walk(c); });
    at(node, node.childNodes.length);
    if (block) breakNext = true;
  };
  el.childNodes.forEach((c, i) => { at(el, i); walk(c); });
  at(el, el.childNodes.length);
  return { text: out, anchor, focus };
}

/** The box holds one plain row (a DIV with only words, and highlighted words in their own SPAN) per line. */
function tidyRows(el: HTMLElement, lines: number): boolean {
  const kids = [...el.childNodes];
  const words = (c: Node) => c.nodeType === Node.TEXT_NODE || (c instanceof HTMLSpanElement && !!c.dataset.look && [...c.childNodes].every((t) => t.nodeType === Node.TEXT_NODE));
  return kids.length === lines && kids.every((k) => k instanceof HTMLDivElement && [...k.childNodes].every((c) => words(c) || (c instanceof HTMLBRElement && !c.nextSibling)));
}

/** The highlighted words of a row as the box shows them now. */
function rowSpans(row: HTMLElement): Span[] {
  const out: Span[] = [];
  let p = 0;
  const walk = (n: Node, look: BoxLook | null) => {
    if (n.nodeType === Node.TEXT_NODE) {
      const len = (n as Text).data.replace(/\r/g, '').length;
      if (look && len) {
        const last = out[out.length - 1];
        if (last && last.to === p && JSON.stringify(last.look) === JSON.stringify(look)) last.to += len;
        else out.push({ from: p, to: p + len, look });
      }
      p += len;
      return;
    }
    if (n instanceof HTMLElement) {
      const l = n.tagName === 'SPAN' && n.dataset.look ? (JSON.parse(n.dataset.look) as BoxLook) : look;
      n.childNodes.forEach((c) => walk(c, l));
    }
  };
  row.childNodes.forEach((c) => walk(c, null));
  return out;
}

/** The highlighted words of a line, the same way rowSpans reads them (joined, inside the line). */
function cleanSpans(text: string, spans?: Span[] | null): Span[] {
  const out: Span[] = [];
  let p = 0;
  for (const [t, look] of linePieces(text, spans)) {
    if (look && t) {
      const last = out[out.length - 1];
      if (last && last.to === p && JSON.stringify(last.look) === JSON.stringify(look)) last.to += t.length;
      else out.push({ from: p, to: p + t.length, look });
    }
    p += t.length;
  }
  return out;
}

/** Put the cursor (or highlight) back at these places in the lines, after the rows were made again. */
function placeCaret(el: HTMLElement, anchor: number, focus: number) {
  const point = (n: number): [Node, number] => {
    const kids = [...el.children];
    for (const k of kids) {
      const len = (k.textContent ?? '').length;
      if (n <= len) {
        const w = document.createTreeWalker(k, NodeFilter.SHOW_TEXT);
        let m = n;
        for (let t = w.nextNode(); t; t = w.nextNode()) {
          const l = (t as Text).data.length;
          if (m <= l) return [t, m];
          m -= l;
        }
        return [k, 0];
      }
      n -= len + 1;
    }
    const last = kids[kids.length - 1];
    return last ? [last.firstChild ?? last, (last.textContent ?? '').length && last.firstChild ? (last.textContent ?? '').length : 0] : [el, 0];
  };
  const sel = window.getSelection();
  if (!sel || anchor < 0) return;
  const [an, ao] = point(anchor);
  const [fn, fo] = point(focus < 0 ? anchor : focus);
  sel.setBaseAndExtent(an, ao, fn, fo);
}

/** 16:9 slide rendered with the same proportions as the exported PPTX (13.33in wide). */
export function SlideView({ slide, style: baseStyle, black, className = '', animate = false, liveBg, onEdit, playKey, fill = false, marked, onBoxWidth, markedFree, onBoxes, onSay, typingLook, markedShape, cropShape, onShapes, onPickShape, onShapePicture, onAddText }: {
  /** Editor: a short message for the person (a text box was copied…). */
  onSay?: (t: string) => void;
  /** Editor: a look set with only the cursor in a box ("head", "body", "free:<id>"): the next words typed get it. */
  typingLook?: { tgt: string; look: BoxLook; key: number } | null;
  /** Editor: the picked shape or picture frame. */
  markedShape?: string | null;
  /** This shape's picture is being cropped: the handles trim its edges instead of resizing it. */
  cropShape?: string | null;
  /** Editor: the slide's shapes changed (moved, resized). */
  onShapes?: (shapes: SlideShape[]) => void;
  /** Editor: a shape was clicked (null: none). */
  onPickShape?: (id: string | null) => void;
  /** Editor: a picture frame was double-clicked (put a picture in it). */
  onShapePicture?: (id: string) => void;
  /** Editor: a blank slide's "Click to add text". */
  onAddText?: () => void;
  /** Editor: the text box (Insert → Text box) the formatting buttons change. */
  markedFree?: string | null;
  /** Editor: the slide's text boxes changed (typed in, moved, made wider, removed). `done`: not just a pause in typing. */
  onBoxes?: (boxes: FreeBox[], done: boolean) => void;
  /** Editor: a box's edge was dragged (width as a share of the slide; undefined = back to normal). */
  onBoxWidth?: (box: BoxKey, width: number | undefined) => void;
  /** Editor: the box the formatting buttons change (heading or words). */
  marked?: BoxKey | null;
  slide?: DeckSlide;
  style: SlideStyle;
  black?: boolean;
  className?: string;
  /** Play live (moving) backgrounds and word animations. Off for thumbnails. */
  animate?: boolean;
  /** Editor: type right on the slide. Called with the changed fields while typing; `done` when a text box loses focus. */
  onEdit?: (patch: Partial<DeckSlide>, done: boolean) => void;
  /** Change to replay the word animation (editor Preview). */
  playKey?: number;
  /** Play moving backgrounds (loops, videos) without animating the words. Defaults to `animate`. */
  liveBg?: boolean;
  /** Full screen: the background covers the whole parent (any shape); the words keep their 16:9 place in the middle. */
  fill?: boolean;
}) {
  const style = styleFor(baseStyle, slide);
  const bg = style.background;
  const moving = (liveBg ?? animate) && !black;
  const live = moving && bg.kind === 'design' && isLive(bg.id);
  const background = black ? '#000' : live && bg.kind === 'design' ? `center / cover no-repeat url(${renderDesign(bg.id, 1280, true)})` : cssBackground(bg);
  const fade = style.fade === 'white' ? '255,255,255' : '0,0,0';
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const w = fill ? Math.min(box.w, (box.h * 16) / 9) : box.w;
  // Measure before the first paint, so a new slide (transitions, thumbnails) never flashes giant words.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const size = (bw: number, bh: number) => bw && setBox((b) => (b.w === bw && b.h === bh ? b : { w: bw, h: bh }));
    size(el.clientWidth, el.clientHeight);
    const ro = new ResizeObserver(([e]) => size(e!.contentRect.width, e!.contentRect.height));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  const scale = slide?.fontScale ?? 1;
  const pt = (size: number) => (size / (13.33 * 72)) * w; // points → px at this width
  const fs = (size: number) => pt(size * scale);
  const shadow = style.shadow ? `0 ${pt(2)}px ${pt(6)}px rgba(0,0,0,.65)` : 'none';
  // Words wait until the slide's size is known (one layout pass, never visible).
  const showBg = slide && !black && w > 0;
  const editing = !!onEdit;
  const anim = (order: number) => (animate && !editing ? textAnimation(style, order) : undefined);
  const textDeco: CSSProperties = { fontStyle: style.italic ? 'italic' : undefined, textDecoration: style.underline ? 'underline' : undefined };
  const lh = style.lineSpacing ?? 1.3;
  const deco = (t: TextLook) => [t.underline && 'underline', t.strike && 'line-through'].filter(Boolean).join(' ') || 'none';
  /** One line of a box with its own look (highlighted and made bigger, bold, its own font, aligned…). */
  const rowCss = (base: TextLook, color: string | undefined, weight = 700) => (look: BoxLook | null | undefined): CSSProperties => {
    const t = withLook(base, look);
    return {
      fontSize: fs(t.size), fontWeight: t.bold ? weight : 400, fontStyle: t.italic ? 'italic' : 'normal', textDecoration: deco(t),
      color: look?.color ?? color, fontFamily: look?.font ? fontStack(look.font) : undefined, textAlign: look?.align, backgroundColor: look?.mark,
      ...(look?.list ? { display: 'list-item', listStyleType: look.list === 'number' ? 'decimal' : 'disc', listStylePosition: 'inside' } : {}),
    };
  };
  /** Highlighted words with a look of their own, inside a line (x² and x₂: small, raised or lowered). */
  const pieceCss = (base: TextLook, color: string | undefined, weight = 700) => (line: BoxLook | null | undefined, span: BoxLook): CSSProperties => {
    const t = withLook(withLook(base, line), span);
    return {
      fontSize: fs(t.size) * (span.script ? 0.62 : 1), fontWeight: t.bold ? weight : 400, fontStyle: t.italic ? 'italic' : 'normal', textDecoration: deco(t),
      backgroundColor: span.mark, color: span.color ?? line?.color ?? color, fontFamily: span.font ? fontStack(span.font) : undefined, verticalAlign: span.script === 'super' ? 'super' : span.script === 'sub' ? 'sub' : undefined,
    };
  };
  const kind = slide?.kind ?? 'note';
  const lineCss = rowCss(boxText(style, kind, 'body'), style.body?.color);
  const spanCss = pieceCss(boxText(style, kind, 'body'), style.body?.color);
  /** A line's words: plain, and highlighted words with their own look. */
  const pieces = (l: string, sp: Span[] | null | undefined, look: BoxLook | null | undefined, css: (line: BoxLook | null | undefined, span: BoxLook) => CSSProperties) =>
    linePieces(l, sp).map(([t, sl], k) => (sl ? <span key={k} style={css(look, sl)}>{t}</span> : t));
  // Text boxes placed anywhere: the one being moved or widened, while dragging.
  const [freeDrag, setFreeDrag] = useState<FreeBox | null>(null);
  const slideRef = useRef(slide);
  slideRef.current = slide;
  const h = (w * 9) / 16;
  const freeCss = (fb: FreeBox): CSSProperties => {
    // A box with a fill or border gets room inside it; its shadow and glow follow the box. Without: they follow the words.
    const boxed = !!(fb.fill || fb.line);
    const lw = fb.line ? Math.max(1, pt(fb.lineW ?? 1.5)) : 0;
    const [sx, sy, sb] = fb.shadow && fb.shadow !== 'inner' ? ({ br: [4, 4, 6], b: [0, 6, 8], c: [0, 0, 10] } as const)[fb.shadow] : [0, 0, 0];
    const textGlow = [fb.shadow && fb.shadow !== 'inner' ? `${pt(sx) / 2}px ${pt(sy) / 2}px ${pt(sb) / 2}px ${fb.shadowColor ?? 'rgba(0,0,0,.65)'}` : '', fb.glow ? `0 0 ${pt(fb.glow.size)}px ${fb.glow.color}, 0 0 ${pt(fb.glow.size) / 2}px ${fb.glow.color}` : ''].filter(Boolean).join(', ');
    const dir = fb.dir && fb.dir !== 'h' ? fb.dir : null;
    const turn = [decoTransform(fb), dir === 'v270' ? 'rotate(180deg)' : ''].filter(Boolean).join(' ');
    return {
      position: 'absolute', left: fb.x * w, top: fb.y * h, width: fb.w * w, fontSize: fs(fb.size), lineHeight: lh,
      fontWeight: fb.bold ? 700 : 400, fontStyle: fb.italic ? 'italic' : 'normal', textDecoration: deco(freeText(style, fb)),
      color: fb.color ?? style.color, textAlign: fb.align ?? 'center', fontFamily: fb.font ? fontStack(fb.font) : undefined, backgroundColor: fb.mark,
      ...(boxed ? {
        background: fillCss(fb as never), border: lw ? `${lw}px ${DASH_CSS[fb.dash ?? 'solid']} ${fb.line}` : undefined, boxSizing: 'border-box',
        padding: `${pt(8)}px ${pt(12)}px`, borderRadius: fb.radius ? pt(fb.radius * 40) : undefined, filter: effectFilter(fb, pt), boxShadow: innerShadow(fb, pt),
      } : { textShadow: textGlow || undefined }),
      ...softAndReflect(fb, pt),
      ...(dir ? { writingMode: 'vertical-rl', textOrientation: dir === 'stack' ? 'upright' : 'mixed', width: 'auto', height: fb.w * h, minWidth: '1.2em' } : {}),
      transform: turn || undefined,
    };
  };
  /** Ctrl+C in a text box with nothing highlighted: the whole box is copied (Ctrl+V makes a copy of it). */
  const copyBox = (fb: FreeBox) => {
    textClip.box = { ...fb };
    textClip.shape = null;
    textClip.at = Date.now();
    textClip.rich = { text: fb.text, lines: toClip(toLines(fb.text, fb.looks, fb.spans), { ...freeText(style, fb), font: fb.font ?? style.font }) };
    markCopied(fb.text);
    onSay?.('Text box copied. Click the slide (not in a box) and press Ctrl+V for a copy, or Ctrl+V in a box for its words.');
  };
  /** A copy of a text box, a little lower and to the right, ready to move. */
  const duplicateBox = (fb: FreeBox) => {
    const id = uid();
    onBoxes?.([...(slideRef.current?.boxes ?? []), { ...fb, id, x: Math.min(0.9, fb.x + 0.03), y: Math.min(0.9, fb.y + 0.05) }], true);
    window.setTimeout(() => ref.current?.querySelector<HTMLElement>(`[data-free="${id}"]`)?.focus(), 80);
  };
  const saveBox = (id: string, patch: Partial<FreeBox>, done: boolean) =>
    onBoxes?.((slideRef.current?.boxes ?? []).map((b) => (b.id === id ? { ...b, ...patch } : b)), done);
  // A box's edge being dragged (editor): its width in px while dragging.
  const [dragW, setDragW] = useState<number | null>(null);
  const boxW = (box: BoxKey) => (dragW !== null && marked === box ? dragW : style[box]?.width ? style[box]!.width! * w : undefined);
  const boxCss = (box: BoxKey, weight = 700, looks?: (BoxLook | null)[]): CSSProperties => {
    const t = boxText(style, slide?.kind ?? 'lyrics', box);
    const bw = boxW(box);
    const own = style[box]?.align;
    // A box aligned on its own moves to that side; lines aligned on their own need the whole width.
    const lines = looks?.some((l) => l?.align && l.align !== (own ?? style.align));
    const self = (a: Align) => (a === 'left' ? 'flex-start' : a === 'right' ? 'flex-end' : a === 'justify' ? 'stretch' : 'center');
    return {
      fontSize: fs(t.size), fontWeight: t.bold ? weight : 400, fontStyle: t.italic ? 'italic' : 'normal', textDecoration: deco(t), color: style[box]?.color,
      fontFamily: t.font ? fontStack(t.font) : undefined, textAlign: own, backgroundColor: t.mark,
      ...(bw ? { width: bw, maxWidth: 'none', flexShrink: 0, alignSelf: own ? self(own) : undefined } : lines || own === 'justify' ? { alignSelf: 'stretch' } : own ? { alignSelf: self(own) } : {}),
    };
  };
  /** A box of words (heading, subtitle, words): typed in on the editor, shown with its lines' own looks elsewhere. */
  const textBox = (box: BoxKey, field: TextField, css: CSSProperties, placeholder: string, weight = 700) => {
    const s = slide!;
    const value = field === 'lines' ? s.lines.join('\n') : s[field] ?? '';
    const r = richOf(s, field);
    const base = boxText(style, s.kind, box), color = style[box]?.color;
    const lc = rowCss(base, color, weight), sc = pieceCss(base, color, weight);
    const all = { ...boxCss(box, weight, r.looks), ...css };
    if (!editing)
      return r.looks?.some(Boolean) || r.spans?.some(Boolean) ? (
        <div style={all}>{value.split('\n').map((l, i) => <div key={i} style={lc(r.looks?.[i])}>{pieces(l, r.spans?.[i], r.looks?.[i], sc)}</div>)}</div>
      ) : <div style={all}>{value}</div>;
    return (
      <EditText box={box} marked={marked === box} typingLook={typingLook?.tgt === box ? typingLook : null} value={value} placeholder={placeholder} looks={r.looks} spans={r.spans} lineCss={lc} spanCss={sc}
        base={{ ...base, font: base.font ?? style.font }} style={all}
        onSave={(v, done, looks, spans) => {
          const rich = withRich({} as DeckSlide, field, { looks, spans });
          onEdit?.({ ...(field === 'lines' ? { lines: v.split('\n') } : { [field]: v }), ...rich }, done);
        }} />
    );
  };
  // Where the clicked box is, for its drag handles.
  const [handles, setHandles] = useState<{ l: number; t: number; w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    const el = markedFree && onBoxes ? root?.querySelector<HTMLElement>(`[data-free="${markedFree}"]`)
      : marked && onBoxWidth && slide?.kind !== 'lyrics' ? root?.querySelector<HTMLElement>(`[data-box=${marked}]`) : null;
    if (!root || !el) { setHandles(null); return; }
    const measure = () => {
      let n: { l: number; t: number; w: number; h: number };
      if (markedFree) {
        // Where the box sits before it is turned (the frame is turned with it).
        let l = el.offsetLeft, t = el.offsetTop, p = el.offsetParent as HTMLElement | null;
        while (p && p !== root && root.contains(p)) { l += p.offsetLeft; t += p.offsetTop; p = p.offsetParent as HTMLElement | null; }
        n = { l, t, w: el.offsetWidth, h: el.offsetHeight };
      } else {
        const a = root.getBoundingClientRect(), r = el.getBoundingClientRect();
        n = { l: r.left - a.left, t: r.top - a.top, w: r.width, h: r.height };
      }
      setHandles((o) => (o && Math.abs(o.l - n.l) < 0.5 && Math.abs(o.t - n.t) < 0.5 && Math.abs(o.w - n.w) < 0.5 && Math.abs(o.h - n.h) < 0.5 ? o : n));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  });
  /** Move a text box, or drag its left or right edge. */
  const dragFree = (how: 'move' | 'l' | 'r' | 'rot') => (e: React.PointerEvent) => {
    const fb = slide?.boxes?.find((b) => b.id === markedFree);
    if (!fb || !onBoxes) return;
    e.preventDefault();
    e.stopPropagation();
    if (fb.locked) return onSay?.('This text box is locked. Right-click it (or Arrange) and choose Unlock to move it.');
    const x0 = e.clientX, y0 = e.clientY;
    const th = ((fb.rot ?? 0) * Math.PI) / 180, cos = Math.cos(th), sin = Math.sin(th);
    const root = ref.current!.getBoundingClientRect();
    const mx = root.left + (handles ? handles.l + handles.w / 2 : fb.x * w), my = root.top + (handles ? handles.t + handles.h / 2 : fb.y * h);
    let cur = fb;
    const move = (ev: PointerEvent) => {
      const px = ev.clientX - x0, py = ev.clientY - y0;
      const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
      if (how === 'rot') {
        let deg = (Math.atan2(ev.clientY - my, ev.clientX - mx) * 180) / Math.PI + 90;
        deg = ev.shiftKey ? Math.round(deg / 15) * 15 : Math.abs(deg - Math.round(deg / 90) * 90) < 4 ? Math.round(deg / 90) * 90 : Math.round(deg);
        deg = ((deg % 360) + 360) % 360;
        cur = { ...fb, rot: deg || undefined };
      } else if (how === 'move') cur = { ...fb, x: clamp(fb.x + px / w, -fb.w + 0.05, 0.95), y: clamp(fb.y + py / h, -0.05, 0.95) };
      else {
        // Along the box's own width, even when it is turned; the other edge stays where it is on screen.
        const d = (px * cos + py * sin) / w;
        const nw = clamp(how === 'r' ? fb.w + d : fb.w - d, 0.06, 1.2);
        const shift = ((nw - fb.w) * w) / 2 * (how === 'r' ? 1 : -1);
        cur = { ...fb, w: nw, x: fb.x + (fb.w - nw) / 2 + (shift * cos) / w, y: fb.y + (shift * sin) / h };
      }
      setFreeDrag(cur);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (cur !== fb) saveBox(fb.id, { x: Math.round(cur.x * 1000) / 1000, y: Math.round(cur.y * 1000) / 1000, w: Math.round(cur.w * 1000) / 1000, rot: cur.rot }, true);
      setFreeDrag(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const startDrag = (side: 'l' | 'r') => (e: React.PointerEvent) => {
    if (markedFree) return dragFree(side)(e);
    if (!marked || !onBoxWidth) return;
    e.preventDefault();
    e.stopPropagation();
    const root = ref.current!;
    const box = marked;
    let last: number | null = null;
    const move = (ev: PointerEvent) => {
      const a = root.getBoundingClientRect();
      const x = ev.clientX - a.left;
      // Centred words grow both ways; left- or right-aligned words keep their own edge.
      const width = style.align === 'left' || style.align === 'justify' ? (side === 'r' ? x - w * 0.06 : w * 0.06 + (handles?.w ?? 0) - x)
        : style.align === 'right' ? (side === 'l' ? w * 0.94 - x : x - (w * 0.94 - (handles?.w ?? 0)))
        : 2 * Math.abs(x - w / 2);
      last = Math.max(w * 0.12, Math.min(w, width));
      setDragW(last);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (last !== null) onBoxWidth(box, Math.round((last / w) * 1000) / 1000);
      setDragW(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  // ---- shapes and picture frames ----
  const [shapeDrag, setShapeDrag] = useState<SlideShape | null>(null);
  /** Pictures' own width ÷ height, learnt as they load (for pictures placed before it was saved). */
  const picAr = useRef(new Map<string, number>());
  /** Move a shape (drag it) or resize it (drag a handle: n, s, e, w or a corner). */
  const dragShape = (sh: SlideShape, how: string) => (e: React.PointerEvent) => {
    if (!onShapes) return;
    e.preventDefault();
    e.stopPropagation();
    (document.activeElement as HTMLElement | null)?.blur?.();
    onPickShape?.(sh.id);
    // Locked: it can be picked (to unlock or change its look), not moved, sized or turned.
    if (sh.locked) return;
    const x0 = e.clientX, y0 = e.clientY;
    // A picture that fills its frame: work out which part of it shows, so resizing never zooms it.
    const pic = !!sh.image && holdsPicture(sh.kind) && sh.fit !== 'contain';
    const ar = sh.ar ?? picAr.current.get(sh.id);
    const base: SlideShape = pic && !sh.crop && ar ? { ...sh, ar, crop: coverCrop(ar, boxAspect(sh.w, sh.h)) } : sh;
    const crop = pictureCrop(base);
    const cropping = how !== 'move' && cropShape === sh.id && !!crop;
    // Turned shapes: handles work along the shape's own sides (the pointer's move is turned back first).
    const th = ((sh.rot ?? 0) * Math.PI) / 180, cos = Math.cos(th), sin = Math.sin(th);
    const mid = (e.currentTarget as HTMLElement).closest('[data-shape-frame]')?.getBoundingClientRect();
    let cur = sh;
    const move = (ev: PointerEvent) => {
      const px = ev.clientX - x0, py = ev.clientY - y0, min = 0.02;
      const n = { ...base };
      if (how === 'rot') {
        // Turn: the angle from the shape's middle to the pointer. Near a quarter turn it snaps; Shift: steps of 15°.
        if (!mid) return;
        let deg = (Math.atan2(ev.clientY - (mid.top + mid.height / 2), ev.clientX - (mid.left + mid.width / 2)) * 180) / Math.PI + 90;
        deg = ev.shiftKey ? Math.round(deg / 15) * 15 : Math.abs(deg - Math.round(deg / 90) * 90) < 4 ? Math.round(deg / 90) * 90 : Math.round(deg);
        deg = ((deg % 360) + 360) % 360;
        n.rot = deg || undefined;
        cur = n;
        setShapeDrag(n);
        return;
      }
      const dx = how === 'move' ? px / w : (px * cos + py * sin) / w, dy = how === 'move' ? py / h : (-px * sin + py * cos) / h;
      const lock = !!crop || sh.kind === 'icon' || ev.shiftKey;
      if (how === 'move') { n.x = sh.x + dx; n.y = sh.y + dy; }
      else if (cropping && crop) {
        // Crop: the picture stays the same size and place; only the frame's edges move over it.
        let [l, t, r, b] = crop;
        const iw = sh.w / (1 - l - r), ih = sh.h / (1 - t - b), keep = 0.04;
        const cl = (v: number, hi: number) => Math.min(Math.max(v, 0), hi);
        if (how.includes('e')) r = cl(crop[2] - dx / iw, 1 - l - keep);
        if (how.includes('w')) l = cl(crop[0] + dx / iw, 1 - r - keep);
        if (how.includes('s')) b = cl(crop[3] - dy / ih, 1 - t - keep);
        if (how.includes('n')) t = cl(crop[1] + dy / ih, 1 - b - keep);
        n.x = sh.x + (l - crop[0]) * iw; n.y = sh.y + (t - crop[1]) * ih;
        n.w = iw * (1 - l - r); n.h = ih * (1 - t - b);
        n.crop = [l, t, r, b];
      } else if (lock) {
        // Resize a picture or icon (or anything with Shift): it gets smaller or bigger, keeping its shape (no zooming, no squashing).
        const sx = how.includes('e') ? (sh.w + dx) / sh.w : how.includes('w') ? (sh.w - dx) / sh.w : 0;
        const sy = how.includes('s') ? (sh.h + dy) / sh.h : how.includes('n') ? (sh.h - dy) / sh.h : 0;
        const k = Math.max(min / Math.min(sh.w, sh.h), !sx ? sy : !sy ? sx : Math.abs(sx - 1) > Math.abs(sy - 1) ? sx : sy);
        n.w = sh.w * k; n.h = sh.h * k;
        n.x = how.includes('w') ? sh.x + sh.w - n.w : how.includes('e') ? sh.x : sh.x + (sh.w - n.w) / 2;
        n.y = how.includes('n') ? sh.y + sh.h - n.h : how.includes('s') ? sh.y : sh.y + (sh.h - n.h) / 2;
      } else {
        if (how.includes('e')) n.w = Math.max(min, sh.w + dx);
        if (how.includes('s')) n.h = Math.max(min, sh.h + dy);
        if (how.includes('w')) { n.w = Math.max(min, sh.w - dx); n.x = sh.x + sh.w - n.w; }
        if (how.includes('n')) { n.h = Math.max(min, sh.h - dy); n.y = sh.y + sh.h - n.h; }
      }
      if (th && how !== 'move') {
        // Keep the opposite side still on screen: move the middle the way the turned shape grew.
        const dcx = (n.x + n.w / 2 - (sh.x + sh.w / 2)) * w, dcy = (n.y + n.h / 2 - (sh.y + sh.h / 2)) * h;
        const cx = sh.x + sh.w / 2 + (dcx * cos - dcy * sin) / w, cy = sh.y + sh.h / 2 + (dcx * sin + dcy * cos) / h;
        n.x = cx - n.w / 2; n.y = cy - n.h / 2;
      }
      cur = n;
      setShapeDrag(n);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      const r = (v: number) => Math.round(v * 1000) / 1000;
      const r4 = (v: number) => Math.round(v * 10000) / 10000;
      if (cur !== sh) onShapes((slideRef.current?.shapes ?? []).map((s) => (s.id === sh.id ? { ...cur, x: r(cur.x), y: r(cur.y), w: r(cur.w), h: r(cur.h), ...(cur.crop ? { crop: cur.crop.map(r4) as SlideShape['crop'] } : {}) } : s)));
      setShapeDrag(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  /** Where a cropped picture sits in its frame: the whole picture, moved so the kept part fills the frame. */
  const picStyle = (s: SlideShape): CSSProperties | null => {
    const c = pictureCrop(s);
    if (!c) return null;
    const fw = 1 - c[0] - c[2], fh = 1 - c[1] - c[3];
    return { position: 'absolute', width: `${100 / fw}%`, height: `${100 / fh}%`, left: `${(-c[0] / fw) * 100}%`, top: `${(-c[1] / fh) * 100}%` };
  };
  const shapeEl = (sh: SlideShape) => {
    const s = shapeDrag?.id === sh.id ? shapeDrag : sh;
    const edit = editing && !!onShapes;
    const W = s.w * w, H = s.h * h;
    const sp = shapePath(s);
    const lineColor = s.line ?? (sp?.open && !sp.icon ? s.fill ?? '#FFFFFF' : undefined);
    const lw = lineColor ? Math.max(1, pt(s.lineW ?? (sp?.open ? 3 : 2))) : 0;
    const box: CSSProperties = {
      position: 'absolute', left: s.x * w, top: s.y * h, width: W, height: H, pointerEvents: edit ? 'auto' : 'none', cursor: edit ? 'move' : undefined, touchAction: 'none',
      transform: decoTransform(s), filter: effectFilter(s, pt), ...softAndReflect(s, pt, s.kind === 'ellipse'),
    };
    let body: React.ReactNode;
    if (sp?.icon) {
      body = (
        <svg viewBox="0 0 24 24" preserveAspectRatio="xMidYMid meet" className="absolute inset-0 h-full w-full overflow-visible">
          <path d={sp.d} fill="none" stroke={s.fill ?? '#FFFFFF'} strokeWidth={s.lineW ?? 2} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    } else if (sp) {
      const gid = `g-${sh.id}`, da = dashArray(s.dash, lw);
      const ends = sp.open && (s.head === 'arrow' || s.tail === 'arrow') ? pathEnds(sp.d) : null;
      const P = ([px, py]: [number, number]): [number, number] => [(px / 100) * W, (py / 100) * H];
      const fillPaint = s.fill && !sp.open ? (s.grad ? `url(#${gid})` : fillCss(s)) : 'none';
      body = (
        <svg width={W} height={H} className="absolute inset-0 overflow-visible">
          {s.grad && s.fill && (
            <defs>
              <linearGradient id={gid} gradientTransform={`rotate(${s.grad.angle - 90}, 0.5, 0.5)`}>
                <stop offset="0" stopColor={s.fill} stopOpacity={1 - (s.clear ?? 0)} />
                <stop offset="1" stopColor={s.grad.to} stopOpacity={1 - (s.clear ?? 0)} />
              </linearGradient>
            </defs>
          )}
          <g transform={`scale(${W / 100}, ${H / 100})`}>
            <path d={sp.d} fill={fillPaint} fillRule="evenodd" stroke={lineColor ?? 'none'} strokeWidth={lw} strokeDasharray={da?.join(' ')} vectorEffect="non-scaling-stroke"
              strokeLinejoin="round" strokeLinecap={sp.open ? 'round' : 'butt'} />
          </g>
          {ends && lineColor && ([[s.head === 'arrow', ends.a, ends.a2], [s.tail === 'arrow', ends.z, ends.z2]] as const).map(([on, tip, from], k) => on && (
            <polygon key={k} points={arrowHead(P(tip), P(from), Math.max(6, lw * 3.5)).map((q) => q.join(',')).join(' ')} fill={lineColor} />
          ))}
        </svg>
      );
    } else {
      body = (
        <div className="absolute inset-0 overflow-hidden" style={{
          background: fillCss(s) ?? 'transparent', border: lw ? `${lw}px ${DASH_CSS[s.dash ?? 'solid']} ${lineColor}` : undefined, boxSizing: 'border-box', boxShadow: innerShadow(s, pt),
          borderRadius: s.kind === 'ellipse' ? '50%' : s.kind === 'round' ? Math.min(W, H) * 0.18 : 0,
        }}>
          {s.image ? <img src={s.image} alt="" draggable={false} onLoad={(e) => { const i = e.currentTarget; if (i.naturalWidth && i.naturalHeight) picAr.current.set(sh.id, i.naturalWidth / i.naturalHeight); }}
              className="block max-w-none" style={picStyle(s) ?? { width: '100%', height: '100%', objectFit: s.fit ?? 'cover' }} />
            : s.kind === 'frame' && edit ? (
              <div className="absolute inset-0 grid place-items-center text-center border-2 border-dashed border-white/70 bg-black/25 text-white/90 leading-tight p-1" style={{ fontSize: Math.max(10, pt(13)), textShadow: 'none' }}>
                Picture frame<br />Double-click to add a picture
              </div>
            ) : null}
        </div>
      );
    }
    return (
      <div key={sh.id} data-shape={sh.id} style={box} onPointerDown={edit ? dragShape(sh, 'move') : undefined} onDoubleClick={edit && holdsPicture(s.kind) ? () => onShapePicture?.(sh.id) : undefined}>
        {body}
      </div>
    );
  };
  const pickedShape = markedShape && onShapes ? (shapeDrag?.id === markedShape ? shapeDrag : slide?.shapes?.find((s) => s.id === markedShape)) : null;
  const chords = !!slide?.lines.some((l) => l.includes('\n'));
  // Full screen: where the 16:9 slide sits. A picture with no words on it may have its own words: show all of it.
  const frame: CSSProperties | undefined = fill ? { inset: 'auto', left: (box.w - w) / 2, top: (box.h - (w * 9) / 16) / 2, width: w, height: (w * 9) / 16 } : undefined;
  const wholePicture = fill && !black && bg.kind === 'image' && !!slide && !slide.title && !slide.lines.some((l) => l.trim());

  return (
    <div
      ref={ref}
      className={`relative ${fill ? 'h-full w-full' : 'aspect-video'} overflow-hidden ${editing ? '' : 'select-none'} ${className}`}
      style={{ background }}
    >
      {!black && live && bg.kind === 'design' && <LiveBackground id={bg.id} />}
      {moving && bg.kind === 'loop' && <LoopCanvas id={bg.id} params={bg.params} />}
      {moving && bg.kind === 'video' && <VideoBackground id={bg.id} thumb={bg.thumb} />}
      {wholePicture && bg.kind === 'image' && (
        <>
          <div className="absolute -inset-8" style={{ background, filter: 'blur(22px)' }} />
          <img src={bg.dataUrl} alt="" className="absolute inset-0 h-full w-full object-contain" />
        </>
      )}
      {slide && !black && style.dim > 0 && (
        <div className="absolute inset-0" style={{ background: `rgba(${fade},${style.dim})` }} />
      )}
      {showBg && (
        <div className="absolute inset-0" style={frame}>
        {slide.shapes?.filter((s) => !s.front).map(shapeEl)}
        <div
          key={playKey}
          className={`absolute inset-0 flex flex-col px-[6%] ${style.valign === 'bottom' ? 'justify-end pb-[7%]' : 'justify-center'} ${
            style.align === 'center' ? 'items-center text-center' : style.align === 'right' ? 'items-end text-right' : style.align === 'justify' ? 'items-stretch text-justify' : 'items-start text-left'
          }`}
          style={{ color: style.color, fontFamily: fontStack(style.font), textShadow: shadow, ...textDeco, ...(editing ? { pointerEvents: 'none' } : {}) }}
        >
          {slide.kind === 'title' ? (
            style.titleBox ? (
              <div
                className="text-center"
                style={{
                  background: 'rgba(30,30,34,0.86)',
                  padding: `${pt(28)}px ${pt(44)}px`,
                  outline: `${Math.max(1, pt(1.5))}px solid rgba(255,255,255,0.55)`,
                  outlineOffset: -pt(10),
                  maxWidth: '78%',
                  color: '#FFFFFF',
                  textShadow: 'none',
                  boxShadow: `0 ${pt(10)}px ${pt(40)}px rgba(0,0,0,0.45)`,
                  ...anim(0),
                }}
              >
                {textBox('head', 'title', { lineHeight: 1.1, letterSpacing: '0.01em', textTransform: 'uppercase' }, 'Click to add title', 600)}
                {(slide.subtitle || editing) && textBox('body', 'subtitle', { opacity: 0.9, marginTop: pt(14) }, 'Click to add subtitle')}
              </div>
            ) : (
              <>
                {textBox('head', 'title', { lineHeight: 1.15, ...anim(0) }, 'Click to add title')}
                {(slide.subtitle || editing) && textBox('body', 'subtitle', { opacity: 0.85, marginTop: pt(10), ...anim(1) }, 'Click to add subtitle')}
              </>
            )
          ) : slide.kind === 'note' ? (
            <>
              {textBox('head', 'title', { ...anim(0) }, 'Click to add heading')}
              {editing ? (
                textBox('body', 'lines', { marginTop: pt(6), lineHeight: lh }, 'Click to add text')
              ) : (
                slide.lines.map((l, i) => (
                  <div key={i} style={{ ...boxCss('body', 700, slide.lineLooks), ...lineCss(slide.lineLooks?.[i]), marginTop: pt(6), ...anim(i + 1) }}>
                    {pieces(l, slide.lineSpans?.[i], slide.lineLooks?.[i], spanCss)}
                  </div>
                ))
              )}
            </>
          ) : slide.kind === 'lyrics' ? (
            editing && !chords ? (
              textBox('body', 'lines', { lineHeight: lh }, 'Click to add text')
            ) : (
              slide.lines.map((l, i) => {
                const own = !l.includes('\n') ? lineCss(slide.lineLooks?.[i]) : undefined;
                return (
                  <div
                    key={i}
                    style={{
                      ...boxCss('body', 700, slide.lineLooks),
                      ...own,
                      lineHeight: lh,
                      whiteSpace: l.includes('\n') ? 'pre' : 'normal',
                      fontFamily: l.includes('\n') ? '"JetBrains Mono", monospace' : own?.fontFamily ?? boxCss('body').fontFamily,
                      ...anim(i),
                    }}
                  >
                    {own ? pieces(l, slide.lineSpans?.[i], slide.lineLooks?.[i], spanCss) : l}
                  </div>
                );
              })
            )
          ) : null}
        </div>
        {slide.boxes?.map((b) => {
          const fb = freeDrag?.id === b.id ? freeDrag : b;
          const base = freeText(style, b);
          const lc = rowCss(base, b.color), sc = pieceCss(base, b.color);
          return editing && onBoxes ? (
            <EditText key={b.id} freeId={b.id} marked={markedFree === b.id} typingLook={typingLook?.tgt === `free:${b.id}` ? typingLook : null} value={b.text} placeholder="Click to add text" style={freeCss(fb)}
              looks={b.looks} spans={b.spans} lineCss={lc} spanCss={sc} base={{ ...base, font: base.font ?? style.font }} onCopyWhole={() => copyBox(slideRef.current?.boxes?.find((x) => x.id === b.id) ?? b)}
              onSave={(v, done, looks, spans) => saveBox(b.id, { text: v, looks: looks?.some(Boolean) ? looks : undefined, spans: spans?.some((x) => x?.length) ? spans : undefined }, done)} />
          ) : (
            <div key={b.id} style={{ ...freeCss(fb), whiteSpace: 'pre-wrap' }}>
              {b.looks?.some(Boolean) || b.spans?.some(Boolean) ? b.text.split('\n').map((l, i) => <div key={i} style={lc(b.looks?.[i])}>{pieces(l, b.spans?.[i], b.looks?.[i], sc)}</div>) : b.text}
            </div>
          );
        })}
        {slide.shapes?.filter((s) => s.front).map(shapeEl)}
        {editing && slide.kind === 'blank' && onAddText && !slide.boxes?.length && !slide.shapes?.length && (
          <button type="button" onClick={onAddText} className="absolute inset-0 m-auto h-fit w-fit max-w-[80%] rounded-lg border-2 border-dashed border-white/60 bg-black/30 px-5 py-3 text-white/90 text-center leading-snug" style={{ fontSize: Math.max(12, pt(20)), textShadow: 'none' }}>
            Click to add text
            <span className="block opacity-75" style={{ fontSize: Math.max(10, pt(12)) }}>or Insert → Shapes, Picture</span>
          </button>
        )}
        {pickedShape && cropShape === pickedShape.id && pickedShape.image && (() => {
          // Cropping: the whole picture shows faintly, so you can see what is being trimmed.
          const c = pictureCrop(pickedShape) ?? [0, 0, 0, 0];
          const iw = pickedShape.w / (1 - c[0] - c[2]), ih = pickedShape.h / (1 - c[1] - c[3]);
          return <img src={pickedShape.image} alt="" draggable={false} className="absolute pointer-events-none z-10 max-w-none opacity-35" style={{ left: (pickedShape.x - c[0] * iw) * w, top: (pickedShape.y - c[1] * ih) * h, width: iw * w, height: ih * h, transform: pickedShape.rot ? `rotate(${pickedShape.rot}deg)` : undefined, transformOrigin: `${(c[0] * iw + pickedShape.w / 2) * w}px ${(c[1] * ih + pickedShape.h / 2) * h}px` }} />;
        })()}
        {pickedShape && (
          <div data-shape-frame className={`absolute pointer-events-none z-20 outline outline-1 outline-dashed ${cropShape === pickedShape.id ? 'outline-black' : 'outline-white/80'}`}
            style={{ left: pickedShape.x * w, top: pickedShape.y * h, width: pickedShape.w * w, height: pickedShape.h * h, transform: pickedShape.rot ? `rotate(${pickedShape.rot}deg)` : undefined, boxShadow: '0 0 0 1px rgba(0,0,0,.35)' }}>
            {pickedShape.locked && <div className="absolute -top-6 left-0 text-[11px] px-1.5 rounded bg-black/70 text-white" aria-label="Locked">🔒 Locked</div>}
            {cropShape !== pickedShape.id && !pickedShape.locked && (
              <>
                {/* Near the top of the slide the turn handle goes below the shape, so it isn't cut off. */}
                <div className="absolute left-1/2 h-6 w-px bg-white/80" style={pickedShape.y * h < 40 ? { top: '100%' } : { top: -24 }} />
                <div role="separator" aria-label="Turn the shape" title="Drag to turn (Shift: steps of 15°)" onPointerDown={dragShape(pickedShape, 'rot')}
                  className="absolute pointer-events-auto h-5 w-5 rounded-full bg-white text-black border border-slate-500 shadow touch-none grid place-items-center text-[12px] leading-none cursor-grab"
                  style={{ left: 'calc(50% - 10px)', top: pickedShape.y * h < 40 ? 'calc(100% + 14px)' : -34 }}>↻</div>
              </>
            )}
            {!pickedShape.locked && (['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const).map((k) => (
              <div key={k} role="separator" aria-label={cropShape === pickedShape.id ? `Crop the picture (${k})` : `Resize the shape (${k})`} onPointerDown={dragShape(pickedShape, k)}
                className={`absolute pointer-events-auto h-3 w-3 shadow touch-none ${cropShape === pickedShape.id ? 'bg-black border-2 border-white' : 'rounded-full bg-white border border-slate-500'}`}
                style={{
                  left: k.includes('w') ? -6 : k.includes('e') ? 'calc(100% - 6px)' : 'calc(50% - 6px)',
                  top: k.includes('n') ? -6 : k.includes('s') ? 'calc(100% - 6px)' : 'calc(50% - 6px)',
                  cursor: `${k}-resize`,
                }} />
            ))}
          </div>
        )}
        {slide.credit && (
          <div className="absolute bottom-[3%] inset-x-0 text-center" style={{ color: style.color, opacity: 0.7, fontSize: pt(11), fontFamily: fontStack('Inter') }}>
            {slide.credit}
          </div>
        )}
        </div>
      )}
      {handles && ((onBoxWidth && marked) || (markedFree && onBoxes)) && (() => {
        // The picked box's frame, like PowerPoint: a dashed edge, round handles (sides and corners widen it),
        // the edge itself moves a text box, and the handle above turns it.
        const free = !!(markedFree && onBoxes);
        const fb = free ? (freeDrag?.id === markedFree ? freeDrag : slide?.boxes?.find((b) => b.id === markedFree)) : null;
        const rot = fb?.rot ?? 0;
        const knob = 'absolute h-3 w-3 rounded-full bg-white border border-slate-500 shadow touch-none pointer-events-auto';
        const btn = 'absolute h-6 w-6 grid place-items-center rounded-full bg-white text-black border border-black/40 shadow touch-none pointer-events-auto leading-none';
        return (
          <div className="absolute z-10 pointer-events-none" style={{ left: handles.l, top: handles.t, width: handles.w, height: handles.h, transform: rot ? `rotate(${rot}deg)` : undefined }}>
            <div className="absolute -inset-[3px] border border-dashed border-white/85" style={{ boxShadow: '0 0 0 1px rgba(0,0,0,.25)' }} />
            {fb?.locked && <div className="absolute -top-6 left-0 text-[11px] px-1.5 rounded bg-black/70 text-white" aria-label="Locked">🔒 Locked</div>}
            {free && !fb?.locked && (['t', 'b', 'l', 'r'] as const).map((e) => (
              <div key={e} aria-hidden className="absolute pointer-events-auto cursor-move touch-none" onPointerDown={dragFree('move')}
                style={e === 't' ? { left: -8, right: -8, top: -9, height: 6 } : e === 'b' ? { left: -8, right: -8, bottom: -9, height: 6 } : e === 'l' ? { top: -8, bottom: -8, left: -9, width: 6 } : { top: -8, bottom: -8, right: -9, width: 6 }} />
            ))}
            {!fb?.locked && (['nw', 'w', 'sw', 'ne', 'e', 'se'] as const).map((k) => {
              const side = k.includes('w') ? 'l' : 'r';
              const label = k === 'w' ? 'Drag to widen the box (left edge)' : k === 'e' ? 'Drag to widen the box (right edge)' : `Drag to widen the box (${k.includes('n') ? 'top' : 'bottom'} ${side === 'l' ? 'left' : 'right'} corner)`;
              return (
                <div key={k} role="separator" aria-orientation="vertical" aria-label={label} title="Drag to make the box wider or narrower. Double-click: back to normal."
                  className={`${knob} cursor-ew-resize`} onPointerDown={startDrag(side)} onDoubleClick={() => { if (!markedFree && marked) onBoxWidth?.(marked, undefined); }}
                  style={{ left: side === 'l' ? -9 : 'calc(100% + 3px)', top: k.includes('n') ? -9 : k.includes('s') ? 'calc(100% + 3px)' : 'calc(50% - 6px)' }} />
              );
            })}
            {free && !fb?.locked && (['n', 's'] as const).map((k) => (
              <div key={k} aria-label={`Move the text box (${k === 'n' ? 'top' : 'bottom'} handle)`} className={`${knob} cursor-move`} onPointerDown={dragFree('move')}
                style={{ left: 'calc(50% - 6px)', top: k === 'n' ? -9 : 'calc(100% + 3px)' }} />
            ))}
            {free && !fb?.locked && (
              <>
                <div className="absolute left-1/2 h-4 w-px bg-white/85" style={handles.t < 50 ? { top: 'calc(100% + 6px)' } : { top: -28 }} />
                <div role="separator" aria-label="Turn the text box" title="Drag to turn (Shift: steps of 15°)" onPointerDown={dragFree('rot')}
                  className={`${btn} !h-5 !w-5 text-[12px] cursor-grab`} style={{ left: 'calc(50% - 10px)', top: handles.t < 50 ? 'calc(100% + 22px)' : -46 }}>↻</div>
                <button type="button" aria-label="Move the text box" title="Drag to move the text box" className={`${btn} cursor-move text-[13px]`}
                  style={{ left: -38, top: handles.t < 50 ? 'calc(100% + 8px)' : -38 }} onPointerDown={dragFree('move')}>✥</button>
                <button type="button" aria-label="Duplicate the text box" title="Make a copy of the text box (Ctrl+D)" className={`${btn} text-[13px]`}
                  style={{ left: -38, top: -8 }} onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => { const b = slide?.boxes?.find((x) => x.id === markedFree); if (b) duplicateBox(b); }}>⧉</button>
                <button type="button" aria-label="Remove the text box" title="Remove the text box" className={`${btn} text-[14px]`}
                  style={{ left: 'calc(100% + 14px)', top: handles.t < 50 ? 'calc(100% + 8px)' : -38 }} onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => onBoxes!((slide?.boxes ?? []).filter((b) => b.id !== markedFree), true)}>×</button>
              </>
            )}
          </div>
        );
      })()}
    </div>
  );
}
