/**
 * Create home: start a new video or design, pick a template, or open one of your projects.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Film, Smartphone, Square, Image as ImageIcon, FileText, Upload, Copy, Trash2, Search, Clapperboard, Loader2 } from 'lucide-react';
import { FORMATS, newProject, totalDuration, type Project } from '../lib/create/model';
import { templates } from '../lib/create/library';
import { TEMPLATE_CATS } from '../lib/create/templates';
import { renderThumb } from '../lib/create/render';
import { listProjects, saveNewProject, deleteProject, duplicateProject } from '../lib/create/store';
import { importProjectFile } from '../lib/create/export';
import { LazyThumb, MoreButton } from '../components/create/Panels';

const QUICK = [
  { id: 'video', icon: Film }, { id: 'reel', icon: Smartphone }, { id: 'post', icon: Square }, { id: 'portrait', icon: ImageIcon }, { id: 'invite', icon: FileText }, { id: 'flyer', icon: FileText },
];
const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(iso).toLocaleDateString();
};

export function CreatePage() {
  const nav = useNavigate();
  const [list, setList] = useState<Project[] | null>(null);
  const [cat, setCat] = useState<string>('All');
  const [q, setQ] = useState('');
  const [n, setN] = useState(24);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const all = useMemo(() => templates(), []);
  const shown = all.filter((t) => (cat === 'All' || t.cat === cat) && `${t.name} ${t.desc} ${t.theme}`.toLowerCase().includes(q.toLowerCase()));
  const refresh = () => void listProjects().then(setList);
  useEffect(refresh, []);

  const start = async (p: Project) => {
    setBusy(p.id);
    const saved = await saveNewProject(p);
    nav(`/create/${saved.id}`);
  };
  const blank = (fmtId: string) => {
    const f = FORMATS.find((x) => x.id === fmtId)!;
    void start(newProject(f, f.video ? 'Untitled video' : 'Untitled design'));
  };

  return (
    <div className="space-y-6 pb-10">
      {/* banner */}
      <section className="rounded-3xl p-5 sm:p-7 text-white relative overflow-hidden" style={{ background: 'linear-gradient(120deg,#0E7490 0%,#1E1B4B 55%,#3B0764 100%)' }}>
        <div className="flex items-center gap-2 text-white/80 text-sm"><Clapperboard size={18} /> Create</div>
        <h1 className="text-2xl sm:text-3xl font-bold mt-1">Videos, invitations and graphics for your church</h1>
        <p className="text-white/75 text-sm mt-1 max-w-xl">Edit on a timeline with text, stickers, transitions, filters and music, then save it as MP4, PNG or a print-ready file. Everything stays on this device.</p>
        <div className="flex flex-wrap gap-2 mt-4">
          <button type="button" className="h-11 px-5 rounded-xl bg-white text-[#0B1530] font-semibold flex items-center gap-2" onClick={() => blank('post')} title="Posts, invitations, flyers, posters (page editor)"><ImageIcon size={18} /> Create a design</button>
          <button type="button" className="h-11 px-5 rounded-xl bg-white text-[#0B1530] font-semibold flex items-center gap-2" onClick={() => blank('video')} title="Videos and reels (timeline editor)"><Film size={18} /> Create a video</button>
          <button type="button" className="h-11 px-4 rounded-xl bg-white/15 hover:bg-white/25 flex items-center gap-2" onClick={() => file.current?.click()}><Upload size={16} /> Import a project</button>
          <input
            ref={file}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              setErr('');
              try {
                const p = await importProjectFile(f);
                nav(`/create/${p.id}`);
              } catch (x) {
                setErr((x as Error).message || 'Could not open that file.');
              }
            }}
          />
        </div>
        {err && <p className="text-sm text-red-200 mt-2">{err}</p>}
      </section>

      {/* sizes */}
      <section className="space-y-2">
        <h2 className="section-title">Start from a size <span className="normal-case tracking-normal font-normal text-muted">· videos open the timeline editor, everything else the page editor</span></h2>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {QUICK.map(({ id, icon: I }) => {
            const f = FORMATS.find((x) => x.id === id)!;
            return (
              <button type="button" key={id} className="card p-3 text-left hover:ring-2 hover:ring-accent transition" disabled={!!busy} onClick={() => blank(id)}>
                <I size={18} className="text-accent" />
                <div className="text-[13px] font-semibold mt-1.5 leading-tight">{f.name}</div>
                <div className="text-[11px] text-muted">{f.w}×{f.h} · {f.video ? 'Video' : 'Design'}</div>
              </button>
            );
          })}
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">More sizes</summary>
          <div className="flex flex-wrap gap-1.5 mt-2">{FORMATS.filter((f) => !QUICK.some((x) => x.id === f.id)).map((f) => <button type="button" key={f.id} className="chip" onClick={() => blank(f.id)}>{f.name} · {f.w}×{f.h}</button>)}</div>
        </details>
      </section>

      {/* projects */}
      <section className="space-y-2">
        <h2 className="section-title">My projects</h2>
        {list === null ? <Loader2 className="animate-spin text-muted" /> : !list.length ? <p className="text-sm text-muted">No projects yet. Start one above or pick a template.</p> : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {list.map((p) => (
              <div key={p.id} className="group">
                <button type="button" className="block w-full rounded-xl overflow-hidden bg-raised ring-1 ring-line group-hover:ring-accent aspect-video" onClick={() => nav(`/create/${p.id}`)}>
                  {p.thumb ? <img src={p.thumb} alt="" className="w-full h-full object-contain" /> : <Film className="m-auto text-muted" />}
                </button>
                <div className="flex items-start gap-1 mt-1">
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-semibold truncate">{p.name}</div>
                    <div className="text-[11px] text-muted">{p.video ? `${totalDuration(p).toFixed(0)} s · ` : ''}{p.w}×{p.h} · {ago(p.updatedAt)}</div>
                  </div>
                  <button type="button" aria-label="Make a copy" title="Make a copy" className="h-7 w-7 grid place-items-center rounded-md text-muted hover:text-ink hover:bg-raised" onClick={async () => { await duplicateProject(p); refresh(); }}><Copy size={14} /></button>
                  <button type="button" aria-label="Delete" title="Delete" className="h-7 w-7 grid place-items-center rounded-md text-muted hover:text-danger hover:bg-raised" onClick={async () => { if (confirm(`Delete “${p.name}”? This cannot be undone.`)) { await deleteProject(p); refresh(); } }}><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* templates */}
      <section className="space-y-2">
        <div className="flex items-center gap-2 flex-wrap">
          <h2 className="section-title flex-1">Templates <span className="text-muted font-normal">· {all.length}</span></h2>
          <label className="flex items-center gap-2 input h-10 w-full sm:w-64 rounded-xl"><Search size={15} className="text-muted" /><input className="flex-1 bg-transparent outline-none text-sm" placeholder="Search templates" value={q} onChange={(e) => { setQ(e.target.value); setN(24); }} /></label>
        </div>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {['All', ...TEMPLATE_CATS].map((c) => <button type="button" key={c} className={`chip shrink-0 ${cat === c ? 'chip-on' : ''}`} onClick={() => { setCat(c); setN(24); }}>{c}</button>)}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
          {shown.slice(0, n).map((t) => (
            <button type="button" key={t.id} className="text-left group" disabled={!!busy} onClick={() => void start(t.make())}>
              <div className="relative">
                <LazyThumb id={`tpl:${t.id}`} make={() => renderThumb(t.make(), 280)} alt={t.name} contain className="rounded-xl aspect-square ring-1 ring-line group-hover:ring-accent bg-black/80" />
                {FORMATS.find((f) => f.id === t.format)?.video && <span className="absolute top-1.5 left-1.5 text-[10px] px-1.5 py-0.5 rounded bg-black/60 text-white">Video</span>}
              </div>
              <div className="text-[12px] font-semibold mt-1 truncate">{t.name}</div>
              <div className="text-[11px] text-muted truncate">{FORMATS.find((f) => f.id === t.format)?.name}</div>
            </button>
          ))}
        </div>
        {!shown.length && <p className="text-sm text-muted">No templates match.</p>}
        <MoreButton shown={n} total={shown.length} onMore={() => setN((x) => x + 24)} />
      </section>
    </div>
  );
}
