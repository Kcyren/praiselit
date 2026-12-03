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

/** Plain text for the song-sheet parser: blank lines at gaps, chords aligned to the lyric below. */
export function layoutLines(lines: PosLine[]): string {
  const rows = lines.filter((l) => l.chars.some((c) => c.ch.trim()));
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
