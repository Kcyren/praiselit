import type { SongRecord } from '@psalter/core';

/** One-line attribution shown under every song, on slides and in exports. */
export function creditLine(song: Pick<SongRecord, 'artist' | 'year' | 'copyright' | 'ccli'>): string {
  const parts = [`Words & music: ${song.artist}${song.year ? ` (${song.year})` : ''}`];
  if (song.copyright) parts.push(song.copyright === 'Public Domain' ? 'Public Domain' : `© ${song.copyright.replace(/^©\s*/, '')}`);
  if (song.ccli) parts.push(`CCLI Song #${song.ccli}`);
  return parts.join(' · ');
}
