import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  Radio, Users, X, ChevronLeft, ChevronRight, Square, Repeat, Timer, Zap, Minus, Plus, QrCode, Wifi, Monitor,
  Guitar, MonitorSpeaker, Tv, ListMusic, Eye, EyeOff, ArrowLeft, LogIn, ScanLine, WifiOff, UserPlus, HelpCircle, Laptop, Sun, RotateCcw, Tablet,
  Pencil,
  Maximize, Music,
} from 'lucide-react';
import { toggleFullScreen, useFullScreen, useSlidesExit } from '../lib/fullscreen';
import { openProjector } from '../lib/screens';
import { SlidesHint } from '../components/SlidesHint';
import { realLineups, type LoopSlide } from '../lib/welcomeDeck';
import { closeFullPage, opensInPlace } from '../lib/backStack';
import { transposeKey, transposeSong, toNashville, type ParsedSong, type SongRecord } from '@psalter/core';
import { useSets, resolveItems, songItem, loadSlideStyle, DEFAULT_STYLE, type DeckSlide, type SlideStyle } from '../lib/sets';
import { cueText, liveDeck, liveParts, moveTo, partNow, repeatParts, slideAt, slideWords, type LivePart } from '../lib/liveDeck';
import { slidePartName } from '../lib/songSlides';
import { blockAt, lineupBlocks } from '../lib/message';
import { PastorView } from '../components/PastorView';
import { useLibrary } from '../lib/library';
import { FONT_CLASS, useSettings } from '../lib/settings';
import { INITIAL_POS, ROLE_NAME, canGoOnline, connect, deviceId, forgetSession, hubInfo, hubSocketUrl, joinTarget, lastSession, rejoinPath, rememberSession, myName, setMyName, joinUrl, liveSnapshot, newSessionCode, type HubInfo, type LiveMsg, type LivePos, type LiveStatus, type Role, type Transport } from '../lib/live';
import { inviteCode } from '../lib/peer';
import { QrScanner } from '../components/QrScanner';
import { AddPersonSheet, ReplyPanel } from '../components/PairSheet';
import { Toasts, useToasts } from '../components/LiveToast';
import type { SharedSet } from '../lib/share';
import { db, uid } from '../lib/db';
import { PageHeader, EmptyState } from '../components/ui';
import { ChordChart } from '../components/ChordChart';
import { SongPicker } from '../components/SongPicker';
import { KeyGrid } from '../components/KeySheet';
import { SlideView } from '../components/SlideView';
import { InfoDot } from '../components/InfoDot';
import { LiveLeader } from './LiveLeader';
import { scrollToSection, usePedalKeys, useWakeLock } from '../lib/hooks';
import { Sheet } from './SongPage';
import { Tip } from '../components/Tip';
import { SlideStage } from '../components/SlideStage';
import { WelcomeLoop } from '../components/WelcomeLoop';
import { EMPTY_PROFILE, parseLocalDateTime, type Announcement } from '../lib/church';
import { useLongPress, useSwipe } from '../lib/swipe';
import { IS_DESKTOP_APP, IS_ANDROID_APP } from '../lib/platform';
import { TabletHubSwitch } from '../components/TabletHub';
import { deviceKind } from '../lib/screens';

// ============================== Entry ==============================

export function LivePage() {
  const [params] = useSearchParams();
  const setId = params.get('set');
  return setId ? <LiveLeader setId={setId} /> : <LiveHome />;
}

/**
 * Windows app: the hub runs inside it, so say so right on the Lead page
 * (people looked for it under "Join without internet", which is for phones).
 */
function HubHomeCard() {
  const [info, setInfo] = useState<HubInfo | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    const check = () => void hubInfo().then((i) => live && setInfo(i));
    check();
    const t = setInterval(check, 5000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);
  const ip = info?.ips[0];
  return (
    <section className="card p-5 md:p-6 space-y-3 border-l-4 border-accent">
      <h2 className="font-semibold text-lg flex items-center gap-2"><Laptop size={20} className="text-accent" /> This laptop is your hub (no internet needed)</h2>
      {info === undefined && <p className="text-sm text-muted">Starting the hub…</p>}
      {info === null && <p className="text-sm text-praise">The hub isn&apos;t running. Another Psalter may already be open: close all of them and open Psalter again.</p>}
      {info && (
        <>
          <ol className="text-sm space-y-1.5 list-decimal pl-5">
            <li>Connect this laptop and everyone&apos;s phones to the <b>same hotspot or Wi-Fi</b> (no data needed).</li>
            <li>Below, under <b>Lead a session</b>, tap <b>Lead</b> on today&apos;s lineup. You get a 4-digit code.</li>
            <li>Tell people: open the browser and type the address below, tap <b>Lead</b>, then type the code. (Or <b>Connect</b> shows a QR they can scan.)</li>
          </ol>
          <div className="rounded-2xl bg-raised p-3 text-center">
            <div className="text-xs font-semibold text-muted uppercase tracking-wider">Address for phones</div>
            {ip ? <div className="font-mono text-3xl font-bold tracking-wide mt-1 break-all">{ip}:{info.port}</div>
              : <div className="text-sm text-praise mt-1">Not on a Wi-Fi or hotspot yet. Connect this laptop to one first.</div>}
          </div>
          <p className="text-xs text-muted">The first time, Windows asks about the firewall: tick <b>Private networks</b> and click <b>Allow</b>, or phones can&apos;t reach this laptop.</p>
        </>
      )}
    </section>
  );
}

function LiveHome() {
  const { sets: all, loaded, load } = useSets();
  const sets = useMemo(() => realLineups(all), [all]);
  const nav = useNavigate();
  const [code, setCode] = useState('');
  const [params] = useSearchParams();
  // Which card the camera is open in: the normal Join card, or "Join without internet". Both accept every kind of QR.
  const [scan, setScan] = useState<null | 'join' | 'offline'>(params.get('join') === 'offline' ? 'offline' : null);
  const [scanError, setScanError] = useState<string | null>(null);
  // This page was opened from the church laptop hub (http://…:8090): the code is all they need.
  const onHub = location.port === '8090';
  const last = useMemo(lastSession, []);
  useEffect(() => {
    if (!loaded) void load();
  }, [loaded, load]);
  // Sunday mode: today's lineup, else the next one coming up, else the first.
  const sundaySet = useMemo(() => {
    if (sets.length === 0) return null;
    const today = new Date().toDateString();
    const dated = sets.map((s) => ({ s, d: parseLocalDateTime(s.scheduledAt) })).filter((x) => x.d) as { s: (typeof sets)[number]; d: Date }[];
    const now = Date.now();
    return dated.find((x) => x.d.toDateString() === today)?.s
      ?? dated.filter((x) => x.d.getTime() > now).sort((a, b) => a.d.getTime() - b.d.getTime())[0]?.s
      ?? sets[0];
  }, [sets]);
  // Any QR or code from the leader works here: the internet QR, the hub QR, a helper/projector QR,
  // the "Add a phone" invite (no internet) or just the 4-digit code.
  const onInvite = (text: string) => {
    const c = inviteCode(text);
    if (c) return nav(`/live/${c}?invite=${encodeURIComponent(text)}`);
    const target = joinTarget(text);
    if (!target) return setScanError('That isn’t a Psalter code. Scan the QR under the leader’s Connect button, or type the 4-digit code.');
    if ('hubPage' in target) {
      location.href = target.hubPage;
      return;
    }
    nav(target.path);
  };
  const scanner = (where: 'join' | 'offline') => (
    <div className="mt-4 space-y-2">
      {scanError && <p className="text-sm text-danger">{scanError}</p>}
      {/* key: a fresh camera after a wrong code, so they can simply scan again */}
      <QrScanner key={scanError ?? 'scan'} onResult={onInvite} hint={where === 'join' ? 'Point at the QR on the leader’s screen (under Connect).' : 'Point at the leader’s “Add a phone” QR.'} />
      <button type="button" className="btn-ghost w-full" onClick={() => setScan(null)}>Cancel</button>
    </div>
  );

  return (
    <div className="max-w-3xl mx-auto pb-10">
      <PageHeader title="Lead" subtitle="One leader moves the song; every phone, tablet and screen follows." />
      <div className="px-4 md:px-8 space-y-6">
        {IS_DESKTOP_APP && <HubHomeCard />}
        {last && (
          <button onClick={() => nav(rejoinPath(last))} className="w-full card p-4 flex items-center gap-4 border-accent/50 hover:border-accent text-left">
            <div className="h-11 w-11 icon-tile"><RotateCcw size={20} /></div>
            <div className="flex-1 min-w-0">
              <div className="font-semibold">Rejoin session {last.code}</div>
              <div className="text-sm text-muted">As {ROLE_NAME[last.role]}{last.hub ? ', through the hub' : ''}</div>
            </div>
            <span className="btn-primary h-9 px-3 text-sm">Rejoin</span>
          </button>
        )}
        {IS_ANDROID_APP && !onHub && (
          <section className="card p-5 md:p-6 space-y-3">
            <h2 className="font-semibold text-lg flex items-center gap-2"><Tablet size={20} className="text-accent" /> Lead with no internet: this tablet as the hub</h2>
            <p className="text-sm text-muted">Turn on this tablet&apos;s hotspot, switch this on, then lead. Phones join the hotspot and type the address below in Chrome. No data needed.</p>
            <TabletHubSwitch />
          </section>
        )}
        <Tip id="live-how" title="How Lead works">
          The <b>leader</b> starts a session from a lineup and gets a 4-digit code. Everyone else taps <b>Join</b>, enters the code, and picks
          <b> Musician</b> (chords), <b>Congregation</b> (lyrics), <b>Stage</b> or <b>Screen</b>. When the leader moves to the chorus, every screen follows.
        </Tip>
        <form className="card p-5 md:p-6" onSubmit={(e) => { e.preventDefault(); if (/^\d{4}$/.test(code)) nav(`/live/${code}`); }}>
          <h2 className="font-semibold text-lg flex items-center gap-2"><LogIn size={20} className="text-accent" /> Join a session</h2>
          {onHub ? (
            <p className="text-sm mt-1 rounded-xl bg-ok/10 p-2.5"><b>You&apos;re connected to the church laptop hub.</b> Type the leader&apos;s 4-digit code (shown on their <b>Connect</b> button). No internet needed.</p>
          ) : (
            <p className="text-sm text-muted mt-1">With internet: type the 4-digit code on the leader&apos;s screen, or scan the QR under their <b>Connect</b> button.</p>
          )}
          <div className="flex gap-2 mt-4">
            <input className="input text-center text-2xl font-mono tracking-[0.5em] h-14" inputMode="numeric" maxLength={4} placeholder="0000" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-label="Session code" />
            <button className="btn-primary h-14 px-6" disabled={code.length !== 4}>Join</button>
          </div>
          {scan === 'join' ? scanner('join') : (
            <button type="button" className="btn-soft h-12 w-full mt-3" onClick={() => { setScanError(null); setScan('join'); }}><ScanLine size={18} /> Scan the leader&apos;s QR</button>
          )}
        </form>

        {!onHub && <div className="card p-5 md:p-6">
          <h2 className="font-semibold text-lg flex items-center gap-2"><WifiOff size={20} className="text-accent" /> Join without internet</h2>
          <p className="text-sm text-muted mt-1">
            On the leader's hotspot or the same Wi-Fi with no internet: the leader (or anyone already connected) taps <b>Connect → Add a phone</b>. Scan that QR here, then show them the reply QR that appears on your screen.
          </p>
          {scan === 'offline' ? scanner('offline') : (
            <button className="btn-soft h-12 w-full mt-4" onClick={() => { setScanError(null); setScan('offline'); }}><ScanLine size={18} /> Scan the “Add a phone” QR</button>
          )}
        </div>}

        {!onHub && sundaySet && (IS_DESKTOP_APP || deviceKind() === 'laptop') && (
          <button onClick={() => nav(`/live?set=${sundaySet.id}&sunday=1`)} className="w-full card p-5 flex items-center gap-4 border-accent/40 hover:border-accent text-left">
            <div className="h-12 w-12 icon-tile"><Sun size={22} /></div>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-lg">Sunday mode</div>
              <div className="text-sm text-muted truncate">Lead “{sundaySet.name}” and set up the screen, phones and helper in one go.</div>
            </div>
            <span className="btn-primary h-10 px-4">Start</span>
          </button>
        )}

        {!onHub && <section>
          <h2 className="section-title mb-2 px-1">Lead a session</h2>
          {sets.length === 0 ? (
            <div className="card">
              <EmptyState icon={<ListMusic size={28} />} title="Make a lineup first" body="Create a lineup, then start a live session from it." action={<Link to="/lineups" className="btn-primary">Go to Lineups</Link>} />
            </div>
          ) : (
            <div className="space-y-2">
              {sets.map((s) => (
                <div key={s.id} className="w-full card p-3 sm:p-4 flex items-center gap-2 sm:gap-4 hover:border-accent/50">
                  <button onClick={() => nav(`/live?set=${s.id}`)} className="flex-1 min-w-0 flex items-center gap-3 sm:gap-4 text-left">
                    <div className="h-11 w-11 icon-tile shrink-0 max-sm:hidden"><Radio size={20} /></div>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold leading-tight line-clamp-2 break-words">{s.name || 'Lineup'}</div>
                      <div className="text-sm text-muted">{s.items.filter((i) => i.kind === 'song').length} songs</div>
                    </div>
                  </button>
                  <button className="btn-soft h-10 px-3 text-sm shrink-0" onClick={() => nav(`/lineups/${s.id}/slides`)} title="Edit the slides, like PowerPoint">
                    <Pencil size={15} /> Edit
                  </button>
                  <button className="btn-primary h-10 px-4 text-sm shrink-0" onClick={() => nav(`/live?set=${s.id}`)}>Lead</button>
                </div>
              ))}
            </div>
          )}
        </section>}

        {!onHub && <div className="card p-4 text-sm text-muted flex gap-3">
          <Wifi size={18} className="shrink-0 mt-0.5" />
          <p className="flex-1">
            {canGoOnline()
              ? 'With internet, people just type the code. No internet? Use “Join without internet” above, or the church laptop hub.'
              : 'You are offline. Phones can still connect: use “Join without internet” above, or the church laptop hub.'}{' '}
            <Link to="/help/connect" className="underline text-accent font-semibold">How to connect</Link>
          </p>
        </div>}
      </div>
    </div>
  );
}

// ============================== Shared helpers ==============================

export function useResolved(set: SharedSet | null) {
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
    <div className="fixed top-16 inset-x-3 mx-auto w-fit max-w-full z-[61] px-6 py-4 rounded-2xl bg-accent text-accent-ink text-3xl leading-tight text-center font-bold shadow-2xl ring-4 ring-white/70" role="status" aria-live="assertive">
      {flash.text}
    </div>
  );
}

/** `skew`: how far this device's clock is ahead of the leader's (ms), so every phone counts down together. */
export function useCountdown(timer: LivePos['timer'], skew = 0): string | null {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!timer) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [timer]);
  if (!timer) return null;
  const left = Math.max(0, Math.round((timer.endsAt + skew - now) / 1000));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

// ============================== Leader ==============================

// ============================== Follower ==============================

const ROLES: { value: Role; label: string; icon: React.ReactNode; desc: string }[] = [
  { value: 'musician', label: 'Musician', icon: <Guitar size={22} />, desc: 'Chords & lyrics, follows the leader' },
  { value: 'audience', label: 'Congregation', icon: <Users size={22} />, desc: 'Big lyrics only' },
  { value: 'stage', label: 'Stage monitor', icon: <MonitorSpeaker size={22} />, desc: 'Current + next line, clock, cues' },
  { value: 'display', label: 'Screen / projector', icon: <Tv size={22} />, desc: 'Only the slides, full screen. Best for screen sharing.' },
];

export function LiveFollowPage() {
  const { code = '' } = useParams();
  // A shared invite link (/live/join#PSL1~…) sent by text message: open the right session.
  if (code === 'join') return <JoinFromLink />;
  return <LiveFollow code={code} />;
}

function JoinFromLink() {
  const nav = useNavigate();
  useEffect(() => {
    const text = decodeURIComponent(location.hash.slice(1));
    const c = inviteCode(text);
    nav(c ? `/live/${c}?invite=${encodeURIComponent(text)}` : '/live?join=offline', { replace: true });
  }, [nav]);
  return null;
}

function LiveFollow({ code }: { code: string }) {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const settings = useSettings();
  const [role, setRole] = useState<Role | null>((params.get('role') as Role) ?? null);
  const [set, setSet] = useState<SharedSet | null>(null);
  const [pos, setPos] = useState<LivePos>(INITIAL_POS);
  const [status, setStatus] = useState<LiveStatus | null>(null);
  const [skew, setSkew] = useState(0);
  const [invite, setInvite] = useState<string | null>(params.get('invite'));
  const [addPerson, setAddPerson] = useState(false);
  // This phone shows only the slide (for sharing its screen to the projector).
  const [slidesOnly, setSlidesOnly] = useState(false);
  // A window of its own with only the slides (opened by openProjector).
  const win = params.get('win') === '1';
  const gotSet = useRef(false);
  const toast = useToasts();
  // Was this phone ever reached through a direct link or the hub? Then losing every link
  // means it has stopped following, and the person must be told (instead of a frozen slide).
  const hadOffline = useRef(false);
  if (status && (status.peers.length || status.hub)) hadOffline.current = true;
  const cutOff = !!status && hadOffline.current && !status.peers.length && !status.hub && status.online !== 'on';
  const [myStyle, setStyle] = useState<SlideStyle>(DEFAULT_STYLE);
  useWakeLock(!!role);

  useEffect(() => {
    void loadSlideStyle().then(setStyle);
  }, []);

  const transportRef = useRef<Transport | null>(null);
  const ctlKey = params.get('key') ?? '';

  useEffect(() => {
    if (!role) return;
    let t: Transport | null = null;
    let cancelled = false;
    let offStatus = () => {};
    let offLink = () => {};
    void connect(code, role, (m) => {
      if (m.t === 'set') {
        // The first lineup from the leader = this device is really connected: say so.
        if (!gotSet.current && role !== 'display' && role !== 'overlay') toast.push(`Connected! You're following the leader as ${ROLE_NAME[role]}.`);
        gotSet.current = true;
        if (role !== 'overlay' && !win) rememberSession(code, role, role === 'controller' ? { key: ctlKey, ...(params.get('part') === 'message' ? { part: 'message' } : {}) } : undefined);
        setSet(m.set);
      } else if (m.t === 'pos') {
        setPos(m.pos);
        if (m.now) setSkew(Date.now() - m.now);
      }
    }, () => {}).then((tr) => {
      if (cancelled) return tr.close();
      t = tr;
      transportRef.current = tr;
      setStatus(tr.status());
      offStatus = tr.onStatus(setStatus);
      // A new way in (internet came back, a phone paired): ask the leader for the lineup again.
      offLink = tr.onLink(() => tr.send({ t: 'hello', role, dev: deviceId(), name: myName() || undefined }));
      tr.send({ t: 'hello', role, dev: deviceId(), name: myName() || undefined });
    });
    // Ask again until the lineup arrives (the leader may start after us). Then stop.
    const retry = setInterval(() => {
      if (!gotSet.current) t?.send({ t: 'hello', role, dev: deviceId(), name: myName() || undefined });
    }, 4000);
    // 'Still here' for the leader's list of who is connected.
    const here = setInterval(() => t?.send({ t: 'here', role, dev: deviceId(), name: myName() || undefined }), 10_000);
    return () => {
      cancelled = true;
      clearInterval(retry);
      clearInterval(here);
      offStatus();
      offLink();
      t?.close();
    };
  }, [code, role]);

  const leave = () => {
    forgetSession();
    // Replace, so back from the join screen doesn't walk into the session just left.
    nav('/live', { replace: true });
  };
  const resolved = useResolved(set);
  // Background pictures too big to send: a screen on the leader's own device has them already.
  const [own, setOwn] = useState<{ deck?: DeckSlide[]; style: SlideStyle } | null>(null);
  useEffect(() => {
    let live = true;
    if (!set?.trimmed || !set.lineupId) return setOwn(null);
    void Promise.all([db.folders.get(set.lineupId), loadSlideStyle()]).then(([f, s]) => {
      if (live) setOwn(f ? { style: s, deck: liveDeck(f, useLibrary.getState().byId, s) } : null);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [set]);
  // Same look and same slides as the leader's editor (older leaders send neither: this screen's own look).
  const style = useMemo<SlideStyle>(() => own?.style ?? (set?.style ? { ...DEFAULT_STYLE, ...set.style } : myStyle), [own, set?.style, myStyle]);
  const deckParts = useMemo(() => liveParts(own?.deck && own.deck.length === set?.deck?.length ? own.deck : set?.deck, resolved), [own, set?.deck, resolved]);
  const at = deckParts.length ? slideAt(deckParts, pos) : -1;
  const slide = deckParts[at]?.slide;
  if (!role)
    return (
      <div className="max-w-xl mx-auto">
        <PageHeader back="/live" title={`Join session ${code}`} subtitle="How will you use this screen?" />
        <div className="px-4 md:px-8 grid gap-2">
          <label className="card p-4 block">
            <span className="text-sm font-semibold">Your name <span className="text-muted font-normal">(optional, so the leader sees who&apos;s here)</span></span>
            <input className="input mt-2" placeholder="e.g. Josh – Guitar" maxLength={30} defaultValue={myName()}
              onChange={(e) => setMyName(e.target.value)} autoComplete="name" />
          </label>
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

  if (invite && transportRef.current && !set)
    return (
      <ReplyPanel
        invite={invite}
        transport={transportRef.current}
        otherWay={status?.online === 'on' || !!status?.hub}
        onLinked={() => {
          setInvite(null);
          nav(`/live/${code}?role=${role}`, { replace: true });
        }}
        onCancel={() => setInvite(null)}
      />
    );
  if (invite && !set)
    return <div className="min-h-screen grid place-items-center"><div className="h-10 w-10 rounded-full border-2 border-accent border-t-transparent animate-spin" /></div>;

  const cur = resolved[pos.item];
  const next = cur?.parsed?.sections[pos.section + 1]
    ? { parsed: cur.parsed, section: pos.section + 1 }
    : resolved[pos.item + 1]?.parsed
      ? { parsed: resolved[pos.item + 1]!.parsed!, section: 0 }
      : null;

  // Livestream overlay (OBS / vMix browser source): transparent page, lyrics in the lower third.
  if (role === 'overlay')
    return (
      <OverlayView
        pos={pos}
        lines={slide ? (slide.kind === 'title' ? [] : slideWords(slide)) : sectionLines(cur?.parsed, pos.section)}
        title={cur?.song?.title}
        artist={cur?.song?.artist}
        church={set?.church}
        look={(params.get('look') as OverlayLook) ?? 'bar'}
      />
    );

  const projector = () => {
    if (opensInPlace()) return setSlidesOnly(true);
    void openProjector(code, ctlKey || undefined).then((r) => (r.result === 'blocked' ? setSlidesOnly(true) : toast.push(r.say)));
  };
  if (!set && win) return <ProjectorWaiting onExit={() => closeFullPage(nav, '/live')} />;
  if (!set)
    return (
      <WaitingScreen
        code={code}
        status={status}
        onLeave={leave}
        onScan={() => nav('/live?join=offline')}
      />
    );

  if (role === 'controller' && !slidesOnly && params.get('part') === 'message')
    return (
      <>
        <Toasts compact toasts={toast.toasts} />
        {cutOff && <div className="bg-danger text-white text-sm font-semibold py-2 px-4 text-center" role="alert">Lost the link to the leader. Reconnecting…</div>}
        <PastorView onProjector={projector} set={set} parts={deckParts} pos={pos} style={style} title={cur?.song?.title ?? cur?.item.title} onLeave={leave}
          send={(patch) => transportRef.current?.send({ t: 'ctl', key: ctlKey, pos: ctlPos(pos, patch, resolved) })}
          add={(draft, show) => transportRef.current?.send({ t: 'add', key: ctlKey, id: uid(), draft, show })} />
      </>
    );
  if (role === 'controller' && !slidesOnly)
    return (
      <>
      <Toasts compact toasts={toast.toasts} />
      <ControllerView
        onProjector={projector}
        style={style}
        set={set}
        resolved={resolved}
        parts={deckParts}
        pos={pos}
        onLeave={leave}
        // The leader checks the key, applies the move and re-broadcasts it to everyone.
        send={(patch) => transportRef.current?.send({ t: 'ctl', key: ctlKey, pos: ctlPos(pos, patch, resolved) })}
      />
      </>
    );
  const addBtn = transportRef.current ? (
    <>
      {/* Musicians have their own bar at the bottom: keep these under the header there instead of on top of it. */}
      <div className={`fixed right-4 z-[55] flex gap-2 ${role === 'musician' && !slidesOnly ? 'top-[4.25rem]' : 'bottom-4'}`}>
        <button className="btn-soft h-11 px-3 text-sm shadow-lift" onClick={projector} title="Only the slides, full screen (for the projector or a screen share)">
          <Maximize size={16} /> {opensInPlace() ? 'Slides only' : 'Projector window'}
        </button>
        {(status?.peers.length || status?.online !== 'on') && (
          <button className="btn-soft h-11 px-3 text-sm shadow-lift" onClick={() => setAddPerson(true)} title="Let the next person join through your phone (no internet needed)">
            <UserPlus size={16} /> Add a phone
          </button>
        )}
      </div>
      {addPerson && <AddPersonSheet transport={transportRef.current} onClose={() => setAddPerson(false)} />}
    </>
  ) : null;
  const notices = <Toasts toasts={toast.toasts} />;
  const lostBanner = cutOff ? (
    <button className="fixed top-0 inset-x-0 z-[65] bg-danger text-white text-sm font-semibold py-2.5 px-4 flex items-center justify-center gap-2"
      onClick={() => nav('/live?join=offline')}>
      <WifiOff size={16} /> {hubSocketUrl() ? 'Lost the hub. Reconnecting… (check you are on the same Wi-Fi / hotspot)' : 'Lost the link to the leader. Tap to scan their code again.'}
    </button>
  ) : null;
  if (role === 'musician' && !slidesOnly) return <>{notices}{lostBanner}{addBtn}<MusicianView set={set} resolved={resolved} pos={pos} onLeave={leave} fontSize={settings.fontSize} /></>;
  if (slidesOnly || role === 'audience' || role === 'display') {
    // A projector window opened by the leader carries the control key: it can move the slides too.
    const sendCtl = (patch: Partial<LivePos>) => transportRef.current?.send({ t: 'ctl', key: ctlKey, pos: ctlPos(pos, patch, resolved) });
    const sections = cur?.parsed?.sections ?? [];
    const control = (role === 'display' || slidesOnly) && ctlKey
      ? {
          black: () => sendCtl({ black: !pos.black }),
          next: () => {
            if (at >= 0) return void (at + 1 < deckParts.length && sendCtl(moveTo(deckParts, at + 1)!));
            if (pos.title) sendCtl({ section: pos.section });
            else if (pos.section + 1 < sections.length) sendCtl({ section: pos.section + 1 });
            else if (pos.item + 1 < resolved.length) sendCtl({ item: pos.item + 1, section: 0 });
          },
          prev: () => {
            if (at >= 0) return void (at > 0 && sendCtl(moveTo(deckParts, at - 1)!));
            if (!pos.title && pos.section === 0 && cur?.song) sendCtl({ item: pos.item, section: 0, title: true });
            else if (pos.section > 0) sendCtl({ section: pos.section - 1 });
            else if (pos.item > 0) sendCtl({ item: pos.item - 1, section: 0 });
          },
        }
      : undefined;
    const lock = params.get('lock') === '1';
    const exit = win ? () => closeFullPage(nav, '/live') : slidesOnly ? () => setSlidesOnly(false) : role === 'display' && !ctlKey && !lock ? () => setRole(null) : undefined;
    const lyrics = <BigLyrics onExit={exit} win={win} pos={pos} slide={slide} at={at} parsed={cur?.parsed} title={cur?.song?.title ?? cur?.item.title} artist={cur?.song?.artist} slides={slidesOnly || role === 'display'} style={style} control={control} set={set} lock={lock} />;
    // Congregation phones can add the next person too; a projector screen shows only slides.
    return role === 'audience' && !slidesOnly ? <>{notices}{lostBanner}{addBtn}{lyrics}</> : lyrics;
  }
  return <>{notices}{lostBanner}{addBtn}<StageView pos={pos} slide={slide} nextSlide={at >= 0 ? deckParts[at + 1]?.slide : undefined} parsed={cur?.parsed} title={cur?.song?.title} next={next} skew={skew} /></>;
}

/** "Waiting for the leader" that explains what to do when nothing happens (usually: no internet). */
function WaitingScreen({ code, status, onLeave, onScan }: { code: string; status: LiveStatus | null; onLeave: () => void; onScan: () => void }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(t);
  }, []);
  const offline = status?.online === 'off';
  return (
    <div className="min-h-screen grid place-items-center p-6 text-center">
      <div className="max-w-sm">
        <div className="h-10 w-10 mx-auto rounded-full border-2 border-accent border-t-transparent animate-spin" />
        <p className="mt-4 font-semibold">{status?.online === 'connecting' ? 'Connecting…' : 'Waiting for the leader…'}</p>
        <p className="text-sm text-muted mt-1">
          Session {code} · {status?.online === 'on' ? 'online' : status?.hub ? 'church laptop hub' : status?.peers.length ? 'direct link' : 'no internet'}
        </p>
        {(offline || slow) && (
          <div className="card p-4 mt-6 text-left text-sm space-y-2">
            <p className="font-semibold flex items-center gap-2"><HelpCircle size={16} className="text-accent" /> Nothing showing?</p>
            {offline ? (
              <p>This phone has <b>no internet</b>, so the code alone can't find the leader. Join without internet instead:</p>
            ) : (
              <p>Check the leader has started leading the lineup with code <b>{code}</b>. On a hotspot with no internet, join without internet instead:</p>
            )}
            <button className="btn-primary w-full" onClick={onScan}><ScanLine size={16} /> Join without internet</button>
          </div>
        )}
        <button className="btn-ghost mt-6" onClick={onLeave}><ArrowLeft size={18} /> Leave</button>
      </div>
    </div>
  );
}

/** What the screens show now, and the next slide: the second leader sees the slides too. */
function SlidesNowNext({ now, next, style, pos }: { now: DeckSlide; next?: DeckSlide; style: SlideStyle; pos: LivePos }) {
  const [big, setBig] = useState(() => localStorage.getItem('psalter-coleader-big') !== '0');
  const toggle = () => { localStorage.setItem('psalter-coleader-big', big ? '0' : '1'); setBig(!big); };
  const state = pos.loop ? 'Welcome loop showing' : pos.black ? 'Black screen' : 'On the screens';
  return (
    <div className="flex items-end gap-3" aria-label="What the screens show">
      <div className={big ? 'w-[64%] shrink-0' : 'w-[42%] shrink-0'}>
        <div className={`text-[0.6875rem] font-bold uppercase tracking-wider mb-1 ${pos.loop || pos.black ? 'text-praise' : 'text-ok'}`}>{state}</div>
        <button className="block w-full rounded-xl overflow-hidden ring-2 ring-ok/70" onClick={toggle} title={big ? 'Smaller preview' : 'Bigger preview'}>
          <SlideView slide={now} style={now.kind === 'title' && !now.style ? { ...style, titleBox: style.titleBox ?? true } : style} black={pos.black} />
        </button>
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[0.6875rem] font-bold uppercase tracking-wider mb-1 text-muted">Next</div>
        {next ? <div className="rounded-lg overflow-hidden opacity-80"><SlideView slide={next} style={style} /></div> : <div className="text-xs text-muted">End of the lineup</div>}
      </div>
    </div>
  );
}

/** The projector window before the lineup arrives. */
function ProjectorWaiting({ onExit }: { onExit: () => void }) {
  useSlidesExit(onExit);
  useEffect(() => { document.title = 'Psalter projector'; }, []);
  return <div className="fixed inset-0 bg-black grid place-items-center text-white/40 text-sm">Waiting for the leader… (Esc closes)</div>;
}

/** A helper's move, with the title slide rule applied (same as the leader's console). */
function ctlPos(pos: LivePos, patch: Partial<LivePos>, resolved: ReturnType<typeof useResolved>): LivePos {
  const moved = patch.item !== undefined || patch.section !== undefined;
  const newSong = patch.item !== undefined && patch.item !== pos.item;
  return { ...pos, ...(moved ? { loop: false, slide: undefined, title: newSong && !!resolved[patch.item!]?.song } : {}), ...patch };
}

function sectionLines(parsed: ParsedSong | undefined, i: number): string[] {
  return (parsed?.sections[i]?.lines.filter((l) => l.kind === 'lyric') as { text: string }[] | undefined)?.map((l) => l.text) ?? [];
}

function BigLyrics({ pos, slide, at = -1, parsed, title, artist, slides, style, control, set, lock, onExit, win = false }: {
  pos: LivePos; parsed?: ParsedSong; title?: string; artist?: string; slides: boolean; style: SlideStyle;
  /** The exact slide (and its number), when the leader's slides were edited by hand. */
  slide?: DeckSlide; at?: number;
  /** Present when this screen was opened by the leader: tap / arrow keys move the slides. */
  control?: { next: () => void; prev: () => void; black: () => void };
  set?: SharedSet;
  /** Projector screen joined by QR: no hints, just slides. */
  lock?: boolean;
  /** Leaves the slides-only screen: Esc, back twice, or press and hold for an Exit button. */
  onExit?: () => void;
  /** A projector window: nothing ever shows over the slides; clicking it never moves them. */
  win?: boolean;
}) {
  useFullScreen(slides, !win);
  useSlidesExit(() => onExit?.(), slides && !!onExit);
  const [exitShown, setExitShown] = useState(false);
  const screenRef = useRef<HTMLDivElement>(null);
  useLongPress(screenRef, () => !win && setExitShown(true));
  // Without the leader's key, B makes only this screen black.
  const [dark, setDark] = useState(false);
  useEffect(() => {
    if (!slides) return;
    const onKey = (e: KeyboardEvent) => e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey && toggleFullScreen();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [slides]);
  useEffect(() => {
    if (!exitShown) return;
    const t = setTimeout(() => setExitShown(false), 3000);
    return () => clearTimeout(t);
  }, [exitShown]);
  // Welcome loop before the service. This screen also starts by itself at the service time
  // (in case the leader's phone is asleep), then stays on the first slide.
  useEffect(() => { if (win) document.title = 'Psalter projector'; }, [win]);
  const startAt = useMemo(() => parseLocalDateTime(set?.scheduledAt), [set?.scheduledAt]);
  const [selfStarted, setSelfStarted] = useState(false);
  useEffect(() => {
    if (!pos.loop) return setSelfStarted(false);
    if (set?.autoStart === false || !startAt) return;
    const ms = startAt.getTime() - Date.now();
    // Already past the service time: the leader started the loop by hand. It plays until they stop it.
    if (ms <= 0) return;
    const t = setTimeout(() => setSelfStarted(true), Math.min(ms, 2 ** 31 - 1));
    return () => clearTimeout(t);
  }, [pos.loop, set?.autoStart, startAt]);
  const showLoop = !!pos.loop && !selfStarted;
  const loopSlides = useMemo<LoopSlide[]>(
    () => [
      ...(set?.loop?.welcome !== undefined ? [null] : []),
      ...(set?.loop?.slides ?? []).map((a, i) => (a.deck ? { id: `d${i}`, deck: a.deck, style: { ...DEFAULT_STYLE, ...a.style } } : { id: `a${i}`, ...a })),
    ],
    [set?.loop],
  );
  const loopChurch = useMemo(() => ({ ...EMPTY_PROFILE, name: set?.church?.name ?? '', color: set?.church?.color ?? EMPTY_PROFILE.color, welcome: set?.loop?.welcome ?? '' }), [set?.church, set?.loop?.welcome]);
  const order = slide ? at : pos.item * 1000 + pos.section;
  const lastOrder = useRef(order);
  const dir: 1 | -1 = order >= lastOrder.current ? 1 : -1;
  useEffect(() => {
    lastOrder.current = order;
  }, [order]);
  const swipeBox = useRef<HTMLDivElement>(null);
  useSwipe(swipeBox, { onNext: () => control?.next(), onPrev: () => control?.prev(), follow: false });
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (!lock) return;
    const t = setTimeout(() => setHidden(true), 2500);
    return () => clearTimeout(t);
  }, [lock]);
  const lines = slide ? slideWords(slide) : sectionLines(parsed, pos.section);
  // When a new song starts, show its title card first (like a PowerPoint cover), then the lyrics.
  const [titleUntil, setTitleUntil] = useState(0);
  const [, tick] = useState(0);
  const lastItem = useRef(pos.item);
  useEffect(() => {
    if (pos.item !== lastItem.current) {
      lastItem.current = pos.item;
      setTitleUntil(Date.now() + 4000);
      const t = setTimeout(() => tick((x) => x + 1), 4050);
      return () => clearTimeout(t);
    }
  }, [pos.item]);
  // A section change (other than the first) ends the title card early.
  useEffect(() => {
    if (pos.section > 0) setTitleUntil(0);
  }, [pos.section]);
  const [hintVisible, setHintVisible] = useState(false);
  usePedalKeys({ next: () => control?.next(), prev: () => control?.prev(), black: slides ? () => (control ? control.black() : setDark((d) => !d)) : undefined });
  const showTitle = (pos.title !== undefined ? pos.title : Date.now() < titleUntil) && !!title;

  if (slides)
    return (
      <div
        ref={screenRef}
        className={`fixed inset-0 bg-black select-none ${win ? (hintVisible ? 'cursor-default' : 'cursor-none') : control && !lock ? 'cursor-pointer' : 'cursor-none'}`}
        onDoubleClick={() => (win ? toggleFullScreen() : void document.documentElement.requestFullscreen?.().catch(() => undefined))}
        onMouseMove={() => {
          if (!control && !win) return;
          setHintVisible(true);
          window.clearTimeout((window as unknown as { __h?: number }).__h);
          (window as unknown as { __h?: number }).__h = window.setTimeout(() => setHintVisible(false), 2000);
        }}
        onClick={(e) => {
          if (!control || win || exitShown) return;
          const left = e.clientX < window.innerWidth / 3;
          if (left) control.prev();
          else control.next();
        }}
      >
        <div ref={swipeBox} className="relative h-full w-full">
          {showLoop ? (
            <WelcomeLoop slides={loopSlides.length ? loopSlides : [null]} church={loopChurch} seconds={set?.loop?.seconds ?? 8} countdownTo={startAt} schedule={set?.church?.countdown ? set.church : null} fill />
          ) : (
            <SlideStage
              fill
              slide={slide ?? (showTitle ? { kind: 'title', title, subtitle: artist, lines: [], itemIndex: pos.item } : { kind: 'lyrics', lines, itemIndex: pos.item })}
              slideKey={slide ? `s${at}` : `${pos.item}-${pos.section}-${showTitle ? 't' : 'l'}`}
              style={showTitle && !slide ? { ...style, titleBox: style.titleBox ?? true } : style}
              black={pos.black || dark}
              dir={dir}
              animate
            />
          )}
        </div>
        {onExit && exitShown && (
          <button className="fixed bottom-4 left-1/2 -translate-x-1/2 h-12 px-5 rounded-2xl bg-black/75 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
            onClick={(e) => { e.stopPropagation(); onExit(); }}>
            <X size={18} /> Exit full screen
          </button>
        )}
        {onExit && !win && <SlidesHint move={!!control} />}
        {lock && !hidden && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 rounded-full bg-black/70 text-white/90 text-sm px-4 py-2 pointer-events-none">
            Projector screen · double-tap for full screen
          </div>
        )}
        {control && hintVisible && !lock && !win && !onExit && (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/70 text-white/90 text-sm px-4 py-2">
            Click or tap: right side = next, left side = back · ← → keys work too · double-click = full screen
          </div>
        )}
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

function StageView({ pos, slide, nextSlide, parsed, title, next, skew = 0 }: { pos: LivePos; slide?: DeckSlide; nextSlide?: DeckSlide; parsed?: ParsedSong; title?: string; next: { parsed: ParsedSong; section: number } | null; skew?: number }) {
  const [clock, setClock] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const countdown = useCountdown(pos.timer, skew);
  const lines = slide ? slideWords(slide) : sectionLines(parsed, pos.section);
  const nextLabel = slide ? (nextSlide?.kind === 'title' ? 'Next song' : nextSlide?.label) : next?.parsed.sections[next.section]?.label;
  const nextLine = slide ? slideWords(nextSlide)[0] : sectionLines(next?.parsed, next?.section ?? 0)[0];
  return (
    <div className="fixed inset-0 bg-black text-white flex flex-col p-6">
      <div className="flex items-center justify-between text-white/60 text-lg">
        <span className="truncate">{title} · {slide ? slide.label ?? '' : parsed?.sections[pos.section]?.label}</span>
        <span className="font-mono text-3xl text-white">{clock.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
      </div>
      <div className="flex-1 grid place-items-center">
        <div className="text-center font-sans font-bold leading-tight" style={{ fontSize: `min(6vw, ${(62 / Math.max(3, lines.length) / 1.2).toFixed(2)}vh)` }}>
          {lines.map((l, i) => <div key={i}>{l}</div>)}
        </div>
      </div>
      <div className="flex items-end justify-between gap-6">
        <div className="text-white/50 text-2xl min-w-0">
          <div className="text-sm uppercase tracking-widest mb-1">Next · {nextLabel}</div>
          <div className="truncate">{nextLine ?? '—'}</div>
        </div>
        {countdown && <div className="font-mono text-5xl text-yellow-300 shrink-0">{countdown}</div>}
      </div>
      <CueBorder cue={pos.cue} />
      <Flash flash={pos.flash} />
      <BandNote note={pos.band} />
    </div>
  );
}

function MusicianView({ set, resolved, pos, onLeave, fontSize }: { set: SharedSet; resolved: ReturnType<typeof useResolved>; pos: LivePos; onLeave: () => void; fontSize: number }) {
  const settings = useSettings();
  const [follow, setFollow] = useState(true);
  const [nns, setNns] = useState(false);
  // Words hidden, only the chords (remembered on this phone).
  const [chordsOnly, setChordsOnlyState] = useState(() => localStorage.getItem('psalter-chords-only') === '1');
  const setChordsOnly = (v: boolean) => { setChordsOnlyState(v); localStorage.setItem('psalter-chords-only', v ? '1' : '0'); };
  const [mineOpen, setMineOpen] = useState(false);
  const cur = resolved[pos.item];
  // Just for this phone (remembered per song): a capo, and/or a different key (e.g. a transposing instrument).
  const songId = cur?.song?.id ?? '';
  const [mine, setMineState] = useState<Mine>(() => loadMine(songId));
  useEffect(() => setMineState(loadMine(songId)), [songId]);
  const setMine = (m: Mine) => {
    setMineState(m);
    if (songId) localStorage.setItem(`psalter-mine-${songId}`, JSON.stringify(m));
  };
  const display = useMemo(() => {
    if (!cur?.parsed) return null;
    const shapes = transposeSong(cur.parsed, mine.shift - mine.capo);
    return nns ? toNashville(shapes) : shapes;
  }, [cur, nns, mine]);
  const soundingKey = cur?.key ? transposeKey(cur.key, mine.shift) : '';
  const shapeKey = cur?.key ? transposeKey(cur.key, mine.shift - mine.capo) : '';
  // Last part of this song (or its title is up and it has one part): show what's next.
  const lastPart = !!cur?.parsed && pos.section >= (cur.parsed.sections.length || 1) - 1 && !pos.title;
  const nextItem = resolved[pos.item + 1];
  const nextChords = useMemo(() => {
    if (!nextItem?.parsed) return [];
    const p = transposeSong(nextItem.parsed, loadMine(nextItem.song?.id ?? '').shift - loadMine(nextItem.song?.id ?? '').capo);
    const out: string[] = [];
    for (const l of p.sections[0]?.lines ?? []) if (l.kind === 'lyric') for (const c of l.chords) if (!out.includes(c.chord) && out.length < 5) out.push(c.chord);
    return out;
  }, [nextItem]);

  useEffect(() => {
    if (!follow) return;
    // Jump at once: musicians need the new part the moment the leader taps, not after an animation.
    if (pos.section === 0) window.scrollTo({ top: 0, behavior: 'auto' });
    else scrollToSection(pos.section, true);
  }, [pos.item, pos.section, follow]);

  return (
    <div className="min-h-screen pb-48 sm:pb-36">
      <div className="sticky top-0 z-30 glass border-b border-line/60">
        <div className="max-w-3xl mx-auto px-3 h-14 flex items-center gap-2">
          <button className="icon-btn" onClick={onLeave} aria-label="Leave"><X size={20} /></button>
          <div className="flex-1 min-w-0">
            <div className="font-semibold truncate">{cur?.song?.title ?? cur?.item.title}</div>
            <div className="text-xs text-muted">{pos.item + 1}/{resolved.length} · {set.name}</div>
          </div>
          {cur?.key && (
            <button onClick={() => setMineOpen(true)} className="h-9 px-3 rounded-lg bg-accent/15 text-accent font-mono font-bold flex items-center gap-1.5" title="Capo or key just for this phone">
              {soundingKey}
              {mine.capo > 0 && <span className="text-[0.6875rem] font-sans font-semibold">capo {mine.capo} · {shapeKey} shapes</span>}
            </button>
          )}
        </div>
      </div>
      <div className="max-w-3xl mx-auto px-5 pt-5">
        {display ? (
          <ChordChart song={display} showChords={cur?.item.showChords !== false} showLabels fontSize={fontSize} fontClass={FONT_CLASS[settings.lyricFont]} activeSection={pos.section} chordsOnly={chordsOnly && cur?.item.showChords !== false} />
        ) : (
          <div className="card p-6 text-center font-serif text-2xl">{cur?.item.title}</div>
        )}
        {cur?.item.transition && <p className="text-accent font-semibold mt-4">→ {cur.item.transition}</p>}
      </div>
      <div className="fixed bottom-0 inset-x-0 z-30 glass-bar border-t border-line/60 safe-bottom">
        {lastPart && nextItem && (
          <div className="max-w-3xl mx-auto px-3 pt-2">
            <div className="rounded-xl bg-accent/15 px-3 py-2 text-sm flex items-center gap-2">
              <span className="font-bold text-accent shrink-0">Next song</span>
              <span className="font-semibold truncate">{nextItem.song?.title ?? nextItem.item.title}</span>
              {nextItem.key && <span className="font-mono font-bold shrink-0">· {transposeKey(nextItem.key, loadMine(nextItem.song?.id ?? '').shift)}</span>}
              {nextChords.length > 0 && <span className="font-mono text-muted truncate">· {nextChords.join(' ')}</span>}
            </div>
          </div>
        )}
        <div className="max-w-3xl mx-auto px-3 py-2 flex flex-wrap sm:flex-nowrap items-center gap-2">
          <button onClick={() => setFollow((f) => !f)} className={`btn h-11 basis-full sm:basis-auto flex-1 ${follow ? 'bg-accent text-accent-ink' : 'bg-raised'}`}>
            {follow ? <Eye size={18} /> : <EyeOff size={18} />} {follow ? 'Following leader' : 'Scrolling myself'}
          </button>
          <button onClick={() => setChordsOnly(!chordsOnly)} aria-pressed={chordsOnly} title={chordsOnly ? 'Show the lyrics again' : 'Hide the lyrics, show only the chords'}
            className={`btn h-11 px-3 flex-1 sm:flex-none ${chordsOnly ? 'bg-accent/20 text-accent' : 'bg-raised'}`}>
            <Music size={18} /> Chords only
          </button>
          <button onClick={() => setNns((n) => !n)} className={`btn h-11 ${nns ? 'bg-accent/20 text-accent' : 'bg-raised'}`}>1·4·5</button>
          <button className="icon-btn bg-raised" onClick={() => settings.set({ fontSize: Math.max(12, settings.fontSize - 2) })} aria-label="Smaller">A−</button>
          <button className="icon-btn bg-raised" onClick={() => settings.set({ fontSize: Math.min(56, settings.fontSize + 2) })} aria-label="Larger">A+</button>
        </div>
      </div>
      <CueBorder cue={pos.cue} />
      <Flash flash={pos.flash} />
      <BandNote note={pos.band} />
      {mineOpen && cur?.key && (
        <Sheet title="Just for this phone" onClose={() => setMineOpen(false)}>
          <div className="px-3 pb-3 space-y-4">
            <p className="text-sm text-muted">Only your chords change. Everyone else, and the song&apos;s key for the band, stay the leader&apos;s choice. Remembered for this song.</p>
            <Stepper label="Capo" hint={mine.capo ? `Play ${shapeKey} shapes, sounds in ${soundingKey}` : 'No capo'} value={mine.capo}
              onChange={(v) => setMine({ ...mine, capo: Math.max(0, Math.min(9, v)) })} />
            <div className="space-y-1.5">
              <div><span className="font-semibold">My key</span> <span className="text-xs text-muted">{mine.shift ? `${soundingKey} (e.g. a transposing instrument)` : `Same as the band: ${cur.key}`}</span></div>
              <KeyGrid songKey={cur.key} now={0} value={mine.shift} onPick={(shift) => setMine({ ...mine, shift })} />
            </div>
            <button className="btn-soft w-full" onClick={() => setMine({ capo: 0, shift: 0 })}>Reset</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

interface Mine {
  capo: number;
  shift: number;
}
function loadMine(songId: string): Mine {
  try {
    const m = JSON.parse(localStorage.getItem(`psalter-mine-${songId}`) ?? '') as Partial<Mine>;
    return { capo: Number(m.capo) || 0, shift: Number(m.shift) || 0 };
  } catch {
    return { capo: 0, shift: 0 };
  }
}

function Stepper({ label, hint, value, onChange }: { label: string; hint: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 min-w-0">
        <div className="font-semibold">{label}</div>
        <div className="text-xs text-muted">{hint}</div>
      </div>
      <div className="flex items-center rounded-xl bg-raised">
        <button className="icon-btn" onClick={() => onChange(value - 1)} aria-label={`${label} down`}><Minus size={16} /></button>
        <span className="font-mono font-bold text-lg min-w-[2.5rem] text-center">{value}</span>
        <button className="icon-btn" onClick={() => onChange(value + 1)} aria-label={`${label} up`}><Plus size={16} /></button>
      </div>
    </div>
  );
}

/** A message from the leader to the band (musician + stage screens only, never the projector). */
function BandNote({ note }: { note: LivePos['band'] }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    // An old message (someone joining later gets the last one) isn't shown again.
    if (!note || Date.now() - note.at > 15_000) return setShow(false);
    setShow(true);
    const t = setTimeout(() => setShow(false), 8000);
    return () => clearTimeout(t);
  }, [note?.at]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!show || !note) return null;
  return (
    <button onClick={() => setShow(false)} className="fixed inset-x-3 top-16 z-[62] mx-auto max-w-xl rounded-2xl bg-praise text-white shadow-2xl px-5 py-4 text-center" aria-live="assertive">
      <div className="text-xs font-semibold uppercase tracking-widest opacity-80">From the leader</div>
      <div className="text-3xl font-bold leading-tight mt-0.5">{note.text}</div>
    </button>
  );
}

/** A helper who received the leader's "Share control" link: moves the slides for everyone. */
function ControllerView({ set, resolved, parts, pos, onLeave, send, onProjector, style }: {
  onProjector: () => void; style: SlideStyle;
  set: SharedSet; resolved: ReturnType<typeof useResolved>; parts: LivePart[]; pos: LivePos; onLeave: () => void; send: (patch: Partial<LivePos>) => void;
}) {
  const cur = resolved[pos.item];
  const sections = cur?.parsed?.sections ?? [];
  const at = parts.length ? slideAt(parts, pos) : -1;
  const all = parts.map((p) => p.slide);
  const repeats = repeatParts(pos.item, cur?.parsed, parts);
  const now = partNow(repeats, pos, at >= 0 ? all[at] : undefined);
  const blocks = lineupBlocks(set.items), here = blockAt(blocks, pos.item), inMessage = !!blocks[here]?.message;
  const step = (d: 1 | -1) => {
    if (at >= 0) {
      const m = moveTo(parts, at + d);
      return m && send(m);
    }
    // Same as the leader: Next from a song's title shows its first part; Back from part 1 shows the title.
    if (d === 1 && pos.title && cur?.song) return send({ section: pos.section });
    if (d === -1 && !pos.title && pos.section === 0 && cur?.song) return send({ section: 0, title: true });
    const n = pos.section + d;
    if (n >= 0 && n < sections.length) send({ section: n });
    else if (d === 1 && pos.item < resolved.length - 1) send({ item: pos.item + 1, section: 0 });
    else if (d === -1 && pos.item > 0) send({ item: pos.item - 1, section: 0 });
  };
  usePedalKeys({ next: () => step(1), prev: () => step(-1), black: () => send({ black: !pos.black }) });
  return (
    <div className="min-h-screen pb-28">
      <header className="sticky top-0 z-30 glass border-b border-line/60">
        <div className="max-w-3xl mx-auto px-3 h-14 flex items-center gap-2">
          <button className="icon-btn" onClick={onLeave} aria-label="Leave"><X size={20} /></button>
          <div className="flex-1 min-w-0">
            <div className="font-semibold truncate">Co-leader · {set.name}</div>
            <div className="text-xs text-muted">You are moving the slides for everyone</div>
          </div>
          <button className="btn-soft h-11 px-3 text-sm" onClick={onProjector} title="Only the slides, full screen"><Tv size={17} /> Projector</button>
        </div>
      </header>
      <div className="max-w-3xl mx-auto px-4 pt-4 space-y-4">
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {blocks.map((b, i) => (
            <button key={i} onClick={() => send({ item: b.first, section: 0 })}
              className={`shrink-0 rounded-xl px-3 py-2 border-2 text-sm font-semibold ${i === here ? 'border-accent bg-accent/10' : 'border-line/60 bg-surface'}`}>
              {i + 1}. {b.message ? 'Message' : resolved[b.first]?.song?.title ?? resolved[b.first]?.item.title}
            </button>
          ))}
        </div>
        <div className="card p-4">
          <SlidesNowNext style={style} pos={pos}
            now={at >= 0 && all[at] ? all[at] : pos.title && cur?.song ? { kind: 'title', title: cur.song.title, subtitle: cur.song.artist, lines: [], itemIndex: pos.item } : { kind: 'lyrics', lines: sectionLines(cur?.parsed, pos.section), itemIndex: pos.item }}
            next={at >= 0 ? all[at + 1] : undefined} />
          <div className="text-xs font-semibold text-accent uppercase tracking-wider mt-3">{inMessage ? 'Message' : 'Now playing'}</div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold mt-1">{cur?.song?.title ?? cur?.item.title}</h1>
          {pos.title && cur?.song && <p className="text-sm text-accent font-semibold mt-1">The title slide is showing. Tap Next part (or a part) for the lyrics.</p>}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {at >= 0 ? parts.map((p, i) => blockAt(blocks, p.item) === here && (
            <button key={i} onClick={() => send(moveTo(parts, i)!)}
              className={`text-left rounded-2xl p-3 border-2 ${i === at ? 'border-accent bg-accent text-accent-ink' : 'border-line/60 bg-surface'}`}>
              <div className="text-xs font-bold uppercase tracking-wider">{p.title ? 'Title' : slidePartName(all, i) || p.slide.title || `Slide ${i + 1}`}</div>
              <div className="text-sm line-clamp-2 opacity-80">{inMessage ? p.slide.lines[0] : slideWords(p.slide)[0]}</div>
            </button>
          )) : sections.map((s, i) => (
            <button key={i} onClick={() => send({ section: i })}
              className={`text-left rounded-2xl p-3 border-2 ${i === pos.section ? 'border-accent bg-accent text-accent-ink' : 'border-line/60 bg-surface'}`}>
              <div className="text-xs font-bold uppercase tracking-wider">{s.label}</div>
              <div className="text-sm line-clamp-2 opacity-80">{(s.lines.find((l) => l.kind === 'lyric') as { text: string } | undefined)?.text}</div>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button className={`btn h-12 ${pos.black ? 'bg-ink text-bg' : 'btn-soft'}`} onClick={() => send({ black: !pos.black })}><EyeOff size={18} /> {pos.black ? 'Show lyrics' : 'Black screen'}</button>
          {repeats.map((r) => (
            <button key={`${r.code}-${r.label}`} className={`btn h-12 text-sm ${r === now ? 'bg-accent text-accent-ink' : 'bg-accent/15 text-accent'}`} onClick={() => send({ ...r.move, flash: { text: cueText(r, now, pos, at), at: Date.now() } })}>
              <Repeat size={16} /> {r === now ? `Repeat ${r.label}` : r.label}
            </button>
          ))}
        </div>
      </div>
      <div className="fixed bottom-0 inset-x-0 z-30 glass-bar border-t border-line/60 safe-bottom">
        <div className="max-w-3xl mx-auto px-3 py-2.5 flex gap-2">
          <button className="btn-soft h-14 flex-1" onClick={() => step(-1)}><ChevronLeft size={22} /> Previous</button>
          <button className="btn-primary h-14 flex-[2]" onClick={() => step(1)}>Next part <ChevronRight size={22} /></button>
        </div>
      </div>
    </div>
  );
}

type OverlayLook = 'bar' | 'shadow' | 'green';

/**
 * For livestreams: a see-through page that OBS/vMix lays over the camera. Lyrics sit in the lower third;
 * a "Now singing" credit shows for a few seconds when each song starts. look=green gives a chroma-key background.
 */
function OverlayView({ pos, lines, title, artist, church, look }: {
  pos: LivePos; lines: string[]; title?: string; artist?: string; church?: { name: string; color: string }; look: OverlayLook;
}) {
  const [credit, setCredit] = useState(false);
  const lastItem = useRef(-1);
  useEffect(() => {
    // Transparent page background (OBS shows the camera behind it).
    const prev = [document.documentElement.style.background, document.body.style.background, document.body.style.backgroundImage];
    document.documentElement.style.background = look === 'green' ? '#00FF00' : 'transparent';
    document.body.style.background = look === 'green' ? '#00FF00' : 'transparent';
    document.body.style.backgroundImage = 'none';
    return () => {
      document.documentElement.style.background = prev[0]!;
      document.body.style.background = prev[1]!;
      document.body.style.backgroundImage = prev[2]!;
    };
  }, [look]);
  useEffect(() => {
    if (pos.item === lastItem.current) return;
    lastItem.current = pos.item;
    setCredit(true);
    const t = setTimeout(() => setCredit(false), 6000);
    return () => clearTimeout(t);
  }, [pos.item]);

  // Lower thirds read best with at most 2–3 lines; long sections use smaller text.
  const size = lines.length <= 2 ? '4.2vw' : lines.length <= 4 ? '3.2vw' : '2.4vw';
  const textShadow = '0 0.25vw 0.9vw rgba(0,0,0,.9), 0 0 0.2vw rgba(0,0,0,.9)';
  return (
    <div className="fixed inset-0 pointer-events-none select-none" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
      {credit && title && (
        <div className="absolute top-[6%] left-[4%] px-[1.4vw] py-[0.8vw] rounded-[0.6vw] text-white" style={{ background: church ? `color-mix(in srgb, ${church.color} 88%, transparent)` : 'rgba(20,35,61,0.85)', borderLeft: '0.4vw solid #D7B56F', animation: 'appear .5s ease both' }}>
          <div className="uppercase tracking-[0.2em] text-[#D7B56F] font-semibold" style={{ fontSize: '1vw' }}>Now singing</div>
          <div className="font-bold" style={{ fontSize: '2vw' }}>{title}</div>
          {artist && <div className="opacity-80" style={{ fontSize: '1.2vw' }}>{artist}</div>}
          {church && <div className="opacity-70 mt-[0.4vw]" style={{ fontSize: '0.95vw' }}>{church.name}</div>}
        </div>
      )}
      {!pos.black && lines.length > 0 && (
        <div className="absolute inset-x-0 bottom-[5%] flex justify-center px-[5%]">
          <div
            className="text-center text-white font-bold leading-tight"
            style={{
              fontSize: size,
              textShadow: look === 'bar' ? 'none' : textShadow,
              background: look === 'bar' ? 'rgba(0,0,0,0.62)' : 'transparent',
              padding: look === 'bar' ? '1vw 2.5vw' : 0,
              borderRadius: '0.8vw',
            }}
          >
            {lines.map((l, i) => <div key={i}>{l}</div>)}
          </div>
        </div>
      )}
      <style>{'@keyframes appear{from{opacity:0;transform:translateY(-0.6vw)}to{opacity:1;transform:none}}'}</style>
    </div>
  );
}
