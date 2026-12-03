import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Share2, FileDown, Check } from 'lucide-react';
import type { Folder } from '../lib/db';
import { useLibrary } from '../lib/library';
import { QR_LIMIT, encodeSet, packSet, packSong, shareUrl, type SharedSet } from '../lib/share';
import type { SongRecord } from '@psalter/core';
import { Sheet } from '../pages/SongPage';

export function ShareSetSheet({ folder, song, packed: given, onClose }: { folder?: Folder; song?: SongRecord; packed?: SharedSet; onClose: () => void }) {
  const byId = useLibrary((s) => s.byId);
  const packed = useMemo(() => given ?? (song ? packSong(song) : packSet(folder!, byId)), [given, folder, song, byId]);
  const name = packed.name;
  const url = useMemo(() => shareUrl(encodeSet(packed)), [packed]);
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const fits = url.length <= QR_LIMIT;

  useEffect(() => {
    if (!fits) return;
    void QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 1, width: 560, color: { dark: '#0E1726', light: '#FFFFFF' } }).then(setQr);
  }, [url, fits]);

  const file = () => new File([JSON.stringify(packed)], `${name.replace(/[\\/:*?"<>|]+/g, '-')}.psalterset`, { type: 'application/json' });

  return (
    <Sheet title={song ? `Share “${name}”` : given?.library ? 'Share all my songs' : 'Share with your team'} onClose={onClose}>
      <div className="px-3 pb-2 space-y-4">
        {fits ? (
          <div className="text-center">
            <div className="inline-block bg-white p-3 rounded-2xl">{qr ? <img src={qr} alt="QR code for this set" className="w-60 h-60" /> : <div className="w-60 h-60" />}</div>
            <p className="text-sm text-muted mt-3">Bandmates scan this with their phone camera to import {song ? 'this song' : given?.library ? 'all these songs' : 'the songs, keys, order and notes'}. No internet or account needed.</p>
          </div>
        ) : (
          <p className="text-sm text-muted">This is too big for one QR code. Share it as a file instead (Messenger, Bluetooth, email…).</p>
        )}
        <div className="grid grid-cols-2 gap-2">
          {fits && (
            <button className="btn-soft" onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true); }}>
              {copied ? <Check size={18} /> : <Copy size={18} />} {copied ? 'Copied' : 'Copy link'}
            </button>
          )}
          <button
            className="btn-soft"
            onClick={async () => {
              const f = file();
              if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: name }).catch(() => {});
              else if (navigator.share && fits) await navigator.share({ url, title: name }).catch(() => {});
              else {
                const a = document.createElement('a');
                a.href = URL.createObjectURL(f);
                a.download = f.name;
                a.click();
                URL.revokeObjectURL(a.href);
              }
            }}
          >
            <Share2 size={18} /> Share…
          </button>
          <button
            className="btn-soft col-span-2"
            onClick={() => {
              const f = file();
              const a = document.createElement('a');
              a.href = URL.createObjectURL(f);
              a.download = f.name;
              a.click();
              URL.revokeObjectURL(a.href);
            }}
          >
            <FileDown size={18} /> Save .psalterset file
          </button>
        </div>
      </div>
    </Sheet>
  );
}
