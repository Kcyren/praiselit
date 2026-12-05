import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Check, Download, FileUp, Loader2, Plus, QrCode, Trash2 } from 'lucide-react';
import { useLibrary } from '../lib/library';

/** "Get the free hymns" offer. Psalter starts empty; this pack is optional. */
export function HymnPackOffer({ compact = false }: { compact?: boolean }) {
  const { hymns, enableHymns, syncing } = useLibrary();
  const [busy, setBusy] = useState(false);
  if (hymns) return null;
  const get = async () => {
    setBusy(true);
    try {
      await enableHymns();
    } finally {
      setBusy(false);
    }
  };
  const working = busy || syncing;
  return (
    <div className={`card ${compact ? 'p-4' : 'p-5 md:p-6'} flex items-start gap-4 border-accent/40`}>
      <div className="h-11 w-11 icon-tile shrink-0"><BookOpen size={20} /></div>
      <div className="flex-1 min-w-0">
        <div className="font-semibold">Free hymn pack</div>
        <p className="text-sm text-muted mt-0.5">
          330 public-domain hymns (Amazing Grace, How Great Thou Art…) with chords and piano play-along. Optional: add them only if you want them.
        </p>
        <button className="btn-primary h-10 px-4 mt-3" onClick={get} disabled={working}>
          {working ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
          {working ? 'Downloading…' : 'Get the free hymns'}
        </button>
        {!navigator.onLine && <p className="text-xs text-muted mt-2">Offline now: you'll get 12 hymns now, the rest arrive when you're online.</p>}
      </div>
    </div>
  );
}

/** Settings row: hymn pack on/off for this device. */
export function HymnPackSetting() {
  const { hymns, songs, removeHymns } = useLibrary();
  const [confirm, setConfirm] = useState(false);
  const count = songs.filter((s) => s.source === 'official').length;
  if (!hymns) return <div className="p-3"><HymnPackOffer compact /></div>;
  return (
    <div className="px-4 py-3.5 space-y-2">
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <div className="font-medium flex items-center gap-2">Free hymn pack <Check size={15} className="text-ok" /></div>
          <div className="text-sm text-muted">{count} public-domain hymns on this device</div>
        </div>
        <button className="btn-soft h-9 px-3 text-sm" onClick={() => setConfirm(true)}><Trash2 size={15} /> Remove</button>
      </div>
      {confirm && (
        <div className="rounded-xl bg-praise/10 p-3 text-sm space-y-2">
          <p>Remove the {count} hymns from this device? <b>Your own songs stay.</b> Lineups that use a hymn will show it as missing until you get the pack again.</p>
          <div className="flex gap-2">
            <button className="btn-primary h-9 px-3" onClick={async () => { await removeHymns(); setConfirm(false); }}>Remove hymns</button>
            <button className="btn-soft h-9 px-3" onClick={() => setConfirm(false)}>Keep them</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** First-run welcome when the library is empty. */
export function EmptyLibraryStart() {
  return (
    <div className="space-y-3">
      <div className="card p-4 sm:p-5 md:p-6">
        <h2 className="font-serif text-lg sm:text-xl font-semibold">Your song library is empty</h2>
        <p className="text-sm text-muted mt-1">
          Psalter is yours to fill. Add the songs your church sings: they stay on this device, work offline, and you can share them with your team.
        </p>
        <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2 mt-4">
          <Link to="/library/import" className="btn-primary"><FileUp size={16} /> Add from files or photo</Link>
          <Link to="/song/new/edit" className="btn-soft"><Plus size={16} /> Type a song</Link>
          <Link to="/import" className="btn-soft"><QrCode size={16} /> Get songs from a friend</Link>
        </div>
      </div>
      <HymnPackOffer />
    </div>
  );
}
