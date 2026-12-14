/**
 * Song-sheet import: turns the text of a church song sheet (PDF / Word / photo / pasted text)
 * into separate songs in ChordPro, and finds duplicates against a library.
 *
 * Handles real-world sheets such as:
 *   MONDAY / May 4, 2026                         ← day/date headings (ignored)
 *   LORD, YOU ARE GOOD    Intro: E - B (2x)      ← CAPS title, optional intro chords
 *   E          B        D - A                    ← chord line (dashes, (C-Dm), Bbsus/, (Intro))
 *   Chorus: Lord, You are good…                  ← inline section labels (Verse I:, V2:, Bridge:)
 *   (REPEAT CHORUS)                              ← directions → comments
 * The input must already have chords column-aligned over the lyric below (see docread in the web app).
 */
import type { SectionType, SongRecord } from './types';
import { normalizeNewlines, parseChordPro, resolveSectionType } from './chordpro';
import { noteIndex, parseChord, transposeKey } from './music';

// ---------------------------------------------------------------- chord tokens

const QUALITY = '(?:maj|min|mi|m|M|dim|aug|sus|add|no|alt|\\+|°|ø|Δ|[0-9]|#|b)*';
const LOOSE_CHORD_RE = new RegExp(`^[A-G][#b♯♭]?${QUALITY}(?:/[A-G][#b♯♭]?${QUALITY})?$`);
/** Words that may sit on a chord line without making it a lyric line. */
const ANNOTATION_RE =
  /^(intro|outro|transition|repeat|instrumental|interlude|tag|ending|riff|turnaround|end|fine|to|then|and|x\d+|\d+x|n\.?c\.?|\d+|chorus|verse|bridge|pre-?chorus|\|+|%)$/i;

/** A forgiving chord test for imported sheets (accepts Gsus/Fmaj, Bbsus/ and ♯/♭). */
export function isLooseChord(token: string): boolean {
  const t = token.replace(/♯/g, '#').replace(/♭/g, 'b').replace(/\/$/, '');
  return LOOSE_CHORD_RE.test(t);
}

function cleanChord(token: string): string {
  return token.replace(/♯/g, '#').replace(/♭/g, 'b').replace(/\/$/, '');
}

interface ChordHit {
  pos: number;
  chord: string;
}

/**
 * Split one chord-line word into chords with their offsets:
 * "(C-Dm)" → C@1, Dm@3 · "Dm7(C7)" → Dm7, C7 · "F.G" → F, G · "C(add9)" → C(add9).
 * Returns null when the word is not chord material, [] for pure punctuation/annotations.
 */
function splitChordWord(word: string): { chords: ChordHit[]; notes: string[] } | null {
  const chords: ChordHit[] = [];
  const notes: string[] = [];
  const re = /[^\s()[\]\-–—,.]+/g;
  let m: RegExpExecArray | null;
  let any = false;
  while ((m = re.exec(word))) {
    const part = m[0];
    any = true;
    // Only when the part after "/" has a chord quality (Fmaj), not a plain bass note (E/G#).
    const slash = /^([^/]+)\/([A-G][#b]?)((?:maj|min|mi|m|M|dim|aug|sus|add)\S*)$/.exec(cleanChord(part));
    if (slash && isLooseChord(slash[1]!) && isLooseChord(slash[2]! + slash[3]!)) {
      // "Gsus/Fmaj" is two chords in a row, not a slash chord.
      chords.push({ pos: m.index, chord: slash[1]! }, { pos: m.index + slash[1]!.length + 1, chord: slash[2]! + slash[3]! });
    } else if (isLooseChord(part)) chords.push({ pos: m.index, chord: cleanChord(part) });
    else if (/^(add|sus|maj|no|b|#)?\d+$/i.test(part) && chords.length) chords[chords.length - 1]!.chord += `(${part})`;
    else if (ANNOTATION_RE.test(part)) notes.push(part);
    else if (/^[©®™*~:;!?'"]+$/.test(part)) continue;
    else return null;
  }
  if (!any && !/^[\s()[\]\-–—,.|/]*$/.test(word)) return null;
  return { chords, notes };
}

/** Chords (with column positions) and annotation words on a chord line, or null if it isn't one. */
export function readChordLine(line: string): { chords: ChordHit[]; notes: string[] } | null {
  if (!line.trim()) return null;
  const chords: ChordHit[] = [];
  const notes: string[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    const r = splitChordWord(m[0]);
    if (!r) return null;
    for (const c of r.chords) chords.push({ pos: m.index + c.pos, chord: c.chord });
    notes.push(...r.notes);
  }
  if (!chords.length || chords.length < notes.length) return null;
  return { chords, notes };
}

// ---------------------------------------------------------------- line classes

const SECTION_WORDS =
  'verse|v|chorus|refrain|koro|pre-?\\s?chorus|bridge|tag|coda|intro|outro|interlude|instrumental|ending|ending tag';
/** "Verse I:", "V2:", "Chorus:", "Pre-Chorus", "Intro :" at the start of a line, with what follows. */
const INLINE_HEADER_RE = new RegExp(
  `^\\s*[([]?\\s*(${SECTION_WORDS})\\s*(\\d+|[ivx]{1,4})?\\s*[)\\]]?\\s*(:|$|(?=\\s{2,}))\\s*`,
  'i',
);
const DIRECTION_RE = /\b(repeat|chorus|refrain|verse|bridge|intro|outro|tag|ending|instrumental|interlude|\d+\s*x|x\s*\d+|all)\b/i;

const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };

function sectionOf(word: string, num?: string): { type: SectionType; number?: number } | null {
  const w = word.toLowerCase().replace(/\s+/g, '').replace(/^prechorus$/, 'pre-chorus').replace(/^endingtag$/, 'ending');
  const type = resolveSectionType(w);
  if (!type) return null;
  // Photos often read "Verse II" as "Verse 11": only ones = Roman numerals.
  const n = num ? (/^1{2,3}$/.test(num) ? num.length : /^\d+$/.test(num) ? Number(num) : ROMAN[num.toLowerCase()]) : undefined;
  return { type, number: n };
}

const DAY_RE = /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b[\s,.-]*$/i;
const DATE_RE =
  /^(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s*)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:\s*[-–—]\s*(?:[a-z]+\.?\s+)?\d{1,2}(?:st|nd|rd|th)?)?,?\s*(?:\d{4})?$|^\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}$|^page\s+\d+(\s+of\s+\d+)?$/i;

export function isNoiseLine(line: string): boolean {
  const t = line.trim();
  return DAY_RE.test(t) || DATE_RE.test(t) || /^\d+$/.test(t);
}

/** "(REPEAT CHORUS)", "(CHORUS)", "Repeat chorus 2x": a direction line (no lyrics to sing). */
function directionLine(t: string): string | null {
  const s = t.trim();
  const paren = /^\(.*\)$/.test(s);
  if (!paren && !/^(repeat|back to|go to)\b/i.test(s)) return null;
  if (!DIRECTION_RE.test(s) || s.length > 50) return null;
  const inner = s.replace(/^\(|\)$/g, '').trim();
  return inner.charAt(0).toUpperCase() + inner.slice(1).toLowerCase();
}

function isCapsText(s: string): boolean {
  const letters = s.replace(/[^A-Za-z]/g, '');
  return letters.length >= 3 && letters === letters.toUpperCase();
}

/** Split "GREAT THINGS    Intro: F - (Gm) - Dm" into the title and the intro chords. */
function splitTitleLine(line: string): { title: string; intro?: string } {
  const m = /\(?\s*\bintro\b\s*:?/i.exec(line);
  if (m && m.index > 0) {
    return { title: line.slice(0, m.index).trim(), intro: line.slice(m.index + m[0].length).replace(/\)\s*$/, '').trim() };
  }
  return { title: line.trim() };
}

const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with']);

/** "LORD, YOU ARE GOOD" → "Lord, You Are Good"; mixed-case titles are kept as typed. */
export function smartTitle(s: string): string {
  const t = s.replace(/\s+/g, ' ').trim().replace(/[:\-–]+$/, '').trim();
  if (!isCapsText(t)) return t;
  return t
    .toLowerCase()
    .split(' ')
    .map((w, i) => {
      if (i > 0 && SMALL.has(w)) return w;
      return w.replace(/^([("'“]*)(\p{L})/u, (_, p: string, c: string) => p + c.toUpperCase());
    })
    .join(' ')
    .replace(/\bi\b/g, 'I');
}

// ---------------------------------------------------------------- ChordPro output

/**
 * Chord sheets put chords at the start of a word or syllable. A chord that lands on a word's
 * first letters, or on the space just before it, belongs at the start of that word
 * (measured layouts are off by a letter now and then).
 */
export function snapToWords(text: string, chords: ChordHit[]): ChordHit[] {
  const isLetter = (c: string | undefined) => !!c && /[\p{L}\p{N}'’]/u.test(c);
  return chords.map((c) => {
    let p = c.pos;
    if (p >= text.length) return c;
    if (text[p] === ' ' && isLetter(text[p + 1])) p++;
    else if (isLetter(text[p])) {
      let w = p;
      while (w > 0 && isLetter(text[w - 1])) w--;
      if (p - w <= 1) p = w;
    }
    return { ...c, pos: p };
  });
}

function placeChords(text: string, chords: ChordHit[], snap: boolean): string {
  let out = text.replace(/\s+$/, '');
  const sorted = (snap ? snapToWords(out, chords) : [...chords]).sort((a, b) => a.pos - b.pos);
  // Keep chords from colliding: each starts at least one column after the previous chord name.
  let minPos = 0;
  const placed = sorted.map((c) => {
    const pos = Math.max(c.pos, minPos);
    minPos = pos + 1;
    return { ...c, pos };
  });
  const maxPos = placed.reduce((a, c) => Math.max(a, c.pos), 0);
  if (maxPos > out.length) out = out.padEnd(maxPos, ' ');
  for (const c of [...placed].reverse()) out = out.slice(0, c.pos) + `[${c.chord}]` + out.slice(c.pos);
  return out;
}

function chordOnlyLine(chords: ChordHit[]): string {
  return chords.map((c) => `[${c.chord}]`).join(' ');
}

/** Pull "(Repeat Chorus)" / "(2x)" out of a lyric line, and turn "(A - Asus)" into chords at that spot. */
function liftParentheticals(text: string, chords: ChordHit[]): { text: string; chords: ChordHit[]; notes: string[] } {
  let t = text;
  let cs = [...chords];
  const notes: string[] = [];
  const re = /\s*\(([^()]{1,40})\)\s*/g;
  let m: RegExpExecArray | null;
  const cuts: { start: number; end: number; keep: string; add: ChordHit[] }[] = [];
  while ((m = re.exec(t))) {
    const inner = m[1]!.trim();
    const asChords = readChordLine(inner);
    if (asChords && !asChords.notes.length) {
      cuts.push({ start: m.index, end: m.index + m[0].length, keep: ' ', add: asChords.chords.map((c) => ({ pos: -1, chord: c.chord })) });
    } else if (/^(\d+\s*x|x\s*\d+|repeat.*|.*chorus.*|intro|outro|bridge|all.*|tag|ending|\d+ times?)$/i.test(inner)) {
      notes.push(/^\d+\s*x$|^x\s*\d+$/i.test(inner) ? `x${inner.replace(/\D/g, '')}` : inner.charAt(0).toUpperCase() + inner.slice(1));
      cuts.push({ start: m.index, end: m.index + m[0].length, keep: ' ', add: [] });
    }
  }
  for (const cut of cuts.reverse()) {
    const removed = cut.end - cut.start - cut.keep.length;
    const before = t.slice(0, cut.start);
    t = before + cut.keep + t.slice(cut.end);
    cs = cs
      .filter((c) => c.pos < cut.start || c.pos >= cut.end)
      .map((c) => (c.pos >= cut.end ? { ...c, pos: c.pos - removed } : c));
    let p = cut.start + 1;
    for (const a of cut.add) {
      cs.push({ pos: p, chord: a.chord });
      p += a.chord.length + 1;
    }
    if (cut.add.length) t = t.padEnd(p, ' ');
  }
  return { text: t.replace(/\s+$/, ''), chords: cs, notes };
}

// ---------------------------------------------------------------- song splitting

export interface DetectedSong {
  title: string;
  /** ChordPro body. */
  body: string;
  key: string;
  /** Lines of the source this came from (for the review screen). */
  sourceText: string;
}

interface Block {
  title?: string;
  intro?: string;
  lines: string[];
}

/** Lines that start a song: a CAPS title after a gap (or the first text line of the file). */
/** "Key: G", "Original key - D", "Capo 2", "Tempo: 72", "BPM 120", "Time: 4/4": song info, not lyrics. */
const META_LINE_RE = /^(?:original\s+)?(?:key|capo|tempo|bpm|time(?:\s+signature)?)\s*[:=\-–]?\s*[A-G0-9][\w#♯♭/ ]{0,14}$/i;
const isMetaLine = (t: string) => META_LINE_RE.test(t.trim());

/** "Lamp Unto My Path": most words start with a capital (short words like "of", "my" may not). */
function isTitleCase(s: string): boolean {
  const words = s.split(/\s+/).filter((w) => /\p{L}/u.test(w));
  if (!words.length || words.length > 9 || !/^\p{Lu}/u.test(words[0]!)) return false;
  const long = words.filter((w) => w.replace(/[^\p{L}]/gu, '').length >= 4);
  return long.every((w) => /^\p{Lu}/u.test(w.replace(/^[^\p{L}]+/u, '')));
}

/** A line of dashes, stars or equals signs typed between two songs. */
const isRule = (t: string) => /^[-–—_*=~•]{3,}$/.test(t.trim().replace(/\s+/g, ''));

/** Stricter than isTitleCase, for lyrics without chords: most of the words start with a capital. */
export function isPlainTitle(t: string): boolean {
  const words = t.split(/\s+/).filter((w) => /\p{L}/u.test(w));
  if (words.length < 2 || t.length > 60 || !isTitleCase(t) || /[,;:.!?]$/.test(t)) return false;
  const big = words.filter((w) => !SMALL.has(w.toLowerCase()));
  return big.filter((w) => /^[^\p{L}]*\p{Lu}/u.test(w)).length >= Math.max(1, big.length * 0.75);
}

/**
 * Titles in a text of lyrics only (no chords to tell them by), by line number. A title is in Title Case,
 * is written once, and stands on its own or opens a song after a wide gap (two empty lines, or "---").
 */
function plainTitles(lines: string[]): Set<number> {
  const found = new Set<number>();
  const filled = lines.map((l, i) => ({ t: l.trim(), i })).filter((l) => l.t && !isNoiseLine(l.t));
  const times = new Map<string, number>();
  for (const { t } of filled) times.set(t.toLowerCase(), (times.get(t.toLowerCase()) ?? 0) + 1);
  const alone: number[] = [];
  const wide: number[] = [];
  filled.forEach(({ t, i }, n) => {
    const next = filled[n + 1];
    if (!next || isRule(next.t) || !isPlainTitle(t) || times.get(t.toLowerCase())! > 1) return;
    if (readChordLine(t) || INLINE_HEADER_RE.test(t) || directionLine(t)) return;
    const prev = filled[n - 1];
    // A title on its own has at least two lines of words (or a part name) under it.
    const under = filled[n + 2];
    const isAlone = next.i > i + 1 && (INLINE_HEADER_RE.test(next.t) || under?.i === next.i + 1);
    if (prev && (isRule(prev.t) || i - prev.i > 2)) wide.push(i);
    else if (isAlone && (!prev || i - prev.i > 1)) alone.push(i);
  });
  wide.forEach((i) => found.add(i));
  const first = filled.find((l) => !isRule(l.t))?.i;
  // Lines standing alone mid-song can be a tag, so they count only when the text opens the same way.
  if (first !== undefined && alone.includes(first)) alone.forEach((i) => found.add(i));
  // "Song One" straight above its words, when the songs after it are written that way too.
  else if (first !== undefined && wide.length && isPlainTitle(lines[first]!.trim())) found.add(first);
  return found;
}

function findBlocks(lines: string[]): Block[] {
  const textLines = lines.filter((l) => l.trim() && !readChordLine(l) && !isNoiseLine(l));
  /** The next line with something on it, after `i`. */
  const nextFilled = (i: number) => {
    for (let j = i + 1; j < lines.length; j++) if (lines[j]!.trim() && !isNoiseLine(lines[j]!)) return lines[j]!.trim();
    return '';
  };
  /** A heading that opens a song (Intro, Verse, Verse 1): not Verse 2 or Chorus, which come mid-song. */
  const opensSong = (t: string) => {
    const m = INLINE_HEADER_RE.exec(t);
    if (!m || t.slice(m[0].length).trim()) return false;
    const sec = sectionOf(m[1]!, m[2]);
    return !!sec && (sec.type === 'intro' || (sec.type === 'verse' && (sec.number ?? 1) === 1));
  };
  const capsShare = textLines.filter((l) => isCapsText(splitTitleLine(l).title)).length / Math.max(1, textLines.length);
  // Whole sheet typed in CAPS: titles can't be told from lyrics, so the file is one song.
  const capsTitles = capsShare <= 0.5;

  const plain = plainTitles(lines);

  const blocks: Block[] = [];
  let cur: Block | null = null;
  let gap = true;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const t = line.trim();
    if (!t) {
      gap = true;
      cur?.lines.push('');
      continue;
    }
    if (isNoiseLine(t) || isRule(t)) {
      gap = true;
      continue;
    }
    if (isMetaLine(t)) continue; // "Key: G" under a title: keep looking at the title's gap
    const chordLine = readChordLine(line);
    const { title, intro } = splitTitleLine(t);
    const headingLike = !chordLine && title.length <= 60 && !INLINE_HEADER_RE.test(t) && !directionLine(t);
    const looksTitle =
      plain.has(i) ||
      (headingLike &&
        capsTitles &&
        isCapsText(title) &&
        // A title opens a song: after a gap, or with "Intro:" on the same line.
        (gap || intro !== undefined || !cur) &&
        // …and is followed by song content, not by another heading.
        lines.slice(i + 1).some((l) => l.trim() && !isNoiseLine(l))) ||
      // Song books with ordinary titles ("Lamp Unto My Path"): a title is a line on its own, right
      // above "Key: D", or a Title Case line right above the song's first part (Intro / Verse 1).
      (headingLike &&
        (gap || !cur) &&
        !/[,;:.!?]$/.test(t) &&
        (isMetaLine(nextFilled(i)) || (isTitleCase(title) && opensSong(nextFilled(i)))));
    if (looksTitle) {
      cur = { title, intro, lines: [] };
      blocks.push(cur);
    } else {
      if (!cur) {
        cur = { lines: [] };
        blocks.push(cur);
      }
      cur.lines.push(line);
    }
    gap = false;
  }
  return blocks;
}

/** `snap`: imported sheets (chords may be a letter off); not while someone types in the editor. */
function blockToChordPro(block: Block, snap = false): { body: string; firstLyric?: string } {
  const out: string[] = [];
  let firstLyric: string | undefined;
  const push = (s: string) => out.push(s);
  const blank = () => {
    if (out.length && out[out.length - 1] !== '') push('');
  };
  const header = (type: SectionType, number?: number) => {
    blank();
    push(`{${type}${number ? ` ${number}` : ''}}`);
  };
  const lyric = (text: string, chords: ChordHit[]) => {
    // Inline label: "Chorus: Oh, Hero of Heaven" / "Verse I: Give thanks…"
    const hm = INLINE_HEADER_RE.exec(text);
    let t = text;
    let cs = chords;
    if (hm) {
      const sec = sectionOf(hm[1]!, hm[2]);
      if (sec) {
        header(sec.type, sec.number);
        const cut = hm[0].length;
        t = text.slice(cut);
        cs = chords.map((c) => ({ ...c, pos: Math.max(0, c.pos - cut) }));
        if (!t.trim()) {
          if (cs.length) push(chordOnlyLine(cs));
          return;
        }
        const asChords = readChordLine(t);
        if (asChords) {
          push(chordOnlyLine([...cs, ...asChords.chords]));
          if (asChords.notes.length) push(`{c: ${asChords.notes.join(' ')}}`);
          return;
        }
      }
    }
    // Drop the indentation shared by the lyric and its chords.
    const indent = Math.min(/^\s*/.exec(t)![0].length, ...cs.map((c) => c.pos));
    t = t.slice(indent);
    cs = cs.map((c) => ({ ...c, pos: c.pos - indent }));
    const lifted = liftParentheticals(t, cs);
    if (lifted.text.trim() && !firstLyric) firstLyric = lifted.text.trim();
    push(placeChords(lifted.text, lifted.chords, snap));
    for (const n of lifted.notes) push(`{c: ${n}}`);
  };

  if (block.intro) {
    const chords = readChordLine(block.intro);
    header('intro');
    if (chords) {
      push(chordOnlyLine(chords.chords));
      if (chords.notes.length) push(`{c: ${chords.notes.join(' ')}}`);
    } else push(`{c: ${block.intro}}`);
    blank();
  }

  const lines = block.lines;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const t = line.trim();
    if (!t) {
      blank();
      continue;
    }
    // A bare "Chorus" with nothing under it (end of song / before a gap) means "sing the chorus again".
    const bare = INLINE_HEADER_RE.exec(t);
    const after = lines.slice(i + 1).find((l) => l.trim())?.trim();
    const dir =
      directionLine(t) ??
      (bare && !t.slice(bare[0].length).trim() && (!after || INLINE_HEADER_RE.test(after) || directionLine(after))
        ? smartTitle(t.replace(/^[([]|[)\]:]+$/g, ''))
        : null);
    if (dir) {
      blank();
      push(`{c: ${dir}}`);
      blank();
      continue;
    }
    // "[F] [C]" (chords already in brackets) is a finished chord-only line, not chords for the next line.
    const chordLine = /\[[A-G][^\]\s]*\]/.test(t) ? null : readChordLine(line);
    if (chordLine) {
      const next = lines[i + 1];
      const nextIsLyric = next !== undefined && next.trim() && !readChordLine(next) && !directionLine(next.trim());
      if (nextIsLyric) {
        // Header-only line under chords ("Chorus" alone): the chords belong to a chord-only line.
        const hm = INLINE_HEADER_RE.exec(next!);
        if (hm && !next!.slice(hm[0].length).trim()) {
          push(chordOnlyLine(chordLine.chords));
        } else {
          lyric(next!, chordLine.chords);
          if (chordLine.notes.length) push(`{c: ${chordLine.notes.join(' ')}}`);
          i++;
          continue;
        }
      } else {
        push(chordOnlyLine(chordLine.chords));
        if (chordLine.notes.length) push(`{c: ${chordLine.notes.join(' ')}}`);
      }
      continue;
    }
    lyric(line, []);
  }
  return { body: out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n', firstLyric };
}

/** A key guess from the first chord of the song (intro included), e.g. "E", "Dm". */
export function guessKey(body: string): string {
  const m = /\[([^\]]+)\]/.exec(body);
  const c = m ? parseChord(m[1]!) : null;
  if (!c) return '';
  // Conventional spelling (A# → Bb) so it matches the key list.
  return transposeKey(c.root + (/^m(?!aj)/.test(c.quality) ? 'm' : ''), 0);
}

function prepLines(text: string): string[] {
  const lines = normalizeNewlines(text)
    .replace(/\t/g, '    ')
    .replace(/[   ]/g, ' ')
    .split('\n');
  return isDoubleSpaced(lines) ? tighten(lines) : lines;
}

/**
 * Copying from Google Docs / Word often puts an empty line after every line, which tears chord lines
 * away from their lyrics. True when most lines are separated by exactly one blank line.
 */
function isDoubleSpaced(lines: string[]): boolean {
  let single = 0;
  let adjacent = 0;
  for (let i = 0; i + 1 < lines.length; i++) {
    if (!lines[i]!.trim()) continue;
    if (lines[i + 1]!.trim()) adjacent++;
    else if (lines[i + 2]?.trim()) single++;
  }
  return single >= 4 && single > adjacent * 2;
}

/** One blank line → none; two or more → one (real paragraph breaks survive). */
function tighten(lines: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i]!.trim()) {
      out.push(lines[i]!);
      continue;
    }
    let j = i;
    while (j < lines.length && !lines[j]!.trim()) j++;
    if (j - i >= 2 && out.length) out.push('');
    i = j - 1;
  }
  return out;
}

export function isDoubleSpacedText(text: string): boolean {
  return isDoubleSpaced(normalizeNewlines(text).split('\n'));
}

export function tightenSpacing(text: string): string {
  return tighten(normalizeNewlines(text).split('\n')).join('\n');
}

/**
 * Live conversion for the editor's "chords above" box: one song, no title detection.
 * Understands [Verse 1] / "Chorus:" labels, (C-Dm) style chords, (2x) and (Repeat Chorus).
 */
export function sheetToChordPro(text: string): string {
  return blockToChordPro({ lines: prepLines(text) }).body;
}

export interface FormattedPaste {
  title?: string;
  key: string;
  body: string;
  /** More songs were in the pasted text (only the first is used). */
  otherSongs: number;
}

/** "Paste & auto-format": the first song in the paste, with its title and key pulled out. */
export function formatPastedSong(text: string): FormattedPaste {
  const songs = splitSongSheet(text);
  const first = songs[0];
  const hadTitle = first && findBlocks(prepLines(text)).some((b) => b.title);
  if (first) return { title: hadTitle ? first.title : undefined, key: first.key, body: first.body, otherSongs: songs.length - 1 };
  const body = sheetToChordPro(text);
  return { key: guessKey(body), body, otherSongs: 0 };
}

// ---------------------------------------------------------------- editor helpers

export const SECTION_CHOICES: { label: string; type: SectionType; numbered?: boolean }[] = [
  { label: 'Intro', type: 'intro' },
  { label: 'Verse', type: 'verse', numbered: true },
  { label: 'Pre-Chorus', type: 'pre-chorus' },
  { label: 'Chorus', type: 'chorus' },
  { label: 'Bridge', type: 'bridge' },
  { label: 'Tag', type: 'tag' },
  { label: 'Interlude', type: 'interlude' },
  { label: 'Instrumental', type: 'instrumental' },
  { label: 'Ending', type: 'ending' },
  { label: 'Outro', type: 'outro' },
];

/** "verse 2", "Chorus:", "(bridge)", "V1" typed alone on a line → "[Verse 2]" (null if not a label). */
export function canonicalHeader(line: string): string | null {
  const t = line.trim();
  const m = INLINE_HEADER_RE.exec(t);
  if (!m || t.slice(m[0].length).trim()) return null;
  const sec = sectionOf(m[1]!, m[2]);
  if (!sec) return null;
  const choice = SECTION_CHOICES.find((c) => c.type === sec.type);
  const name = choice?.label ?? smartTitle(m[1]!);
  return `[${name}${sec.number ? ` ${sec.number}` : ''}]`;
}

const RENUMBERED: SectionType[] = ['verse', 'pre-chorus', 'bridge'];

/**
 * Tidies the part labels in the editor text ("[Verse 2]" lines): one Verse is just "Verse",
 * two or more become "Verse 1, Verse 2…" in order (same for Pre-Chorus and Bridge). Chorus is
 * never numbered. Typed labels like "verse" or "(chorus)" are written properly too.
 */
export function renumberSections(text: string): string {
  const lines = text.split('\n');
  const found: { i: number; type: SectionType; name: string }[] = [];
  lines.forEach((l, i) => {
    const t = l.trim();
    const inner = /^\[([^\]]+)\]$/.exec(t)?.[1];
    if (!inner) return;
    const canon = canonicalHeader(inner);
    if (!canon) return;
    const name = canon.slice(1, -1).replace(/\s*\d+$/, '');
    const sec = sectionOf(name, undefined);
    if (sec) found.push({ i, type: sec.type, name });
  });
  if (!found.length) return text;
  const total = new Map<SectionType, number>();
  for (const f of found) total.set(f.type, (total.get(f.type) ?? 0) + 1);
  const seen = new Map<SectionType, number>();
  for (const f of found) {
    const n = (seen.get(f.type) ?? 0) + 1;
    seen.set(f.type, n);
    const numbered = RENUMBERED.includes(f.type) && total.get(f.type)! > 1;
    lines[f.i] = `[${f.name}${numbered ? ` ${n}` : ''}]`;
  }
  return lines.join('\n');
}

/** Next free verse number in the text (for the "Verse" button and suggestions). */
export function nextVerseNumber(text: string): number {
  let max = 0;
  for (const l of text.split('\n')) {
    const m = /^\s*[([]?\s*(?:verse|v)\s*(\d+)/i.exec(l);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max + 1;
}

/** Section names matching what's being typed at the start of a line ("ch" → Chorus). */
export function headerCompletions(partial: string, text: string): string[] {
  const p = partial.trim().replace(/^[([]/, '').toLowerCase();
  if (!p || p.length > 12 || !/^[a-z-]+\s*\d*$/.test(p)) return [];
  const out: string[] = [];
  for (const c of SECTION_CHOICES) {
    const name = c.label.toLowerCase();
    if (!name.startsWith(p.replace(/\s*\d+$/, '')) && !(c.type === 'verse' && /^v\d*$/.test(p))) continue;
    if (c.numbered) {
      const typedNum = /(\d+)$/.exec(p)?.[1];
      out.push(`Verse ${typedNum ?? nextVerseNumber(text)}`);
    } else out.push(c.label);
  }
  return out.filter((label) => label.toLowerCase() !== p).slice(0, 4);
}

/** A title on the first line ("GREAT THINGS   Intro: F - Dm"), so the editor can offer to move it. */
export function detectTitleLine(text: string): { title: string; intro?: string; lineIndex: number } | null {
  const lines = text.split('\n');
  const i = lines.findIndex((l) => l.trim());
  if (i < 0) return null;
  const t = lines[i]!.trim();
  if (readChordLine(t) || INLINE_HEADER_RE.test(t) || directionLine(t)) return null;
  const { title, intro } = splitTitleLine(t);
  const next = lines.slice(i + 1).find((l) => l.trim());
  // A CAPS line, or any short line followed by chords/labels and given with an "Intro:".
  if (!(isCapsText(title) || intro !== undefined) || title.length > 60 || !next) return null;
  return { title: smartTitle(title), intro, lineIndex: i };
}

export interface RepeatedPart {
  /** First and last line index (in the text) of each place the lines appear. */
  occurrences: { start: number; end: number }[];
  /** First line, to show in the suggestion. */
  firstLine: string;
  lineCount: number;
}

const normLyric = (t: string) => {
  const h = INLINE_HEADER_RE.exec(t);
  return (h ? t.slice(h[0].length) : t).toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]+/g, '');
};

/**
 * Two or more lines that come back later in the song (a chorus written out again) and aren't
 * labelled Chorus yet. Lines repeated back-to-back ("x2") don't count.
 */
export function findRepeatedPart(text: string): RepeatedPart | null {
  const lines = text.split('\n');
  const lyr: { i: number; n: string }[] = [];
  lines.forEach((l, i) => {
    const t = l.trim();
    if (!t || t.startsWith('{') || /^\[[^\]]+\]$/.test(t) || readChordLine(t)) return;
    const h = INLINE_HEADER_RE.exec(t);
    if (h && !t.slice(h[0].length).trim()) return;
    const n = normLyric(t);
    if (n.length >= 6) lyr.push({ i, n });
  });

  let best = { a: -1, len: 0 };
  for (let a = 0; a < lyr.length; a++) {
    for (let b = a + 2; b < lyr.length; b++) {
      let k = 0;
      while (b + k < lyr.length && a + k < b - 1 && lyr[a + k]!.n === lyr[b + k]!.n) k++;
      if (k > best.len) best = { a, len: k };
    }
  }
  if (best.len < 2) return null;

  const block = lyr.slice(best.a, best.a + best.len).map((x) => x.n);
  const occurrences: { start: number; end: number }[] = [];
  for (let p = 0; p + block.length <= lyr.length; p++) {
    if (block.every((n, k) => lyr[p + k]!.n === n)) {
      occurrences.push({ start: lyr[p]!.i, end: lyr[p + block.length - 1]!.i });
      p += block.length - 1;
    }
  }
  if (occurrences.length < 2) return null;

  // Already labelled? (a Chorus/Refrain label just above any of them, or "Chorus:" on its first line)
  const labelledChorus = (o: { start: number }) => {
    if (/^\s*[([]?\s*(chorus|refrain|koro)\b/i.test(lines[o.start]!)) return true;
    for (let j = o.start - 1; j >= 0; j--) {
      const t = lines[j]!.trim();
      if (!t || readChordLine(t)) continue;
      return /^[([]?\s*(chorus|refrain|koro)\b/i.test(t) && (/^\[[^\]]+\]$/.test(t) || !!canonicalHeader(t));
    }
    return false;
  };
  if (occurrences.some(labelledChorus)) return null;
  return { occurrences, firstLine: lines[occurrences[0]!.start]!.trim(), lineCount: block.length };
}

/** Take the title line out of the text (its intro chords become an [Intro] section). */
export function removeTitleLine(text: string, found: { intro?: string; lineIndex: number }): string {
  const lines = text.split('\n');
  const replacement: string[] = [];
  if (found.intro) {
    const chords = readChordLine(found.intro);
    replacement.push('[Intro]', chords ? chords.chords.map((c) => c.chord).join(' ') : found.intro, '');
  }
  lines.splice(found.lineIndex, 1, ...replacement);
  return lines.join('\n').replace(/^\n+/, '');
}

/**
 * Split a song sheet into songs. Headings alone are dropped; a song with a single line of words counts
 * when it has chords or a part name, or is all there is.
 */
export function splitSongSheet(text: string): DetectedSong[] {
  const lines = prepLines(text);
  const songs: DetectedSong[] = [];
  const blocks = findBlocks(lines);
  for (const block of blocks) {
    const { body, firstLyric } = blockToChordPro(block, true);
    const parsed = parseChordPro(body);
    const lyricCount = parsed.sections.flatMap((s) => s.lines).filter((l) => l.kind === 'lyric' && /\p{L}{2,}/u.test(l.text)).length;
    const short = blocks.length === 1 || /\[[A-G][^\]\s]*\]/.test(body) || /^\{(verse|chorus|bridge|pre-chorus|tag)/m.test(body);
    if (lyricCount < (short ? 1 : 2)) continue;
    const title = smartTitle((block.title ?? firstLyric ?? 'Untitled song').replace(/^\d{1,3}[.)]\s+/, ''));
    songs.push({ title, body, key: guessKey(body), sourceText: [block.title, ...block.lines].filter((l) => l !== undefined).join('\n').trim() });
  }
  return songs;
}

// ---------------------------------------------------------------- duplicates

export interface SongFingerprint {
  words: string[];
  shingles: Set<string>;
  /** Chords sung over the lyrics, in order (intro/outro/instrumental lines left out). */
  chords: string[];
}

const NON_SUNG: ReadonlySet<SectionType> = new Set(['intro', 'outro', 'interlude', 'instrumental', 'ending']);

function lcsLength(a: string[], b: string[]): number {
  let prev = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Array<number>(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1]! + 1 : Math.max(prev[j]!, cur[j - 1]!);
    prev = cur;
  }
  return prev[b.length]!;
}

/**
 * Same chords? Exact match, or ≥90% the same chords in the same order (a missed chord or a
 * written-out intro doesn't make a new version). A different key or harmony does.
 */
export function sameChords(a: SongFingerprint, b: SongFingerprint): boolean {
  if (a.chords.join(' ') === b.chords.join(' ')) return true;
  if (!a.chords.length || !b.chords.length) return false;
  return lcsLength(a.chords, b.chords) / Math.max(a.chords.length, b.chords.length) >= 0.9;
}

/** Lyrics (as word 3-grams) and the chord sequence, ignoring layout, case and punctuation. */
export function fingerprint(body: string): SongFingerprint {
  const parsed = parseChordPro(body);
  const words: string[] = [];
  const chords: string[] = [];
  for (const s of parsed.sections) {
    const sung = !NON_SUNG.has(s.type);
    for (const l of s.lines) {
      if (l.kind !== 'lyric') continue;
      const hasWords = /\p{L}{2,}/u.test(l.text);
      words.push(
        ...l.text
          .normalize('NFD')
          .replace(/[̀-ͯ]/g, '')
          .toLowerCase()
          .replace(/[’'`]/g, '')
          .split(/[^a-z0-9]+/)
          .filter(Boolean),
      );
      if (!sung || !hasWords) continue;
      for (const c of l.chords) {
        const p = parseChord(c.chord);
        // Spelling-proof: A# and Bb are the same chord.
        chords.push(p ? `${noteIndex(p.root)}${p.quality}${p.bass ? `/${noteIndex(p.bass)}` : ''}` : c.chord);
      }
    }
  }
  const shingles = new Set<string>();
  for (let i = 0; i + 2 < words.length; i++) shingles.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  if (words.length && words.length < 3) shingles.add(words.join(' '));
  // Repeated chords in a row don't make a different arrangement.
  return { words, shingles, chords: chords.filter((c, i) => c !== chords[i - 1]) };
}

/** How alike two lyric sets are (0–1), by shared word 3-grams. */
export function lyricSimilarity(a: SongFingerprint, b: SongFingerprint): number {
  if (!a.shingles.size || !b.shingles.size) return 0;
  let shared = 0;
  for (const s of a.shingles) if (b.shingles.has(s)) shared++;
  return shared / (a.shingles.size + b.shingles.size - shared);
}

export type MatchStatus = 'new' | 'duplicate' | 'variant';

export interface LibraryMatch {
  status: MatchStatus;
  /** The library song it duplicates, or the base song a chord variant belongs to. */
  match?: SongRecord;
  /** Another song with the same title but different words (shown as a heads-up). */
  sameTitle?: SongRecord;
}

const SAME_LYRICS = 0.8;
const normTitle = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '');

/**
 * Compare an incoming song to the library:
 *  - same lyrics and same chords → "duplicate" (don't add)
 *  - same lyrics, different chords → "variant" (add as another chord version of that song)
 *  - otherwise → "new".
 */
export function matchAgainstLibrary(
  body: string,
  title: string,
  library: { song: SongRecord; fp: SongFingerprint }[],
): LibraryMatch {
  const fp = fingerprint(body);
  let variant: SongRecord | undefined;
  let sameTitle: SongRecord | undefined;
  for (const entry of library) {
    const sim = lyricSimilarity(fp, entry.fp);
    if (sim >= SAME_LYRICS) {
      if (sameChords(fp, entry.fp)) return { status: 'duplicate', match: entry.song };
      variant ??= entry.song;
    } else if (!sameTitle && normTitle(entry.song.title) === normTitle(title)) sameTitle = entry.song;
  }
  if (variant) return { status: 'variant', match: variant };
  return { status: 'new', sameTitle };
}
