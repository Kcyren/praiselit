import { useMemo, useState } from 'react';
import { ArrowRight, Check, ChevronDown } from 'lucide-react';
import { parseKey, transposeKey, type SongRecord } from '@psalter/core';
import type { Folder, FolderItem } from '../lib/db';
import { useLibrary } from '../lib/library';
import { useSets } from '../lib/sets';
import { lineupTitle } from '../pages/SetsPage';
import { Sheet } from '../pages/SongPage';

type Scope = 'one' | 'lineup' | 'all' | 'pick';

/** Semitones as the app keeps them: the short way round, -6 to +5. */
export const near = (t: number) => ((((t + 6) % 12) + 12) % 12) - 6;
const TONICS = Array.from({ length: 12 }, (_, i) => transposeKey('C', i));
/** Major key with the same chords (Bm → D); major keys stay themselves. */
const asMajor = (key: string) => { const k = parseKey(key); return k ? transposeKey('C', k.minor ? k.tonic + 3 : k.tonic) : key; };
/** How far to move a song so its chords are those of `major`. */
const stepsTo = (songKey: string, major: string) => near((parseKey(major)?.tonic ?? 0) - (parseKey(asMajor(songKey))?.tonic ?? 0));

/** The key, shown as a drop-down button. */
export function KeyButton({ label, onClick, className = '' }: { label?: string; onClick: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-haspopup="dialog" aria-label={`Key ${label ?? ''}: choose another key`} className={`inline-flex items-center justify-center gap-0.5 font-mono font-bold hover:text-accent ${className}`}>
      {label} <ChevronDown size={14} className="text-muted shrink-0" />
    </button>
  );
}

/** The twelve keys, with how far each one is from now. */
export function KeyGrid({ songKey, now, value, onPick }: { songKey: string; now: number; value: number; onPick: (t: number) => void }) {
  const tonic = parseKey(songKey)?.tonic ?? 0;
  return (
    <div className="grid grid-cols-4 min-[400px]:grid-cols-6 gap-1.5" role="listbox" aria-label="Key">
      {TONICS.map((_, i) => {
        const t = near(i - tonic), d = near(t - now), on = near(value) === t;
        return (
          <button type="button" key={i} role="option" aria-selected={on} onClick={() => onPick(t)}
            className={`h-12 rounded-xl flex flex-col items-center justify-center leading-none border-2 transition active:scale-95 ${on ? 'bg-accent text-accent-ink border-accent' : 'bg-raised border-transparent hover:border-accent/50'}`}>
            <span className="font-mono font-bold text-base">{transposeKey(songKey, t)}</span>
            <span className={`text-[0.625rem] mt-1 ${on ? 'opacity-80' : 'text-muted'}`}>{d === 0 ? 'now' : `${d > 0 ? '+' : '−'}${Math.abs(d)}`}{t === 0 && d !== 0 ? ' · orig.' : ''}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Pick a key for one song, the whole lineup, every lineup or the songs you tick; nothing changes until you approve. */
export function KeySheet({ folder, item, onClose, onDone }: { folder: Folder; item: FolderItem; onClose: () => void; onDone?: (text: string, changed: Set<string>, key: string) => void }) {
  const byId = useLibrary((s) => s.byId);
  const sets = useSets((s) => s.sets);
  const updateItems = useSets((s) => s.updateItems);
  const song = item.songId ? byId.get(item.songId) : undefined;
  const now = item.transpose ?? 0;
  const [t, setT] = useState(now);
  const [scope, setScope] = useState<Scope>('one');
  const [ticked, setTicked] = useState<Set<string>>(() => new Set([item.uid]));
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => {
    const of = (f: Folder) => f.items.flatMap((i) => { const s = i.songId ? byId.get(i.songId) : undefined; return s ? [{ f, i, s }] : []; });
    return { here: of(folder), others: sets.filter((f) => f.id !== folder.id).map((f) => ({ f, rows: of(f) })).filter((g) => g.rows.length) };
  }, [folder, sets, byId]);
  if (!song) return null;

  const key = transposeKey(song.key, t), major = asMajor(key);
  const all = [...rows.here, ...rows.others.flatMap((g) => g.rows)];
  const chosen = all.filter((r) => (scope === 'one' ? r.i.uid === item.uid && r.f.id === folder.id : scope === 'lineup' ? r.f.id === folder.id : scope === 'all' || ticked.has(r.i.uid)));
  const to = (s: SongRecord, i: FolderItem) => (i.uid === item.uid ? t : stepsTo(s.key, major));
  const changes = chosen.filter((r) => near(r.i.transpose ?? 0) !== near(to(r.s, r.i)));
  const minors = changes.some((r) => r.i.uid !== item.uid && !!parseKey(r.s.key)?.minor !== !!parseKey(song.key)?.minor);

  const approve = async () => {
    setBusy(true);
    const want = new Map(changes.map((r) => [`${r.f.id}/${r.i.uid}`, to(r.s, r.i)]));
    await Promise.all([...new Set(changes.map((r) => r.f.id))].map((id) => updateItems(id, (l) => l.map((i) => (want.has(`${id}/${i.uid}`) ? { ...i, transpose: want.get(`${id}/${i.uid}`)! } : i)))));
    onDone?.(changes.length === 1 ? `${changes[0]!.s.title}: key of ${transposeKey(changes[0]!.s.key, to(changes[0]!.s, changes[0]!.i))}` : `${changes.length} songs changed to ${key}`, new Set(changes.filter((r) => r.f.id === folder.id).map((r) => r.i.uid)), key);
    onClose();
  };

  const row = (r: (typeof all)[number]) => {
    const was = transposeKey(r.s.key, r.i.transpose ?? 0), will = transposeKey(r.s.key, to(r.s, r.i));
    const body = (
      <>
        <span className="flex-1 min-w-0 truncate text-sm">{r.s.title}</span>
        <span className="font-mono font-bold text-sm inline-flex items-center gap-1 shrink-0">{was}{was !== will && <><ArrowRight size={12} className="text-muted" /><span className="text-accent">{will}</span></>}</span>
      </>
    );
    return scope === 'pick' ? (
      <label key={r.f.id + r.i.uid} className="flex items-center gap-3 min-h-11 px-3 rounded-xl hover:bg-raised cursor-pointer">
        <input type="checkbox" className="h-5 w-5 shrink-0 accent-[rgb(var(--accent))]" checked={ticked.has(r.i.uid)} onChange={(e) => setTicked((s) => { const n = new Set(s); if (e.target.checked) n.add(r.i.uid); else n.delete(r.i.uid); return n; })} />
        {body}
      </label>
    ) : <div key={r.f.id + r.i.uid} className="flex items-center gap-3 min-h-9 px-3">{body}</div>;
  };
  const SCOPES: [Scope, string][] = [['one', 'Only this song'], ['lineup', 'This whole lineup'], ['all', 'All lineups'], ['pick', 'Choose songs']];

  return (
    <Sheet title={`Key of “${song.title}”`} onClose={onClose}>
      <div className="px-3 pb-2 space-y-4">
        <KeyGrid songKey={song.key} now={now} value={t} onPick={setT} />
        <div>
          <div className="section-title mb-1.5">Change</div>
          <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Which songs to change">
            {SCOPES.map(([v, label]) => (
              <button type="button" key={v} role="radio" aria-checked={scope === v} onClick={() => setScope(v)}
                className={`h-11 px-2 rounded-xl text-sm font-semibold border-2 ${scope === v ? 'border-accent bg-accent/15 text-accent' : 'border-transparent bg-raised'}`}>{label}</button>
            ))}
          </div>
        </div>
        {scope !== 'one' && (
          <div className="max-h-[32vh] overflow-y-auto rounded-xl border border-line/60 py-1">
            {scope === 'pick' ? (
              <>
                <div className="section-title px-3 pt-2 pb-1">This lineup</div>
                {rows.here.map(row)}
                {rows.others.map((g) => (
                  <details key={g.f.id}>
                    <summary className="px-3 py-2.5 text-sm font-semibold cursor-pointer">{lineupTitle(g.f).main} <span className="text-muted font-normal">· {g.rows.length} songs</span></summary>
                    {g.rows.map(row)}
                  </details>
                ))}
              </>
            ) : changes.length ? changes.map(row) : <p className="px-3 py-2 text-sm text-muted">These songs are already in {key}.</p>}
          </div>
        )}
        {minors && <p className="text-xs text-muted">Minor songs move to the minor key that uses the same chords (D major goes with Bm).</p>}
        <button type="button" className="btn-primary w-full" disabled={!changes.length || busy} onClick={() => void approve()}>
          <Check size={18} /> {!changes.length ? 'Choose another key' : changes.length === 1 ? `Change to ${transposeKey(changes[0]!.s.key, to(changes[0]!.s, changes[0]!.i))}` : `Change ${changes.length} songs to ${key}`}
        </button>
      </div>
    </Sheet>
  );
}
