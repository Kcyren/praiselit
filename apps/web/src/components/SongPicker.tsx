import { useMemo, useState } from 'react';
import { Search, X, Plus, Check } from 'lucide-react';
import type { SongRecord, SongType } from '@psalter/core';
import { useLibrary } from '../lib/library';
import { KeyPill, TypeBadge } from './ui';

/** Bottom sheet to search and pick songs (multi-add). */
export function SongPicker({
  onPick,
  onClose,
  type: initialType,
  title = 'Add songs',
}: {
  onPick: (song: SongRecord) => void;
  onClose: () => void;
  type?: SongType;
  title?: string;
}) {
  const { songs, byId, index } = useLibrary();
  const [q, setQ] = useState('');
  const [type, setType] = useState<SongType | undefined>(initialType);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const list = useMemo(() => {
    const base = q.trim() ? index.search(q).map((h) => byId.get(h.id)!).filter(Boolean) : songs;
    return base.filter((s) => !type || s.type === type);
  }, [q, type, songs, byId, index]);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 grid place-items-end sm:place-items-center" onClick={onClose}>
      <div className="card w-full sm:max-w-lg h-[85vh] sm:h-[75vh] rounded-b-none sm:rounded-2xl flex flex-col safe-bottom" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="p-4 space-y-3 border-b border-line/50">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-lg">{title}</h2>
            <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button>
          </div>
          <div className="relative">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input autoFocus className="input pl-11 h-11" placeholder="Title, artist or lyric…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="flex gap-2">
            {([undefined, 'praise', 'worship'] as const).map((t) => (
              <button key={t ?? 'all'} className={`chip h-8 ${type === t ? 'chip-on' : ''}`} onClick={() => setType(t)}>
                {t ? (t === 'praise' ? 'Praise' : 'Worship') : 'All'}
              </button>
            ))}
          </div>
        </div>
        <ul className="flex-1 overflow-y-auto p-2">
          {list.map((s) => (
            <li key={s.id}>
              <button
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-raised text-left"
                onClick={() => {
                  onPick(s);
                  setAdded((a) => new Set(a).add(s.id));
                }}
              >
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">{s.title}</div>
                  <div className="text-sm text-muted truncate">{s.artist}</div>
                </div>
                <KeyPill k={s.key} />
                <TypeBadge type={s.type} />
                <span className={`h-8 w-8 rounded-full grid place-items-center ${added.has(s.id) ? 'bg-ok/20 text-ok' : 'bg-accent/15 text-accent'}`}>
                  {added.has(s.id) ? <Check size={16} /> : <Plus size={16} />}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="p-3 border-t border-line/50">
          <button className="btn-primary w-full" onClick={onClose}>Done{added.size ? ` (${added.size} added)` : ''}</button>
        </div>
      </div>
    </div>
  );
}
