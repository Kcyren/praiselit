/**
 * Text with looks of its own (slide editor): each line has a look, and each letter can have one too
 * (highlighted words). Used to format only what is highlighted, and to copy and paste words with their look.
 */
import { withLook, type Align, type BoxLook, type FreeBox, type Rich, type SlideShape, type Span, type TextLook } from './sets';

/** One line: its words, its own look, and the look of each letter (null: as the line). */
export interface RLine { text: string; look: BoxLook | null; marks: (BoxLook | null)[] }

/** A look without empty or "same as usual" parts (null when nothing is left). */
export function cleanLook(l: BoxLook | null | undefined): BoxLook | null {
  if (!l) return null;
  const o = { ...l } as Record<string, unknown>;
  for (const k of Object.keys(o)) if (o[k] === undefined || o[k] === null) delete o[k];
  if (typeof o.scale === 'number' && Math.abs(o.scale - 1) < 0.001) delete o.scale;
  return Object.keys(o).length ? (o as BoxLook) : null;
}

const same = (a: BoxLook | null, b: BoxLook | null) => JSON.stringify(a) === JSON.stringify(b);

export function toLines(text: string, looks?: (BoxLook | null)[] | null, spans?: (Span[] | null)[] | null): RLine[] {
  return text.split('\n').map((t, i) => {
    const marks: (BoxLook | null)[] = Array.from({ length: t.length }, () => null);
    for (const s of spans?.[i] ?? []) for (let j = Math.max(0, s.from); j < Math.min(t.length, s.to); j++) marks[j] = s.look;
    return { text: t, look: cleanLook(looks?.[i]), marks };
  });
}

/** Back to words, line looks and highlighted words (joined where they look the same). */
export function fromLines(lines: RLine[]): { text: string; looks: (BoxLook | null)[]; spans: (Span[] | null)[] } {
  const spans = lines.map((l) => {
    const out: Span[] = [];
    l.marks.forEach((m0, i) => {
      const m = cleanLook(m0);
      if (!m) return;
      const last = out[out.length - 1];
      if (last && last.to === i && same(last.look, m)) last.to = i + 1;
      else out.push({ from: i, to: i + 1, look: m });
    });
    return out.length ? out : null;
  });
  return { text: lines.map((l) => l.text).join('\n'), looks: lines.map((l) => cleanLook(l.look)), spans };
}

/** A place in the joined words → its line and its place in that line. */
function lineAt(lines: RLine[], p: number): [number, number] {
  for (let i = 0; i < lines.length; i++) {
    const n = lines[i]!.text.length;
    if (p <= n) return [i, Math.max(0, p)];
    p -= n + 1;
  }
  const i = Math.max(0, lines.length - 1);
  return [i, lines[i]?.text.length ?? 0];
}

/** The lines between two places in the joined words. */
export function sliceLines(lines: RLine[], a: number, b: number): RLine[] {
  const [i, c] = lineAt(lines, a), [j, d] = lineAt(lines, b);
  const out: RLine[] = [];
  for (let k = i; k <= j; k++) {
    const l = lines[k]!;
    const from = k === i ? c : 0, to = k === j ? d : l.text.length;
    out.push({ text: l.text.slice(from, to), look: l.look, marks: l.marks.slice(from, to) });
  }
  return out;
}

/** Put lines in place of the words between two places. Returns the lines and where the cursor goes. */
export function replaceRange(lines: RLine[], a: number, b: number, piece: RLine[]): { lines: RLine[]; caret: number } {
  const [i, c] = lineAt(lines, a), [j, d] = lineAt(lines, b);
  const first = lines[i] ?? { text: '', look: null, marks: [] }, last = lines[j] ?? first;
  const head = { text: first.text.slice(0, c), marks: first.marks.slice(0, c) };
  const tail = { text: last.text.slice(d), marks: last.marks.slice(d) };
  const p = piece.length ? piece : [{ text: '', look: null, marks: [] }];
  const made: RLine[] = p.map((l, k) => ({ text: l.text, look: k === 0 ? first.look : l.look, marks: [...l.marks] }));
  made[0] = { ...made[0]!, text: head.text + made[0]!.text, marks: [...head.marks, ...made[0]!.marks] };
  const z = made.length - 1;
  made[z] = { ...made[z]!, text: made[z]!.text + tail.text, marks: [...made[z]!.marks, ...tail.marks] };
  const caret = a + p.map((l) => l.text).join('\n').length;
  return { lines: [...lines.slice(0, i), ...made, ...lines.slice(j + 1)], caret };
}

/** The look that makes a line's words look like `want` (only what differs from the line). */
export function relLook(want: TextLook, line: TextLook): BoxLook | null {
  const o: BoxLook = {};
  if (Math.abs(want.size - line.size) > 0.05) o.scale = Math.round((want.size / line.size) * 1000) / 1000;
  if (want.bold !== line.bold) o.bold = want.bold;
  if (want.italic !== line.italic) o.italic = want.italic;
  if (want.underline !== line.underline) o.underline = want.underline;
  if (want.color.toLowerCase() !== line.color.toLowerCase()) o.color = want.color;
  if (want.font && want.font !== line.font) o.font = want.font;
  if (want.script) o.script = want.script;
  if (!!want.strike !== !!line.strike) o.strike = !!want.strike;
  if ((want.mark ?? '') !== (line.mark ?? '')) o.mark = want.mark;
  return cleanLook(o);
}

/** Words copied from a slide, with how each letter looks (so pasting keeps size, bold, font, colour…). */
export interface ClipLine { text: string; align?: Align; marks: TextLook[] }
/** What was copied last in the slide editor: words with their looks, and/or a whole text box. */
export const textClip: { rich: { text: string; lines: ClipLine[] } | null; box: FreeBox | null; shape?: SlideShape | null; at: number; plain?: string } = { rich: null, box: null, shape: null, at: 0 };

/** Something was copied in Psalter: remember its words, and put them on the computer's clipboard, so a
 *  paste can tell it from words or pictures copied in other programs. */
export function markCopied(plain: string): void {
  textClip.plain = plain;
  void navigator.clipboard?.writeText(plain).catch(() => undefined);
}

/** Copied lines, worked out against the box they came from. */
export function toClip(lines: RLine[], base: TextLook): ClipLine[] {
  return lines.map((l) => {
    const lt = withLook(base, l.look);
    return { text: l.text, align: l.look?.align, marks: l.marks.map((m) => withLook(lt, m)) };
  });
}

/** Copied lines made ready to paste into a box: the first one joins the line the cursor is in. */
export function fromClip(clip: ClipLine[], base: TextLook, firstLook: BoxLook | null): RLine[] {
  return clip.map((c, k) => {
    const look = k === 0 ? firstLook : cleanLook({ align: c.align });
    const lt = withLook(base, look);
    return { text: c.text, look, marks: c.marks.map((m) => relLook(m, lt)) };
  });
}

/** The formatting buttons: only the highlighted words or lines change. */
export interface Fmt {
  fontSize?: number; bold?: boolean; italic?: boolean; underline?: boolean; color?: string; font?: string; align?: Align;
  strike?: boolean;
  /** Highlight colour behind the words (null: none). */
  mark?: string | null;
  /** A bullet or number in front of the lines (null: none). */
  list?: 'bullet' | 'number' | null;
  /** Raised (x²), lowered (x₂), or back to normal (null). */
  script?: 'super' | 'sub' | null;
}
export const CHAR_FIELDS = ['bold', 'italic', 'underline', 'color', 'font', 'strike', 'mark'] as const;

/**
 * Format highlighted parts of a box. A whole line highlighted gets a line look; part of a line, a look on
 * those words. Alignment is for the whole line the highlight is in. `base`: how the box's words look.
 */
export function formatRanges(lines: RLine[], ranges: { line: number; from: number; to: number }[], f: Fmt, base: TextLook): RLine[] {
  const out = lines.map((l) => ({ ...l, marks: [...l.marks] }));
  const chars = CHAR_FIELDS.filter((k) => k in f);
  for (const r of ranges) {
    const L = out[r.line];
    if (!L) continue;
    if (f.align !== undefined) L.look = cleanLook({ ...L.look, align: f.align });
    if ('list' in f) L.look = cleanLook({ ...L.look, list: f.list ?? undefined });
    const from = Math.max(0, r.from), to = Math.min(L.text.length, r.to);
    const whole = from === 0 && to >= L.text.length && L.text.length > 0;
    if (whole && !('script' in f)) {
      if (!chars.length && f.fontSize === undefined) continue;
      const l: Record<string, unknown> = { ...L.look };
      if (f.fontSize !== undefined) l.scale = f.fontSize / base.size;
      for (const k of chars) l[k] = f[k] ?? undefined;
      L.look = cleanLook(l as BoxLook);
      // Words in the line that had their own bold… take the line's new one.
      const drop = [...chars, ...(f.fontSize !== undefined ? ['scale'] : [])];
      L.marks = L.marks.map((m) => (m ? cleanLook(omitKeys(m, drop)) : m));
      continue;
    }
    if (to <= from) continue;
    const p: Record<string, unknown> = {};
    if (f.fontSize !== undefined) p.scale = f.fontSize / withLook(base, L.look).size;
    for (const k of chars) p[k] = f[k] ?? undefined;
    if ('script' in f) p.script = f.script ?? undefined;
    if (!Object.keys(p).length) continue;
    for (let i = from; i < to; i++) L.marks[i] = cleanLook({ ...L.marks[i], ...(p as BoxLook) });
  }
  return out;
}

/** The word the cursor is inside (from, to in the line), or null at the edge of a word or between words. */
export function wordAt(line: string, at: number): { from: number; to: number } | null {
  const w = (i: number) => i >= 0 && i < line.length && !/\s/.test(line[i]!);
  if (!w(at - 1) || !w(at)) return null;
  let a = at, b = at;
  while (w(a - 1)) a--;
  while (w(b)) b++;
  return { from: a, to: b };
}

/** Change the case of the words between from and to in each range (each letter keeps its look). */
export function caseRanges(lines: RLine[], ranges: { line: number; from: number; to: number }[], f: (t: string) => string): RLine[] {
  const out = lines.map((l) => ({ ...l }));
  for (const r of ranges) {
    const L = out[r.line];
    if (!L) continue;
    const part = L.text.slice(r.from, r.to), next = f(part);
    // Letters that would become two (ß → SS) are left as they are, so the looks stay on their letters.
    if (next.length !== part.length) continue;
    L.text = L.text.slice(0, r.from) + next + L.text.slice(r.to);
  }
  return out;
}

const omitKeys = (o: BoxLook, keys: string[]): BoxLook => {
  const n = { ...o } as Record<string, unknown>;
  for (const k of keys) delete n[k];
  return n as BoxLook;
};

/** Lines and words that had their own bold… give way when the whole box gets it. */
export function plainRich(r: Rich, fields: string[]): Rich {
  if (!fields.length || (!r.looks && !r.spans)) return r;
  const looks = r.looks?.map((l) => (l ? cleanLook(omitKeys(l, fields)) : l));
  const spans = r.spans?.map((sp) => {
    const o = sp?.map((s) => ({ ...s, look: cleanLook(omitKeys(s.look, fields)) })).filter((s): s is Span => !!s.look);
    return o?.length ? o : null;
  });
  return { looks: looks?.some(Boolean) ? looks : undefined, spans: spans?.some(Boolean) ? spans : undefined };
}
