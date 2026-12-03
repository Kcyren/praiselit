import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  X, ChevronLeft, ChevronRight, Repeat, Timer, Zap, Minus, Plus, QrCode, Monitor, EyeOff, Users, Guitar,
  MonitorSpeaker, Tv, Wifi, WifiOff, Copy, Check, KeyRound, ShieldAlert, SkipBack, SkipForward, Radio,
} from 'lucide-react';
import { transposeKey } from '@psalter/core';
import { useSets, songItem, loadSlideStyle, DEFAULT_STYLE, type SlideStyle } from '../lib/sets';
import { useLibrary } from '../lib/library';
import {
  INITIAL_POS, connect, controlUrl, joinUrl, liveSnapshot, newControlKey, newSessionCode,
  type LiveMsg, type LivePos, type PeerCounts, type Transport,
} from '../lib/live';
import { uid } from '../lib/db';
import { SongPicker } from '../components/SongPicker';
import { SlideView } from '../components/SlideView';
import { InfoDot } from '../components/InfoDot';
import { Tip } from '../components/Tip';
import { usePedalKeys, useWakeLock } from '../lib/hooks';
import { Sheet } from './SongPage';
import { useCountdown, useResolved } from './LivePage';

/** The worship leader's / operator's console: song first, then parts, then screen controls. */
export function LiveLeader({ setId }: { setId: string }) {
  const nav = useNavigate();
  const { sets, loaded, load, updateItems } = useSets();
  const byId = useLibrary((s) => s.byId);
  const folder = sets.find((s) => s.id === setId);
  const [code] = useState(newSessionCode);
  const [ctlKey] = useState(newControlKey);
  const [pos, setPos] = useState<LivePos>(INITIAL_POS);
  const [peers, setPeers] = useState<PeerCounts>({ total: 0 });
  const [transport, setTransport] = useState<Transport | null>(null);
  const [invite, setInvite] = useState(false);
  const [picker, setPicker] = useState(false);
  const [style, setStyle] = useState<SlideStyle>(DEFAULT_STYLE);
  const [hints, setHints] = useState(() => localStorage.getItem('psalter-live-hints') !== '0');
  const posRef = useRef(pos);
  posRef.current = pos;
  const snapshot = useMemo(() => (folder ? liveSnapshot(folder, byId) : null), [folder, byId]);
  const snapRef = useRef(snapshot);
  snapRef.current = snapshot;
  useWakeLock(true);

  useEffect(() => {
    if (!loaded) void load();
    void loadSlideStyle().then(setStyle);
  }, [loaded, load]);

  useEffect(() => {
    let t: Transport | null = null;
    let cancelled = false;
    void connect(code, 'leader', (m: LiveMsg) => {
      if (m.t === 'hello') {
        if (snapRef.current) t?.send({ t: 'set', set: snapRef.current });
        t?.send({ t: 'pos', pos: posRef.current });
      } else if (m.t === 'ctl' && m.key === ctlKey) {
        setPos(m.pos); // a helper with the control link moved the slides
      }
    }, setPeers).then((tr) => {
      if (cancelled) return tr.close();
      t = tr;
      setTransport(tr);
    });
    return () => {
      cancelled = true;
      t?.close();
    };
  }, [code, ctlKey]);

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

  const lines = (sections[pos.section]?.lines.filter((l) => l.kind === 'lyric') as { text: string }[] | undefined)?.map((l) => l.text) ?? [];
  const nextSection = sections[pos.section + 1];
  const nextSong = resolved[pos.item + 1];
  const others = Math.max(0, peers.total - 1);
  const online = transport?.kind === 'online';

  return (
    <div className="min-h-screen pb-28">
      {/* Header */}
      <header className="sticky top-0 z-30 glass border-b border-line/60">
        <div className="max-w-6xl mx-auto px-3 h-16 flex items-center gap-2">
          <button className="icon-btn" onClick={() => nav(`/lineups/${folder.id}`)} aria-label="Stop leading" title="Stop leading"><X size={22} /></button>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="pill bg-red-500 text-white gap-1"><span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" /> LEADING</span>
              <span className="font-semibold truncate">{folder.name}</span>
            </div>
            <div className="text-xs text-muted flex items-center gap-1.5 mt-0.5">
              {online ? <Wifi size={12} className="text-ok" /> : <WifiOff size={12} />}
              {online ? 'Online' : 'This device only'} · {others} {others === 1 ? 'device' : 'devices'} connected
            </div>
          </div>
          <button onClick={() => setInvite(true)} className="btn-soft h-12 px-3 sm:px-4" title="Invite people to join">
            <QrCode size={18} className="text-accent" />
            <span className="font-mono text-xl font-bold tracking-widest">{code}</span>
            <span className="hidden sm:inline text-sm">Invite</span>
          </button>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 pt-4 grid lg:grid-cols-[minmax(0,1fr)_340px] gap-6">
        {/* ---------------- Left: what you control ---------------- */}
        <main className="space-y-5 min-w-0">
          <Tip id="live-leader-how" title="How to lead">
            1) Tap <b>Invite</b> and let people scan the code. 2) Tap a <b>part</b> of the song (Verse, Chorus…): every screen shows it.
            3) Use <b>Next part</b> at the bottom, or a clicker/foot pedal. The preview on the right shows exactly what people see.
          </Tip>

          {/* Lineup strip */}
          <section>
            <div className="section-title mb-2 flex items-center gap-1.5">
              Lineup
              <InfoDot label="About the lineup">Tap a song to jump to it. The highlighted one is showing now.</InfoDot>
            </div>
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {resolved.map((r, i) => (
                <button key={i} onClick={() => go({ item: i, section: 0 })}
                  className={`shrink-0 max-w-[14rem] text-left rounded-xl px-3 py-2 border-2 transition ${i === pos.item ? 'border-accent bg-accent/10' : 'border-line/60 bg-surface hover:border-line'}`}>
                  <div className="text-[11px] text-muted font-semibold">{i + 1}{r.key ? ` · Key ${r.key}` : ''}</div>
                  <div className="text-sm font-semibold truncate">{r.song?.title ?? r.item.title}</div>
                </button>
              ))}
              <button onClick={() => setPicker(true)} className="shrink-0 rounded-xl px-3 py-2 border-2 border-dashed border-accent/60 text-accent text-left">
                <div className="text-[11px] font-semibold flex items-center gap-1"><Zap size={12} /> Not planned?</div>
                <div className="text-sm font-semibold">Add a song now</div>
              </button>
            </div>
          </section>

          {/* Now playing: the song title first */}
          <section className="card p-5">
            <div className="flex items-start gap-4 flex-wrap">
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold text-accent uppercase tracking-wider">Now playing · Song {pos.item + 1} of {resolved.length}</div>
                <h1 className="font-serif text-3xl md:text-4xl font-semibold leading-tight mt-1">{cur?.song?.title ?? cur?.item.title ?? '—'}</h1>
                {cur?.song && <p className="text-muted mt-0.5">{cur.song.artist}</p>}
              </div>
              {cur?.song && (
                <div className="flex flex-col items-center">
                  <div className="flex items-center rounded-xl bg-raised">
                    <button className="icon-btn" onClick={() => changeKey(-1)} aria-label="Key down for everyone"><Minus size={16} /></button>
                    <span className="font-mono font-bold text-lg min-w-[2.5rem] text-center">{cur.key}</span>
                    <button className="icon-btn" onClick={() => changeKey(1)} aria-label="Key up for everyone"><Plus size={16} /></button>
                  </div>
                  <span className="text-[11px] text-muted mt-1 flex items-center gap-1">
                    Key for everyone
                    <InfoDot label="About the key">Changes the key on every musician's screen at once, e.g. if the singer needs it lower today.</InfoDot>
                  </span>
                </div>
              )}
            </div>
            <div className="flex gap-2 mt-4">
              <button className="btn-soft h-10 text-sm flex-1" disabled={pos.item === 0} onClick={() => go({ item: pos.item - 1, section: 0 })}><SkipBack size={16} /> Previous song</button>
              <button className="btn-soft h-10 text-sm flex-1" disabled={pos.item >= resolved.length - 1} onClick={() => go({ item: pos.item + 1, section: 0 })}>Next song <SkipForward size={16} /></button>
            </div>
          </section>

          {/* Parts of the song */}
          <section>
            <div className="section-title mb-2 flex items-center gap-1.5">
              Parts of this song
              <InfoDot label="About parts">Tap a part to show it on every screen right away. Gold = showing now.</InfoDot>
            </div>
            {cur?.item.kind === 'note' ? (
              <div className="card p-5 text-lg font-semibold">{cur.item.title}</div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {sections.map((s, i) => {
                  const first = s.lines.find((l) => l.kind === 'lyric') as { text: string } | undefined;
                  const on = i === pos.section;
                  return (
                    <button key={i} onClick={() => go({ section: i })}
                      className={`text-left rounded-2xl p-3 min-h-[84px] border-2 transition active:scale-[0.98] ${on ? 'border-accent bg-accent text-accent-ink shadow-lift' : 'border-line/60 bg-surface hover:border-accent/50'}`}>
                      <div className="text-xs font-bold uppercase tracking-wider opacity-80 flex items-center justify-between">
                        {s.label}
                        {on && <span className="text-[10px] normal-case font-semibold">Showing</span>}
                      </div>
                      <div className={`text-sm mt-1 line-clamp-2 ${on ? '' : 'text-muted'}`}>{first?.text}</div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Screen & band controls */}
          <section>
            <div className="flex items-center justify-between mb-2">
              <h2 className="section-title">Screen & band controls</h2>
              <button className="text-xs font-semibold text-accent hover:underline" onClick={() => setHints((h) => { localStorage.setItem('psalter-live-hints', h ? '0' : '1'); return !h; })}>
                {hints ? 'Hide explanations' : 'What do these do?'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
              <Control hints={hints} active={pos.black} onClick={() => go({ black: !pos.black })} icon={<EyeOff size={18} />}
                label={pos.black ? 'Show lyrics again' : 'Black screen'} hint="Hides the lyrics on every screen, e.g. during prayer or preaching. Tap again to show them." />
              <Control hints={hints} onClick={() => {
                const c = sections.findIndex((s) => s.type === 'chorus');
                go({ flash: { text: '↺ CHORUS', at: Date.now() }, ...(c >= 0 ? { section: c } : {}) });
              }} icon={<Repeat size={18} />} label="Repeat chorus" hint="Jumps everyone to the chorus and flashes ↺ CHORUS on the band's screens." />
              <Control hints={hints} active={pos.cue === 'yellow'} tone="yellow" onClick={() => go({ cue: pos.cue === 'yellow' ? null : 'yellow' })}
                icon={<span className="h-3.5 w-3.5 rounded-full bg-yellow-400" />} label="Wrap up" hint="Silent yellow frame on musicians' screens: finish the song soon." />
              <Control hints={hints} active={pos.cue === 'red'} tone="red" onClick={() => go({ cue: pos.cue === 'red' ? null : 'red' })}
                icon={<span className="h-3.5 w-3.5 rounded-full bg-red-500" />} label="Move on now" hint="Silent red frame on musicians' screens: go to the next part right away." />
              <Control hints={hints} active={!!pos.timer} onClick={() => go({ timer: pos.timer ? null : { label: 'Until sermon', endsAt: Date.now() + 3 * 60_000 } })}
                icon={<Timer size={18} />} label={countdown ? `Timer ${countdown}` : 'Start 3-min timer'} hint="Shows a 3-minute countdown on the stage screen. Tap again to stop it." />
              <Control hints={hints} onClick={() => window.open(`/live/${code}?role=display&key=${encodeURIComponent(ctlKey)}`, 'psalter-display', 'popup,width=1280,height=720')}
                icon={<Monitor size={18} />} label="Open projector screen"
                hint="Opens a full-screen lyrics window. Drag it to the projector or TV. Click it or press ← → to change slides." />
            </div>
          </section>
        </main>

        {/* ---------------- Right: see it, connections, sharing ---------------- */}
        <aside className="space-y-4 lg:sticky lg:top-20 self-start">
          <section className="card p-3">
            <div className="flex items-center justify-between px-1 mb-2">
              <div className="text-sm font-semibold flex items-center gap-1.5">
                What everyone sees
                <InfoDot label="About the preview">This is the projector / congregation screen right now. Musicians see the same part with chords.</InfoDot>
              </div>
              {pos.black && <span className="pill bg-ink text-bg">Black</span>}
            </div>
            <SlideView slide={{ kind: 'lyrics', lines, itemIndex: pos.item }} style={style} black={pos.black} animate className="rounded-lg" />
            <div className="text-xs text-muted mt-2 px-1">
              <b className="text-ink">Next:</b>{' '}
              {nextSection ? `${nextSection.label} · ${(nextSection.lines.find((l) => l.kind === 'lyric') as { text: string } | undefined)?.text ?? ''}` : nextSong ? `Song ${pos.item + 2}: ${nextSong.song?.title ?? nextSong.item.title}` : 'End of lineup'}
            </div>
          </section>

          <ConnectionCard online={online} peers={peers} />

          <button className="card p-4 w-full text-left flex items-center gap-3 hover:border-accent/50" onClick={() => setInvite(true)}>
            <div className="h-10 w-10 icon-tile shrink-0"><QrCode size={18} /></div>
            <div className="flex-1">
              <div className="font-semibold">Invite & share control</div>
              <div className="text-xs text-muted">QR code for the team, or let a helper control the slides</div>
            </div>
          </button>
        </aside>
      </div>

      {/* Bottom bar: next / previous part */}
      <div className="fixed bottom-16 md:bottom-0 inset-x-0 md:left-64 lg:left-72 z-30 glass-bar border-t border-line/60">
        <div className="max-w-6xl mx-auto px-3 py-2.5 flex gap-2">
          <button className="btn-soft h-14 flex-1 text-base" onClick={() => step(-1)}><ChevronLeft size={22} /> Previous part</button>
          <button className="btn-primary h-14 flex-[2] text-base" onClick={() => step(1)}>Next part <ChevronRight size={22} /></button>
        </div>
      </div>

      {invite && <InviteSheet code={code} ctlKey={ctlKey} onClose={() => setInvite(false)} />}
      {picker && (
        <SongPicker
          title="Add a song now"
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

// ------------------------------------------------------------------ pieces

function Control({ icon, label, hint, hints, onClick, active, tone }: {
  icon: React.ReactNode; label: string; hint: string; hints: boolean; onClick: () => void; active?: boolean; tone?: 'yellow' | 'red';
}) {
  const on = active ? (tone === 'yellow' ? 'bg-yellow-400 text-black' : tone === 'red' ? 'bg-red-500 text-white' : 'bg-ink text-bg') : 'btn-soft';
  return (
    <button onClick={onClick} title={hint} aria-label={`${label}: ${hint}`}
      className={`!h-auto rounded-xl p-3 flex justify-start gap-3 text-left transition active:scale-[0.98] ${hints ? 'items-start min-h-[4.75rem]' : 'items-center min-h-14'} ${on}`}>
      <span className="h-8 w-8 shrink-0 grid place-items-center">{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold leading-tight">{label}</span>
        {hints && <span className={`block text-xs mt-1 leading-snug ${active ? 'opacity-80' : 'text-muted'}`}>{hint}</span>}
      </span>
    </button>
  );
}

function ConnectionCard({ online, peers }: { online: boolean; peers: PeerCounts }) {
  const rows: [string, React.ReactNode, number][] = [
    ['Musicians', <Guitar key="m" size={15} />, peers.musician ?? 0],
    ['Congregation', <Users key="a" size={15} />, peers.audience ?? 0],
    ['Stage monitors', <MonitorSpeaker key="s" size={15} />, peers.stage ?? 0],
    ['Screens / projectors', <Tv key="d" size={15} />, peers.display ?? 0],
    ['Helpers controlling', <KeyRound key="c" size={15} />, peers.controller ?? 0],
    ['Livestream overlays', <Radio key="o" size={15} />, peers.overlay ?? 0],
  ];
  return (
    <section className="card p-4 space-y-3">
      <div className="flex items-center gap-2">
        <span className={`h-2.5 w-2.5 rounded-full ${online ? 'bg-ok' : 'bg-praise'}`} />
        <span className="font-semibold text-sm">{online ? 'Connected online' : 'This device only (offline)'}</span>
        <InfoDot label="How far can people connect?">
          <b>Online:</b> no distance limit. Anyone with internet can join with the code, in the same room or another city.
          <br /><br /><b>Offline:</b> only windows on this same computer (e.g. the projector window).
          <br /><br /><b>Wi-Fi without internet</b> (coming in the mobile app): phones on the same Wi-Fi or hotspot, about one building (30–50 m).
        </InfoDot>
      </div>
      <p className="text-xs text-muted">
        {online ? 'Range: anywhere with internet. People join with the code or QR.' : 'Range: this computer only. Connect to the internet to let phones join.'}
      </p>
      <ul className="space-y-1.5 text-sm">
        {rows.map(([label, icon, n]) => (
          <li key={label} className="flex items-center gap-2">
            <span className="text-muted">{icon}</span>
            <span className="flex-1">{label}</span>
            <span className={`font-mono font-semibold ${n ? '' : 'text-muted'}`}>{n}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function InviteSheet({ code, ctlKey, onClose }: { code: string; ctlKey: string; onClose: () => void }) {
  const [tab, setTab] = useState<'join' | 'control' | 'stream'>('join');
  const [look, setLook] = useState<'bar' | 'shadow' | 'green'>('bar');
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const url =
    tab === 'join' ? joinUrl(code) : tab === 'control' ? controlUrl(code, ctlKey) : `${location.origin}/live/${code}?role=overlay&look=${look}`;
  useEffect(() => {
    setCopied(false);
    void QRCode.toDataURL(url, { margin: 1, width: 480, color: { dark: '#0E1726', light: '#FFFFFF' } }).then(setQr);
  }, [url]);
  return (
    <Sheet title="Invite people" onClose={onClose}>
      <div className="px-3 pb-3 space-y-4">
        <div className="grid grid-cols-3 gap-2">
          {([['join', 'Join & follow', 'Musicians, congregation, screens'], ['control', 'Share control', 'A helper can move the slides'], ['stream', 'Livestream', 'Lyrics on OBS / Facebook Live']] as const).map(([v, label, sub]) => (
            <button key={v} onClick={() => setTab(v)} className={`rounded-xl p-2.5 text-left border-2 ${tab === v ? 'border-accent bg-accent/10' : 'border-line/60'}`}>
              <div className="text-sm font-semibold">{label}</div>
              <div className="text-xs text-muted">{sub}</div>
            </button>
          ))}
        </div>
        <div className="text-center">
          {qr && tab !== 'stream' && <img src={qr} alt="QR code" className="w-52 h-52 mx-auto rounded-2xl bg-white p-2" />}
          {tab === 'stream' ? (
            <div className="text-left space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {([['bar', 'Soft bar'], ['shadow', 'Text only'], ['green', 'Green screen']] as const).map(([v, label]) => (
                  <button key={v} onClick={() => setLook(v)} className={`rounded-xl px-2 py-2 text-sm border-2 ${look === v ? 'border-accent bg-accent/10 font-semibold' : 'border-line/60'}`}>
                    {label}
                  </button>
                ))}
              </div>
              <div className="rounded-xl bg-raised p-3 font-mono text-xs break-all">{url}</div>
              <ol className="text-sm text-muted list-decimal pl-5 space-y-1">
                <li>In <b>OBS Studio</b>: Sources → <b>+</b> → <b>Browser</b>.</li>
                <li>Paste this link as the URL. Set width <b>1920</b> and height <b>1080</b>.</li>
                <li>Put it above your camera. The background is see-through, so only the lyrics show.</li>
                <li>Using a video switcher (e.g. ATEM)? Pick <b>Green screen</b> and key out the green.</li>
              </ol>
              <p className="text-xs text-muted">It follows your slides, and shows “Now singing” with the song credit when a new song starts.</p>
            </div>
          ) : tab === 'join' ? (
            <>
              <div className="font-mono text-5xl font-bold tracking-[0.3em] mt-3">{code}</div>
              <p className="text-sm text-muted mt-2">Scan the QR, or open Psalter → <b>Lead</b> → <b>Join</b> → enter the code. Each person then picks Musician, Congregation, Stage or Screen.</p>
            </>
          ) : (
            <div className="mt-3 rounded-xl bg-praise/10 text-sm p-3 text-left flex gap-2">
              <ShieldAlert size={18} className="text-praise shrink-0 mt-0.5" />
              <span>Anyone with this link can move the slides and use the controls. Share it only with your helper (e.g. the media person). It stops working when you end the session.</span>
            </div>
          )}
        </div>
        <button className="btn-soft w-full" onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true); }}>
          {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Link copied' : tab === 'join' ? 'Copy join link' : tab === 'control' ? 'Copy control link' : 'Copy overlay link'}
        </button>
      </div>
    </Sheet>
  );
}
