import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBackCloses } from '../lib/backStack';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  X, ChevronLeft, ChevronRight, Repeat, Timer, Minus, Plus, EyeOff, Eye, Users, Guitar, MonitorSpeaker, Tv, Wifi, WifiOff,
  KeyRound, Radio, MoreHorizontal, MessageSquare, GalleryHorizontal, Link2, Smartphone, Play, Clock, Laptop, ListPlus, Square,
} from 'lucide-react';
import { transposeKey } from '@psalter/core';
import { useSets, songItem, loadSlideStyle, DEFAULT_STYLE, type SlideStyle } from '../lib/sets';
import { useLibrary } from '../lib/library';
import {
  INITIAL_POS, ROLE_NAME, connect, controlKeyFor, endSession, liveSnapshot, sessionCodeFor,
  type LiveMsg, type LivePos, type LiveStatus, type PeerCounts, type Role, type Transport,
} from '../lib/live';
import { parseLocalDateTime } from '../lib/church';
import { uid } from '../lib/db';
import { SongPicker } from '../components/SongPicker';
import { SlideView } from '../components/SlideView';
import { SlideRail, type RailItem } from '../components/SlideRail';
import { ConnectSheet } from '../components/ConnectSheet';
import { Toasts, useToasts } from '../components/LiveToast';
import { Tip } from '../components/Tip';
import { useMedia, usePedalKeys, useWakeLock } from '../lib/hooks';
import { useLongPress, useSwipe } from '../lib/swipe';
import { Sheet } from './SongPage';
import { useCountdown, useResolved } from './LivePage';

interface Part {
  item: number;
  section: number;
  badge: string;
  label: string;
  text: string;
  title: string;
}

/**
 * The worship leader's console.
 * Phone: preview on top (swipe it), song + parts, a bottom bar (Back · Next · Slides · More).
 * Laptop / landscape: slide strip on the left, preview and controls on the right.
 */
export function LiveLeader({ setId }: { setId: string }) {
  const nav = useNavigate();
  const { sets, loaded, load, updateItems, update } = useSets();
  const byId = useLibrary((s) => s.byId);
  const folder = sets.find((s) => s.id === setId);
  const [code] = useState(() => sessionCodeFor(setId));
  const [ctlKey] = useState(() => controlKeyFor(setId));
  const [pos, setPos] = useState<LivePos>({ ...INITIAL_POS, title: true });
  const [peers, setPeers] = useState<PeerCounts>({ total: 0 });
  const [transport, setTransport] = useState<Transport | null>(null);
  const [status, setStatus] = useState<LiveStatus | null>(null);
  // Started with Sunday mode: open the all-in-one setup right away.
  const [params] = useSearchParams();
  const [sunday, setSunday] = useState(params.get('sunday') === '1');
  const [sheet, setSheet] = useState<null | 'connect' | 'more' | 'picker' | 'slides' | 'band'>(sunday ? 'connect' : null);
  const [clean, setClean] = useState(false);
  const [style, setStyle] = useState<SlideStyle>(DEFAULT_STYLE);
  const wide = useMedia('(min-width: 1024px), (orientation: landscape) and (min-width: 640px)');
  // Three columns only when this page itself has the room (the app menu takes ~290px on a
  // tablet in landscape). Otherwise slides + one column, with the controls under the song.
  const root = useRef<HTMLDivElement>(null);
  const [roomy, setRoomy] = useState(false);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setRoomy((e?.contentRect.width ?? 0) >= 1120));
    ro.observe(el);
    return () => ro.disconnect();
  }, [folder?.id, clean]);
  const three = wide && roomy;
  const posRef = useRef(pos);
  posRef.current = pos;
  const snapshot = useMemo(() => (folder ? liveSnapshot(folder, byId) : null), [folder, byId]);
  const snapRef = useRef(snapshot);
  snapRef.current = snapshot;
  useWakeLock(true);
  const toast = useToasts();
  const pushRef = useRef(toast.push);
  pushRef.current = toast.push;
  // Who is following: every device says hello, then "here" every 10 s (also through other phones and the hub).
  const [roster, setRoster] = useState<Map<string, Member>>(() => new Map());
  const seen = useCallback((dev: string, role: Role, name?: string) => {
    setRoster((old) => {
      const prev = old.get(dev);
      const who = memberLabel(role, name);
      if (!prev) pushRef.current(`${who} joined and is following you.`);
      else if (prev.lost) pushRef.current(`${who} is back.`);
      const next = new Map(old);
      next.set(dev, { role, name: name || prev?.name, seen: Date.now(), lost: false });
      return next;
    });
  }, []);
  // Quiet for 25 s = lost (tell the leader once); forgotten after 3 minutes.
  useEffect(() => {
    const t = setInterval(() => {
      setRoster((old) => {
        let changed = false;
        const next = new Map(old);
        for (const [dev, m] of old) {
          const quiet = Date.now() - m.seen;
          if (!m.lost && quiet > 25_000) {
            next.set(dev, { ...m, lost: true });
            pushRef.current(`${memberLabel(m.role, m.name)} lost the connection.`, 'warn');
            changed = true;
          } else if (m.lost && quiet > 180_000) {
            next.delete(dev);
            changed = true;
          }
        }
        return changed ? next : old;
      });
    }, 5000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!loaded) void load();
    void loadSlideStyle().then(setStyle);
  }, [loaded, load]);

  // Before the service starts (auto-start on), projector screens show the welcome loop.
  const startAt = useMemo(() => parseLocalDateTime(folder?.scheduledAt), [folder?.scheduledAt]);
  const autoStart = folder?.autoStart !== false && !!startAt;
  const startedLoop = useRef(false);
  useEffect(() => {
    if (startedLoop.current || !folder) return;
    startedLoop.current = true;
    if (autoStart && startAt && startAt.getTime() > Date.now() && startAt.getTime() - Date.now() < 12 * 3600_000) setPos((p) => ({ ...p, loop: true }));
  }, [folder, autoStart, startAt]);
  const [startedBanner, setStartedBanner] = useState(false);
  useEffect(() => {
    if (!pos.loop || !autoStart || !startAt) return;
    const ms = startAt.getTime() - Date.now();
    const t = setTimeout(() => {
      setPos((p) => ({ ...p, loop: false, item: 0, section: 0, black: false, title: true }));
      setStartedBanner(true);
    }, Math.max(0, ms));
    return () => clearTimeout(t);
  }, [pos.loop, autoStart, startAt]);

  useEffect(() => {
    let t: Transport | null = null;
    let cancelled = false;
    let offs: (() => void)[] = [];
    void connect(code, 'leader', (m: LiveMsg) => {
      if (m.t === 'here') {
        seen(m.dev, m.role, m.name);
      } else if (m.t === 'hello') {
        if (m.dev) seen(m.dev, m.role, m.name);
        else pushRef.current(`${ROLE_NAME[m.role] ?? 'A phone'} joined and is following you.`);
        if (snapRef.current) t?.send({ t: 'set', set: snapRef.current });
        t?.send({ t: 'pos', pos: posRef.current, now: Date.now() });
      } else if (m.t === 'ctl' && m.key === ctlKey) {
        setPos(m.pos); // a helper (or the projector window) moved the slides
      }
    }, setPeers).then((tr) => {
      if (cancelled) return tr.close();
      t = tr;
      setTransport(tr);
      setStatus(tr.status());
      let direct = tr.status().peers.length;
      offs = [
        tr.onStatus((s) => {
          if (s.peers.length < direct) pushRef.current('A phone lost its direct link. Add it again with Connect → Add a phone.', 'warn');
          direct = s.peers.length;
          setStatus(s);
        }),
        // Someone new came in through a new link: give them everything.
        tr.onLink(() => {
          if (snapRef.current) tr.send({ t: 'set', set: snapRef.current });
          tr.send({ t: 'pos', pos: posRef.current, now: Date.now() });
        }),
      ];
    });
    return () => {
      cancelled = true;
      offs.forEach((f) => f());
      t?.close();
    };
  }, [code, ctlKey]);

  useEffect(() => {
    if (transport && snapshot) transport.send({ t: 'set', set: snapshot });
  }, [transport, snapshot]);
  useEffect(() => {
    transport?.send({ t: 'pos', pos, now: Date.now() });
  }, [transport, pos]);

  const resolved = useResolved(snapshot);
  const go = useCallback((patch: Partial<LivePos>) => setPos((p) => ({
    ...p,
    ...(patch.item !== undefined || patch.section !== undefined ? { loop: false, title: false } : {}),
    ...patch,
  })), []);

  // Every part of every song, in order (the slide strip).
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = [];
    resolved.forEach((r, item) => {
      const title = r.song?.title ?? r.item.title ?? `Item ${item + 1}`;
      const secs = r.parsed?.sections ?? [];
      if (!secs.length) out.push({ item, section: 0, badge: '', label: title, text: r.item.text?.split('\n')[0] ?? title, title });
      secs.forEach((s, section) => {
        const first = s.lines.find((l) => l.kind === 'lyric') as { text: string } | undefined;
        out.push({ item, section, badge: s.unnamed ? '' : s.code, label: s.unnamed ? `Part ${section + 1}` : s.label, text: first?.text ?? '', title });
      });
    });
    return out;
  }, [resolved]);
  const active = Math.max(0, parts.findIndex((p) => p.item === pos.item && p.section === pos.section));
  const rail = useMemo<RailItem[]>(() => parts.map((p, i) => ({ key: `${i}`, badge: p.badge, text: p.text || p.label, group: p.title })), [parts]);
  const jump = useCallback((i: number) => {
    const p = parts[i];
    if (p) go({ item: p.item, section: p.section, black: false });
  }, [parts, go]);
  /** Songs (not notes) open on their title slide. */
  const hasTitle = useCallback((item: number) => !!resolved[item]?.song, [resolved]);
  // Next / Back like PowerPoint: title → parts → next song's title …
  const step = useCallback((d: 1 | -1) => {
    if (d === 1) {
      if (pos.title && hasTitle(pos.item)) return go({ item: pos.item, section: pos.section, black: false, title: false });
      const p = parts[active + 1];
      if (!p) return;
      if (p.item !== pos.item && hasTitle(p.item)) return go({ item: p.item, section: p.section, black: false, title: true });
      return jump(active + 1);
    }
    if (pos.title || !hasTitle(pos.item) || pos.section !== 0) return jump(Math.max(0, active - 1));
    go({ item: pos.item, section: 0, black: false, title: true });
  }, [pos.title, pos.item, pos.section, hasTitle, go, jump, parts, active]);
  usePedalKeys({ next: () => step(1), prev: () => step(-1) });
  const countdown = useCountdown(pos.timer);

  const preview = useRef<HTMLDivElement>(null);
  useSwipe(preview, { onNext: () => step(1), onPrev: () => step(-1) });

  if (!folder) return loaded ? <div className="p-8 text-center text-muted">Lineup not found.</div> : null;

  const cur = resolved[pos.item];
  const sections = cur?.parsed?.sections ?? [];
  const lines = (sections[pos.section]?.lines.filter((l) => l.kind === 'lyric') as { text: string }[] | undefined)?.map((l) => l.text)
    ?? (cur?.item.kind === 'note' ? (cur.item.text ?? '').split('\n').filter(Boolean).slice(0, 6) : []);
  const showTitle = !!pos.title && !!cur?.song && !pos.loop;
  // While the title shows, Next shows this song's first part.
  const next = showTitle ? parts[active] : parts[active + 1];
  const others = Math.max(peers.total, [...roster.values()].filter((m) => !m.lost).length);
  const online = status?.online === 'on';

  const changeKey = (d: number) => {
    const item = folder.items[pos.item];
    if (!item?.songId) return;
    const t = (item.transpose ?? 0) + d;
    const song = byId.get(item.songId);
    void updateItems(folder.id, (list) => list.map((i, k) => (k === pos.item ? { ...i, transpose: ((t + 18) % 12) - 6 } : i)));
    if (song) go({ flash: { text: `Key → ${transposeKey(song.key, t)}`, at: Date.now() } });
  };
  const chorus = () => {
    const c = sections.findIndex((s) => s.type === 'chorus');
    go({ flash: { text: '↺ CHORUS', at: Date.now() }, ...(c >= 0 ? { section: c } : {}) });
  };
  const stop = () => {
    endSession(folder.id);
    nav(`/lineups/${folder.id}`);
  };

  // ---------------- Clean mode: only the slide (for mirroring this phone to the projector)
  if (clean)
    return (
      <CleanMode
        lines={lines}
        titleSlide={showTitle ? { title: cur!.song!.title, artist: cur!.song!.artist } : undefined}
        style={style}
        black={pos.black}
        index={pos.item}
        onNext={() => step(1)}
        onPrev={() => step(-1)}
        onExit={() => setClean(false)}
        onBlack={() => go({ black: !pos.black })}
      />
    );

  const controls = (
    <div className="grid grid-cols-2 gap-2">
      <Control active={pos.black} onClick={() => go({ black: !pos.black })} icon={pos.black ? <Eye size={18} /> : <EyeOff size={18} />}
        label={pos.black ? 'Show lyrics' : 'Black screen'} hint="Hide the lyrics on every screen (prayer, preaching)." />
      <Control onClick={chorus} icon={<Repeat size={18} />} label="Repeat chorus" hint="Jump to the chorus and flash ↺ CHORUS to the band." />
      <Control active={pos.cue === 'yellow'} tone="yellow" onClick={() => go({ cue: pos.cue === 'yellow' ? null : 'yellow' })}
        icon={<span className="h-3.5 w-3.5 rounded-full bg-yellow-400" />} label="Wrap up" hint="Yellow frame on the band's screens: finish soon." />
      <Control active={pos.cue === 'red'} tone="red" onClick={() => go({ cue: pos.cue === 'red' ? null : 'red' })}
        icon={<span className="h-3.5 w-3.5 rounded-full bg-red-500" />} label="Move on" hint="Red frame: go to the next part now." />
      <Control active={!!pos.timer} onClick={() => go({ timer: pos.timer ? null : { label: 'Time left', endsAt: Date.now() + 3 * 60_000 } })}
        icon={<Timer size={18} />} label={countdown ? `Timer ${countdown}` : '3-min timer'} hint="Countdown on the stage screens. Tap again to stop." />
      <Control active={!!pos.loop} onClick={() => go({ loop: !pos.loop })} icon={<Play size={18} />}
        label={pos.loop ? 'Stop welcome loop' : 'Welcome loop'} hint="Projector shows your welcome & announcement slides." />
      <Control onClick={() => setSheet('band')} icon={<MessageSquare size={18} />}
        label="Message the band" hint="“2 more times”, “Slow down”… on band & stage screens only." />
    </div>
  );

  const side = (
    <>
      <section className="card p-3">
        <div className="section-title mb-2 px-1">Screen & band</div>
        {controls}
      </section>
      <button className="card p-3.5 w-full text-left flex items-center gap-3 hover:border-accent/50" onClick={() => setClean(true)}>
        <span className="h-10 w-10 icon-tile shrink-0"><Smartphone size={18} /></span>
        <span><span className="block font-semibold text-sm">Clean mode</span><span className="block text-xs text-muted">Only the slide shows (for screen mirroring)</span></span>
      </button>
      <PeopleCard peers={peers} roster={roster} onConnect={() => setSheet('connect')} />
    </>
  );

  return (
    <div ref={root} className={`min-h-screen ${wide ? 'pb-6' : resolved.length > 1 ? 'pb-52' : 'pb-40'}`}>
      <Toasts toasts={toast.toasts} />
      {/* Header */}
      <header className="sticky top-0 z-30 glass border-b border-line/60">
        <div className="max-w-7xl mx-auto px-3 h-16 flex items-center gap-2">
          <button className="btn-ghost h-11 px-2.5 text-sm" onClick={stop} title="Stop leading"><X size={20} /> <span className="hidden sm:inline">End</span></button>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="pill bg-red-500 text-white gap-1 shrink-0"><span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" /> LIVE</span>
              <span className="font-semibold truncate">{[folder.service, folder.name].filter(Boolean).join(' · ')}</span>
            </div>
            <div className="text-xs text-muted flex items-center gap-1.5 mt-0.5 truncate">
              {online ? <Wifi size={12} className="text-ok shrink-0" /> : <WifiOff size={12} className="text-praise shrink-0" />}
              {online ? 'Online' : status?.online === 'connecting' ? 'Connecting…' : 'No internet'}
              {status?.hub && <> · <Laptop size={12} /> hub</>}
              {code && <span className="sm:hidden"> · code <b className="font-mono text-ink tracking-wider">{code}</b></span>}
              {' · '}{others} joined
            </div>
          </div>
          <button onClick={() => setSheet('connect')} className="btn-primary h-11 px-3 sm:px-4" title="Connect phones, projector, livestream">
            <Link2 size={18} />
            <span className="text-sm">Connect</span>
            <span className="font-mono font-bold tracking-wider hidden sm:inline">{code}</span>
          </button>
        </div>
      </header>

      {startedBanner && (
        <button className="w-full bg-ok text-white text-sm font-semibold py-2 px-4 flex items-center justify-center gap-2" onClick={() => setStartedBanner(false)}>
          <Clock size={15} /> Service started: showing the first song. <span className="underline">OK</span>
        </button>
      )}
      {pos.loop && (
        <div className="bg-accent/15 text-sm py-2 px-4 flex items-center justify-center gap-2 flex-wrap">
          <Play size={15} className="text-accent" />
          Screens show the welcome loop{autoStart && startAt ? ` until ${startAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}.
          <button className="btn-soft h-8 px-3 text-sm" onClick={() => go({ loop: false, item: 0, section: 0, title: hasTitle(0) })}>Start service now</button>
        </div>
      )}

      <div className={`max-w-7xl mx-auto px-3 sm:px-4 pt-4 ${three ? 'grid grid-cols-[210px_minmax(0,1fr)_340px] 2xl:grid-cols-[230px_minmax(0,1fr)_380px] gap-4' : wide ? 'grid grid-cols-[180px_minmax(0,1fr)] gap-4' : 'space-y-4'}`}>
        {wide && (
          <aside className="sticky top-20 self-start h-[calc(100vh-6rem)]">
            <div className="section-title mb-2 px-1">Slides</div>
            <SlideRail items={rail} active={active} onPick={jump} vertical className="h-[calc(100%-1.75rem)] pr-1" />
          </aside>
        )}

        {/* What people see (swipe it) */}
        <main className="space-y-4 min-w-0">
          <Tip id="live-leader-how" title="How to lead">
            Swipe the slide (or tap <b>Next</b>) to move. Tap a part to jump to it. <b>Connect</b> adds phones, the projector and the livestream.
          </Tip>
          <section>
            <div ref={preview} className="relative rounded-xl overflow-hidden touch-pan-y select-none" aria-label="What everyone sees. Swipe left or right to move.">
              <div>
                <SlideView slide={showTitle ? { kind: 'title', title: cur!.song!.title, subtitle: cur!.song!.artist, lines: [], itemIndex: pos.item } : { kind: 'lyrics', lines, itemIndex: pos.item }}
                  style={showTitle ? { ...style, titleBox: style.titleBox ?? true } : style} black={pos.black} className="rounded-xl" />
              </div>
              {pos.black && <span className="absolute top-2 left-2 pill bg-ink text-bg">Black screen</span>}
              {pos.loop && <span className="absolute top-2 left-2 pill bg-accent text-accent-ink">Welcome loop showing</span>}
              {!wide && <span className="absolute bottom-2 right-2 pill bg-black/50 text-white text-[0.6875rem]">Swipe ← →</span>}
            </div>
            <div className="text-xs text-muted mt-2 px-1 truncate">
              <b className="text-ink">Next:</b> {next ? `${next.title !== parts[active]?.title ? `${next.title} · ` : ''}${next.label} · ${next.text}` : 'End of lineup'}
            </div>
          </section>

          {/* Song title + key */}
          <section className="card p-4">
            <div className="flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="text-[0.6875rem] font-semibold text-accent uppercase tracking-wider">Song {pos.item + 1} of {resolved.length}</div>
                <h1 className="font-serif text-xl md:text-2xl font-semibold leading-tight line-clamp-2 break-words">{cur?.song?.title ?? cur?.item.title ?? '—'}</h1>
              </div>
              {cur?.song && (
                <div className="flex flex-col items-center shrink-0">
                  <div className="flex items-center rounded-xl bg-raised">
                    <button className="icon-btn" onClick={() => changeKey(-1)} aria-label="Key down for everyone"><Minus size={16} /></button>
                    <span className="font-mono font-bold text-lg min-w-[2.5rem] text-center">{cur.key}</span>
                    <button className="icon-btn" onClick={() => changeKey(1)} aria-label="Key up for everyone"><Plus size={16} /></button>
                  </div>
                  <span className="text-[0.6875rem] text-muted mt-0.5">Key for everyone</span>
                </div>
              )}
            </div>
            {cur?.parsed && sections.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3">
                {cur?.song && (
                  <button onClick={() => go({ item: pos.item, section: 0, black: false, title: true })}
                    className={`text-left rounded-xl p-2.5 min-h-[64px] border-2 transition active:scale-[0.98] ${showTitle ? 'border-accent bg-accent text-accent-ink' : 'border-line/60 bg-surface hover:border-accent/50'}`}>
                    <div className="text-[0.6875rem] font-bold uppercase tracking-wider opacity-80">Title</div>
                    <div className={`text-xs mt-0.5 line-clamp-2 ${showTitle ? '' : 'text-muted'}`}>{cur.song.title}</div>
                  </button>
                )}
                {sections.map((s, i) => {
                  const first = s.lines.find((l) => l.kind === 'lyric') as { text: string } | undefined;
                  const on = i === pos.section && !pos.loop && !showTitle;
                  return (
                    <button key={i} onClick={() => go({ section: i, black: false })}
                      className={`text-left rounded-xl p-2.5 min-h-[64px] border-2 transition active:scale-[0.98] ${on ? 'border-accent bg-accent text-accent-ink' : 'border-line/60 bg-surface hover:border-accent/50'}`}>
                      <div className="text-[0.6875rem] font-bold uppercase tracking-wider opacity-80">{s.unnamed ? `Part ${i + 1}` : s.label}</div>
                      <div className={`text-xs mt-0.5 line-clamp-2 ${on ? '' : 'text-muted'}`}>{first?.text}</div>
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex gap-2 mt-3">
              <button className="btn-soft h-10 text-sm flex-1 min-w-0 whitespace-nowrap px-2" disabled={pos.item === 0} onClick={() => go({ item: pos.item - 1, section: 0, title: hasTitle(pos.item - 1) })}><ChevronLeft size={16} /> Song</button>
              <button className="btn-soft h-10 text-sm flex-1 min-w-0 whitespace-nowrap px-2" onClick={() => setSheet('picker')}><ListPlus size={16} /> Add song</button>
              <button className="btn-soft h-10 text-sm flex-1 min-w-0 whitespace-nowrap px-2" disabled={pos.item >= resolved.length - 1} onClick={() => go({ item: pos.item + 1, section: 0, title: hasTitle(pos.item + 1) })}>Song <ChevronRight size={16} /></button>
            </div>
          </section>
          {wide && !three && <div className="space-y-4">{side}</div>}
        </main>

        {three && <aside className="space-y-4 sticky top-20 self-start">{side}</aside>}
      </div>

      {/* Phone bottom bar */}
      {!wide && (
        <div className="fixed bottom-16 md:bottom-0 inset-x-0 md:left-64 lg:left-72 z-30 glass-bar border-t border-line/60">
          {sheet === 'slides' && (
            <div className="px-3 pt-2.5">
              <SlideRail items={rail} active={active} onPick={jump} vertical={false} className="pb-1" />
            </div>
          )}
          {resolved.length > 1 && (
            <SongStrip
              titles={resolved.map((r) => r.song?.title ?? r.item.title ?? 'Item')}
              active={pos.item}
              onPick={(i) => go({ item: i, section: 0, black: false, loop: false, title: hasTitle(i) })}
            />
          )}
          <div className="px-3 py-2 flex gap-2">
            <button className="btn-soft h-14 w-16 flex-col !gap-0 text-[0.6875rem]" onClick={() => step(-1)} aria-label="Previous part"><ChevronLeft size={22} />Back</button>
            <button className="btn-primary h-14 flex-1 text-base" onClick={() => step(1)}>Next <ChevronRight size={22} /></button>
            <button className={`h-14 w-16 flex-col !gap-0 text-[0.6875rem] ${sheet === 'slides' ? 'btn-primary' : 'btn-soft'}`} onClick={() => setSheet(sheet === 'slides' ? null : 'slides')}><GalleryHorizontal size={20} />Slides</button>
            <button className="btn-soft h-14 w-16 flex-col !gap-0 text-[0.6875rem]" onClick={() => setSheet('more')}><MoreHorizontal size={20} />More</button>
          </div>
        </div>
      )}

      {sheet === 'more' && (
        <Sheet title="More controls" onClose={() => setSheet(null)}>
          <div className="px-3 pb-2 space-y-3">
            {controls}
            <button className="card p-3.5 w-full text-left flex items-center gap-3" onClick={() => { setSheet(null); setClean(true); }}>
              <span className="h-10 w-10 icon-tile shrink-0"><Smartphone size={18} /></span>
              <span><span className="block font-semibold text-sm">Clean mode</span><span className="block text-xs text-muted">Only the slide shows, for mirroring this phone (TranScreen)</span></span>
            </button>
            <button className="card p-3.5 w-full text-left flex items-center gap-3" onClick={() => setSheet('connect')}>
              <span className="h-10 w-10 icon-tile shrink-0"><Link2 size={18} /></span>
              <span><span className="block font-semibold text-sm">Connect</span><span className="block text-xs text-muted">Phones, projector, livestream · code {code}</span></span>
            </button>
            <label className="card p-3.5 flex items-center gap-3">
              <span className="h-10 w-10 icon-tile shrink-0"><Clock size={18} /></span>
              <span className="flex-1"><span className="block font-semibold text-sm">Auto-start at service time</span>
                <span className="block text-xs text-muted">{startAt ? `Screens leave the welcome loop at ${startAt.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : 'Set a date and time on the lineup first'}</span></span>
              <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--accent))]" disabled={!startAt} checked={autoStart} onChange={(e) => void update(folder.id, { autoStart: e.target.checked })} />
            </label>
            <PeopleCard peers={peers} roster={roster} onConnect={() => setSheet('connect')} />
          </div>
        </Sheet>
      )}
      {sheet === 'connect' && (
        <ConnectSheet transport={transport} status={status} code={code} ctlKey={ctlKey} startTopic={sunday ? 'sunday' : undefined} onClose={() => { setSheet(null); setSunday(false); }} onCleanMode={() => { setSheet(null); setClean(true); }} />
      )}
      {sheet === 'band' && (
        <BandSheet
          onClose={() => setSheet(null)}
          onSend={(text) => {
            go({ band: { text, at: Date.now() } });
            toast.push(`Sent to the band: ${text}`);
            setSheet(null);
          }}
        />
      )}
      {sheet === 'picker' && (
        <SongPicker
          title="Add a song now"
          onClose={() => setSheet(null)}
          onPick={(s) => {
            const at = pos.item + 1;
            void updateItems(folder.id, (l) => [...l.slice(0, at), { ...songItem(s.id), uid: uid() }, ...l.slice(at)]);
            go({ item: at, section: 0, title: true });
            setSheet(null);
          }}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------------------ pieces

function Control({ icon, label, hint, onClick, active, tone }: {
  icon: React.ReactNode; label: string; hint: string; onClick: () => void; active?: boolean; tone?: 'yellow' | 'red';
}) {
  const on = active ? (tone === 'yellow' ? 'bg-yellow-400 text-black' : tone === 'red' ? 'bg-red-500 text-white' : 'bg-ink text-bg') : 'btn-soft';
  return (
    <button onClick={onClick} title={hint}
      className={`!h-auto rounded-xl p-2.5 flex items-start justify-start gap-2.5 text-left transition active:scale-[0.98] min-h-[4.25rem] ${on}`}>
      <span className="h-7 w-7 shrink-0 grid place-items-center">{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold leading-tight">{label}</span>
        <span className={`block text-[0.6875rem] mt-0.5 leading-snug ${active ? 'opacity-80' : 'text-muted'}`}>{hint}</span>
      </span>
    </button>
  );
}

interface Member {
  role: Role;
  name?: string;
  seen: number;
  lost: boolean;
}

function memberLabel(role: Role, name?: string): string {
  return name ? `${name} (${ROLE_NAME[role]})` : ROLE_NAME[role] ?? 'A phone';
}

/** How many of each kind: the roster (counts phones joined through other phones too) or the links, whichever is more. */
function countOf(peers: PeerCounts, roster: Map<string, Member>, role: Role): number {
  let n = 0;
  for (const m of roster.values()) if (!m.lost && m.role === role) n++;
  return Math.max(n, peers[role] ?? 0);
}

const BAND_PRESETS = ['2 more times', 'One more time', 'Last chorus', 'Slow down', 'Speed up', 'Softer', 'Build up', 'Key up', 'Instrumental', 'Stop after this'];

/** Quick messages to the band (musician + stage screens only, never the projector or congregation). */
function BandSheet({ onSend, onClose }: { onSend: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  return (
    <Sheet title="Message the band" onClose={onClose}>
      <div className="px-3 pb-3 space-y-3">
        <p className="text-sm text-muted">Shows big on musician and stage screens for a few seconds. The projector and congregation never see it.</p>
        <div className="grid grid-cols-2 gap-2">
          {BAND_PRESETS.map((t) => (
            <button key={t} className="btn-soft h-12 text-sm" onClick={() => onSend(t)}>{t}</button>
          ))}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onSend(text.trim().slice(0, 60)); }}>
          <input className="input flex-1" placeholder="Or type a message…" value={text} maxLength={60} onChange={(e) => setText(e.target.value)} />
          <button className="btn-primary" disabled={!text.trim()}>Send</button>
        </form>
      </div>
    </Sheet>
  );
}

function PeopleCard({ peers, roster, onConnect }: { peers: PeerCounts; roster: Map<string, Member>; onConnect: () => void }) {
  const rows: [string, React.ReactNode, number][] = [
    ['Musicians', <Guitar key="m" size={15} />, countOf(peers, roster, 'musician')],
    ['Congregation phones', <Users key="a" size={15} />, countOf(peers, roster, 'audience')],
    ['Stage screens', <MonitorSpeaker key="s" size={15} />, countOf(peers, roster, 'stage')],
    ['Projector screens', <Tv key="d" size={15} />, countOf(peers, roster, 'display')],
    ['Helpers', <KeyRound key="c" size={15} />, countOf(peers, roster, 'controller')],
    ['Livestream', <Radio key="o" size={15} />, countOf(peers, roster, 'overlay')],
  ];
  const people = [...roster.values()].filter((m) => m.name || m.lost).sort((a, b) => Number(a.lost) - Number(b.lost) || (a.name ?? '').localeCompare(b.name ?? ''));
  return (
    <section className="card p-4 space-y-2">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-sm">Connected now</span>
        <button className="text-xs font-semibold text-accent" onClick={onConnect}>+ Connect more</button>
      </div>
      <ul className="space-y-1 text-sm">
        {rows.map(([label, icon, n]) => (
          <li key={label} className="flex items-center gap-2">
            <span className="text-muted">{icon}</span>
            <span className="flex-1">{label}</span>
            <span className={`font-mono font-semibold ${n ? '' : 'text-muted'}`}>{n}</span>
          </li>
        ))}
      </ul>
      {people.length > 0 && (
        <ul className="pt-2 mt-1 border-t border-line/60 space-y-1 text-sm">
          {people.map((m, i) => (
            <li key={i} className={`flex items-center gap-2 ${m.lost ? 'text-muted' : ''}`}>
              <span className={`h-2 w-2 rounded-full shrink-0 ${m.lost ? 'bg-praise' : 'bg-ok'}`} />
              <span className="flex-1 truncate">{m.name ?? ROLE_NAME[m.role]}</span>
              <span className="text-xs text-muted shrink-0">{m.lost ? 'lost connection' : ROLE_NAME[m.role]}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Clean mode: the phone shows only the slide (for mirroring it to the projector with TranScreen).
 * Swipe or tap the right/left side to move. Press and hold to show the controls for a few seconds.
 */
export function CleanMode({ lines, titleSlide, style, black, index, onNext, onPrev, onExit, onBlack }: {
  lines: string[]; titleSlide?: { title: string; artist?: string }; style: SlideStyle; black: boolean; index: number;
  onNext: () => void; onPrev: () => void; onExit: () => void; onBlack: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [chrome, setChrome] = useState(true);
  useWakeLock(true);
  useBackCloses(onExit);
  useSwipe(box, { onNext, onPrev });
  useLongPress(box, () => setChrome(true));
  useEffect(() => {
    if (!chrome) return;
    const t = setTimeout(() => setChrome(false), 3500);
    return () => clearTimeout(t);
  }, [chrome]);
  useEffect(() => {
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
    return () => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, []);
  usePedalKeys({ next: onNext, prev: onPrev });
  return (
    <div className="fixed inset-0 z-[70] bg-black grid place-items-center select-none touch-pan-y">
      <div ref={box} className="w-full h-full grid place-items-center"
        onClick={(e) => {
          if (chrome) return;
          const x = e.clientX / window.innerWidth;
          if (x > 0.6) onNext();
          else if (x < 0.4) onPrev();
        }}>
        <div style={{ width: 'min(100vw, calc(100vh * 16 / 9))' }}>
          <SlideView slide={titleSlide ? { kind: 'title', title: titleSlide.title, subtitle: titleSlide.artist, lines: [], itemIndex: index } : { kind: 'lyrics', lines, itemIndex: index }}
            style={titleSlide ? { ...style, titleBox: style.titleBox ?? true } : style} black={black} />
        </div>
      </div>
      <div className={`absolute inset-x-0 bottom-0 p-3 flex justify-center gap-2 transition-opacity ${chrome ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        <div className="flex gap-1.5 rounded-2xl bg-black/80 text-white p-1.5">
          <button className="h-12 px-3 rounded-xl hover:bg-white/10 flex items-center gap-1 text-sm" onClick={onPrev}><ChevronLeft size={18} /> Back</button>
          <button className="h-12 px-3 rounded-xl hover:bg-white/10 flex items-center gap-1 text-sm" onClick={onBlack}>{black ? <Eye size={16} /> : <Square size={16} />} {black ? 'Show' : 'Black'}</button>
          <button className="h-12 px-3 rounded-xl hover:bg-white/10 flex items-center gap-1 text-sm" onClick={onNext}>Next <ChevronRight size={18} /></button>
          <button className="h-12 px-3 rounded-xl bg-white/15 hover:bg-white/25 flex items-center gap-1 text-sm font-semibold" onClick={onExit}><X size={16} /> Exit</button>
        </div>
      </div>
      {chrome && <div className="absolute top-3 inset-x-0 text-center text-white/70 text-xs pointer-events-none">Swipe or tap the sides to move · press and hold for these buttons</div>}
    </div>
  );
}



/** Phone: every song of the lineup, always one tap away (jump straight to the 2nd song during praise). */
function SongStrip({ titles, active, onPick }: { titles: string[]; active: number; onPick: (i: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current?.children[active] as HTMLElement | undefined;
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }, [active]);
  return (
    <div ref={box} className="flex gap-1.5 overflow-x-auto no-scrollbar px-3 pt-2" role="tablist" aria-label="Songs in this lineup">
      {titles.map((t, i) => (
        <button key={i} role="tab" aria-selected={i === active} onClick={() => onPick(i)}
          className={`shrink-0 max-w-[11rem] h-9 px-3 rounded-full text-sm font-semibold truncate border transition active:scale-95 ${i === active ? 'bg-accent text-accent-ink border-accent' : 'bg-surface border-line/60 text-ink'}`}>
          <span className="opacity-60 mr-1">{i + 1}</span>{t}
        </button>
      ))}
    </div>
  );
}
