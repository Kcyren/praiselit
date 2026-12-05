/**
 * Bulk "Add songs from files": read sheets → split into songs → sort Praise/Worship → check each
 * against the library (and the other songs in the same batch) → save the chosen ones.
 * Used by My Songs (this device) and by the admin (official library, public domain only).
 */
import {
  fingerprint, guessKey, guessLanguage, guessSongType, matchAgainstLibrary, splitSongSheet, trainTypeModel, typeFromPath,
  type MatchStatus, type SongFingerprint, type SongRecord, type SongType, type TypeModel,
} from '@psalter/core';
import { db, uid } from './db';
import { useLibrary } from './library';
import { readSongFile, type Progress } from './docread';

export type TypeChoice = SongType | 'auto';

export interface Candidate {
  key: string;
  file: string;
  title: string;
  body: string;
  songKey: string;
  type: SongType;
  /** Why it's Praise/Worship ("From folder “Fast Song”"). */
  typeNote?: string;
  /** The automatic sorting couldn't tell: ask the person to check. */
  typeUnsure?: boolean;
  artist: string;
  /** User's own tick; undefined = follow the suggestion (skip duplicates). */
  include?: boolean;
  /** Admin import: the admin confirmed words AND music are public domain. */
  publicDomain?: boolean;
  /** Admin import: who wrote it (words / music / year). */
  credits?: string;
  /** The photo it was read from (to check words and chords against it). */
  sourceImage?: string;
}

export interface Checked extends Candidate {
  status: MatchStatus;
  /** The song this repeats, or the song it's another chord version of. */
  match?: SongRecord;
  /** The match is another song in this same import, not the library. */
  matchInBatch?: boolean;
  sameTitle?: SongRecord;
  included: boolean;
}

export interface FileReport {
  file: string;
  songs: number;
  via?: string;
  error?: string;
}

export interface SourceFile {
  file: File;
  /** Folder path it came from ("Fast Song/GREAT THINGS.docx"), for Praise/Worship hints. */
  path: string;
}

const fileBase = (name: string) => name.replace(/^.*[/\\]/, '').replace(/\.[a-z0-9]+$/i, '');
const READABLE = /\.(pdf|docx|pptx|txt|text|cho|chopro|chordpro|png|jpe?g|webp|bmp|gif)$/i;

/**
 * Files picked one by one, a whole folder, or a .zip (Google Drive downloads folders as .zip,
 * with Google Docs turned into .docx) → the song files inside, with their folder paths.
 */
export async function expandFiles(files: File[]): Promise<SourceFile[]> {
  const out: SourceFile[] = [];
  for (const f of files) {
    const path = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
    if (!/\.zip$/i.test(f.name)) {
      if (READABLE.test(f.name) || f.type.startsWith('image/') || f.type === 'application/pdf') out.push({ file: f, path });
      continue;
    }
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(await f.arrayBuffer());
    const entries = Object.values(zip.files)
      .filter((e) => !e.dir && !/(^|\/)(__MACOSX|\.)/.test(e.name) && READABLE.test(e.name))
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      const blob = await e.async('blob');
      out.push({ file: new File([blob], e.name.split('/').pop()!, { type: blob.type }), path: `${fileBase(f.name)}/${e.name}` });
    }
  }
  return out;
}

/** Learns Praise vs Worship from songs the church already sorted (their own songs first). */
export function libraryTypeModel(songs: SongRecord[]): TypeModel {
  const mine = songs.filter((s) => s.source === 'mine');
  return trainTypeModel(mine.length >= 8 ? mine : songs);
}

function sortType(title: string, body: string, path: string, choice: TypeChoice, model: TypeModel): Pick<Candidate, 'type' | 'typeNote' | 'typeUnsure'> {
  // Folder names only: a file called "Praise and Worship Sunday.pdf" says nothing about each song.
  const folders = path.split(/[/\\]/).slice(0, -1);
  for (const folder of [...folders].reverse()) {
    const t = typeFromPath(folder);
    if (t) return { type: t, typeNote: `From folder “${folder}”` };
  }
  if (choice !== 'auto') return { type: choice };
  const g = guessSongType({ title, body }, model);
  if (g.confidence < 0.65) return { type: g.type, typeUnsure: true, typeNote: 'Not sure: please check' };
  return { type: g.type, typeNote: g.because.length ? `Words like ${g.because.map((w) => `“${w}”`).join(', ')}` : 'Guessed' };
}

/** Read files one by one (big PDFs and photos take a moment each). */
export async function readFiles(
  files: SourceFile[],
  onProgress: (file: string, index: number, label: string, fraction?: number) => void,
  choice: TypeChoice,
  model: TypeModel,
): Promise<{ candidates: Candidate[]; reports: FileReport[] }> {
  const candidates: Candidate[] = [];
  const reports: FileReport[] = [];
  for (const [index, { file: f, path }] of files.entries()) {
    const progress: Progress = (label, fraction) => onProgress(f.name, index, label, fraction);
    try {
      progress('Opening');
      const { text, via } = await readSongFile(f, progress);
      const found = splitSongSheet(text);
      reports.push({ file: path, songs: found.length, via });
      const sourceImage = f.type.startsWith('image/') ? URL.createObjectURL(f) : undefined;
      for (const s of found) {
        candidates.push({ key: uid(), file: f.name, title: s.title, body: s.body, songKey: s.key, artist: '', sourceImage, ...sortType(s.title, s.body, path, choice, model) });
      }
    } catch (e) {
      console.warn('Import failed for', path, e);
      reports.push({ file: path, songs: 0, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return { candidates, reports };
}

/** Songs from pasted text. */
export function fromText(text: string, choice: TypeChoice, model: TypeModel, label = 'Pasted text'): Candidate[] {
  return splitSongSheet(text).map((s) => ({
    key: uid(), file: label, title: s.title, body: s.body, songKey: s.key, artist: '', ...sortType(s.title, s.body, '', choice, model),
  }));
}

const fpCache = new WeakMap<SongRecord, SongFingerprint>();
function fpOf(song: SongRecord): SongFingerprint {
  let fp = fpCache.get(song);
  if (!fp) fpCache.set(song, (fp = fingerprint(song.body)));
  return fp;
}

/** Status of every candidate, in order: earlier songs in the batch count as "already added". */
export function check(candidates: Candidate[], library: SongRecord[]): Checked[] {
  const pool = library.map((song) => ({ song, fp: fpOf(song) }));
  const out: Checked[] = [];
  for (const c of candidates) {
    const m = matchAgainstLibrary(c.body, c.title, pool);
    const matchInBatch = !!m.match && m.match.id.startsWith('batch:');
    const included = c.include ?? m.status !== 'duplicate';
    out.push({ ...c, ...m, matchInBatch, included });
    if (included) {
      const pseudo: SongRecord = { id: `batch:${c.key}`, title: c.title, artist: c.artist, type: c.type, key: c.songKey, body: c.body, source: 'mine', updatedAt: '' };
      pool.push({ song: pseudo, fp: fingerprint(c.body) });
    }
  }
  return out;
}

/** Join a wrongly split song onto the one before it. */
export function mergeIntoPrevious(list: Candidate[], index: number): Candidate[] {
  if (index <= 0) return list;
  const prev = list[index - 1]!;
  const cur = list[index]!;
  const body = `${prev.body.trimEnd()}\n\n${cur.body}`;
  const merged: Candidate = { ...prev, body, songKey: prev.songKey || guessKey(body) };
  return [...list.slice(0, index - 1), merged, ...list.slice(index + 1)];
}

/**
 * Turn the ticked songs into records. Chord versions point at their original (even one added in
 * this same batch). `newId` makes the ids (My Songs: random; admin: from the title).
 */
export function toRecords(list: Checked[], newId: (c: Checked) => string, source: SongRecord['source']): { records: SongRecord[]; versions: number } {
  const now = new Date().toISOString();
  const newIds = new Map<string, string>();
  for (const c of list) if (c.included) newIds.set(`batch:${c.key}`, newId(c));
  /** batch id → the original song it (or the song it versions) belongs to. */
  const rootOf = new Map<string, string>();
  const records: SongRecord[] = [];
  let versions = 0;
  for (const c of list) {
    if (!c.included) continue;
    const rec: SongRecord = {
      id: newIds.get(`batch:${c.key}`)!,
      title: c.title.trim() || 'Untitled song',
      artist: c.artist.trim(),
      type: c.type,
      language: guessLanguage(`${c.title} ${c.body}`),
      key: c.songKey || guessKey(c.body) || 'C',
      body: c.body,
      source,
      updatedAt: now,
    };
    if (c.status === 'variant' && c.match) {
      const base = c.match.variantOf ?? c.match.id;
      const baseId = base.startsWith('batch:') ? rootOf.get(base) : base;
      if (baseId) {
        rec.variantOf = baseId;
        rec.variantName = `Key of ${rec.key} · ${fileBase(c.file)}`;
        versions++;
      }
    }
    rootOf.set(`batch:${c.key}`, rec.variantOf ?? rec.id);
    records.push(rec);
  }
  return { records, versions };
}

/** Save the ticked songs to My Songs on this device. */
export async function saveChecked(list: Checked[]): Promise<{ added: number; versions: number; ids: string[] }> {
  const { records, versions } = toRecords(list, () => `mine-${uid()}`, 'mine');
  await db.songs.bulkPut(records);
  await useLibrary.getState().load();
  return { added: records.length, versions, ids: records.map((r) => r.id) };
}
