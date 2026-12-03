import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  Radio, Users, X, ChevronLeft, ChevronRight, Square, Repeat, Timer, Zap, Minus, Plus, QrCode, Wifi, Monitor,
  Guitar, MonitorSpeaker, Tv, ListMusic, Eye, EyeOff, ArrowLeft, LogIn,
} from 'lucide-react';
import { transposeKey, toNashville, type ParsedSong, type SongRecord } from '@psalter/core';
import { useSets, resolveItems, songItem, loadSlideStyle, DEFAULT_STYLE, type SlideStyle } from '../lib/sets';
import { useLibrary } from '../lib/library';
import { FONT_CLASS, useSettings } from '../lib/settings';
import { INITIAL_POS, canGoOnline, connect, joinUrl, liveSnapshot, newSessionCode, type LiveMsg, type LivePos, type Role, type Transport } from '../lib/live';
import type { SharedSet } from '../lib/share';
import { uid } from '../lib/db';
import { PageHeader, EmptyState } from '../components/ui';
import { ChordChart } from '../components/ChordChart';
import { SongPicker } from '../components/SongPicker';
import { SlideView } from '../components/SlideView';
import { scrollToSection, usePedalKeys, useWakeLock } from '../lib/hooks';
import { Sheet } from './SongPage';
import { Tip } from '../components/Tip';

// ============================== Entry ==============================

export function LivePage() {
  const [params] = useSearchParams();
  const setId = params.get('set');
  return setId ? <LiveLeader setId={setId} /> : <LiveHome />;
}

function LiveHome() {
  const { sets, loaded, load } = useSets();
  const nav = useNavigate();
  const [code, setCode] = useState('');
  useEffect(() => {
    if (!loaded) void load();
  }, [loaded, load]);

  return (
    <div className="max-w-3xl mx-auto pb-10">
      <PageHeader title="Live" subtitle="One leader moves the song; every phone, tablet and screen follows." />
      <div className="px-4 md:px-8 space-y-6">
        <Tip id="live-how" title="How Live works">
          The <b>leader</b> starts a session from a lineup and gets a 4-digit code. Everyone else taps <b>Join</b>, enters the code, and picks
          <b> Musician</b> (chords), <b>Congregation</b> (lyrics), <b>Stage</b> or <b>Screen</b>. When the leader moves to the chorus, every screen follows.
        </Tip>
        <form className="card p-5 md:p-6" onSubmit={(e) => { e.preventDefault(); if (/^\d{4}$/.test(code)) nav(`/live/${code}`); }}>
          <h2 className="font-semibold text-lg flex items-center gap-2"><LogIn size={20} className="text-accent" /> Join a session</h2>
          <p className="text-sm text-muted mt-1">Enter the 4-digit code shown on the leader's screen, or scan their QR code.</p>
          <div className="flex gap-2 mt-4">
            <input className="input text-center text-2xl font-mono tracking-[0.5em] h-14" inputMode="numeric" maxLength={4} placeholder="0000" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-label="Session code" />
            <button className="btn-primary h-14 px-6" disabled={code.length !== 4}>Join</button>
          </div>
        </form>

        <section>
          <h2 className="section-title mb-2 px-1">Lead a session</h2>
          {sets.length === 0 ? (
            <div className="card">
              <EmptyState icon={<ListMusic size={28} />} title="Make a lineup first" body="Create a lineup, then start a live session from it." action={<Link to="/lineups" className="btn-primary">Go to Lineups</Link>} />
            </div>
          ) : (
            <div className="space-y-2">
              {sets.map((s) => (
                <button key={s.id} onClick={() => nav(`/live?set=${s.id}`)} className="w-full card p-4 flex items-center gap-4 hover:border-accent/50 text-left">
                  <div className="h-11 w-11 icon-tile"><Radio size={20} /></div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate">{s.name}</div>
                    <div className="text-sm text-muted">{s.items.filter((i) => i.kind === 'song').length} songs</div>
                  </div>
                  <span className="btn-primary h-9 px-3 text-sm">Go Live</span>
                </button>
              ))}
            </div>
          )}
        </section>

        <div className="card p-4 text-sm text-muted flex gap-3">
          <Wifi size={18} className="shrink-0 mt-0.5" />
          <p>
            {canGoOnline()
              ? 'Devices connect over the internet. Each person just needs the code.'
              : 'You are offline. Live sync works between windows on this device (e.g. a projector window). For Wi-Fi sync without internet, use the Psalter mobile app as leader.'}
          </p>
        </div>
      </div>
    </div>
  );
}

// ============================== Shared helpers ==============================

function useResolved(set: SharedSet | null) {
  const libById = useLibrary((s) => s.byId);
  return useMemo(() => {
    if (!set) return [];
    const byId = new Map<string, SongRecord>(libById);
    for (const s of set.songs) byId.set(s.id, s);
    return resolveItems(set.items.map((i) => ({ ...i, uid: '' })), byId);
  }, [set, libById]);
}

function CueBorder({ cue }: { cue: LivePos['cue'] }) {
  if (!cue) return null;
  return <div className={`pointer-events-none fixed inset-0 z-[60] border-[10px] ${cue === 'red' ? 'border-red-500' : 'border-yellow-400'} animate-pulse`} aria-label={cue === 'red' ? 'Transition now' : 'Wrap up'} />;
}

function Flash({ flash }: { flash: LivePos['flash'] }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!flash) return;
    setShow(true);
    const t = setTimeout(() => setShow(false), 4000);
    return () => clearTimeout(t);
  }, [flash?.at]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!show || !flash) return null;
  return (
    <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[61] px-6 py-3 rounded-2xl bg-accent text-accent-ink text-2xl font-bold shadow-2xl animate-bounce">
      {flash.text}
    </div>
  );
}

function useCountdown(timer: LivePos['timer']): string | null {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!timer) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [timer]);
  if (!timer) return null;
  const left = Math.max(0, Math.round((timer.endsAt - now) / 1000));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

// ============================== Leader ==============================

function LiveLeader({ setId }: { setId: string }) {
  const nav = useNavigate();
  const { sets, loaded, load, updateItems } = useSets();
  const byId = useLibrary((s) => s.byId);
  const folder = sets.find((s) => s.id === setId);
  const [code] = useState(newSessionCode);
  const [pos, setPos] = useState<LivePos>(INITIAL_POS);
  const [peers, setPeers] = useState(0);
  const [transport, setTransport] = useState<Transport | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [picker, setPicker] = useState(false);
  const posRef = useRef(pos);
  posRef.current = pos;
  const snapshot = useMemo(() => (folder ? liveSnapshot(folder, byId) : null), [folder, byId]);
  const snapRef = useRef(snapshot);
  snapRef.current = snapshot;
  useWakeLock(true);

  useEffect(() => {
    if (!loaded) void load();
  }, [loaded, load]);

  useEffect(() => {
    let t: Transport | null = null;
    let cancelled = false;
    void connect(code, 'leader', (m: LiveMsg) => {
      if (m.t === 'hello') {
        if (snapRef.current) t?.send({ t: 'set', set: snapRef.current });
        t?.send({ t: 'pos', pos: posRef.current });
      }
    }, setPeers).then((tr) => {
      if (cancelled) return tr.close();
      t = tr;
      setTransport(tr);
    });
    void QRCode.toDataURL(joinUrl(code), { margin: 1, width: 480, color: { dark: '#0E1726', light: '#FFFFFF' } }).then(setQr);
    return () => {
      cancelled = true;
      t?.close();
    };
  }, [code]);

  useEffect(() => {
    if (transport && snapshot) transport.send({ t: 'set', set: snapshot });
  }, [transport, snapshot]);
  useEffect(() => {
    transport?.send({ t: 'pos', pos });
  }, [transport, pos]);

  const resolved = useResolved(snapshot);
  const go = (patch: Partial<LivePos>) => setPos((p) => ({ ...p, ...patch }));
  const cur = resolved[pos.item];
  const sections = cur?.parsed?.sections ?? [];
  const step = (d: 1 | -1) => {
    const n = pos.section + d;
    if (n >= 0 && n < sections.length) go({ section: n });
    else if (d === 1 && pos.item < resolved.length - 1) go({ item: pos.item + 1, section: 0 });
    else if (d === -1 && pos.item > 0) go({ item: pos.item - 1, section: Math.max(0, (resolved[pos.item - 1]?.parsed?.sections.length ?? 1) - 1) });
  };
  usePedalKeys({ next: () => step(1), prev: () => step(-1) });
  const countdown = useCountdown(pos.timer);

  if (!folder) return loaded ? <div className="p-8 text-center text-muted">Lineup not found.</div> : null;

  const changeKey = (d: number) => {
    const item = folder.items[pos.item];
    if (!item?.songId) return;
    const t = (item.transpose ?? 0) + d;
    const song = byId.get(item.songId);
    void updateItems(folder.id, (list) => list.map((i, k) => (k === pos.item ? { ...i, transpose: ((t + 18) % 12) - 6 } : i)));
    if (song) go({ flash: { text: `Key → ${transposeKey(song.key, t)}`, at: Date.now() } });
  };

  return (
    <div className="min-h-screen pb-28">
      <header className="sticky top-0 z-30 glass border-b border-line/60">
        <div className="max-w-5xl mx-auto px-3 h-16 flex items-center gap-2">
          <button className="icon-btn" onClick={() => nav(`/lineups/${folder.id}`)} aria-label="End session"><X size={22} /></button>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" /><span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500" /></span>
              <span className="font-semibold truncate">{folder.name}</span>
            </div>
            <div className="text-xs text-muted flex items-center gap-2">
              <Users size={12} /> {Math.max(0, peers - 1)} connected · {transport?.kind === 'online' ? 'Online' : 'This device only'}
            </div>
          </div>
          <button onClick={() => setShowQr(true)} className="h-12 px-4 rounded-xl bg-raised flex items-center gap-2">
            <QrCode size={18} className="text-accent" />
            <span className="font-mono text-2xl font-bold tracking-widest">{code}</span>
          </button>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 md:px-6 pt-4 grid lg:grid-cols-[260px_1fr] gap-5">
        {/* Song list */}
        <aside className="flex lg:flex-col gap-2 overflow-x-auto no-scrollbar lg:overflow-visible -mx-4 px-4 lg:mx-0 lg:px-0">
          {resolved.map((r, i) => (
            <button key={i} onClick={() => go({ item: i, section: 0 })}
              className={`shrink-0 lg:shrink text-left rounded-xl px-3 py-2.5 border transition ${i === pos.item ? 'border-accent bg-accent/10' : 'border-line/60 bg-surface hover:bg-raised'}`}>
              <div className="text-xs text-muted">{i + 1}{r.key ? ` · ${r.key}` : ''}</div>
              <div className="font-medium truncate max-w-[180px] lg:max-w-none">{r.song?.title ?? r.item.title}</div>
            </button>
          ))}
          <button onClick={() => setPicker(true)} className="shrink-0 lg:shrink rounded-xl px-3 py-2.5 border border-dashed border-accent/60 text-accent flex items-center gap-2 font-medium">
            <Zap size={16} /> Spontaneous song
          </button>
        </aside>

        {/* Current song: section grid */}
        <main>
          <div className="flex items-end gap-3 mb-3">
            <div className="flex-1 min-w-0">
              <h1 className="font-serif text-2xl md:text-3xl font-semibold truncate">{cur?.song?.title ?? cur?.item.title ?? '—'}</h1>
              {cur?.song && <p className="text-sm text-muted">{cur.song.artist}</p>}
            </div>
            {cur?.song && (
              <div className="flex items-center rounded-xl bg-raised shrink-0">
                <button className="icon-btn" onClick={() => changeKey(-1)} aria-label="Key down for everyone"><Minus size={16} /></button>
                <span className="font-mono font-bold min-w-[2.5rem] text-center">{cur.key}</span>
                <button className="icon-btn" onClick={() => changeKey(1)} aria-label="Key up for everyone"><Plus size={16} /></button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {sections.map((s, i) => {
              const first = s.lines.find((l) => l.kind === 'lyric') as { text: string } | undefined;
              return (
                <button key={i} onClick={() => go({ section: i })}
                  className={`text-left rounded-2xl p-3 min-h-[88px] border-2 transition active:scale-[0.98] ${i === pos.section ? 'border-accent bg-accent text-accent-ink' : 'border-line/60 bg-surface hover:border-accent/50'}`}>
                  <div className="text-xs font-bold uppercase tracking-wider opacity-80">{s.label}</div>
                  <div className={`text-sm mt-1 line-clamp-2 ${i === pos.section ? '' : 'text-muted'}`}>{first?.text}</div>
                </button>
              );
            })}
            {cur?.item.kind === 'note' && <div className="card p-4 col-span-full">{cur.item.title}</div>}
          </div>

          {/* Booth controls */}
          <div className="mt-5 grid grid-cols-3 sm:grid-cols-6 gap-2">
            <BoothBtn active={pos.black} onClick={() => go({ black: !pos.black })} icon={<Square size={18} />} label="Black" />
            <BoothBtn onClick={() => {
              const c = sections.findIndex((s) => s.type === 'chorus');
              go({ flash: { text: '↺ CHORUS', at: Date.now() }, ...(c >= 0 ? { section: c } : {}) });
            }} icon={<Repeat size={18} />} label="Repeat chorus" />
            <BoothBtn active={pos.cue === 'yellow'} tone="yellow" onClick={() => go({ cue: pos.cue === 'yellow' ? null : 'yellow' })} icon={<span className="h-3 w-3 rounded-full bg-yellow-400" />} label="Wrap up" />
            <BoothBtn active={pos.cue === 'red'} tone="red" onClick={() => go({ cue: pos.cue === 'red' ? null : 'red' })} icon={<span className="h-3 w-3 rounded-full bg-red-500" />} label="Transition" />
            <BoothBtn active={!!pos.timer} onClick={() => go({ timer: pos.timer ? null : { label: 'Until sermon', endsAt: Date.now() + 3 * 60_000 } })} icon={<Timer size={18} />} label={countdown ?? 'Timer 3:00'} />
            <BoothBtn onClick={() => window.open(`/live/${code}?role=display`, 'psalter-display', 'popup,width=1280,height=720')} icon={<Monitor size={18} />} label="Screen" />
          </div>
        </main>
      </div>

      <div className="fixed bottom-16 md:bottom-0 inset-x-0 md:left-64 lg:left-72 z-30 glass-bar border-t border-line/60">
        <div className="max-w-5xl mx-auto px-3 py-2.5 flex gap-2">
          <button className="btn-soft h-14 flex-1 text-base" onClick={() => step(-1)}><ChevronLeft size={22} /> Previous</button>
          <button className="btn-primary h-14 flex-[2] text-base" onClick={() => step(1)}>Next section <ChevronRight size={22} /></button>
        </div>
      </div>

      {showQr && (
        <Sheet title="Invite your team" onClose={() => setShowQr(false)}>
          <div className="text-center px-3 pb-3">
            {qr && <img src={qr} alt="Join QR code" className="w-56 h-56 mx-auto rounded-2xl bg-white p-2" />}
            <div className="font-mono text-5xl font-bold tracking-[0.3em] mt-4">{code}</div>
            <p className="text-sm text-muted mt-2">Scan, or open Psalter → Live → enter the code.<br />Musicians see chords; the congregation sees lyrics.</p>
          </div>
        </Sheet>
      )}
      {picker && (
        <SongPicker
          title="Spontaneous song"
          onClose={() => setPicker(false)}
          onPick={(s) => {
            const at = pos.item + 1;
            void updateItems(folder.id, (l) => [...l.slice(0, at), { ...songItem(s.id), uid: uid() }, ...l.slice(at)]);
            go({ item: at, section: 0 });
            setPicker(false);
          }}
        />
      )}
    </div>
  );
}

function BoothBtn({ icon, label, onClick, active, tone }: { icon: React.ReactNode; label: string; onClick: () => void; active?: boolean; tone?: 'yellow' | 'red' }) {
  const on = active ? (tone === 'yellow' ? 'bg-yellow-400 text-black' : tone === 'red' ? 'bg-red-500 text-white' : 'bg-ink text-bg') : 'bg-raised hover:bg-line/60';
  return (
    <button onClick={onClick} className={`h-16 rounded-xl flex flex-col items-center justify-center gap-1 text-xs font-semibold transition active:scale-95 ${on}`}>
      {icon}
      <span className="truncate max-w-full px-1">{label}</span>
    </button>
  );
}

// ============================== Follower ==============================

const ROLES: { value: Role; label: string; icon: React.ReactNode; desc: string }[] = [
  { value: 'musician', label: 'Musician', icon: <Guitar size={22} />, desc: 'Chords & lyrics, follows the leader' },
  { value: 'audience', label: 'Congregation', icon: <Users size={22} />, desc: 'Big lyrics only' },
  { value: 'stage', label: 'Stage monitor', icon: <MonitorSpeaker size={22} />, desc: 'Current + next line, clock, cues' },
  { value: 'display', label: 'Screen / projector', icon: <Tv size={22} />, desc: 'Full-screen slides' },
];

export function LiveFollowPage() {
  const { code = '' } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const settings = useSettings();
  const [role, setRole] = useState<Role | null>((params.get('role') as Role) ?? null);
  const [set, setSet] = useState<SharedSet | null>(null);
  const [pos, setPos] = useState<LivePos>(INITIAL_POS);
  const [kind, setKind] = useState<Transport['kind'] | null>(null);
  const [style, setStyle] = useState<SlideStyle>(DEFAULT_STYLE);
  useWakeLock(!!role);

  useEffect(() => {
    void loadSlideStyle().then(setStyle);
  }, []);

  useEffect(() => {
    if (!role) return;
    let t: Transport | null = null;
    let cancelled = false;
    void connect(code, role, (m) => {
      if (m.t === 'set') setSet(m.set);
      else if (m.t === 'pos') setPos(m.pos);
    }, () => {}).then((tr) => {
      if (cancelled) return tr.close();
      t = tr;
      setKind(tr.kind);
      tr.send({ t: 'hello', role });
    });
    // Ask again in case the leader joined after us.
    const retry = setInterval(() => t?.send({ t: 'hello', role }), 4000);
    return () => {
      cancelled = true;
      clearInterval(retry);
      t?.close();
    };
  }, [code, role]);

  const resolved = useResolved(set);
  if (!role)
    return (
      <div className="max-w-xl mx-auto">
        <PageHeader back="/live" title={`Join session ${code}`} subtitle="How will you use this screen?" />
        <div className="px-4 md:px-8 grid gap-2">
          {ROLES.map((r) => (
            <button key={r.value} onClick={() => setRole(r.value)} className="card p-4 flex items-center gap-4 text-left hover:border-accent/60">
              <div className="h-12 w-12 icon-tile">{r.icon}</div>
              <div>
                <div className="font-semibold">{r.label}</div>
                <div className="text-sm text-muted">{r.desc}</div>
              </div>
            </button>
          ))}
        </div>
      </div>
    );

  const cur = resolved[pos.item];
  const next = cur?.parsed?.sections[pos.section + 1]
    ? { parsed: cur.parsed, section: pos.section + 1 }
    : resolved[pos.item + 1]?.parsed
      ? { parsed: resolved[pos.item + 1]!.parsed!, section: 0 }
      : null;

  if (!set)
    return (
      <div className="min-h-screen grid place-items-center p-8 text-center">
        <div>
          <div className="h-10 w-10 mx-auto rounded-full border-2 border-accent border-t-transparent animate-spin" />
          <p className="mt-4 font-semibold">Waiting for the leader…</p>
          <p className="text-sm text-muted mt-1">Session {code}{kind === 'local' ? ' · this device only (offline)' : ''}</p>
          <button className="btn-ghost mt-6" onClick={() => nav('/live')}><ArrowLeft size={18} /> Leave</button>
        </div>
      </div>
    );

  if (role === 'musician') return <MusicianView set={set} resolved={resolved} pos={pos} onLeave={() => nav('/live')} fontSize={settings.fontSize} />;
  if (role === 'audience' || role === 'display')
    return <BigLyrics pos={pos} parsed={cur?.parsed} title={cur?.song?.title ?? cur?.item.title} slides={role === 'display'} style={style} />;
  return <StageView pos={pos} parsed={cur?.parsed} title={cur?.song?.title} next={next} />;
}

function sectionLines(parsed: ParsedSong | undefined, i: number): string[] {
  return (parsed?.sections[i]?.lines.filter((l) => l.kind === 'lyric') as { text: string }[] | undefined)?.map((l) => l.text) ?? [];
}

function BigLyrics({ pos, parsed, title, slides, style }: { pos: LivePos; parsed?: ParsedSong; title?: string; slides: boolean; style: SlideStyle }) {
  const lines = sectionLines(parsed, pos.section);
  if (slides)
    return (
      <div className="fixed inset-0 bg-black grid place-items-center" onDoubleClick={() => void document.documentElement.requestFullscreen?.()}>
        <div className="w-full" style={{ maxWidth: 'calc(100vh * 16 / 9)' }}>
          <SlideView slide={{ kind: 'lyrics', lines, itemIndex: pos.item }} style={style} black={pos.black} />
        </div>
      </div>
    );
  return (
    <div className="fixed inset-0 bg-bg flex flex-col">
      <div className="px-5 pt-4 text-sm text-muted text-center truncate">{title}</div>
      <div className="flex-1 grid place-items-center px-6">
        {pos.black ? null : (
          <div className="text-center font-serif font-semibold leading-snug" style={{ fontSize: `min(7vw, ${(70 / Math.max(3, lines.length) / 1.35).toFixed(2)}vh)` }}>
            {lines.map((l, i) => <div key={i}>{l}</div>)}
          </div>
        )}
      </div>
      <Flash flash={pos.flash} />
    </div>
  );
}

function StageView({ pos, parsed, title, next }: { pos: LivePos; parsed?: ParsedSong; title?: string; next: { parsed: ParsedSong; section: number } | null }) {
  const [clock, setClock] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const countdown = useCountdown(pos.timer);
  const lines = sectionLines(parsed, pos.section);
  return (
    <div className="fixed inset-0 bg-black text-white flex flex-col p-6">
      <div className="flex items-center justify-between text-white/60 text-lg">
        <span className="truncate">{title} · {parsed?.sections[pos.section]?.label}</span>
        <span className="font-mono text-3xl text-white">{clock.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
      </div>
      <div className="flex-1 grid place-items-center">
        <div className="text-center font-sans font-bold leading-tight" style={{ fontSize: `min(6vw, ${(62 / Math.max(3, lines.length) / 1.2).toFixed(2)}vh)` }}>
          {lines.map((l, i) => <div key={i}>{l}</div>)}
        </div>
      </div>
      <div className="flex items-end justify-between gap-6">
        <div className="text-white/50 text-2xl min-w-0">
          <div className="text-sm uppercase tracking-widest mb-1">Next · {next?.parsed.sections[next.section]?.label}</div>
          <div className="truncate">{sectionLines(next?.parsed, next?.section ?? 0)[0] ?? '—'}</div>
        </div>
        {countdown && <div className="font-mono text-5xl text-yellow-300 shrink-0">{countdown}</div>}
      </div>
      <CueBorder cue={pos.cue} />
      <Flash flash={pos.flash} />
    </div>
  );
}

function MusicianView({ set, resolved, pos, onLeave, fontSize }: { set: SharedSet; resolved: ReturnType<typeof useResolved>; pos: LivePos; onLeave: () => void; fontSize: number }) {
  const settings = useSettings();
  const [follow, setFollow] = useState(true);
  const [nns, setNns] = useState(false);
  const cur = resolved[pos.item];
  const display = useMemo(() => {
    if (!cur?.parsed) return null;
    return nns ? toNashville(cur.parsed) : cur.parsed;
  }, [cur, nns]);

  useEffect(() => {
    if (!follow) return;
    if (pos.section === 0) window.scrollTo({ top: 0, behavior: 'smooth' });
    else scrollToSection(pos.section);
  }, [pos.item, pos.section, follow]);

  return (
    <div className="min-h-screen pb-24">
      <div className="sticky top-0 z-30 glass border-b border-line/60">
        <div className="max-w-3xl mx-auto px-3 h-14 flex items-center gap-2">
          <button className="icon-btn" onClick={onLeave} aria-label="Leave"><X size={20} /></button>
          <div className="flex-1 min-w-0">
            <div className="font-semibold truncate">{cur?.song?.title ?? cur?.item.title}</div>
            <div className="text-xs text-muted">{pos.item + 1}/{resolved.length} · {set.name}</div>
          </div>
          {cur?.key && <span className="h-9 px-3 rounded-lg bg-accent/15 text-accent font-mono font-bold grid place-items-center">{cur.key}</span>}
        </div>
      </div>
      <div className="max-w-3xl mx-auto px-5 pt-5">
        {display ? (
          <ChordChart song={display} showChords={cur?.item.showChords !== false} showLabels fontSize={fontSize} fontClass={FONT_CLASS[settings.lyricFont]} activeSection={pos.section} />
        ) : (
          <div className="card p-6 text-center font-serif text-2xl">{cur?.item.title}</div>
        )}
        {cur?.item.transition && <p className="text-accent font-semibold mt-4">→ {cur.item.transition}</p>}
      </div>
      <div className="fixed bottom-0 inset-x-0 z-30 glass-bar border-t border-line/60 safe-bottom">
        <div className="max-w-3xl mx-auto px-3 py-2 flex items-center gap-2">
          <button onClick={() => setFollow((f) => !f)} className={`btn h-11 flex-1 ${follow ? 'bg-accent text-accent-ink' : 'bg-raised'}`}>
            {follow ? <Eye size={18} /> : <EyeOff size={18} />} {follow ? 'Following leader' : 'Scrolling myself'}
          </button>
          <button onClick={() => setNns((n) => !n)} className={`btn h-11 ${nns ? 'bg-accent/20 text-accent' : 'bg-raised'}`}>1·4·5</button>
          <button className="icon-btn bg-raised" onClick={() => settings.set({ fontSize: Math.max(12, settings.fontSize - 2) })} aria-label="Smaller">A−</button>
          <button className="icon-btn bg-raised" onClick={() => settings.set({ fontSize: Math.min(56, settings.fontSize + 2) })} aria-label="Larger">A+</button>
        </div>
      </div>
      <CueBorder cue={pos.cue} />
      <Flash flash={pos.flash} />
    </div>
  );
}
