/** Lyric slide building with the readability / line-break optimizer. */
import type { ParsedSong } from './types';
import { resolveArrangement, toSegments } from './chordpro';

export interface Slide {
  sectionCode: string;
  sectionLabel: string;
  /** The section's number in the song (0 = first). */
  section: number;
  /** Lines of text; when chords are included each line is "chord line\nlyric line". */
  lines: string[];
  /** e.g. 1 of 2 when a long section was split. */
  part: number;
  parts: number;
}

export interface SlideOptions {
  maxLines?: number;
  maxChars?: number;
  /** Follow the song's arrangement (repeats included) instead of written order. */
  followArrangement?: boolean;
  includeChords?: boolean;
}

/** Break a too-long line near its middle, preferring punctuation, then spaces. */
export function breakLongLine(line: string, maxChars: number): string[] {
  if (line.length <= maxChars) return [line];
  const mid = line.length / 2;
  let best = -1;
  let bestScore = Infinity;
  for (let i = 1; i < line.length - 1; i++) {
    if (line[i] !== ' ') continue;
    const fits = i <= maxChars && line.length - i - 1 <= maxChars;
    const punct = /[,;:!?.—–-]/.test(line[i - 1]!);
    // Prefer: both halves fit > punctuation break > closest to the middle.
    const score = (fits ? 0 : 1000) + (punct ? 0 : 100) + Math.abs(i - mid);
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  if (best === -1) return [line];
  return [
    ...breakLongLine(line.slice(0, best).trim(), maxChars),
    ...breakLongLine(line.slice(best + 1).trim(), maxChars),
  ];
}

/** Split n lines into evenly balanced chunks of at most `max` (e.g. 6 → 3+3, 5 → 3+2). */
export function balancedChunks<T>(items: T[], max: number): T[][] {
  if (items.length <= max) return [items];
  const k = Math.ceil(items.length / max);
  const base = Math.floor(items.length / k);
  let extra = items.length % k;
  const out: T[][] = [];
  let i = 0;
  for (let c = 0; c < k; c++) {
    const size = base + (extra-- > 0 ? 1 : 0);
    out.push(items.slice(i, i + size));
    i += size;
  }
  return out;
}

function chordLyricText(line: { text: string; chords: { pos: number; chord: string }[] }): string {
  const segs = toSegments(line);
  let chordRow = '';
  let lyricRow = '';
  for (const s of segs) {
    const width = Math.max(s.text.length, s.chord ? s.chord.length + 1 : 0);
    chordRow += (s.chord ?? '').padEnd(width, ' ');
    lyricRow += s.text.padEnd(width, ' ');
  }
  return `${chordRow.trimEnd()}\n${lyricRow.trimEnd()}`;
}

export function buildSlides(song: ParsedSong, opts: SlideOptions = {}): Slide[] {
  const maxLines = opts.maxLines ?? 4;
  const maxChars = opts.maxChars ?? 42;
  const order = opts.followArrangement
    ? resolveArrangement(song).flatMap((s) => Array.from({ length: s.repeat }, () => s.sectionIndex))
    : song.sections.map((_, i) => i);

  const slides: Slide[] = [];
  for (const idx of order) {
    const section = song.sections[idx]!;
    const lines: string[] = [];
    for (const l of section.lines) {
      if (l.kind !== 'lyric') continue;
      if (opts.includeChords && l.chords.length) lines.push(chordLyricText(l));
      else lines.push(...breakLongLine(l.text, maxChars));
    }
    const chunks = balancedChunks(lines, opts.includeChords ? Math.max(2, Math.floor(maxLines / 2)) : maxLines);
    chunks.forEach((chunk, i) =>
      slides.push({
        sectionCode: section.code,
        sectionLabel: section.label,
        section: idx,
        lines: chunk,
        part: i + 1,
        parts: chunks.length,
      }),
    );
  }
  return slides;
}
