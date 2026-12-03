/**
 * Bulk "Add songs from files": read sheets → split into songs → check each against the library
 * (and against the other songs in the same batch) → save the chosen ones to My Songs on this device.
 */
import {
  fingerprint, guessKey, matchAgainstLibrary, splitSongSheet,
  type MatchStatus, type SongFingerprint, type SongRecord, type SongType,
} from '@psalter/core';
import { db, uid } from './db';
import { useLibrary } from './library';
import { readSongFile, type Progress } from './docread';

export interface Candidate {
  key: string;
  file: string;
  title: string;
  body: string;
  songKey: string;
  type: SongType;
  artist: string;
  /** User's own tick; undefined = follow the suggestion (skip duplicates). */
  include?: boolean;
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

const fileBase = (name: string) => name.replace(/\.[a-z0-9]+$/i, '');

/** Read files one by one (big PDFs and photos take a moment each). */
export async function readFiles(
  files: File[],
  onProgress: (file: string, label: string, fraction?: number) => void,
  type: SongType,
): Promise<{ candidates: Candidate[]; reports: FileReport[] }> {
  const candidates: Candidate[] = [];
  const reports: FileReport[] = [];
  for (const f of files) {
    const progress: Progress = (label, fraction) => onProgress(f.name, label, fraction);
    try {
      progress('Opening');
      const { text, via } = await readSongFile(f, progress);
      const found = splitSongSheet(text);
      reports.push({ file: f.name, songs: found.length, via });
      for (const s of found) candidates.push({ key: uid(), file: f.name, title: s.title, body: s.body, songKey: s.key, type, artist: '' });
    } catch (e) {
      console.warn('Import failed for', f.name, e);
      reports.push({ file: f.name, songs: 0, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return { candidates, reports };
}

/** Songs from pasted text. */
export function fromText(text: string, type: SongType, label = 'Pasted text'): Candidate[] {
  return splitSongSheet(text).map((s) => ({ key: uid(), file: label, title: s.title, body: s.body, songKey: s.key, type, artist: '' }));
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

/** Save the ticked songs. Chord versions point at their original (even one added in this same batch). */
export async function saveChecked(list: Checked[]): Promise<{ added: number; versions: number; ids: string[] }> {
  const now = new Date().toISOString();
  const newIds = new Map<string, string>();
  for (const c of list) if (c.included) newIds.set(`batch:${c.key}`, `mine-${uid()}`);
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
      key: c.songKey || guessKey(c.body) || 'C',
      body: c.body,
      source: 'mine',
      updatedAt: now,
    };
    if (c.status === 'variant' && c.match) {
      const base = c.match.variantOf ?? c.match.id;
      const baseId = base.startsWith('batch:') ? rootOf.get(base) : base;
      if (baseId) {
        rec.variantOf = baseId;
        rec.variantName = `${rec.key ? `Key of ${rec.key} · ` : ''}${fileBase(c.file)}`;
        versions++;
      }
    }
    rootOf.set(`batch:${c.key}`, rec.variantOf ?? rec.id);
    records.push(rec);
  }
  await db.songs.bulkPut(records);
  await useLibrary.getState().load();
  return { added: records.length, versions, ids: records.map((r) => r.id) };
}
