import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, FileUp, AlertCircle } from 'lucide-react';
import { fingerprint, matchAgainstLibrary } from '@psalter/core';
import { decodeSet, type SharedSet } from '../lib/share';
import { useLibrary } from '../lib/library';
import { useSets } from '../lib/sets';
import { db, uid } from '../lib/db';
import { PageHeader, EmptyState } from '../components/ui';

/** Opened from a shared link/QR (`/import#data`) or a .psalterset file. */
export function ImportPage() {
  const nav = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<SharedSet | null>(() => decodeSet(location.hash.slice(1)));
  const [bad, setBad] = useState(false);
  const { byId } = useLibrary();
  const create = useSets((s) => s.create);

  useEffect(() => {
    if (location.hash && !data) setBad(true);
  }, [data]);

  const missing = useMemo(
    () => (data ? data.items.filter((i) => i.songId && !byId.has(i.songId) && !data.songs.some((s) => s.id === i.songId)).length : 0),
    [data, byId],
  );

  const [error, setError] = useState('');
  const importNow = () => {
    setError('');
    doImport().catch((e) => setError(e instanceof Error ? e.message : String(e)));
  };
  const doImport = async () => {
    if (!data) return;
    const add: typeof data.songs = [];
    // Personal songs from the sender: keep their ids so the set references resolve; don't overwrite newer local edits.
    // A song this device already has (same words and chords, added separately) isn't added twice:
    // the lineup just points at the copy that's already here.
    const pool = useLibrary.getState().songs.map((song) => ({ song, fp: fingerprint(song.body) }));
    const remap = new Map<string, string>();
    for (const s of data.songs) {
      const existing = await db.songs.get(s.id);
      if (!existing) {
        const m = matchAgainstLibrary(s.body, s.title, pool);
        if (m.status === 'duplicate' && m.match) {
          remap.set(s.id, m.match.id);
          continue;
        }
        pool.push({ song: s, fp: fingerprint(s.body) });
      }
      if (!existing || existing.updatedAt < s.updatedAt) add.push({ ...s, source: s.source === 'official' ? 'official' : 'mine' });
    }
    const items = data.items.map((i) => (i.songId && remap.has(i.songId) ? { ...i, songId: remap.get(i.songId) } : i));
    await useLibrary.getState().saveMany(add);
    if (data.library) {
      history.replaceState(null, '', '/import');
      nav('/library?f=mine', { replace: true });
      return;
    }
    if (data.single && items[0]?.songId) {
      history.replaceState(null, '', '/import');
      nav(`/song/${items[0].songId}`, { replace: true });
      return;
    }
    const folder = await create(data.name, { scheduledAt: data.scheduledAt, items: items.map((i) => ({ ...i, uid: uid() })) });
    history.replaceState(null, '', '/import');
    nav(`/lineups/${folder.id}`, { replace: true });
  };

  return (
    <div className="max-w-xl mx-auto">
      <PageHeader title="Import a lineup" />
      <div className="px-4 md:px-8">
        {data ? (
          <div className="card p-6 space-y-4">
            <div>
              <div className="text-sm text-muted">{data.library ? 'Song collection' : data.single ? 'Song' : 'Lineup'}</div>
              <div className="font-serif text-2xl font-semibold">{data.name}</div>
            </div>
            <ol className="space-y-1 text-sm">
              {data.items.map((i, k) => {
                const s = i.songId ? byId.get(i.songId) ?? data.songs.find((x) => x.id === i.songId) : undefined;
                return <li key={k}>{k + 1}. {i.kind === 'note' ? i.title : s?.title ?? <span className="text-muted">Unknown song</span>}</li>;
              })}
            </ol>
            {data.songs.length > 0 && <p className="text-sm text-muted">Includes {data.songs.length} personal song{data.songs.length > 1 ? 's' : ''} from the sender.</p>}
            {missing > 0 && (
              <p className="text-sm text-praise flex gap-2"><AlertCircle size={16} className="shrink-0 mt-0.5" /> {missing} song(s) aren't in your library yet. Ask your friend to share it again from the newest Psalter, or get the free hymn pack in Settings.</p>
            )}
            {error && <p className="text-sm text-danger" role="alert">{error}</p>}
            <button className="btn-primary w-full" onClick={importNow}><Download size={18} /> {data.library ? `Add ${data.songs.length} songs to My Songs` : data.single ? 'Add this song' : 'Import to my lineups'}</button>
          </div>
        ) : (
          <EmptyState
            icon={<FileUp size={28} />}
            title={bad ? 'This link looks incomplete' : 'Open a shared set'}
            body="Scan a teammate's QR code with your camera, or open a .psalterset file."
            action={<button className="btn-primary" onClick={() => fileRef.current?.click()}><FileUp size={18} /> Choose file</button>}
          />
        )}
        <input
          ref={fileRef}
          type="file"
          accept=".psalterset,application/json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              const parsed = JSON.parse(await f.text()) as SharedSet;
              if (parsed.v === 1) setData(parsed);
              else setBad(true);
            } catch {
              setBad(true);
            }
          }}
        />
      </div>
    </div>
  );
}
