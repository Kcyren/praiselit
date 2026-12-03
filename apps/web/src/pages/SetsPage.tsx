import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, ListMusic, CalendarDays, ChevronRight, Check } from 'lucide-react';
import { useSets, songItem } from '../lib/sets';
import { useLibrary } from '../lib/library';
import { PageHeader, EmptyState } from '../components/ui';
import { Sheet } from './SongPage';
import { Tip } from '../components/Tip';

export function formatSchedule(iso?: string): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function nextSunday(): string {
  const d = new Date();
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
  d.setHours(9, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function SetsPage() {
  const { sets, loaded, load, create, updateItems } = useSets();
  const byId = useLibrary((s) => s.byId);
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const addSongId = params.get('add');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [when, setWhen] = useState('');

  useEffect(() => {
    if (!loaded) void load();
  }, [loaded, load]);

  const now = new Date().toISOString();
  const upcoming = sets.filter((s) => s.scheduledAt && new Date(s.scheduledAt).toISOString() >= now.slice(0, 10)).sort((a, b) => a.scheduledAt!.localeCompare(b.scheduledAt!));
  const others = sets.filter((s) => !upcoming.includes(s));
  const addSong = addSongId ? byId.get(addSongId) : undefined;

  const startCreate = () => {
    setName(`Sunday Service`);
    setWhen(nextSunday());
    setCreating(true);
  };

  return (
    <div className="max-w-3xl mx-auto pb-10">
      <PageHeader
        title="Lineups"
        subtitle="Plan your praise & worship, then present or go live"
        actions={<button className="btn-primary h-10 px-3" onClick={startCreate}><Plus size={18} /> <span className="hidden sm:inline">New lineup</span></button>}
      />

      {addSong && (
        <div className="mx-4 md:mx-8 mb-4 card p-4 border-accent/50">
          <p className="text-sm">Choose a lineup for <b>{addSong.title}</b>:</p>
        </div>
      )}

      <div className="px-4 md:px-8 space-y-6">
        <Tip id="lineups-what" title="What is a lineup?">
          The songs for one service, in order, usually <b>3 praise songs</b> to lift up and <b>1 worship song</b> to go deeper.
          From a lineup you can <b>Present</b>, open the <b>Guide</b> for musicians, make <b>Slides</b> or <b>Lead</b> the team.
        </Tip>
        {loaded && sets.length === 0 ? (
          <EmptyState
            icon={<ListMusic size={28} />}
            title="No lineups yet"
            body="Create a lineup for Sunday: 3 praises and 1 worship, or any order you like. Drag to arrange, then present it with one tap."
            action={<button className="btn-primary" onClick={startCreate}><Plus size={18} /> Create your first lineup</button>}
          />
        ) : (
          <>
            {upcoming.length > 0 && <SetGroup title="Upcoming" sets={upcoming} addSongId={addSongId} onAdd={async (id) => { await updateItems(id, (i) => [...i, songItem(addSongId!)]); setParams({}); nav(`/lineups/${id}`); }} />}
            {others.length > 0 && <SetGroup title={upcoming.length ? 'Other lineups' : 'Your lineups'} sets={others} addSongId={addSongId} onAdd={async (id) => { await updateItems(id, (i) => [...i, songItem(addSongId!)]); setParams({}); nav(`/lineups/${id}`); }} />}
          </>
        )}
      </div>

      {creating && (
        <Sheet title="New lineup" onClose={() => setCreating(false)}>
          <form
            className="px-2 space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const folder = await create(name.trim() || 'Untitled lineup', {
                scheduledAt: when || undefined,
                items: addSongId ? [songItem(addSongId)] : [],
              });
              setCreating(false);
              setParams({});
              nav(`/lineups/${folder.id}`);
            }}
          >
            <input autoFocus className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, e.g. Sunday Service" />
            <label className="block text-sm text-muted">
              Date & time (optional)
              <input type="datetime-local" className="input mt-1" value={when} onChange={(e) => setWhen(e.target.value)} />
            </label>
            <button className="btn-primary w-full"><Check size={18} /> Create lineup</button>
          </form>
        </Sheet>
      )}
    </div>
  );
}

function SetGroup({ title, sets, addSongId, onAdd }: { title: string; sets: ReturnType<typeof useSets.getState>['sets']; addSongId: string | null; onAdd: (id: string) => void }) {
  const byId = useLibrary((s) => s.byId);
  return (
    <section>
      <h2 className="section-title mb-2 px-1">{title}</h2>
      <div className="space-y-2">
        {sets.map((s) => {
          const songs = s.items.filter((i) => i.kind === 'song').map((i) => byId.get(i.songId!)).filter(Boolean);
          const praise = songs.filter((x) => x!.type === 'praise').length;
          const worship = songs.length - praise;
          const content = (
            <>
              <div className="h-12 w-12 icon-tile shrink-0">
                <ListMusic size={22} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate">{s.name}</div>
                <div className="text-sm text-muted flex items-center gap-2 flex-wrap">
                  {formatSchedule(s.scheduledAt) && (
                    <span className="flex items-center gap-1"><CalendarDays size={13} />{formatSchedule(s.scheduledAt)}</span>
                  )}
                  <span>{praise} praise · {worship} worship</span>
                </div>
                <div className="text-xs text-muted truncate mt-0.5">{songs.map((x) => x!.title).join(' → ') || 'Empty'}</div>
              </div>
              {addSongId ? <span className="btn-primary h-9 px-3 text-sm"><Plus size={16} />Add</span> : <ChevronRight size={20} className="text-muted" />}
            </>
          );
          return addSongId ? (
            <button key={s.id} onClick={() => onAdd(s.id)} className="w-full card p-4 flex items-center gap-4 hover:border-accent/50 text-left">{content}</button>
          ) : (
            <Link key={s.id} to={`/lineups/${s.id}`} className="card p-4 flex items-center gap-4 hover:border-accent/50 transition">{content}</Link>
          );
        })}
      </div>
    </section>
  );
}
