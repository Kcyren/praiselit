import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { AlertCircle, Copy, Share2, FileDown, Check } from 'lucide-react';
import type { Folder } from '../lib/db';
import { useLibrary } from '../lib/library';
import { QR_LIMIT, encodeSet, packSet, packSong, shareUrl, type SharedSet } from '../lib/share';
import { saveFile, shareFile } from '../lib/saveFile';
import type { SongRecord } from '@psalter/core';
import { Sheet } from '../pages/SongPage';

export function ShareSetSheet({ folder, song, packed: given, onClose }: { folder?: Folder; song?: SongRecord; packed?: SharedSet; onClose: () => void }) {
  const byId = useLibrary((s) => s.byId);
  const packed = useMemo(() => given ?? (song ? packSong(song) : packSet(folder!, byId)), [given, folder, song, byId]);
  const name = packed.name;
  const url = useMemo(() => shareUrl(encodeSet(packed)), [packed]);
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState('');
  const run = (f: () => Promise<string | void>) => { setMsg(''); f().then((m) => m && setMsg(m), (e) => setMsg(e instanceof Error ? e.message : String(e))); };
  const fits = url.length <= QR_LIMIT;

  useEffect(() => {
    if (!fits) return;
    void QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 1, width: 560, color: { dark: '#0E1726', light: '#FFFFFF' } }).then(setQr);
  }, [url, fits]);

  const file = () => new File([JSON.stringify(packed)], `${name.replace(/[\\/:*?"<>|]+/g, '-')}.psalterset`, { type: 'application/json' });

  return (
    <Sheet title={song ? `Share “${name}”` : given?.library ? `Share ${given.songs.length} songs` : given?.single ? `Share “${name}”` : 'Share with your team'} onClose={onClose}>
      <div className="px-3 pb-2 space-y-4">
        {fits ? (
          <div className="text-center">
            <div className="inline-block bg-white p-3 rounded-2xl">{qr ? <img src={qr} alt="QR code for this set" className="w-60 h-60" /> : <div className="w-60 h-60" />}</div>
            <p className="text-sm text-muted mt-3">Bandmates scan this with their phone camera to import {song || given?.single ? 'this song' : given?.library ? 'all these songs' : 'the songs, keys, order and notes'}. No internet or account needed.</p>
          </div>
        ) : (
          <p className="text-sm text-muted">Too many for one QR code, so send them as a file (Messenger, Bluetooth, email, USB…). On the other phone or computer, open Psalter, then Library › Receive, and choose the file.</p>
        )}
        <div className={`grid gap-2 ${fits ? 'grid-cols-2' : ''}`}>
          {fits && (
            <button className="btn-soft" onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true); }}>
              {copied ? <Check size={18} /> : <Copy size={18} />} {copied ? 'Copied' : 'Copy link'}
            </button>
          )}
          <button
            className="btn-soft"
            onClick={() => run(async () => {
              const f = file();
              if (await shareFile(f, name)) return;
              if (navigator.share && fits) return void (await navigator.share({ url, title: name }).catch(() => {}));
              await saveFile(f, f.name);
              return 'Saved as a file. Send that file to the other person.';
            })}
          >
            <Share2 size={18} /> Share…
          </button>
          <button
            className="btn-soft col-span-2"
            onClick={() => run(async () => { const f = file(); await saveFile(f, f.name); return 'Saved to your Downloads.'; })}
          >
            <FileDown size={18} /> Save as a file
          </button>
        </div>
        {msg && <p className="text-sm text-muted flex gap-2" role="status"><AlertCircle size={16} className="shrink-0 mt-0.5" /> {msg}</p>}
      </div>
    </Sheet>
  );
}
