import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LogOut, Music, Inbox, Image as ImageIcon, Plus, Search, Save, Trash2, ShieldCheck, ShieldAlert, ShieldQuestion, Link2,
  Loader2, Check, X, ExternalLink, ArrowLeft, Database, Upload,
} from 'lucide-react';
import {
  ALL_MAJOR_KEYS, ALL_MINOR_KEYS, parseChordPro, sheetToChordPro, toChordsAboveText,
} from '@psalter/core';
import {
  deleteBackground, deleteSong, getSession, isAdmin, listBackgrounds, listRequests, listSongs, saveSong, setRequestStatus,
  signIn, signOut, signUp, slugify, uploadBackground, type AdminSong, type Background, type RightsStatus, type SongRequest,
} from '../lib/admin';
import { supabaseConfigured } from '../lib/supabase';
import { compressImage } from '../lib/sets';
import { ChordChart } from '../components/ChordChart';
import { LogoMark } from '../components/Logo';
import { Segmented } from '../components/ui';
import { AdminImport } from './AdminImport';

type Tab = 'songs' | 'requests' | 'backgrounds';

export function AdminPage() {
  const [state, setState] = useState<'loading' | 'login' | 'denied' | 'ok'>('loading');
  const [email, setEmail] = useState('');
  const [tab, setTab] = useState<Tab>('songs');

  const check = async () => {
    try {
      const s = await getSession();
      if (!s) return setState('login');
      setEmail(s.user.email ?? '');
      setState((await isAdmin()) ? 'ok' : 'denied');
    } catch {
      setState('login');
    }
  };
  useEffect(() => {
    if (supabaseConfigured) void check();
  }, []);

  if (!supabaseConfigured) return <SetupGuide />;
  if (state === 'loading') return <Center><Loader2 className="animate-spin text-accent" /></Center>;
  if (state === 'login') return <Login onDone={check} />;
  if (state === 'denied') return <MakeAdmin email={email} onCheck={check} onSignOut={async () => { await signOut(); setState('login'); }} />;

  return (
    <div className="min-h-screen md:flex">
      <aside className="md:w-60 shrink-0 border-b md:border-b-0 md:border-r border-line/60 bg-surface/50 md:h-screen md:sticky md:top-0 flex md:flex-col">
        <div className="p-4 md:p-5 flex items-center gap-3">
          <LogoMark size={32} />
          <div className="leading-tight hidden md:block">
            <div className="font-serif font-semibold">Psalter</div>
            <div className="text-[0.6875rem] uppercase tracking-wider text-muted">Admin</div>
          </div>
        </div>
        <nav className="flex md:flex-col gap-1 px-2 md:px-3 flex-1 items-center md:items-stretch overflow-x-auto">
          {([['songs', 'Songs', Music], ['requests', 'Requests', Inbox], ['backgrounds', 'Backgrounds', ImageIcon]] as const).map(([v, label, Icon]) => (
            <button key={v} onClick={() => setTab(v)} className={`flex items-center gap-2.5 h-10 px-3 rounded-xl text-sm font-medium whitespace-nowrap ${tab === v ? 'bg-accent/15 text-accent' : 'text-muted hover:text-ink hover:bg-raised'}`}>
              <Icon size={18} /> {label}
            </button>
          ))}
        </nav>
        <div className="p-2 md:p-4 md:space-y-2 flex md:block items-center gap-2">
          <div className="text-xs text-muted truncate hidden md:block">{email}</div>
          <Link to="/" className="btn-ghost h-9 text-sm px-2"><ArrowLeft size={16} /><span className="hidden md:inline">Public app</span></Link>
          <button className="btn-ghost h-9 text-sm px-2" onClick={async () => { await signOut(); setState('login'); }}><LogOut size={16} /><span className="hidden md:inline">Sign out</span></button>
        </div>
      </aside>
      <main className="flex-1 min-w-0 p-4 md:p-8">
        {tab === 'songs' && <SongsAdmin verifier={email} />}
        {tab === 'requests' && <RequestsAdmin verifier={email} />}
        {tab === 'backgrounds' && <BackgroundsAdmin />}
      </main>
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen grid place-items-center p-4">{children}</div>;
}

function SetupGuide() {
  return (
    <div className="max-w-2xl mx-auto p-6 md:p-10 space-y-5">
      <div className="flex items-center gap-3"><Database className="text-accent" /><h1 className="font-serif text-3xl font-semibold">Connect the admin to Supabase</h1></div>
      <p className="text-muted">The public app works offline with the built-in hymns. To manage the official library, connect your free Supabase project:</p>
      <ol className="card p-6 space-y-3 list-decimal pl-10 text-sm leading-relaxed">
        <li>Create a project at supabase.com (free plan).</li>
        <li>In <b>SQL Editor</b>, run <code>supabase/migrations/0001_init.sql</code>, <code>0002_rights_and_packs.sql</code>, <code>0003_grants.sql</code>, then <code>supabase/seed.sql</code>.</li>
        <li>Copy <b>Project URL</b> and <b>anon public key</b> (Settings → API) into <code>.env.local</code> (project root):
          <pre className="mt-2 rounded-lg bg-raised p-3 text-xs overflow-x-auto">VITE_SUPABASE_URL=https://xxxx.supabase.co{'\n'}VITE_SUPABASE_ANON_KEY=eyJ...{'\n'}VITE_CONTACT_EMAIL=you@example.com</pre>
        </li>
        <li>Restart the dev server and open <code>/admin</code> again. Create your admin account there and follow the 2 steps shown.</li>
      </ol>
    </div>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Center>
      <form
        className="card p-8 w-full max-w-sm space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr('');
          setInfo('');
          try {
            if (mode === 'signup') {
              const { needsConfirm } = await signUp(email, password);
              if (needsConfirm) {
                setInfo('Account created! Check your email inbox for a confirmation link, click it, then come back and sign in.');
                setMode('signin');
                return;
              }
            } else {
              await signIn(email, password);
            }
            onDone();
          } catch (x) {
            const m = (x as Error).message;
            setErr(/email not confirmed/i.test(m) ? 'Please confirm your email first. Check your inbox for the link from Supabase.' : m);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="text-center">
          <div className="flex justify-center"><LogoMark size={48} /></div>
          <h1 className="font-serif text-2xl font-semibold mt-3">{mode === 'signin' ? 'Psalter Admin' : 'Create admin account'}</h1>
          <p className="text-sm text-muted">{mode === 'signin' ? 'Sign in to manage the official library' : 'Step 1 of 2: make your login'}</p>
        </div>
        <input className="input" type="email" autoComplete="username" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="input" type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} minLength={8} placeholder={mode === 'signin' ? 'Password' : 'Choose a password (8+ characters)'} value={password} onChange={(e) => setPassword(e.target.value)} required />
        {err && <p className="text-danger text-sm">{err}</p>}
        {info && <p className="text-ok text-sm">{info}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? <Loader2 size={18} className="animate-spin" /> : null} {mode === 'signin' ? 'Sign in' : 'Create account'}</button>
        <button type="button" className="btn-ghost w-full text-sm" onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setErr(''); setInfo(''); }}>
          {mode === 'signin' ? 'First time? Create an admin account' : 'I already have an account, sign in'}
        </button>
      </form>
    </Center>
  );
}

/** Signed in but not yet an admin: show the exact SQL (with their email filled in) to promote themselves. */
function MakeAdmin({ email, onCheck, onSignOut }: { email: string; onCheck: () => void; onSignOut: () => void }) {
  const [copied, setCopied] = useState(false);
  const sql = `insert into public.admins (user_id)\nselect id from auth.users where email = '${email.replace(/'/g, "''")}'\non conflict (user_id) do nothing;`;
  return (
    <Center>
      <div className="card p-6 md:p-8 w-full max-w-xl space-y-5">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 icon-tile"><ShieldCheck size={22} /></div>
          <div>
            <h1 className="font-serif text-2xl font-semibold">Step 2 of 2: make yourself admin</h1>
            <p className="text-sm text-muted">You're signed in as <b className="text-ink">{email}</b>. For safety, only the database owner can grant admin rights.</p>
          </div>
        </div>
        <ol className="space-y-4 text-sm">
          <li className="flex gap-3">
            <span className="h-6 w-6 shrink-0 rounded-full bg-raised text-xs font-bold grid place-items-center">1</span>
            <span>Open <b>supabase.com</b> → your project → <b>SQL Editor</b> → <b>New query</b>.</span>
          </li>
          <li className="flex gap-3">
            <span className="h-6 w-6 shrink-0 rounded-full bg-raised text-xs font-bold grid place-items-center">2</span>
            <div className="flex-1 min-w-0 space-y-2">
              <span>Copy this and paste it there (your email is already filled in):</span>
              <pre className="rounded-xl bg-raised p-3 text-xs font-mono whitespace-pre-wrap break-all border border-line/60">{sql}</pre>
              <button className="btn-soft h-9 text-sm" onClick={async () => { await navigator.clipboard.writeText(sql); setCopied(true); }}>
                {copied ? <Check size={16} /> : null} {copied ? 'Copied!' : 'Copy SQL'}
              </button>
            </div>
          </li>
          <li className="flex gap-3">
            <span className="h-6 w-6 shrink-0 rounded-full bg-raised text-xs font-bold grid place-items-center">3</span>
            <span>Click <b>Run</b>. It should say “Success”. Then come back and press the button below.</span>
          </li>
        </ol>
        <div className="flex gap-2">
          <button className="btn-primary flex-1" onClick={onCheck}><Check size={18} /> I ran it, open the admin</button>
          <button className="btn-ghost" onClick={onSignOut}><LogOut size={16} /> Sign out</button>
        </div>
      </div>
    </Center>
  );
}

// ------------------------------ Songs ------------------------------

const RIGHTS: Record<RightsStatus, { label: string; cls: string; icon: React.ReactNode; help: string }> = {
  unverified: { label: 'Unverified', cls: 'bg-danger/15 text-danger', icon: <ShieldQuestion size={13} />, help: 'Hidden from the public until verified.' },
  public_domain: { label: 'Public domain', cls: 'bg-ok/15 text-ok', icon: <ShieldCheck size={13} />, help: 'Words AND music are out of copyright (check translation/arrangement too).' },
  permission: { label: 'Permission', cls: 'bg-worship/15 text-worship', icon: <ShieldCheck size={13} />, help: 'Rights holder gave written permission. Record who and when.' },
  link_only: { label: 'Link only', cls: 'bg-raised text-muted', icon: <Link2 size={13} />, help: 'Metadata + official link only: do NOT include copyrighted lyrics.' },
};

function blankSong(): AdminSong {
  return {
    id: '', title: '', artist: '', type: 'praise', key: 'G', body: '{verse 1}\n', source: 'official', updatedAt: '', status: 'draft', rightsStatus: 'unverified',
  };
}

function SongsAdmin({ verifier }: { verifier: string }) {
  const [songs, setSongs] = useState<AdminSong[] | null>(null);
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<AdminSong | null>(null);
  const [importing, setImporting] = useState(false);
  const [err, setErr] = useState('');
  const reload = () => listSongs().then(setSongs).catch((e) => setErr(e.message));
  useEffect(() => void reload(), []);

  const filtered = useMemo(() => (songs ?? []).filter((s) => `${s.title} ${s.artist}`.toLowerCase().includes(q.toLowerCase())), [songs, q]);
  if (importing && songs) return <AdminImport songs={songs} verifier={verifier} onClose={(changed) => { setImporting(false); if (changed) void reload(); }} />;
  if (editing) return <SongEditor initial={editing} verifier={verifier} onClose={(changed) => { setEditing(null); if (changed) void reload(); }} />;

  const unverified = (songs ?? []).filter((s) => s.rightsStatus === 'unverified').length;
  return (
    <div className="max-w-6xl space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="font-serif text-3xl font-semibold flex-1">Songs</h1>
        <button className="btn-soft" disabled={!songs} onClick={() => setImporting(true)}><Upload size={18} /> Import public-domain songs</button>
        <button className="btn-primary" onClick={() => setEditing(blankSong())}><Plus size={18} /> New song</button>
      </div>
      {unverified > 0 && <p className="text-sm text-danger flex items-center gap-2"><ShieldAlert size={16} /> {unverified} song(s) need rights verification before they appear publicly.</p>}
      <div className="relative max-w-md">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
        <input className="input pl-11 h-11" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {err && <p className="text-danger text-sm">{err}</p>}
      {!songs ? <Loader2 className="animate-spin text-accent" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted border-b border-line/60">
              <tr>{['Title', 'Artist', 'Type', 'Key', 'Status', 'Rights', 'Updated'].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id} onClick={() => setEditing(s)} className="border-b border-line/30 hover:bg-raised/60 cursor-pointer">
                  <td className="px-4 py-3 font-medium">{s.title}</td>
                  <td className="px-4 py-3 text-muted">{s.artist}</td>
                  <td className="px-4 py-3 capitalize">{s.type}</td>
                  <td className="px-4 py-3 font-mono">{s.key}</td>
                  <td className="px-4 py-3"><span className={`pill ${s.status === 'published' ? 'bg-ok/15 text-ok' : 'bg-raised text-muted'}`}>{s.status}</span></td>
                  <td className="px-4 py-3"><span className={`pill gap-1 ${RIGHTS[s.rightsStatus].cls}`}>{RIGHTS[s.rightsStatus].icon}{RIGHTS[s.rightsStatus].label}</span></td>
                  <td className="px-4 py-3 text-muted whitespace-nowrap">{new Date(s.updatedAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function SongEditor({ initial, verifier, onClose }: { initial: AdminSong; verifier: string; onClose: (changed: boolean) => void }) {
  const [s, setS] = useState<AdminSong>(initial);
  const [above, setAbove] = useState(() => toChordsAboveText(parseChordPro(initial.body)));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const isNew = !initial.id;
  const up = <K extends keyof AdminSong>(k: K, v: AdminSong[K]) => setS((x) => ({ ...x, [k]: v }));
  const list = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);
  const parsed = useMemo(() => parseChordPro(s.body), [s.body]);
  const linkOnlyWithLyrics = s.rightsStatus === 'link_only' && parsed.sections.some((x) => x.lines.length > 0);

  const save = async () => {
    setErr('');
    if (!s.title.trim()) return setErr('Title is required.');
    if (s.status === 'published' && s.rightsStatus === 'unverified') return setErr('Verify the rights before publishing.');
    if (s.rightsStatus === 'permission' && !s.permissionFrom?.trim()) return setErr('Record who gave permission.');
    if (linkOnlyWithLyrics) return setErr('Link-only songs must not contain lyrics. Clear the lyrics or change the rights status.');
    setBusy(true);
    try {
      await saveSong({ ...s, id: s.id || slugify(s.title) }, verifier);
      onClose(true);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl space-y-5 pb-24">
      <div className="flex items-center gap-3">
        <button className="icon-btn" onClick={() => onClose(false)} aria-label="Back"><ArrowLeft size={20} /></button>
        <h1 className="font-serif text-2xl font-semibold flex-1 truncate">{isNew ? 'New song' : s.title}</h1>
        {!isNew && (
          <button className="btn-ghost text-danger" onClick={async () => { if (confirm(`Delete “${s.title}” from the official library?`)) { await deleteSong(s.id); onClose(true); } }}>
            <Trash2 size={16} /> Delete
          </button>
        )}
      </div>

      <div className="grid lg:grid-cols-[380px_1fr] gap-6">
        <div className="space-y-3">
          <F label="Title"><input className="input" value={s.title} onChange={(e) => up('title', e.target.value)} /></F>
          <F label="Songwriter / artist"><input className="input" value={s.artist} onChange={(e) => up('artist', e.target.value)} /></F>
          <div className="grid grid-cols-2 gap-3">
            <F label="Type"><Segmented size="sm" value={s.type} onChange={(v) => up('type', v)} options={[{ value: 'praise', label: 'Praise' }, { value: 'worship', label: 'Worship' }]} /></F>
            <F label="Key">
              <select className="input h-10" value={s.key} onChange={(e) => up('key', e.target.value)}>
                <optgroup label="Major">{ALL_MAJOR_KEYS.map((k) => <option key={k}>{k}</option>)}</optgroup>
                <optgroup label="Minor">{ALL_MINOR_KEYS.map((k) => <option key={k}>{k}</option>)}</optgroup>
              </select>
            </F>
            <F label="Tempo"><input className="input h-10" type="number" value={s.tempo ?? ''} onChange={(e) => up('tempo', e.target.value ? Number(e.target.value) : undefined)} /></F>
            <F label="Time"><input className="input h-10" value={s.timeSig ?? ''} onChange={(e) => up('timeSig', e.target.value || undefined)} placeholder="4/4" /></F>
            <F label="Year"><input className="input h-10" type="number" value={s.year ?? ''} onChange={(e) => up('year', e.target.value ? Number(e.target.value) : undefined)} /></F>
            <F label="CCLI #"><input className="input h-10" value={s.ccli ?? ''} onChange={(e) => up('ccli', e.target.value || undefined)} /></F>
          </div>
          <F label="Copyright line"><input className="input h-10" value={s.copyright ?? ''} onChange={(e) => up('copyright', e.target.value || undefined)} placeholder="Public Domain / © 2021 Publisher" /></F>
          <F label="Themes"><input className="input h-10" value={(s.themes ?? []).join(', ')} onChange={(e) => up('themes', list(e.target.value))} /></F>
          <F label="Scripture"><input className="input h-10" value={(s.scripture ?? []).join(', ')} onChange={(e) => up('scripture', list(e.target.value))} /></F>
          <F label="Other titles / aliases"><input className="input h-10" value={(s.aliases ?? []).join(', ')} onChange={(e) => up('aliases', list(e.target.value))} /></F>
          <F label="Arrangement"><input className="input h-10" value={s.arrangement ?? ''} onChange={(e) => up('arrangement', e.target.value || undefined)} placeholder="V1, C, V2, C, B, C" /></F>
          <F label="Official YouTube link"><input className="input h-10" value={s.youtubeUrl ?? ''} onChange={(e) => up('youtubeUrl', e.target.value || undefined)} /></F>

          {/* Rights checklist */}
          <div className="card p-4 space-y-3 border-accent/40">
            <div className="font-semibold flex items-center gap-2"><ShieldCheck size={18} className="text-accent" /> Rights verification</div>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(RIGHTS) as RightsStatus[]).map((r) => (
                <button key={r} onClick={() => up('rightsStatus', r)} className={`rounded-xl p-2 text-left text-xs border-2 ${s.rightsStatus === r ? 'border-accent' : 'border-line/50'}`}>
                  <span className={`pill gap-1 ${RIGHTS[r].cls}`}>{RIGHTS[r].icon}{RIGHTS[r].label}</span>
                  <div className="text-muted mt-1">{RIGHTS[r].help}</div>
                </button>
              ))}
            </div>
            {s.rightsStatus === 'permission' && <input className="input h-10 text-sm" placeholder="Permission from (name, email, date)" value={s.permissionFrom ?? ''} onChange={(e) => up('permissionFrom', e.target.value || undefined)} />}
            <textarea className="w-full rounded-xl bg-raised p-3 text-sm outline-none" rows={3} placeholder="Evidence: e.g. Words 1779 (John Newton, d. 1807). Tune NEW BRITAIN 1829. Chord chart written by our team."
              value={s.rightsNote ?? ''} onChange={(e) => up('rightsNote', e.target.value || undefined)} />
            {s.verifiedAt && <p className="text-xs text-muted">Verified by {s.verifiedBy} on {new Date(s.verifiedAt).toLocaleDateString()}</p>}
          </div>
          <F label="Visibility"><Segmented value={s.status} onChange={(v) => up('status', v)} options={[{ value: 'draft', label: 'Draft' }, { value: 'published', label: 'Published' }]} /></F>
        </div>

        <div className="space-y-3 min-w-0">
          <div className="grid md:grid-cols-2 gap-3">
            <div>
              <div className="text-sm font-medium mb-1.5">Lyrics with chords above</div>
              <textarea className="w-full h-[65vh] rounded-2xl bg-raised p-4 font-mono text-sm leading-relaxed outline-none border border-transparent focus:border-accent/60 whitespace-pre" wrap="off" spellCheck={false}
                value={above} onChange={(e) => { setAbove(e.target.value); up('body', sheetToChordPro(e.target.value)); }} />
              {linkOnlyWithLyrics && <p className="text-danger text-xs mt-1">Link-only songs must not include lyrics.</p>}
            </div>
            <div>
              <div className="text-sm font-medium mb-1.5">Preview</div>
              <div className="card p-4 h-[65vh] overflow-y-auto"><ChordChart song={parsed} showChords showLabels fontSize={16} fontClass="font-serif" /></div>
            </div>
          </div>
        </div>
      </div>

      <div className="fixed bottom-0 right-0 left-0 md:left-60 glass border-t border-line/60 p-3 flex items-center gap-3 justify-end">
        {err && <p className="text-danger text-sm flex-1">{err}</p>}
        <button className="btn-ghost" onClick={() => onClose(false)}>Cancel</button>
        <button className="btn-primary" disabled={busy} onClick={save}>{busy ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />} Save</button>
      </div>
    </div>
  );
}

function F({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="block text-xs font-medium text-muted mb-1">{label}</span>{children}</label>;
}

// ------------------------------ Requests ------------------------------

function RequestsAdmin({ verifier }: { verifier: string }) {
  const [reqs, setReqs] = useState<SongRequest[] | null>(null);
  const [filter, setFilter] = useState<SongRequest['status']>('pending');
  const [editing, setEditing] = useState<{ song: AdminSong; reqId: string } | null>(null);
  const reload = () => listRequests().then(setReqs);
  useEffect(() => void reload(), []);

  if (editing)
    return (
      <SongEditor initial={editing.song} verifier={verifier} onClose={async (changed) => {
        if (changed) await setRequestStatus(editing.reqId, 'approved');
        setEditing(null);
        void reload();
      }} />
    );

  const shown = (reqs ?? []).filter((r) => r.status === filter);
  return (
    <div className="max-w-4xl space-y-4">
      <h1 className="font-serif text-3xl font-semibold">Song requests</h1>
      <Segmented value={filter} onChange={setFilter} options={[{ value: 'pending', label: `Pending (${(reqs ?? []).filter((r) => r.status === 'pending').length})` }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }]} />
      {!reqs ? <Loader2 className="animate-spin text-accent" /> : shown.length === 0 ? <p className="text-muted">Nothing here.</p> : (
        <div className="space-y-3">
          {shown.map((r) => (
            <div key={r.id} className="card p-5 space-y-2">
              <div className="flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-lg">{r.title}</div>
                  <div className="text-sm text-muted">{r.artist ?? 'Unknown artist'} · {r.type ?? '—'} · {new Date(r.created_at).toLocaleString()}</div>
                </div>
                {r.has_permission ? <span className="pill bg-worship/15 text-worship">Claims permission</span> : <span className="pill bg-raised text-muted">No permission claimed</span>}
              </div>
              {r.link && <a href={r.link} target="_blank" rel="noreferrer" className="text-sm text-accent inline-flex items-center gap-1"><ExternalLink size={14} /> {r.link}</a>}
              {r.note && <p className="text-sm italic text-muted">“{r.note}”</p>}
              {r.body && <pre className="text-xs bg-raised rounded-xl p-3 max-h-48 overflow-auto whitespace-pre-wrap">{r.body}</pre>}
              {r.status === 'pending' && (
                <div className="flex gap-2 pt-1 flex-wrap">
                  <button className="btn-primary h-10 text-sm" onClick={() => setEditing({
                    reqId: r.id,
                    song: { ...blankSong(), title: r.title, artist: r.artist ?? '', type: r.type ?? 'praise', key: r.key ?? 'G', youtubeUrl: r.link ?? undefined,
                      body: r.body ? sheetToChordPro(r.body) : '{verse 1}\n', rightsStatus: r.has_permission ? 'unverified' : 'link_only' },
                  })}><Check size={16} /> Review & create song</button>
                  <button className="btn-soft h-10 text-sm" onClick={async () => { await setRequestStatus(r.id, 'rejected'); void reload(); }}><X size={16} /> Reject</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ------------------------------ Backgrounds ------------------------------

function BackgroundsAdmin() {
  const [bgs, setBgs] = useState<Background[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const reload = () => listBackgrounds().then(setBgs).catch((e) => setErr(e.message));
  useEffect(() => void reload(), []);

  return (
    <div className="max-w-5xl space-y-4">
      <div className="flex items-center gap-3">
        <h1 className="font-serif text-3xl font-semibold flex-1">Slide backgrounds</h1>
        <button className="btn-primary" disabled={busy} onClick={() => fileRef.current?.click()}>{busy ? <Loader2 size={18} className="animate-spin" /> : <Upload size={18} />} Upload</button>
      </div>
      <p className="text-sm text-muted">Images are compressed to about 1920px JPEG before upload to stay within the free storage plan. Use only images you own or that are free to use.</p>
      {err && <p className="text-danger text-sm">{err}</p>}
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={async (e) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = '';
        setBusy(true);
        try {
          for (const f of files) await uploadBackground(f.name.replace(/\.[^.]+$/, ''), await compressImage(f, 1920), await compressImage(f, 480));
          await reload();
        } catch (x) {
          setErr((x as Error).message);
        } finally {
          setBusy(false);
        }
      }} />
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {(bgs ?? []).map((b) => (
          <div key={b.id} className="card overflow-hidden group relative">
            <img src={b.thumb_url ?? b.url} alt={b.name} className="aspect-video object-cover w-full" loading="lazy" />
            <div className="p-2 text-sm truncate">{b.name}</div>
            <button className="absolute top-2 right-2 h-8 w-8 rounded-lg bg-black/60 text-white grid place-items-center opacity-0 group-hover:opacity-100" aria-label="Delete"
              onClick={async () => { if (confirm('Delete this background?')) { await deleteBackground(b); void reload(); } }}>
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
