import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { SongRecord } from '@psalter/core';
import { TypeBadge } from './ui';

const plain = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ’'`]/g, '');

/** Songs with tick boxes: filter by Praise, Worship or a tag, search, and tick everything shown in one tap. */
export function SongChecklist({ songs, ticked, onChange }: {
  songs: SongRecord[];
  ticked: Set<string>;
  onChange: (next: Set<string>) => void;
}) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const sorted = useMemo(() => [...songs].sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true })), [songs]);
  const tags = useMemo(() => {
    const n = new Map<string, number>();
    for (const s of songs) for (const t of s.themes ?? []) n.set(t, (n.get(t) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([t]) => t);
  }, [songs]);
  const shown = useMemo(() => {
    const words = plain(q).split(/\s+/).filter(Boolean);
    return sorted.filter((s) => {
      if (filter === 'ticked' ? !ticked.has(s.id) : filter === 'praise' || filter === 'worship' ? s.type !== filter : filter !== 'all' && !s.themes?.includes(filter.slice(1))) return false;
      const hay = words.length ? plain(`${s.title} ${s.artist}`) : '';
      return words.every((w) => hay.includes(w));
    });
  }, [sorted, q, filter, ticked]);
  const allOn = shown.length > 0 && shown.every((s) => ticked.has(s.id));
  const set = (ids: string[], on: boolean) => {
    const next = new Set(ticked);
    for (const id of ids) if (on) next.add(id); else next.delete(id);
    onChange(next);
  };
  const chips: [string, string][] = [['all', 'All'], ['praise', 'Praise'], ['worship', 'Worship'], ...tags.map((t): [string, string] => [`#${t}`, t]), ['ticked', `Chosen (${ticked.size})`]];

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
        <input className="input !pl-11" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title or artist" aria-label="Search songs" />
      </div>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1" role="group" aria-label="Show">
        {chips.map(([v, label]) => (
          <button type="button" key={v} aria-pressed={filter === v} onClick={() => setFilter(v)} className={`chip shrink-0 ${filter === v ? 'chip-on' : ''}`}>{label}</button>
        ))}
      </div>
      <label className="flex items-center gap-3 h-11 px-3 rounded-xl bg-raised font-semibold text-sm cursor-pointer">
        <input type="checkbox" className="h-5 w-5 shrink-0 accent-[rgb(var(--accent))]" checked={allOn} disabled={!shown.length} onChange={() => set(shown.map((s) => s.id), !allOn)} />
        <span className="flex-1">Select all{filter === 'all' && !q ? '' : ' shown'}</span>
        <span className="text-muted font-normal">{shown.length}</span>
      </label>
      <ul className="max-h-[38vh] overflow-y-auto overscroll-contain rounded-xl border border-line/60">
        {shown.map((s) => (
          <li key={s.id}>
            <label className="flex items-center gap-3 min-h-11 px-3 py-1.5 hover:bg-raised cursor-pointer">
              <input type="checkbox" className="h-5 w-5 shrink-0 accent-[rgb(var(--accent))]" checked={ticked.has(s.id)} onChange={(e) => set([s.id], e.target.checked)} />
              <span className="flex-1 min-w-0">
                <span className="block truncate text-sm font-medium">{s.title}</span>
                {s.artist && <span className="block truncate text-xs text-muted">{s.artist}</span>}
              </span>
              <TypeBadge type={s.type} />
            </label>
          </li>
        ))}
        {!shown.length && <li className="p-4 text-sm text-muted text-center">No songs here.</li>}
      </ul>
    </div>
  );
}
