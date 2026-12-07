import { useEffect, useMemo, useRef, useState } from 'react';
import { useBackCloses } from '../lib/backStack';
import { Search, X, Plus, Check, Undo2 } from 'lucide-react';
import type { SongRecord, SongType } from '@psalter/core';
import { useLibrary } from '../lib/library';
import { KeyPill, TypeBadge } from './ui';

/**
 * Bottom sheet to search and pick songs (multi-add).
 * Every tap says what happened: the row turns green with "Added", a toast names the song,
 * and a tray above Done lists what was added this time (tap a name to take it back out).
 */
export function SongPicker({
  onPick,
  onUnpick,
  inLineup,
  onClose,
  type: initialType,
  title = 'Add songs',
}: {
  onPick: (song: SongRecord) => void;
  /** When given, tapping an added song again removes it. */
  onUnpick?: (song: SongRecord) => void;
  /** Songs already in the lineup before the picker opened (shown with an "In lineup" tag). */
  inLineup?: Set<string>;
  onClose: () => void;
  type?: SongType;
  title?: string;
}) {
  const { songs, byId, index } = useLibrary();
  const [q, setQ] = useState('');
  const [type, setType] = useState<SongType | undefined>(initialType);
  const [added, setAdded] = useState<SongRecord[]>([]);
  const [toast, setToast] = useState<{ text: string; ok: boolean; n: number } | null>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const addedIds = useMemo(() => new Set(added.map((s) => s.id)), [added]);
  const list = useMemo(() => {
    const base = q.trim() ? index.search(q).map((h) => byId.get(h.id)!).filter(Boolean) : songs;
    return base.filter((s) => !type || s.type === type);
  }, [q, type, songs, byId, index]);
  // On phones the keyboard would cover half the list (and the Done button), so only focus search with a mouse.
  const finePointer = typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches;

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const add = (s: SongRecord) => {
    onPick(s);
    setAdded((a) => [...a, s]);
    setToast((t) => ({ text: `Added “${s.title}”`, ok: true, n: (t?.n ?? 0) + 1 }));
    // Show the newest name in the tray.
    requestAnimationFrame(() => trayRef.current?.scrollTo({ left: trayRef.current.scrollWidth, behavior: 'smooth' }));
  };
  const remove = (s: SongRecord) => {
    if (!onUnpick) return;
    onUnpick(s);
    setAdded((a) => a.filter((x) => x.id !== s.id));
    setToast((t) => ({ text: `Removed “${s.title}”`, ok: false, n: (t?.n ?? 0) + 1 }));
  };

  useBackCloses(onClose);
  return (
    <div className="fixed inset-0 z-50 bg-black/50 grid place-items-end sm:place-items-center" onClick={onClose}>
      <div
        className="card relative w-full sm:max-w-lg h-[88dvh] sm:h-[75vh] rounded-b-none sm:rounded-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={title}
      >
        <div className="sm:hidden mx-auto mt-2 h-1.5 w-10 rounded-full bg-line" aria-hidden />
        <div className="px-4 pt-2 sm:pt-4 pb-3 space-y-3 border-b border-line/50">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-lg">{title}</h2>
            <button className="icon-btn -mr-2" onClick={onClose} aria-label="Close"><X size={20} /></button>
          </div>
          <div className="relative">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              autoFocus={finePointer}
              type="search"
              enterKeyHint="search"
              className="input pl-11 h-11"
              placeholder="Title, artist or lyric…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar">
            {([undefined, 'praise', 'worship'] as const).map((t) => (
              <button key={t ?? 'all'} className={`chip h-8 ${type === t ? 'chip-on' : ''}`} onClick={() => setType(t)}>
                {t ? (t === 'praise' ? 'Praise' : 'Worship') : 'All'}
              </button>
            ))}
          </div>
        </div>

        <ul className="flex-1 overflow-y-auto overscroll-contain p-2 space-y-1">
          {list.length === 0 && <li className="text-center text-muted text-sm py-10">No songs match “{q}”.</li>}
          {list.map((s) => {
            const on = addedIds.has(s.id);
            const already = !on && inLineup?.has(s.id);
            return (
              <li key={s.id}>
                <button
                  aria-pressed={on}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition border ${
                    on ? 'bg-ok/10 border-ok/40' : 'border-transparent hover:bg-raised active:bg-raised'
                  }`}
                  onClick={() => (on ? remove(s) : add(s))}
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-medium leading-snug line-clamp-2">{s.title}</div>
                    <div className="flex items-center gap-1.5 mt-0.5 text-sm text-muted min-w-0">
                      <KeyPill k={s.key} className="shrink-0" />
                      {!type && <span className="sm:hidden shrink-0"><TypeBadge type={s.type} /></span>}
                      <span className="truncate">{s.artist}</span>
                      {already && <span className="pill bg-accent/15 text-accent shrink-0">In lineup</span>}
                    </div>
                  </div>
                  <span className="hidden sm:inline-flex shrink-0"><TypeBadge type={s.type} /></span>
                  <span
                    className={`shrink-0 inline-flex items-center gap-1 h-9 px-3 rounded-full text-sm font-semibold transition ${
                      on ? 'bg-ok text-white' : 'bg-accent/15 text-accent'
                    }`}
                  >
                    {on ? <Check size={16} strokeWidth={3} /> : <Plus size={16} strokeWidth={2.5} />}
                    {on ? 'Added' : already ? 'Again' : 'Add'}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {/* "Added …" confirmation, just above the footer. */}
        {toast && (
          <div
            key={toast.n}
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute inset-x-3 z-10 flex justify-center"
            style={{ bottom: added.length ? '8.75rem' : '5rem' }}
          >
            <div
              className={`max-w-full inline-flex items-center gap-2 px-4 py-2.5 rounded-full shadow-lift text-sm font-semibold animate-[ps-zoom-in_.18s_ease-out] ${
                toast.ok ? 'bg-ok text-white' : 'bg-ink text-bg'
              }`}
            >
              {toast.ok ? <Check size={16} strokeWidth={3} className="shrink-0" /> : <Undo2 size={16} className="shrink-0" />}
              <span className="truncate">{toast.text}</span>
            </div>
          </div>
        )}

        <div className="border-t border-line/50 bg-surface/80 safe-bottom">
          {added.length > 0 && (
            <div className="pt-2.5">
              <div className="px-4 flex items-center justify-between text-xs text-muted">
                <span className="font-semibold uppercase tracking-wider">Added to lineup · {added.length}</span>
                {onUnpick && <span>Tap a name to remove</span>}
              </div>
              <div ref={trayRef} className="flex gap-2 overflow-x-auto no-scrollbar px-4 pt-2 pb-0.5">
                {added.map((s, i) => (
                  <button
                    key={s.id}
                    disabled={!onUnpick}
                    onClick={() => remove(s)}
                    className="shrink-0 inline-flex items-center gap-1.5 h-8 pl-2 pr-2.5 rounded-full bg-ok/15 text-ink border border-ok/40 text-sm font-medium max-w-[12rem]"
                  >
                    <span className="h-5 w-5 rounded-full bg-ok text-white text-[0.6875rem] font-bold grid place-items-center shrink-0">{i + 1}</span>
                    <span className="truncate">{s.title}</span>
                    {onUnpick && <X size={14} className="text-muted shrink-0" />}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="p-3">
            <button className={`${added.length ? 'btn-primary' : 'btn-soft'} w-full h-12 text-base`} onClick={onClose}>
              {added.length ? (
                <>
                  <Check size={18} strokeWidth={3} />
                  Done · {added.length} song{added.length === 1 ? '' : 's'} added
                </>
              ) : (
                'Close'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
