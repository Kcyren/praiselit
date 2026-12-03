/**
 * Turns positioned text (from a PDF, a photo's OCR, or a measured Word file) into plain text where
 * each chord sits in the column of the lyric character it was printed above. Song sheets use
 * proportional fonts, so counting spaces is wrong: we line chords up by their real x position.
 */
import { readChordLine } from './docimport';

export interface PosChar {
  ch: string;
  /** Left edge, in page units. */
  x: number;
}

export interface PosLine {
  chars: PosChar[];
  /** Top of the line, increasing down the page. */
  top: number;
  /** Text height (≈ font size). */
  h: number;
  page?: number;
}

export interface PosItem {
  str: string;
  x: number;
  w: number;
}

/**
 * Spread each text run's characters across its width (by measured glyph widths when `measure` is
 * given, else evenly) and join runs, adding a space where runs are visibly apart.
 */
export function itemsToChars(items: PosItem[], h: number, measure?: (s: string) => number): PosChar[] {
  const out: PosChar[] = [];
  let lastEnd = -Infinity;
  for (const it of [...items].sort((a, b) => a.x - b.x)) {
    if (!it.str) continue;
    if (!it.str.trim()) {
      lastEnd = Math.max(lastEnd, it.x);
      continue;
    }
    if (out.length && it.x - lastEnd > h * 0.15 && out[out.length - 1]!.ch !== ' ' && !/^\s/.test(it.str)) {
      out.push({ ch: ' ', x: lastEnd });
    }
    const glyphs = [...it.str];
    const widths = glyphs.map((g) => (measure ? Math.max(0.01, measure(g)) : 1));
    const total = widths.reduce((a, b) => a + b, 0);
    const scale = it.w > 0 ? it.w / total : h * 0.5;
    let x = it.x;
    glyphs.forEach((g, k) => {
      out.push({ ch: g, x });
      x += widths[k]! * scale;
    });
    lastEnd = Math.max(lastEnd, x);
  }
  // Collapse runs of spaces (keep the first one's position).
  const chars = out.filter((c, i) => !(c.ch.trim() === '' && out[i - 1]?.ch.trim() === ''));
  while (chars.length && !chars[0]!.ch.trim()) chars.shift();
  while (chars.length && !chars[chars.length - 1]!.ch.trim()) chars.pop();
  return chars;
}

const text = (l: PosLine) => l.chars.map((c) => (c.ch.trim() ? c.ch : ' ')).join('');

function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

/** Column in `lyric` for something printed at page position x. */
function columnAt(lyric: PosLine, x: number, cw: number): number {
  const cs = lyric.chars;
  if (!cs.length) return 0;
  for (let j = 0; j < cs.length; j++) {
    const right = j + 1 < cs.length ? cs[j + 1]!.x : cs[j]!.x + cw;
    // The chord's left edge falls on this character (with a little slack to the left).
    if (x < (cs[j]!.x + right) / 2) return j;
  }
  return cs.length + Math.max(0, Math.round((x - (cs[cs.length - 1]!.x + cw)) / cw));
}

/** Typical character advance on a line. */
function charWidth(l: PosLine): number {
  const steps: number[] = [];
  for (let i = 1; i < l.chars.length; i++) {
    const d = l.chars[i]!.x - l.chars[i - 1]!.x;
    if (d > 0 && l.chars[i - 1]!.ch.trim()) steps.push(d);
  }
  return median(steps) || l.h * 0.5;
}

/** Empty stretches of a line wider than `min`, as [from, to] in page units. */
function gaps(l: PosLine, min: number): [number, number][] {
  const out: [number, number][] = [];
  const cs = l.chars.filter((c) => c.ch.trim());
  const cw = charWidth(l);
  for (let i = 1; i < cs.length; i++) {
    const from = cs[i - 1]!.x + cw;
    if (cs[i]!.x - from > min) out.push([from, cs[i]!.x]);
  }
  return out;
}

function splitAt(l: PosLine, x: number): [PosLine, PosLine] {
  const left = l.chars.filter((c) => c.x < x);
  const right = l.chars.filter((c) => c.x >= x);
  const trim = (cs: PosChar[]) => {
    const t = [...cs];
    while (t.length && !t[0]!.ch.trim()) t.shift();
    while (t.length && !t[t.length - 1]!.ch.trim()) t.pop();
    return t;
  };
  return [{ ...l, chars: trim(left) }, { ...l, chars: trim(right) }];
}

/**
 * Two columns printed side by side ("Verse II | Verse III") come out of photos (and some PDFs)
 * as one line each. Find a gap that runs down at least 3 lyric lines at the same spot, and
 * read the left column first, then the right one.
 */
export function splitColumns(rows: PosLine[]): PosLine[] {
  const out: PosLine[] = [];
  let i = 0;
  while (i < rows.length) {
    const first = rows[i]!;
    const cw = charWidth(first);
    let best: { end: number; x: number } | null = null;
    for (const [a, b] of gaps(first, cw * 3)) {
      let lo = a;
      let hi = b;
      let lyricRows = readChordLine(text(first)) ? 0 : 1;
      let j = i + 1;
      for (; j < rows.length; j++) {
        const r = rows[j]!;
        if (r.page !== first.page || r.top <= rows[j - 1]!.top) break;
        const isChord = !!readChordLine(text(r));
        const hit = gaps(r, cw * 2).find(([c, d]) => c < hi && d > lo);
        if (!hit) {
          // A chord line may simply have nothing near the gap; anything else ends the run.
          if (isChord && !r.chars.some((ch) => ch.ch.trim() && ch.x >= lo && ch.x < hi)) continue;
          break;
        }
        lo = Math.max(lo, hit[0]);
        hi = Math.min(hi, hit[1]);
        if (!isChord) lyricRows++;
      }
      const run = rows.slice(i, j);
      const x = (lo + hi) / 2;
      const bothSides = run.filter((r) => r.chars.some((c) => c.ch.trim() && c.x < x) && r.chars.some((c) => c.ch.trim() && c.x >= x)).length;
      if (lyricRows >= 3 && bothSides >= 3 && hi - lo >= cw && (!best || j > best.end)) best = { end: j, x };
    }
    if (!best) {
      out.push(first);
      i++;
      continue;
    }
    const run = rows.slice(i, best.end);
    const halves = run.map((r) => splitAt(r, best!.x));
    const left = halves.map((h) => h[0]).filter((l) => l.chars.length);
    const right = halves.map((h) => h[1]).filter((l) => l.chars.length);
    out.push(...left);
    // Right column goes below the left one, with a gap so it reads as a new paragraph.
    const shift = (left.at(-1)?.top ?? first.top) - (right[0]?.top ?? first.top) + first.h * 3;
    out.push(...right.map((r) => ({ ...r, top: r.top + shift })));
    i = best.end;
  }
  return out;
}

/** Plain text for the song-sheet parser: blank lines at gaps, chords aligned to the lyric below. */
export function layoutLines(lines: PosLine[]): string {
  const rows = splitColumns(lines.filter((l) => l.chars.some((c) => c.ch.trim())));
  const steps: number[] = [];
  for (let i = 1; i < rows.length; i++) {
    const d = rows[i]!.top - rows[i - 1]!.top;
    if (d > 0 && rows[i]!.page === rows[i - 1]!.page) steps.push(d);
  }
  const spacing = median(steps) || 12;
  const out: string[] = [];

  for (let i = 0; i < rows.length; i++) {
    const line = rows[i]!;
    const prev = rows[i - 1];
    if (prev) {
      const d = line.top - prev.top;
      // Bigger gap than a normal line, or a jump back up (next column / next page) = new paragraph.
      if (line.page !== prev.page || d > spacing * 1.6 || d < -line.h * 0.5) out.push('');
    }
    const t = text(line);
    const next = rows[i + 1];
    const nextAdjacent = next && next.page === line.page && next.top - line.top > 0 && next.top - line.top <= spacing * 1.6;
    if (readChordLine(t) && next && nextAdjacent && !readChordLine(text(next))) {
      // Place every chord word over the lyric character beneath it.
      const cw = Math.max(1, (next.chars.at(-1)!.x - next.chars[0]!.x) / Math.max(1, next.chars.length - 1));
      let s = '';
      const re = /\S+/g;
      let m: RegExpExecArray | null;
      const lead = /^\s*/.exec(t)![0].length;
      while ((m = re.exec(t))) {
        const x = line.chars[m.index]?.x ?? line.chars[lead]!.x;
        let col = columnAt(next, x, cw);
        if (s.length && col <= s.length) col = s.length + 1;
        s = s.padEnd(col, ' ') + m[0];
      }
      out.push(s);
      continue;
    }
    out.push(t.trim());
  }
  return out.join('\n');
}
