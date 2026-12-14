import { useMemo, useState } from 'react';
import { Share2 } from 'lucide-react';
import type { SongRecord } from '@psalter/core';
import { packLibrary, packSong } from '../lib/share';
import { Sheet } from '../pages/SongPage';
import { ShareSetSheet } from './ShareSet';
import { SongChecklist } from './SongChecklist';

/** Choose which of my songs to send (some, one filter, or all), then share them as a QR or a file. */
export function ShareSongsSheet({ songs, onClose }: { songs: SongRecord[]; onClose: () => void }) {
  const mine = useMemo(() => songs.filter((s) => s.source === 'mine'), [songs]);
  const [ticked, setTicked] = useState<Set<string>>(() => new Set());
  const [ready, setReady] = useState(false);
  const chosen = useMemo(() => mine.filter((s) => ticked.has(s.id)), [mine, ticked]);
  const packed = useMemo(() => (ready ? (chosen.length === 1 ? packSong(chosen[0]!) : packLibrary(chosen)) : undefined), [ready, chosen]);
  if (packed) return <ShareSetSheet packed={packed} onClose={onClose} />;
  return (
    <Sheet title="Choose songs to share" onClose={onClose}>
      <div className="px-3 pb-2 space-y-3">
        <SongChecklist songs={mine} ticked={ticked} onChange={setTicked} />
        <button type="button" className="btn-primary w-full" disabled={!chosen.length} onClick={() => setReady(true)}>
          <Share2 size={18} /> {chosen.length ? `Share ${chosen.length} song${chosen.length === 1 ? '' : 's'}` : 'Tick the songs to share'}
        </button>
      </div>
    </Sheet>
  );
}
