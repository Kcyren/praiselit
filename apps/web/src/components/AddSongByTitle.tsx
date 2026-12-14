import { useState } from 'react';
import { Music } from 'lucide-react';
import { formatPastedSong, sheetToChordPro, type SongRecord } from '@psalter/core';
import { uid } from '../lib/db';
import { useLibrary } from '../lib/library';
import { Sheet } from '../pages/SongPage';
import { Segmented } from './ui';

/**
 * A song that isn't in the library yet: just a title (words optional). It's saved to My Songs and
 * becomes a title slide right away; lyrics pasted here become its lyric slides.
 */
export function AddSongByTitle({ onClose, onAdded, defaultType = 'praise' }: {
  onClose: () => void;
  onAdded: (song: SongRecord) => void;
  defaultType?: 'praise' | 'worship';
}) {
  const saveMine = useLibrary((s) => s.saveMine);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [type, setType] = useState<'praise' | 'worship'>(defaultType);
  const [language, setLanguage] = useState<'en' | 'tl'>('en');
  const [lyrics, setLyrics] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const add = async () => {
    const t = title.trim();
    if (!t || busy) return;
    setBusy(true);
    try {
      const f = lyrics.trim() ? formatPastedSong(lyrics) : undefined;
      // One title was typed, so all the words belong to it, even when they look like several songs.
      const body = f?.otherSongs ? sheetToChordPro(lyrics) : f?.body ?? '';
      const song: SongRecord = {
        id: `mine-${uid()}`,
        title: t,
        artist: artist.trim(),
        type,
        language,
        key: f?.key ?? 'G',
        body,
        source: 'mine',
        updatedAt: new Date().toISOString(),
      };
      await saveMine(song);
      onAdded(song);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title="Add a song by its title" onClose={onClose}>
      <div className="px-3 pb-2 space-y-3">
        <p className="text-sm text-muted">Not in the library? Type the title. It shows as a title slide now; add the words now or later.</p>
        <label className="block">
          <span className="text-sm font-medium">Title</span>
          <input autoFocus className="input mt-1" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Goodness of God" onKeyDown={(e) => e.key === 'Enter' && void add()} />
        </label>
        <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
          <label className="block">
            <span className="text-sm font-medium">Artist (optional)</span>
            <input className="input mt-1" value={artist} onChange={(e) => setArtist(e.target.value)} placeholder="e.g. Bethel Music" />
          </label>
          <div>
            <span className="text-sm font-medium">Praise or worship?</span>
            <div className="mt-1"><Segmented full value={type} onChange={setType} options={[{ value: 'praise', label: 'Praise' }, { value: 'worship', label: 'Worship' }]} /></div>
          </div>
        </div>
        <div>
          <span className="text-sm font-medium">Language</span>
          <div className="mt-1"><Segmented full value={language} onChange={setLanguage} options={[{ value: 'en', label: 'English' }, { value: 'tl', label: 'Tagalog' }]} /></div>
        </div>
        <label className="block">
          <span className="text-sm font-medium">Lyrics (optional)</span>
          <textarea className="input mt-1 h-36 py-2 text-sm" value={lyrics} onChange={(e) => setLyrics(e.target.value)} placeholder={'Paste or type the words here, or leave empty.\nLabels like “Chorus:” are picked up.'} />
        </label>
        <p className="text-xs text-muted">Saved to My Songs on this device. You need the rights or licence (e.g. CCLI) to project copyrighted songs.</p>
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        <button className="btn-primary w-full" disabled={!title.trim() || busy} onClick={() => void add()}>
          <Music size={18} /> Add song
        </button>
      </div>
    </Sheet>
  );
}
