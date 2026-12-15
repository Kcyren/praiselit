import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { textFxEase } from '../lib/fx';
import { boxText, linePieces, lineText, spanText, cssBackground, styleFor, type BoxKey, type BoxLook, type DeckSlide, type FreeBox, type Span, type SlideStyle } from '../lib/sets';
import { isLive, renderDesign } from '../lib/designs';
import { LiveBackground } from './LiveBackground';
import { LoopCanvas, VideoBackground } from './LoopCanvas';

const FONT_STACK: Record<string, string> = {
  Inter: 'Inter, system-ui, sans-serif',
  Lora: 'Lora, Georgia, serif',
  Montserrat: 'Montserrat, Inter, sans-serif',
  Arial: 'Arial, Helvetica, sans-serif',
};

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
function EditText({ value, onSave, className, style, placeholder, box, marked, looks, lineCss, freeId, spans, spanCss }: {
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
  const paint = (d: HTMLElement, c: CSSProperties) => {
    d.style.fontSize = typeof c.fontSize === 'number' ? `${c.fontSize}px` : '';
    d.style.fontWeight = c.fontWeight !== undefined ? String(c.fontWeight) : '';
    d.style.fontStyle = c.fontStyle ? String(c.fontStyle) : '';
    d.style.textDecoration = c.textDecoration ? String(c.textDecoration) : '';
    d.style.color = c.color ? String(c.color) : '';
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
      className={`ps-edit ${marked ? 'outline-dashed outline-1 outline-white/70' : 'outline-none'} cursor-text select-text rounded-sm hover:outline-dashed hover:outline-1 hover:outline-white/40 focus:outline-dashed focus:outline-1 focus:outline-white/70 min-w-[2em] ${className ?? ''}`}
      style={{ whiteSpace: 'pre-wrap', ...style }}
      data-lined={lined || undefined}
      onInput={(e) => {
        text.current = lined ? tidy() : e.currentTarget.innerText.replace(/\n$/, '');
        dirty.current = true;
        unsaved = pending.current;
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => unsaved === pending.current && flushTyping(), 500);
      }}
      onBlur={() => finish.current()}
      // Pasted words come in as plain text (no outside fonts or sizes), line by line.
      onPaste={(e) => {
        const t = e.clipboardData.getData('text/plain');
        if (!t) return;
        e.preventDefault();
        document.execCommand('insertText', false, t.replace(/\r\n?/g, '\n'));
      }}
      // The editor's formatting keys (Ctrl+B, Ctrl+Shift+>…) still work while typing; other keys stay in the box.
      onKeyDown={(e) => { if (!((e.ctrlKey || e.metaKey) && /^(Key[BIULER]|Period|Comma|BracketLeft|BracketRight)$/.test(e.code))) e.stopPropagation(); }}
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
export function SlideView({ slide, style: baseStyle, black, className = '', animate = false, liveBg, onEdit, playKey, fill = false, marked, onBoxWidth, markedFree, onBoxes }: {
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
  /** Size, bold, italic, underline and colour of one box (heading or words). */
  /** One line of the words with its own look (highlighted and made bigger, bold…). */
  /** Highlighted words with a look of their own, inside a line. */
  const spanCss = (line: BoxLook | null | undefined, span: BoxLook): CSSProperties => {
    const t = spanText(style, slide?.kind ?? 'note', line, span);
    return { fontSize: fs(t.size), fontWeight: t.bold ? 700 : 400, fontStyle: t.italic ? 'italic' : 'normal', textDecoration: t.underline ? 'underline' : 'none', color: span.color ?? line?.color ?? style.body?.color };
  };
  const lineCss = (look: BoxLook | null | undefined): CSSProperties => {
    const t = lineText(style, slide?.kind ?? 'note', look);
    return { fontSize: fs(t.size), fontWeight: t.bold ? 700 : 400, fontStyle: t.italic ? 'italic' : 'normal', textDecoration: t.underline ? 'underline' : 'none', color: look?.color ?? style.body?.color };
  };
  // Text boxes placed anywhere: the one being moved or widened, while dragging.
  const [freeDrag, setFreeDrag] = useState<FreeBox | null>(null);
  const slideRef = useRef(slide);
  slideRef.current = slide;
  const h = (w * 9) / 16;
  const freeCss = (fb: FreeBox): CSSProperties => ({
    position: 'absolute', left: fb.x * w, top: fb.y * h, width: fb.w * w, fontSize: fs(fb.size), lineHeight: lh,
    fontWeight: fb.bold ? 700 : 400, fontStyle: fb.italic ? 'italic' : 'normal', textDecoration: fb.underline ? 'underline' : 'none',
    color: fb.color ?? style.color, textAlign: fb.align ?? 'center',
  });
  const saveBox = (id: string, patch: Partial<FreeBox>, done: boolean) =>
    onBoxes?.((slideRef.current?.boxes ?? []).map((b) => (b.id === id ? { ...b, ...patch } : b)), done);
  // A box's edge being dragged (editor): its width in px while dragging.
  const [dragW, setDragW] = useState<number | null>(null);
  const boxW = (box: BoxKey) => (dragW !== null && marked === box ? dragW : style[box]?.width ? style[box]!.width! * w : undefined);
  const boxCss = (box: BoxKey, weight = 700): CSSProperties => {
    const t = boxText(style, slide?.kind ?? 'lyrics', box);
    const bw = boxW(box);
    return {
      fontSize: fs(t.size), fontWeight: t.bold ? weight : 400, fontStyle: t.italic ? 'italic' : 'normal', textDecoration: t.underline ? 'underline' : 'none', color: style[box]?.color,
      ...(bw ? { width: bw, maxWidth: 'none', flexShrink: 0 } : {}),
    };
  };
  // Where the clicked box is, for its drag handles.
  const [handles, setHandles] = useState<{ l: number; t: number; w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    const el = markedFree && onBoxes ? root?.querySelector<HTMLElement>(`[data-free="${markedFree}"]`)
      : marked && onBoxWidth && slide?.kind !== 'lyrics' ? root?.querySelector<HTMLElement>(`[data-box=${marked}]`) : null;
    if (!root || !el) { setHandles(null); return; }
    const measure = () => {
      const a = root.getBoundingClientRect(), r = el.getBoundingClientRect();
      const n = { l: r.left - a.left, t: r.top - a.top, w: r.width, h: r.height };
      setHandles((o) => (o && Math.abs(o.l - n.l) < 0.5 && Math.abs(o.t - n.t) < 0.5 && Math.abs(o.w - n.w) < 0.5 && Math.abs(o.h - n.h) < 0.5 ? o : n));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  });
  /** Move a text box, or drag its left or right edge. */
  const dragFree = (how: 'move' | 'l' | 'r') => (e: React.PointerEvent) => {
    const fb = slide?.boxes?.find((b) => b.id === markedFree);
    if (!fb || !onBoxes) return;
    e.preventDefault();
    e.stopPropagation();
    const x0 = e.clientX, y0 = e.clientY;
    let cur = fb;
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - x0) / w, dy = (ev.clientY - y0) / h;
      const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
      if (how === 'move') cur = { ...fb, x: clamp(fb.x + dx, -fb.w + 0.05, 0.95), y: clamp(fb.y + dy, -0.05, 0.95) };
      else if (how === 'r') cur = { ...fb, w: clamp(fb.w + dx, 0.06, 1.2) };
      else { const nw = clamp(fb.w - dx, 0.06, 1.2); cur = { ...fb, x: fb.x + fb.w - nw, w: nw }; }
      setFreeDrag(cur);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (cur !== fb) saveBox(fb.id, { x: Math.round(cur.x * 1000) / 1000, y: Math.round(cur.y * 1000) / 1000, w: Math.round(cur.w * 1000) / 1000 }, true);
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
      const width = style.align === 'left' ? (side === 'r' ? x - w * 0.06 : w * 0.06 + (handles?.w ?? 0) - x)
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
        <div
          key={playKey}
          className={`absolute inset-0 flex flex-col px-[6%] ${style.valign === 'bottom' ? 'justify-end pb-[7%]' : 'justify-center'} ${
            style.align === 'center' ? 'items-center text-center' : style.align === 'right' ? 'items-end text-right' : 'items-start text-left'
          }`}
          style={{ color: style.color, fontFamily: fontStack(style.font), textShadow: shadow, ...textDeco }}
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
                <Txt edit={editing} box="head" marked={marked} value={slide.title ?? ''} placeholder="Click to add title" onSave={(v, done) => onEdit?.({ title: v }, done)}
                  style={{ ...boxCss('head', 600), lineHeight: 1.1, letterSpacing: '0.01em', textTransform: 'uppercase' }} />
                {(slide.subtitle || editing) && (
                  <Txt edit={editing} box="body" marked={marked} value={slide.subtitle ?? ''} placeholder="Click to add subtitle" onSave={(v, done) => onEdit?.({ subtitle: v }, done)}
                    style={{ ...boxCss('body'), opacity: 0.9, marginTop: pt(14) }} />
                )}
              </div>
            ) : (
              <>
                <Txt edit={editing} box="head" marked={marked} value={slide.title ?? ''} placeholder="Click to add title" onSave={(v, done) => onEdit?.({ title: v }, done)}
                  style={{ ...boxCss('head'), lineHeight: 1.15, ...anim(0) }} />
                {(slide.subtitle || editing) && (
                  <Txt edit={editing} box="body" marked={marked} value={slide.subtitle ?? ''} placeholder="Click to add subtitle" onSave={(v, done) => onEdit?.({ subtitle: v }, done)}
                    style={{ ...boxCss('body'), opacity: 0.85, marginTop: pt(10), ...anim(1) }} />
                )}
              </>
            )
          ) : slide.kind === 'note' ? (
            <>
              <Txt edit={editing} box="head" marked={marked} value={slide.title ?? ''} placeholder="Click to add heading" onSave={(v, done) => onEdit?.({ title: v }, done)}
                style={{ ...boxCss('head'), ...anim(0) }} />
              {editing ? (
                <EditText box="body" marked={marked === 'body'} value={slide.lines.join('\n')} placeholder="Click to add text" looks={slide.lineLooks} lineCss={lineCss} spans={slide.lineSpans} spanCss={spanCss}
                  onSave={(v, done, looks, spans) => onEdit?.({ lines: v.split('\n'), lineLooks: looks?.some(Boolean) ? looks : undefined, lineSpans: spans?.some(Boolean) ? spans : undefined }, done)}
                  style={{ ...boxCss('body'), marginTop: pt(6), lineHeight: lh }} />
              ) : (
                slide.lines.map((l, i) => (
                  <div key={i} style={{ ...boxCss('body'), ...lineCss(slide.lineLooks?.[i]), marginTop: pt(6), ...anim(i + 1) }}>
                    {linePieces(l, slide.lineSpans?.[i]).map(([t, sl], k) => (sl ? <span key={k} style={spanCss(slide.lineLooks?.[i], sl)}>{t}</span> : t))}
                  </div>
                ))
              )}
            </>
          ) : slide.kind === 'lyrics' ? (
            editing && !chords ? (
              <EditText value={slide.lines.join('\n')} placeholder="Click to add text" onSave={(v, done) => onEdit?.({ lines: v.split('\n') }, done)}
                style={{ ...boxCss('body'), lineHeight: lh }} />
            ) : (
              slide.lines.map((l, i) => (
                <div
                  key={i}
                  style={{
                    ...boxCss('body'),
                    lineHeight: lh,
                    whiteSpace: l.includes('\n') ? 'pre' : 'normal',
                    fontFamily: l.includes('\n') ? '"JetBrains Mono", monospace' : undefined,
                    ...anim(i),
                  }}
                >
                  {l}
                </div>
              ))
            )
          ) : null}
        </div>
        {slide.boxes?.map((b) => {
          const fb = freeDrag?.id === b.id ? freeDrag : b;
          return editing && onBoxes ? (
            <EditText key={b.id} freeId={b.id} marked={markedFree === b.id} value={b.text} placeholder="Click to add text" style={freeCss(fb)}
              onSave={(v, done) => saveBox(b.id, { text: v }, done)} />
          ) : (
            <div key={b.id} style={{ ...freeCss(fb), whiteSpace: 'pre-wrap' }}>{b.text}</div>
          );
        })}
        {slide.credit && (
          <div className="absolute bottom-[3%] inset-x-0 text-center" style={{ color: style.color, opacity: 0.7, fontSize: pt(11), fontFamily: fontStack('Inter') }}>
            {slide.credit}
          </div>
        )}
        </div>
      )}
      {handles && markedFree && onBoxes && (
        <>
          <button
            type="button"
            aria-label="Move the text box"
            title="Drag to move the text box"
            className="absolute z-10 h-6 w-6 grid place-items-center rounded-full bg-white text-black border border-black/40 shadow cursor-move touch-none text-[13px] leading-none"
            style={{ left: handles.l + handles.w / 2 - 12, top: handles.t - 30 }}
            onPointerDown={dragFree('move')}
          >✥</button>
          <button
            type="button"
            aria-label="Remove the text box"
            title="Remove the text box"
            className="absolute z-10 h-6 w-6 grid place-items-center rounded-full bg-white text-black border border-black/40 shadow text-[14px] leading-none"
            style={{ left: handles.l + handles.w + 6, top: handles.t - 30 }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onBoxes((slide?.boxes ?? []).filter((b) => b.id !== markedFree), true)}
          >×</button>
        </>
      )}
      {handles && ((onBoxWidth && marked) || (markedFree && onBoxes)) && (['l', 'r'] as const).map((side) => (
        <div
          key={side}
          role="separator"
          aria-orientation="vertical"
          aria-label={side === 'l' ? 'Drag to widen the box (left edge)' : 'Drag to widen the box (right edge)'}
          title="Drag to make the box wider or narrower. Double-click: back to normal."
          className="absolute z-10 w-3 rounded-sm bg-white border border-black/40 shadow cursor-ew-resize touch-none"
          style={{ left: (side === 'l' ? handles.l : handles.l + handles.w) - 6, top: handles.t + handles.h / 2 - 14, height: 28 }}
          onPointerDown={startDrag(side)}
          onDoubleClick={() => { if (!markedFree && marked) onBoxWidth?.(marked, undefined); }}
        />
      ))}
    </div>
  );
}

function Txt({ edit, value, onSave, style, placeholder, box, marked }: {
  edit: boolean; value: string; onSave: (v: string, done: boolean) => void; style: CSSProperties; placeholder: string; box: BoxKey; marked?: BoxKey | null;
}) {
  return edit ? <EditText value={value} onSave={onSave} style={style} placeholder={placeholder} box={box} marked={marked === box} /> : <div style={style}>{value}</div>;
}
