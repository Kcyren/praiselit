import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, ListMusic, CalendarDays, ChevronRight, ChevronDown, Check, CalendarPlus, Trash2, FileText, Megaphone, Search, FileUp } from 'lucide-react';
import type { Folder } from '../lib/db';
import { useSets, songItem, weekAfter } from '../lib/sets';
import { useLibrary } from '../lib/library';
import { parseLocalDateTime } from '../lib/church';
import { PageHeader, EmptyState } from '../components/ui';
import { Sheet } from './SongPage';
import { Tip } from '../components/Tip';
import { realLineups } from '../lib/welcomeDeck';

export function formatSchedule(iso?: string): string | undefined {
  const d = parseLocalDateTime(iso);
  if (!d) return undefined;
  return d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export const SERVICE_CHOICES = ['Sunday Service', 'Youth Service', 'Prayer Meeting', 'Midweek Service', 'Special Event'];

const dayKey = (d: Date) => d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate();

/** Today / Coming up / Past (and lineups with no date). */
export function groupLineups(sets: Folder[], now = new Date()) {
  const today: Folder[] = [], upcoming: Folder[] = [], past: Folder[] = [], undated: Folder[] = [];
  const tk = dayKey(now);
  for (const s of realLineups(sets)) {
    const d = parseLocalDateTime(s.scheduledAt);
    if (!d) undated.push(s);
    else if (dayKey(d) === tk) today.push(s);
    else if (d > now) upcoming.push(s);
    else past.push(s);
  }
  const at = (s: Folder) => parseLocalDateTime(s.scheduledAt)?.getTime() ?? 0;
  today.sort((a, b) => at(a) - at(b));
  upcoming.sort((a, b) => at(a) - at(b));
  past.sort((a, b) => at(b) - at(a));
  return { today, upcoming, past, undated };
}

/** "Sunday Service · Great Is Thy Faithfulness" (or just one of them). */
export function lineupTitle(s: Pick<Folder, 'name' | 'service'>): { main: string; sub?: string } {
  const name = s.name?.trim();
  const service = s.service?.trim();
  if (service && name && service !== name) return { main: service, sub: name };
  return { main: service || name || 'Untitled lineup' };
}

export function SetsPage() {
  const { sets, loaded, load, create, updateItems } = useSets();
  const byId = useLibrary((s) => s.byId);
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const addSongId = params.get('add');
  const [creating, setCreating] = useState(params.get('new') === '1');
  const [showPast, setShowPast] = useState(false);
  const [q, setQ] = useState('');

  useEffect(() => {
    if (!loaded) void load();
  }, [loaded, load]);

  const groups = useMemo(() => groupLineups(sets), [sets]);
  const addSong = addSongId ? byId.get(addSongId) : undefined;
  const pastShown = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return groups.past;
    return groups.past.filter((s) => {
      const songs = s.items.map((i) => (i.songId ? byId.get(i.songId)?.title : i.title) ?? '').join(' ');
      return `${s.service ?? ''} ${s.name} ${formatSchedule(s.scheduledAt) ?? ''} ${songs}`.toLowerCase().includes(t);
    });
  }, [groups.past, q, byId]);

  const onAdd = async (id: string) => {
    await updateItems(id, (i) => [...i, songItem(addSongId!)]);
    setParams({});
    nav(`/lineups/${id}`);
  };

  return (
    <div className="max-w-3xl mx-auto pb-10">
      <PageHeader
        title="Lineups"
        subtitle="Songs for each service, then present or lead"
        actions={<button className="btn-primary h-10 px-3" onClick={() => setCreating(true)}><Plus size={18} /> New lineup</button>}
      />

      {addSong && (
        <div className="mx-4 md:mx-8 mb-4 card p-4 border-accent/50">
          <p className="text-sm">Choose a lineup for <b>{addSong.title}</b>:</p>
        </div>
      )}

      <div className="px-4 md:px-8 space-y-6">
        <Tip id="lineups-what" title="What is a lineup?">
          The songs for one service, in order, often <b>3 praise songs</b> then <b>1 worship song</b>.
          Lineups are grouped into <b>Today</b>, <b>Coming up</b> and <b>Past</b>, so you can always look back at what you sang.
          Tap <b>Next week</b> on any lineup to reuse it.
        </Tip>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <Link to="/library/import/ppt?lineup=1" className="card p-3 flex items-center gap-3 hover:border-accent/50">
            <div className="h-10 w-10 icon-tile shrink-0"><FileUp size={18} /></div>
            <div className="min-w-0"><div className="font-semibold text-sm">From a PowerPoint</div><div className="text-xs text-muted truncate">Pastor's slides → songs + lineup</div></div>
          </Link>
          <Link to="/slides" className="card p-3 flex items-center gap-3 hover:border-accent/50">
            <div className="h-10 w-10 icon-tile shrink-0"><FileText size={18} /></div>
            <div className="min-w-0"><div className="font-semibold text-sm">My slide pages</div><div className="text-xs text-muted truncate">Prayer list, offering… reuse anytime</div></div>
          </Link>
          <Link to="/announcements" className="card p-3 flex items-center gap-3 hover:border-accent/50">
            <div className="h-10 w-10 icon-tile shrink-0"><Megaphone size={18} /></div>
            <div className="min-w-0"><div className="font-semibold text-sm">Welcome loop</div><div className="text-xs text-muted truncate">Announcements before the service</div></div>
          </Link>
        </div>
        {loaded && sets.length === 0 ? (
          <EmptyState
            icon={<ListMusic size={28} />}
            title="No lineups yet"
            body="Make a lineup for Sunday: pick the service, the date, then add praise and worship songs."
            action={<button className="btn-primary" onClick={() => setCreating(true)}><Plus size={18} /> Create your first lineup</button>}
          />
        ) : (
          <>
            {groups.today.length > 0 && <SetGroup title="Today" sets={groups.today} addSongId={addSongId} onAdd={onAdd} highlight />}
            {groups.upcoming.length > 0 && <SetGroup title="Coming up" sets={groups.upcoming} addSongId={addSongId} onAdd={onAdd} />}
            {groups.undated.length > 0 && <SetGroup title="No date yet" sets={groups.undated} addSongId={addSongId} onAdd={onAdd} />}
            {groups.past.length > 0 && (
              <section>
                <button className="w-full flex items-center gap-2 px-1 mb-2 text-left" onClick={() => setShowPast((v) => !v)} aria-expanded={showPast}>
                  <h2 className="section-title flex-1">Past lineups ({groups.past.length})</h2>
                  <span className="text-sm text-accent font-medium flex items-center gap-1">{showPast ? 'Hide' : 'Show history'} <ChevronDown size={16} className={showPast ? 'rotate-180' : ''} /></span>
                </button>
                {showPast && (
                  <>
                    {groups.past.length > 4 && (
                      <label className="relative block mb-2">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                        <input className="input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search past lineups (song, date, service)" />
                      </label>
                    )}
                    <SetGroup sets={pastShown} addSongId={addSongId} onAdd={onAdd} dim />
                    {pastShown.length === 0 && <p className="text-sm text-muted px-1">Nothing found.</p>}
                  </>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {creating && (
        <NewLineupSheet
          onClose={() => { setCreating(false); if (params.get('new')) setParams({}); }}
          onCreate={async (v) => {
            const folder = await create(v.name, { service: v.service, scheduledAt: v.when || undefined, items: addSongId ? [songItem(addSongId)] : [] });
            setCreating(false);
            setParams({});
            nav(`/lineups/${folder.id}`);
          }}
        />
      )}
    </div>
  );
}

export function NewLineupSheet({ onClose, onCreate }: { onClose: () => void; onCreate: (v: { service: string; name: string; when: string }) => void }) {
  const [service, setService] = useState(SERVICE_CHOICES[0]!);
  const [custom, setCustom] = useState(false);
  const [name, setName] = useState('');
  const [when, setWhen] = useState(() => weekAfter(undefined));
  return (
    <Sheet title="New lineup" onClose={onClose}>
      <form
        className="px-2 pb-2 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          onCreate({ service: service.trim() || 'Service', name: name.trim(), when });
        }}
      >
        <div>
          <div className="text-sm font-medium mb-1.5">Service</div>
          <div className="flex flex-wrap gap-2">
            {SERVICE_CHOICES.map((c) => (
              <button type="button" key={c} onClick={() => { setService(c); setCustom(false); }} className={`chip h-9 px-3 ${!custom && service === c ? 'chip-on' : ''}`}>{c}</button>
            ))}
            <button type="button" onClick={() => { setCustom(true); setService(''); }} className={`chip h-9 px-3 ${custom ? 'chip-on' : ''}`}>Other…</button>
          </div>
          {custom && <input autoFocus className="input mt-2" value={service} onChange={(e) => setService(e.target.value)} placeholder="e.g. Christmas Service" />}
        </div>
        <label className="block">
          <span className="text-sm font-medium">Title or theme <span className="text-muted font-normal">(optional)</span></span>
          <input className="input mt-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Great Is Thy Faithfulness" />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Date & start time</span>
          <input type="datetime-local" className="input mt-1" value={when} onChange={(e) => setWhen(e.target.value)} />
          <span className="block text-xs text-muted mt-1">Used for Today / Coming up / Past, and to start the slides by themselves.</span>
        </label>
        <button className="btn-primary w-full"><Check size={18} /> Create lineup</button>
      </form>
    </Sheet>
  );
}

function SetGroup({ title, sets, addSongId, onAdd, highlight, dim }: { title?: string; sets: Folder[]; addSongId: string | null; onAdd: (id: string) => void; highlight?: boolean; dim?: boolean }) {
  const byId = useLibrary((s) => s.byId);
  const { duplicate, remove } = useSets();
  const nav = useNavigate();
  return (
    <section>
      {title && <h2 className="section-title mb-2 px-1">{title}</h2>}
      <div className="space-y-2">
        {sets.map((s) => {
          const songs = s.items.filter((i) => i.kind === 'song').map((i) => byId.get(i.songId!)).filter(Boolean);
          const praise = songs.filter((x) => x!.type === 'praise').length;
          const worship = songs.filter((x) => x!.type === 'worship').length;
          const t = lineupTitle(s);
          const content = (
            <>
              <div className={`h-12 w-12 shrink-0 ${highlight ? 'rounded-2xl grid place-items-center bg-accent text-accent-ink' : 'icon-tile'}`}>
                <ListMusic size={22} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate">{t.main}</div>
                {t.sub && <div className="text-sm truncate">{t.sub}</div>}
                <div className="text-sm text-muted flex items-center gap-x-2 flex-wrap">
                  {formatSchedule(s.scheduledAt) && (
                    <span className="flex items-center gap-1"><CalendarDays size={13} />{formatSchedule(s.scheduledAt)}</span>
                  )}
                  <span>{songs.length} song{songs.length === 1 ? '' : 's'}{songs.length ? ` (${praise} praise · ${worship} worship)` : ''}</span>
                </div>
                <div className="text-xs text-muted truncate mt-0.5">{songs.map((x) => x!.title).join(' → ') || 'No songs yet'}</div>
              </div>
              {addSongId ? <span className="btn-primary h-9 px-3 text-sm"><Plus size={16} />Add</span> : <ChevronRight size={20} className="text-muted shrink-0" />}
            </>
          );
          return addSongId ? (
            <button key={s.id} onClick={() => onAdd(s.id)} className="w-full card p-4 flex items-center gap-4 hover:border-accent/50 text-left">{content}</button>
          ) : (
            <div key={s.id} className={`card hover:border-accent/50 transition ${dim ? 'opacity-90' : ''} ${highlight ? 'border-accent/60' : ''}`}>
              <Link to={`/lineups/${s.id}`} className="min-w-0 p-4 pb-2 flex items-center gap-4">{content}</Link>
              <div className="flex gap-1 px-3 pb-2 justify-end">
                <button className="btn-ghost h-9 px-2.5 text-sm" title="Copy the songs into a lineup one week later" onClick={async () => { const c = await duplicate(s.id, { nextWeek: true }); if (c) nav(`/lineups/${c.id}`); }}>
                  <CalendarPlus size={16} /> Next week
                </button>
                <button className="btn-ghost h-9 px-2.5 text-sm hover:text-danger" onClick={() => { if (confirm(`Delete “${t.main}${t.sub ? ` · ${t.sub}` : ''}”? This can't be undone.`)) void remove(s.id); }}>
                  <Trash2 size={16} /> Delete
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
