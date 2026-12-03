/**
 * Backup & restore: everything personal on this device in one file (.psalterbackup):
 * my songs, lineups, favorites, history, play log, slide style, my themes and settings.
 * Official library songs are not included (they download again automatically).
 */
import { compressToUint8Array, decompressFromUint8Array } from 'lz-string';
import { db } from './db';

const SETTINGS_KEY = 'psalter-settings';
// Slide look, saved themes, the hymn-pack switch, church profile and announcements.
const META_KEYS = ['slideStyle', 'myThemes', 'hymns', 'church', 'announcements', 'announceLoop', 'slidePages'];

export interface BackupSummary {
  createdAt: string;
  songs: number;
  lineups: number;
  favorites: number;
  themes: number;
}

interface BackupFile {
  psalterBackup: 1;
  createdAt: string;
  songs: unknown[];
  folders: unknown[];
  favorites: unknown[];
  history: unknown[];
  playLog: unknown[];
  meta: { key: string; value: unknown }[];
  settings: string | null;
}

export async function createBackup(): Promise<{ file: File; summary: BackupSummary }> {
  const [songs, folders, favorites, history, playLog, meta] = await Promise.all([
    db.songs.where('source').equals('mine').toArray(),
    db.folders.toArray(),
    db.favorites.toArray(),
    db.history.toArray(),
    db.playLog.toArray(),
    db.meta.where('key').anyOf(META_KEYS).toArray(),
  ]);
  const createdAt = new Date().toISOString();
  const data: BackupFile = {
    psalterBackup: 1,
    createdAt,
    songs,
    folders,
    favorites,
    history,
    playLog: playLog.map(({ id: _id, ...rest }) => rest),
    meta,
    settings: localStorage.getItem(SETTINGS_KEY),
  };
  const bytes = new Uint8Array(compressToUint8Array(JSON.stringify(data)));
  const date = createdAt.slice(0, 10);
  const file = new File([bytes], `Psalter backup ${date}.psalterbackup`, { type: 'application/octet-stream' });
  const themes = ((meta.find((m) => m.key === 'myThemes')?.value as unknown[]) ?? []).length;
  return { file, summary: { createdAt, songs: songs.length, lineups: folders.length, favorites: favorites.length, themes } };
}

export async function readBackup(file: File): Promise<{ data: BackupFile; summary: BackupSummary }> {
  const text = decompressFromUint8Array(new Uint8Array(await file.arrayBuffer()));
  let data: BackupFile;
  try {
    data = JSON.parse(text ?? '') as BackupFile;
  } catch {
    throw new Error('This file is not a Psalter backup.');
  }
  if (data?.psalterBackup !== 1) throw new Error('This file is not a Psalter backup.');
  const themes = ((data.meta.find((m) => m.key === 'myThemes')?.value as unknown[]) ?? []).length;
  return {
    data,
    summary: { createdAt: data.createdAt, songs: data.songs.length, lineups: data.folders.length, favorites: data.favorites.length, themes },
  };
}

/**
 * merge: keep what's on this device and add/update from the backup (newer edits win).
 * replace: this device becomes exactly the backup.
 */
export async function restoreBackup(data: BackupFile, mode: 'merge' | 'replace'): Promise<void> {
  await db.transaction('rw', [db.songs, db.folders, db.favorites, db.history, db.playLog, db.meta], async () => {
    if (mode === 'replace') {
      await db.songs.where('source').equals('mine').delete();
      await Promise.all([db.folders.clear(), db.favorites.clear(), db.history.clear(), db.playLog.clear()]);
      await db.meta.where('key').anyOf(META_KEYS).delete();
    }
    const newer = async <T extends { id: string; updatedAt?: string }>(table: typeof db.songs | typeof db.folders, rows: T[]) => {
      for (const r of rows) {
        const cur = (await table.get(r.id)) as T | undefined;
        if (!cur || mode === 'replace' || (cur.updatedAt ?? '') <= (r.updatedAt ?? '')) await table.put(r as never);
      }
    };
    await newer(db.songs, data.songs as { id: string; updatedAt?: string }[]);
    await newer(db.folders, data.folders as { id: string; updatedAt?: string }[]);
    await db.favorites.bulkPut(data.favorites as never[]);
    await db.history.bulkPut(data.history as never[]);
    if (mode === 'replace' || (await db.playLog.count()) === 0) await db.playLog.bulkAdd(data.playLog as never[]);
    for (const m of data.meta) {
      if (m.key === 'myThemes' && mode === 'merge') {
        const cur = ((await db.meta.get('myThemes'))?.value as { id: string }[] | undefined) ?? [];
        const incoming = (m.value as { id: string }[]) ?? [];
        await db.meta.put({ key: 'myThemes', value: [...cur, ...incoming.filter((t) => !cur.some((c) => c.id === t.id))] });
      } else await db.meta.put(m);
    }
  });
  if (data.settings && (mode === 'replace' || !localStorage.getItem(SETTINGS_KEY))) localStorage.setItem(SETTINGS_KEY, data.settings);
}
