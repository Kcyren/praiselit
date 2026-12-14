/** ChordPro parsing / serialization and song-level transforms. */
import type { ChordAt, Line, ParsedSong, Section, SectionType, SongMeta } from './types';
import { chordToNashville, transposeChord, transposeKey } from './music';

const SECTION_ALIASES: Record<string, SectionType> = {
  verse: 'verse', v: 'verse',
  chorus: 'chorus', c: 'chorus', refrain: 'chorus', koro: 'chorus',
  'pre-chorus': 'pre-chorus', prechorus: 'pre-chorus', 'pre chorus': 'pre-chorus', pc: 'pre-chorus',
  bridge: 'bridge', b: 'bridge',
  tag: 'tag', coda: 'tag',
  intro: 'intro', outro: 'outro', interlude: 'interlude',
  instrumental: 'instrumental', ending: 'ending', other: 'other',
};

const SECTION_LABEL: Record<SectionType, string> = {
  verse: 'Verse', chorus: 'Chorus', 'pre-chorus': 'Pre-Chorus', bridge: 'Bridge', tag: 'Tag',
  intro: 'Intro', outro: 'Outro', interlude: 'Interlude', instrumental: 'Instrumental',
  ending: 'Ending', other: 'Section',
};

const SECTION_CODE: Record<SectionType, string> = {
  verse: 'V', chorus: 'C', 'pre-chorus': 'PC', bridge: 'B', tag: 'T', intro: 'I', outro: 'O',
  interlude: 'Int', instrumental: 'Inst', ending: 'E', other: 'S',
};

const META_ALIASES: Record<string, string> = {
  t: 'title', title: 'title', st: 'artist', subtitle: 'artist', artist: 'artist',
  key: 'key', tempo: 'tempo', bpm: 'tempo', time: 'time', capo: 'capo', ccli: 'ccli',
  copyright: 'copyright', arrangement: 'arrangement', flow: 'arrangement',
};

/**
 * Every kind of line break becomes "\n". PowerPoint copies line breaks inside a text box as a
 * vertical tab (U+000B), Word/Docs sometimes as U+2028, and Windows as "\r\n" — without this a
 * paste from PowerPoint turns into one long line.
 */
export function normalizeNewlines(text: string): string {
  return text.replace(/\r\n?|[\v\f\u0085\u2028\u2029]/g, '\n');
}

/**
 * ABC music files switch fonts with $0–$9 ("$1D$2 To God the Father": a "D" doxology marker in
 * another font). Some imported hymns kept them: drop the marker word and any stray font codes.
 */
export function stripAbcFontCodes(text: string): string {
  if (!/\$\d/.test(text)) return text;
  // Only the paired form: a lone "$5" may be real text.
  return text.replace(/\$\d[^\s$\[\]]{0,4}\$\d[ \t]*/g, '');
}

export function sectionLabel(type: SectionType, number?: number): string {
  return SECTION_LABEL[type] + (number ? ` ${number}` : '');
}

export function sectionCode(type: SectionType, number?: number): string {
  if (type === 'verse') return `V${number ?? ''}`;
  return SECTION_CODE[type] + (number && number > 1 ? number : '');
}

export function resolveSectionType(name: string): SectionType | undefined {
  return SECTION_ALIASES[name.trim().toLowerCase()];
}

/** Parse a single lyric line with inline [chords]. */
export function parseLyricLine(raw: string): Line {
  const chords: ChordAt[] = [];
  let text = '';
  const re = /\[([^\]]*)\]/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    text += raw.slice(last, m.index);
    if (m[1]!.trim()) chords.push({ pos: text.length, chord: m[1]!.trim() });
    last = m.index + m[0].length;
  }
  text += raw.slice(last);
  return { kind: 'lyric', text: text.replace(/\s+$/, ''), chords };
}

export function serializeLyricLine(line: { text: string; chords: ChordAt[] }): string {
  const sorted = [...line.chords].sort((a, b) => a.pos - b.pos);
  let out = '';
  let cursor = 0;
  for (const c of sorted) {
    const pos = Math.min(c.pos, Number.MAX_SAFE_INTEGER);
    if (pos > line.text.length) {
      out += line.text.slice(cursor) + ' '.repeat(pos - line.text.length);
      cursor = line.text.length;
    } else {
      out += line.text.slice(cursor, pos);
      cursor = pos;
    }
    out += `[${c.chord}]`;
  }
  return out + line.text.slice(cursor);
}

/** Matches `{verse 2}`, `{chorus}`, `{start_of_verse: Verse 1}`, `{soc}` etc. */
function matchSectionDirective(name: string, value: string | undefined):
  | { type: SectionType; number?: number; label?: string; env: 'start' | 'end' | 'short' }
  | null {
  const n = name.toLowerCase();
  const envShort: Record<string, [SectionType, 'start' | 'end']> = {
    soc: ['chorus', 'start'], eoc: ['chorus', 'end'], sov: ['verse', 'start'], eov: ['verse', 'end'],
    sob: ['bridge', 'start'], eob: ['bridge', 'end'],
  };
  if (envShort[n]) {
    const [type, env] = envShort[n]!;
    return { type, env, ...parseLabel(value, type) };
  }
  const env = /^(start|end)_of_(.+)$/.exec(n);
  if (env) {
    const type = resolveSectionType(env[2]!.replace(/_/g, '-')) ?? 'other';
    return { type, env: env[1] as 'start' | 'end', ...parseLabel(value, type) };
  }
  // shorthand: {verse 2}, {chorus}, {pre-chorus}, {bridge x2}
  const short = /^([a-z][a-z -]*?)\s*(\d+)?$/.exec(n);
  if (short && value === undefined) {
    const type = resolveSectionType(short[1]!);
    if (type) return { type, env: 'short', number: short[2] ? Number(short[2]) : undefined };
  }
  return null;
}

function parseLabel(value: string | undefined, _type: SectionType): { number?: number; label?: string } {
  if (!value) return {};
  const num = /(\d+)\s*$/.exec(value);
  return { label: value.trim(), number: num ? Number(num[1]) : undefined };
}

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii'];
const COUNT = `\\d{1,2}(?:st|nd|rd|th)?|${ORDINALS.join('|')}|viii|vii|vi|iv|v|iii|ii|i`;
const TYPED_HEADER = new RegExp(
  `^(?:(${COUNT})\\s+)?(verse|stanza|pre\\s*-?\\s*chorus|chorus|koro|refrain|bridge|tag|coda|intro|outro|interlude|instrumental|ending)(?:\\s+(${COUNT}))?(?:\\s*\\(?\\s*(?:x\\s*\\d+|\\d+\\s*x)\\s*\\)?)?\\s*:?$`, 'i');

/** A part name typed as a line of its own: "II Stanza:", "2nd Chorus:", "First Verse", "**VERSE 2**", "Chorus 2x". */
export function typedHeader(line: string): { type: SectionType; number?: number } | null {
  const m = TYPED_HEADER.exec(line.trim().replace(/^[*_\-–—\s([]+|[*_\-–—\s)\]]+$/g, ''));
  if (!m) return null;
  const word = m[2]!.toLowerCase().replace(/\s+/g, '');
  const type = word === 'stanza' ? 'verse' : resolveSectionType(/^pre/.test(word) ? 'pre-chorus' : word);
  if (!type) return null;
  const n = (m[1] ?? m[3])?.toLowerCase();
  if (!n) return { type };
  const number = /^\d/.test(n) ? parseInt(n, 10) : (ROMAN.indexOf(n) + 1 || ORDINALS.indexOf(n) + 1);
  return { type, number };
}

export function parseChordPro(source: string): ParsedSong {
  const meta: SongMeta = {};
  const sections: Section[] = [];
  let current: Section | null = null;
  let inEnv = false;
  /** Sections whose label came from the text (`{verse: Verso 1}`) keep it as typed. */
  const customLabel = new Set<Section>();

  const open = (type: SectionType, number?: number, label?: string, unnamed = false) => {
    current = { type, number, label: label ?? '', code: '', lines: [], ...(unnamed ? { unnamed: true } : {}) };
    if (label) customLabel.add(current);
    sections.push(current);
  };
  const close = () => {
    current = null;
    inEnv = false;
  };

  for (const rawLine of normalizeNewlines(source).split('\n')) {
    const line = rawLine.replace(/\t/g, '    ');
    const trimmed = line.trim();

    if (trimmed.startsWith('#')) continue; // ChordPro comment line

    const dir = /^\{\s*([^:}]+?)\s*(?::\s*(.*?))?\s*\}$/.exec(trimmed);
    if (dir) {
      const name = dir[1]!;
      const value = dir[2];
      const sec = matchSectionDirective(name, value);
      if (sec) {
        if (sec.env === 'end') close();
        else {
          open(sec.type, sec.number, sec.label);
          inEnv = sec.env === 'start';
        }
        continue;
      }
      const lower = name.toLowerCase();
      if (lower === 'c' || lower === 'comment' || lower === 'ci' || lower === 'comment_italic') {
        if (!current) open('other', undefined, undefined, true);
        current!.lines.push({ kind: 'comment', text: value ?? '' });
        continue;
      }
      const metaKey = META_ALIASES[lower] ?? lower;
      // A {key:} inside the body (after a section started) is a modulation marker.
      if (metaKey === 'key' && current) {
        (current as Section).lines.push({ kind: 'key', key: value ?? '' });
        continue;
      }
      if (value !== undefined) {
        meta[metaKey] = metaKey === 'tempo' || metaKey === 'capo' ? Number(value) || undefined : value;
      }
      continue;
    }

    if (!trimmed) {
      if (current && !inEnv && (current as Section).lines.length > 0) close();
      continue;
    }

    // A part name somebody typed as plain text ("II Stanza:") isn't a line to sing.
    // Right under a real label only a clear heading ("Verse 2:") counts: "Second verse" may be the lyric.
    const bare = !!current && !(current as Section).lines.length && !/:\W*$/.test(trimmed);
    const typed = inEnv || bare ? null : typedHeader(trimmed);
    if (typed) {
      open(typed.type, typed.number);
      continue;
    }

    // Lyrics with no label above them: an unnamed part (the user names it, we don't guess "Verse 1").
    if (!current) open('other', undefined, undefined, true);
    (current as unknown as Section).lines.push(parseLyricLine(line));
  }

  const kept = sections.filter((s) => s.lines.length > 0);
  numberSections(kept, customLabel);
  return { meta, sections: kept };
}

/** Section types that get numbers when there's more than one (Chorus never does). */
const NUMBERED_TYPES: SectionType[] = ['verse', 'pre-chorus', 'bridge'];

/**
 * Labels and codes. One verse is just "Verse"; two or more are "Verse 1, Verse 2…" in order
 * (numbers written in the song are kept). Unnamed parts are "Part" with codes P1, P2…
 */
function numberSections(sections: Section[], customLabel: Set<Section>): void {
  const total: Partial<Record<SectionType, number>> = {};
  for (const s of sections) if (!s.unnamed) total[s.type] = (total[s.type] ?? 0) + 1;
  const seen: Partial<Record<SectionType, number>> = {};
  let parts = 0;
  for (const s of sections) {
    if (s.unnamed) {
      parts++;
      s.label = 'Part';
      s.code = `P${parts}`;
      continue;
    }
    seen[s.type] = (seen[s.type] ?? 0) + 1;
    if (s.number === undefined && NUMBERED_TYPES.includes(s.type) && (total[s.type] ?? 0) > 1) s.number = seen[s.type];
    if (!customLabel.has(s)) s.label = sectionLabel(s.type, s.number);
    s.code = sectionCode(s.type, s.number);
  }
}

export interface SerializeOptions {
  includeMeta?: boolean;
}

export function serializeChordPro(song: ParsedSong, opts: SerializeOptions = {}): string {
  const out: string[] = [];
  if (opts.includeMeta !== false) {
    for (const [k, v] of Object.entries(song.meta)) {
      if (v !== undefined && v !== '') out.push(`{${k}: ${v}}`);
    }
    if (out.length) out.push('');
  }
  for (const s of song.sections) {
    // Unnamed parts are only separated by a blank line (no label is invented for them).
    if (!s.unnamed) out.push(`{${s.type}${s.number && (NUMBERED_TYPES.includes(s.type) || s.number > 1) ? ' ' + s.number : ''}}`);
    for (const l of s.lines) {
      if (l.kind === 'lyric') out.push(serializeLyricLine(l));
      else if (l.kind === 'comment') out.push(`{c: ${l.text}}`);
      else out.push(`{key: ${l.key}}`);
    }
    out.push('');
  }
  return out.join('\n').trimEnd() + '\n';
}

function mapChords(song: ParsedSong, fn: (chord: string, keyAtLine: string | undefined) => string, keyFn?: (k: string) => string): ParsedSong {
  let currentKey = song.meta.key;
  const sections = song.sections.map((s) => ({
    ...s,
    lines: s.lines.map((l): Line => {
      if (l.kind === 'key') {
        currentKey = l.key;
        return keyFn ? { kind: 'key', key: keyFn(l.key) } : l;
      }
      if (l.kind !== 'lyric') return l;
      const k = currentKey;
      return { ...l, chords: l.chords.map((c) => ({ ...c, chord: fn(c.chord, k) })) };
    }),
  }));
  return { ...song, sections };
}

export function transposeSong(song: ParsedSong, semitones: number): ParsedSong {
  if (semitones % 12 === 0) return song;
  const tk = (k: string) => transposeKey(k, semitones);
  const out = mapChords(song, (c, k) => transposeChord(c, semitones, k ? tk(k) : undefined), tk);
  return { ...out, meta: { ...out.meta, key: song.meta.key ? tk(song.meta.key) : undefined } };
}

export function toNashville(song: ParsedSong): ParsedSong {
  return mapChords(song, (c, k) => (k ? chordToNashville(c, k) : c));
}

export function stripChords(song: ParsedSong): ParsedSong {
  return {
    ...song,
    sections: song.sections.map((s) => ({
      ...s,
      lines: s.lines.map((l) => (l.kind === 'lyric' ? { ...l, chords: [] } : l)),
    })),
  };
}

export function hasChords(song: ParsedSong): boolean {
  return song.sections.some((s) => s.lines.some((l) => l.kind === 'lyric' && l.chords.length > 0));
}

/** Segments for inline rendering: each segment = chord (optional) above its text. */
export function toSegments(line: { text: string; chords: ChordAt[] }): { chord: string | null; text: string }[] {
  const chords = [...line.chords].sort((a, b) => a.pos - b.pos);
  if (chords.length === 0) return [{ chord: null, text: line.text }];
  const segs: { chord: string | null; text: string }[] = [];
  if (chords[0]!.pos > 0) segs.push({ chord: null, text: line.text.slice(0, chords[0]!.pos) });
  chords.forEach((c, i) => {
    const end = i + 1 < chords.length ? chords[i + 1]!.pos : line.text.length;
    segs.push({ chord: c.chord, text: line.text.slice(Math.min(c.pos, line.text.length), Math.max(end, c.pos)) });
  });
  return segs;
}

/** Plain-text "chords above lyrics" rendering (for print / .txt export). */
export function toChordOverLyric(line: { text: string; chords: ChordAt[] }): { chords: string; lyrics: string } {
  let chordLine = '';
  for (const c of [...line.chords].sort((a, b) => a.pos - b.pos)) {
    const pos = Math.max(c.pos, chordLine.length > 0 ? chordLine.length + 1 : 0);
    chordLine = chordLine.padEnd(pos, ' ') + c.chord;
  }
  return { chords: chordLine, lyrics: line.text };
}

export function songToPlainText(song: ParsedSong, withChords: boolean): string {
  const out: string[] = [];
  if (song.meta.title) out.push(song.meta.title.toUpperCase(), '');
  for (const s of song.sections) {
    if (!s.unnamed) out.push(`[${s.label}]`);
    for (const l of s.lines) {
      if (l.kind === 'lyric') {
        if (withChords && l.chords.length) out.push(toChordOverLyric(l).chords);
        out.push(l.text);
      } else if (l.kind === 'comment') out.push(`(${l.text})`);
      else if (withChords) out.push(`-- Key change: ${l.key} --`);
    }
    out.push('');
  }
  return out.join('\n').trimEnd() + '\n';
}

/**
 * Editable "chords above lyrics" text (what musicians are used to). Round-trips
 * through importChordsOverLyrics() back into ChordPro.
 */
export function toChordsAboveText(song: ParsedSong): string {
  const out: string[] = [];
  for (const s of song.sections) {
    if (!s.unnamed) out.push(`[${s.label}]`);
    for (const l of s.lines) {
      if (l.kind === 'lyric') {
        if (l.chords.length && !l.text.trim()) {
          // A chord-only line (intro, instrumental) stays in [F] [C] form, so it can't be
          // mistaken for chords over the lyric line below it.
          out.push(l.chords.map((c) => `[${c.chord}]`).join(' '));
        } else if (l.chords.length) {
          out.push(toChordOverLyric(l).chords, l.text);
        } else out.push(l.text);
      } else if (l.kind === 'comment') out.push(`{c: ${l.text}}`);
      else out.push(`{key: ${l.key}}`);
    }
    out.push('');
  }
  return out.join('\n').trimEnd() + '\n';
}

/** Set, replace (or with chord=null remove) the chord at a character position in one lyric line. */
export function setChordAt(song: ParsedSong, sectionIndex: number, lineIndex: number, pos: number, chord: string | null): ParsedSong {
  return {
    ...song,
    sections: song.sections.map((s, si) =>
      si !== sectionIndex
        ? s
        : {
            ...s,
            lines: s.lines.map((l, li) => {
              if (li !== lineIndex || l.kind !== 'lyric') return l;
              const rest = l.chords.filter((c) => c.pos !== pos);
              return { ...l, chords: chord ? [...rest, { pos, chord }].sort((a, b) => a.pos - b.pos) : rest };
            }),
          },
    ),
  };
}

/** Words with their start offsets. */
function words(text: string): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push({ start: m.index, end: m.index + m[0].length });
  return out;
}

/**
 * Copy chord placement from one section onto another with the same line structure
 * (e.g. "copy Verse 1 chords to Verse 2"). Chords are mapped by word index.
 */
export function copyChordsByWord(template: Section, target: Section): Section {
  let ti = 0;
  const lyricTemplates = template.lines.filter((l) => l.kind === 'lyric') as Extract<Line, { kind: 'lyric' }>[];
  const lines = target.lines.map((l): Line => {
    if (l.kind !== 'lyric') return l;
    const tpl = lyricTemplates[ti++];
    if (!tpl || l.chords.length > 0) return l;
    const tw = words(tpl.text);
    const lw = words(l.text);
    const chords: ChordAt[] = tpl.chords.map((c) => {
      const wi = tw.findIndex((w) => c.pos < w.end);
      const w = wi === -1 ? undefined : lw[wi];
      return { chord: c.chord, pos: w ? w.start : l.text.length + 1 };
    });
    chords.sort((a, b) => a.pos - b.pos);
    return { ...l, chords };
  });
  return { ...target, lines };
}

/** For each chord-less verse/chorus, fill chords from the first section of the same type. */
export function fillChordsFromFirst(song: ParsedSong): ParsedSong {
  const firstWithChords = new Map<SectionType, Section>();
  for (const s of song.sections) {
    if (!firstWithChords.has(s.type) && s.lines.some((l) => l.kind === 'lyric' && l.chords.length > 0)) {
      firstWithChords.set(s.type, s);
    }
  }
  return {
    ...song,
    sections: song.sections.map((s) => {
      const tpl = firstWithChords.get(s.type);
      return tpl && tpl !== s ? copyChordsByWord(tpl, s) : s;
    }),
  };
}

export interface ArrangementStep {
  code: string;
  sectionIndex: number;
  repeat: number;
}

/** Resolve "Intro, V1, C, V2, C, B x2, C" into section indexes; defaults to written order. */
export function resolveArrangement(song: ParsedSong, arrangement = song.meta.arrangement): ArrangementStep[] {
  const byCode = new Map(song.sections.map((s, i) => [s.code.toLowerCase(), i]));
  if (!arrangement) return song.sections.map((s, i) => ({ code: s.code, sectionIndex: i, repeat: 1 }));
  const steps: ArrangementStep[] = [];
  for (const raw of arrangement.split(/[,→>]+/)) {
    const m = /^\s*([A-Za-z]+\d*)\s*(?:x\s*(\d+))?\s*$/i.exec(raw);
    if (!m) continue;
    let code = m[1]!.toLowerCase();
    if (code === 'v') code = 'v1';
    const idx = byCode.get(code) ?? byCode.get(code.replace(/1$/, ''));
    if (idx === undefined) continue;
    steps.push({ code: song.sections[idx]!.code, sectionIndex: idx, repeat: m[2] ? Number(m[2]) : 1 });
  }
  return steps.length ? steps : resolveArrangement(song, '');
}

export function lyricLines(section: Section): string[] {
  return section.lines.filter((l) => l.kind === 'lyric').map((l) => (l as { text: string }).text);
}
