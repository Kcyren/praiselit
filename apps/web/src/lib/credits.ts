import type { SongRecord } from '@psalter/core';

/** One-line attribution shown under every song, on slides and in exports. */
export function creditLine(song: Pick<SongRecord, 'artist' | 'year' | 'copyright' | 'ccli'>): string {
  // No songwriter saved: leave the "Words & music:" part out instead of showing it empty.
  const artist = song.artist?.trim();
  const parts = artist ? [`Words & music: ${artist}${song.year ? ` (${song.year})` : ''}`] : [];
  if (song.copyright) parts.push(song.copyright === 'Public Domain' ? 'Public Domain' : `© ${song.copyright.replace(/^©\s*/, '')}`);
  if (song.ccli) parts.push(`CCLI Song #${song.ccli}`);
  return parts.join(' · ');
}

/**
 * Credit for slides: adds the church's CCLI licence number (Church profile) to songs that
 * have a CCLI song number, as CCLI asks churches to show on projected lyrics.
 */
export function slideCredit(song: Pick<SongRecord, 'artist' | 'year' | 'copyright' | 'ccli'>, licence?: string): string {
  const line = creditLine(song);
  return song.ccli && licence ? `${line} · CCLI Licence #${licence}` : line;
}
