import { useRef, useState } from 'react';
import { DatabaseBackup, Download, Upload, Loader2, CheckCircle2 } from 'lucide-react';
import { createBackup, readBackup, restoreBackup, type BackupSummary } from '../lib/backup';
import { InfoDot } from './InfoDot';
import { Sheet } from '../pages/SongPage';

/** Back up everything personal to one file, and restore it on any device (works offline). */
export function BackupCard() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [pending, setPending] = useState<{ data: Awaited<ReturnType<typeof readBackup>>['data']; summary: BackupSummary } | null>(null);

  const backup = async () => {
    setBusy(true);
    setMsg('');
    try {
      const { file, summary } = await createBackup();
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: 'Psalter backup' }).catch(() => {});
      else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        a.click();
        URL.revokeObjectURL(a.href);
      }
      setMsg(`Saved ${summary.songs} songs, ${summary.lineups} lineups, ${summary.favorites} favorites and ${summary.themes} themes.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 icon-tile shrink-0"><DatabaseBackup size={18} /></div>
        <div className="flex-1 text-sm">
          <div className="font-medium flex items-center gap-1.5">
            Backup & restore
            <InfoDot label="About backups">
              One file with <b>your songs, lineups, favorites, history, slide themes and settings</b>. Keep it in Google Drive or send it to
              yourself. On a new phone, tap <b>Restore</b> and pick the file. Works without internet.
            </InfoDot>
          </div>
          <div className="text-muted">Don't lose your songs when you change phones.</div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn-soft" disabled={busy} onClick={backup}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Back up</button>
        <button className="btn-soft" onClick={() => fileRef.current?.click()}><Upload size={16} /> Restore</button>
      </div>
      {msg && <p className="text-xs text-ok flex items-center gap-1.5"><CheckCircle2 size={14} /> {msg}</p>}
      <input ref={fileRef} type="file" accept=".psalterbackup,application/octet-stream" hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        try {
          setPending(await readBackup(f));
        } catch (x) {
          setMsg('');
          alert((x as Error).message);
        }
      }} />
      {pending && (
        <Sheet title="Restore this backup?" onClose={() => setPending(null)}>
          <div className="px-3 pb-3 space-y-3 text-sm">
            <p className="text-muted">
              Backup from {new Date(pending.summary.createdAt).toLocaleString()}: <b className="text-ink">{pending.summary.songs}</b> songs,
              {' '}<b className="text-ink">{pending.summary.lineups}</b> lineups, <b className="text-ink">{pending.summary.favorites}</b> favorites,
              {' '}<b className="text-ink">{pending.summary.themes}</b> themes.
            </p>
            <button className="btn-primary w-full" onClick={async () => { await restoreBackup(pending.data, 'merge'); location.reload(); }}>
              Add to what's on this phone
            </button>
            <button className="btn-soft w-full" onClick={async () => {
              if (confirm('Replace everything on this phone with the backup? Songs and lineups not in the backup will be removed.')) {
                await restoreBackup(pending.data, 'replace');
                location.reload();
              }
            }}>
              Replace this phone with the backup
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
