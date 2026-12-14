/**
 * "Paste & auto-format": converts messy pasted text (chords on their own line above
 * lyrics, "Verse 1:" headers, "x2" repeats) into Psalter's inline ChordPro format.
 */
import { isChordToken } from './music';
import { normalizeNewlines, resolveSectionType, typedHeader } from './chordpro';

const FILLER_TOKENS = /^(\||\/|-|x\d+|\(x?\d+\)|n\.?c\.?|\.\.\.?)$/i;

export function isChordLine(line: string): boolean {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;
  let chords = 0;
  for (const t of tokens) {
    if (isChordToken(t)) chords++;
    else if (!FILLER_TOKENS.test(t)) return false;
  }
  return chords > 0;
}

const HEADER_RE =
  /^\s*[[(]?\s*(verse|chorus|refrain|koro|pre-?\s?chorus|bridge|tag|coda|intro|outro|interlude|instrumental|ending)\s*(\d+)?\s*[\]):]?\s*(?:[([]?\s*x\s*(\d+)\s*[)\]]?)?\s*:?\s*$/i;

export interface HeaderMatch {
  directive: string;
  repeat?: number;
}

export function matchHeader(line: string): HeaderMatch | null {
  const m = HEADER_RE.exec(line);
  if (!m) {
    const t = typedHeader(line);
    return t && { directive: `{${t.type}${t.number ? ` ${t.number}` : ''}}` };
  }
  const type = resolveSectionType(m[1]!.replace(/\s+/g, '').replace(/^prechorus$/i, 'pre-chorus'));
  if (!type) return null;
  const n = m[2] ? ` ${m[2]}` : '';
  return { directive: `{${type}${n}}`, repeat: m[3] ? Number(m[3]) : undefined };
}

/** Merge a chord line onto the lyric line beneath it by column position. */
export function mergeChordLine(chordLine: string, lyricLine: string): string {
  const positions: { pos: number; chord: string }[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(chordLine))) {
    const tok = m[0].replace(/^\(|\)$/g, '');
    if (isChordToken(m[0]) || isChordToken(tok)) positions.push({ pos: m.index, chord: tok });
  }
  let lyric = lyricLine.replace(/\s+$/, '');
  const maxPos = positions.reduce((a, p) => Math.max(a, p.pos), 0);
  if (maxPos >= lyric.length) lyric = lyric.padEnd(maxPos, ' ');
  for (const p of [...positions].sort((a, b) => b.pos - a.pos)) {
    lyric = lyric.slice(0, p.pos) + `[${p.chord}]` + lyric.slice(p.pos);
  }
  return lyric.replace(/\s+$/, '');
}

function chordsOnly(chordLine: string): string {
  return chordLine
    .trim()
    .split(/\s+/)
    .filter((t) => isChordToken(t.replace(/^\(|\)$/g, '')))
    .map((t) => `[${t.replace(/^\(|\)$/g, '')}]`)
    .join(' ');
}

export interface ImportResult {
  chordpro: string;
  /** Sections detected, for the side-by-side preview. */
  sections: string[];
}

export function importChordsOverLyrics(text: string): ImportResult {
  const lines = normalizeNewlines(text).replace(/\t/g, '    ').split('\n');
  const out: string[] = [];
  const sections: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const trimmed = line.trim();

    if (!trimmed) {
      if (out.length && out[out.length - 1] !== '') out.push('');
      continue;
    }
    // Headers first: "[Chorus]" / "[Bridge]" must not be mistaken for inline chords [C…] / [B…].
    const header = matchHeader(trimmed);
    if (header) {
      if (out.length && out[out.length - 1] !== '') out.push('');
      out.push(header.directive);
      if (header.repeat) out.push(`{c: x${header.repeat}}`);
      sections.push(header.directive.slice(1, -1));
      continue;
    }
    // Already-ChordPro lines pass through untouched.
    if (/^\{.*\}$/.test(trimmed) || /\[[A-G][#b]?[^\]\s]{0,8}\]/.test(trimmed)) {
      out.push(line.replace(/\s+$/, ''));
      continue;
    }
    if (isChordLine(line)) {
      const next = lines[i + 1];
      if (next !== undefined && next.trim() && !isChordLine(next) && !matchHeader(next.trim())) {
        out.push(mergeChordLine(line, next));
        i++;
      } else {
        out.push(chordsOnly(line));
      }
      continue;
    }
    out.push(line.replace(/\s+$/, ''));
  }

  return { chordpro: out.join('\n').trim() + '\n', sections };
}
