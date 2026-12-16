import { webOrigin, IS_DESKTOP_APP, IS_ANDROID_APP } from './platform';
import { tabletHubWanted } from './nativeHub';
/**
 * Live sync: one leader drives, every connected device follows.
 *
 * A "mesh" of links all carrying the same messages, used together:
 *  - online:  Supabase Realtime broadcast (any network with internet)
 *  - local:   BroadcastChannel (windows on this same device: projector window, Presenter outputs)
 *  - hub:     Psalter Hub on the church laptop (Wi-Fi / hotspot, no internet needed)
 *  - peer:    a direct phone-to-phone link made by scanning QR codes (no internet needed)
 * Every device passes messages on to its other links, so a phone paired with a follower
 * (instead of the leader) still gets everything ("chain joining").
 */
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { SongRecord } from '@psalter/core';
import type { Folder } from './db';
import type { DeckSlide, SlideStyle } from './sets';
import { packSet, type SharedSet } from './share';
import type { MessageDraft } from './message';
import { useChurch } from './church';
import { isDesigned, loopSlidesNow } from './welcomeDeck';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from './supabase';

export type Role = 'leader' | 'musician' | 'audience' | 'stage' | 'display' | 'controller' | 'overlay';

/** How many OTHER devices of each kind are connected. */
export type PeerCounts = Partial<Record<Role, number>> & { total: number };

export interface LivePos {
  item: number;
  section: number;
  black: boolean;
  /** Silent stage cue shown as a colored border on musician/stage screens. */
  cue: null | 'yellow' | 'red';
  /** Flash banner (e.g. "↺ CHORUS") with a timestamp so repeats re-trigger. */
  flash: null | { text: string; at: number };
  /** Countdown ("Pastor in 3:00"): epoch ms (on the leader's clock) when it ends. */
  timer: null | { label: string; endsAt: number };
  /** Projector screens show the welcome loop instead of lyrics (before the service starts). */
  loop?: boolean;
  /**
   * The song's title slide is showing (the leader controls it, like PowerPoint: a new song
   * opens on its title, Next or tapping any part shows the lyrics). Missing = an older leader:
   * screens then show the title for a few seconds by themselves.
   */
  title?: boolean;
  /** Which slide of `set.deck` is showing. `item`/`section` still say which song part it is. */
  slide?: number;
  /** Message to the band ("2 more times"): musician + stage screens only, never the projector. */
  band?: null | { text: string; at: number };
}

export type LiveMsg =
  /** `dev`: this device's id, so the leader can tell a newcomer from a repeat hello. */
  | { t: 'hello'; role: Role; dev?: string; name?: string }
  /** "Still here" every 10 s, so the leader's list shows who is connected (and who dropped off). */
  | { t: 'here'; dev: string; role: Role; name?: string }
  | { t: 'set'; set: SharedSet }
  /** `now`: the sender's clock, so countdowns stay right on phones whose clock is off. */
  | { t: 'pos'; pos: LivePos; now?: number }
  /** A helper with the leader's control key asks to move; only the leader applies + re-broadcasts it. */
  | { t: 'ctl'; key: string; pos: LivePos }
  /** The pastor's phone adds a verse or point to the Message; `show` puts it on the screens right away. */
  | { t: 'add'; key: string; id: string; draft: MessageDraft; show: boolean };

/** What travels on a link: the message plus an id, so relayed copies are dropped. */
export type Wire = LiveMsg & { _id: string };

export type LinkKind = 'online' | 'local' | 'hub' | 'peer';

export interface Link {
  id: string;
  kind: LinkKind;
  /** e.g. "Musician (direct)" for peers. */
  label?: string;
  send: (w: Wire) => void;
  close: () => void;
  /** Devices reachable through this link (not counting this device). */
  counts?: () => PeerCounts;
}

export interface LiveStatus {
  online: 'connecting' | 'on' | 'off';
  hub: boolean;
  /** Direct (QR-paired) links. */
  peers: { id: string; label: string }[];
}

export interface Transport {
  /** 'online' when the internet link is up; otherwise this device + offline links only. */
  kind: 'online' | 'local';
  send: (m: LiveMsg) => void;
  close: () => void;
  /** Adds a link made later (QR pairing). */
  attach: (link: Link) => void;
  /** Hand a message that arrived on a link to this device (and relay it on). */
  deliver: (w: Wire, from: Link) => void;
  status: () => LiveStatus;
  /** Called whenever links come and go. */
  onStatus: (cb: (s: LiveStatus) => void) => () => void;
  /** Called when a new link opens (leaders re-send the lineup; followers say hello). */
  onLink: (cb: (l: Link) => void) => () => void;
  role: Role;
  code: string;
}

export const INITIAL_POS: LivePos = { item: 0, section: 0, black: false, cue: null, flash: null, timer: null };

let client: SupabaseClient | null = null;
async function supabase(): Promise<SupabaseClient> {
  if (!client) {
    const { createClient } = await import('@supabase/supabase-js');
    client = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  }
  return client;
}

export function newSessionCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

/** The same code for a lineup until the leader ends the session, so a page refresh doesn't cut everyone off. */
export function sessionCodeFor(setId: string): string {
  const k = `psalter-live-code-${setId}`;
  const saved = sessionStorage.getItem(k) ?? localStorage.getItem(k);
  const code = saved && /^\d{4}$/.test(saved) ? saved : newSessionCode();
  sessionStorage.setItem(k, code);
  localStorage.setItem(k, code);
  return code;
}
export function endSession(setId: string): void {
  sessionStorage.removeItem(`psalter-live-code-${setId}`);
  localStorage.removeItem(`psalter-live-code-${setId}`);
}

export function canGoOnline(): boolean {
  return supabaseConfigured && navigator.onLine;
}

/** One id per open tab (kept across reloads), so a refresh isn't announced as a new person. */
export function deviceId(): string {
  let id = sessionStorage.getItem('psalter-device');
  if (!id) {
    id = randomId(8);
    sessionStorage.setItem('psalter-device', id);
  }
  return id;
}

/** The name this person gave once ("Josh – Guitar"), shown on the leader's list. */
export const myName = () => localStorage.getItem('psalter-my-name') ?? '';
export const setMyName = (n: string) => localStorage.setItem('psalter-my-name', n.trim().slice(0, 30));

export const ROLE_NAME: Record<Role, string> = {
  leader: 'Leader', musician: 'Musician', audience: 'Congregation phone', stage: 'Stage screen',
  display: 'Projector screen', controller: 'Co-leader', overlay: 'Livestream',
};

export function randomId(n = 10): string {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => (b % 36).toString(36)).join('');
}

const ONLINE_TIMEOUT_MS = 7000;

/** Supabase link. Resolves null when there's no internet (or it doesn't answer in 7 s). */
async function onlineLink(code: string, role: Role, deliver: (w: Wire, from: Link) => void, onCounts: () => void): Promise<Link | null> {
  if (!canGoOnline()) return null;
  let sb: SupabaseClient;
  try {
    sb = await supabase();
  } catch {
    return null;
  }
  // Coming back to the same session (e.g. after editing slides): the old channel must be gone first,
  // or the library hands the closing one back and the internet link never starts.
  for (;;) {
    const old = sb.getChannels().filter((c) => c.topic === `realtime:psalter-live-${code}`);
    if (!old.length) break;
    await Promise.all(old.map((c) => sb.removeChannel(c)));
  }
  const me = `${role}-${randomId(6)}`;
  const ch: RealtimeChannel = sb.channel(`psalter-live-${code}`, {
    config: { broadcast: { self: false, ack: false }, presence: { key: me } },
  });
  let counts: PeerCounts = { total: 0 };
  const link: Link = {
    id: 'online',
    kind: 'online',
    send: (w) => void ch.send({ type: 'broadcast', event: 'm', payload: w }),
    close: () => void sb.removeChannel(ch),
    counts: () => counts,
  };
  ch.on('broadcast', { event: 'm' }, ({ payload }) => deliver(payload as Wire, link));
  ch.on('presence', { event: 'sync' }, () => {
    const c: PeerCounts = { total: 0 };
    for (const [key, metas] of Object.entries(ch.presenceState())) {
      if (key === me) continue;
      const r = (metas[0] as { role?: Role } | undefined)?.role;
      c.total++;
      if (r) c[r] = (c[r] ?? 0) + 1;
    }
    counts = c;
    onCounts();
  });
  const ok = await new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), ONLINE_TIMEOUT_MS);
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        clearTimeout(timer);
        void ch.track({ role });
        resolve(true);
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        clearTimeout(timer);
        resolve(false);
      }
    });
  });
  if (!ok) {
    void sb.removeChannel(ch);
    return null;
  }
  return link;
}

/** Where a Psalter Hub may be: the page's own server (opened from the hub), or this computer. */
export function hubSocketUrl(): string | null {
  const fromHub = new URLSearchParams(location.search).get('hub') ?? sessionStorage.getItem('psalter-hub');
  if (fromHub) return fromHub;
  if (location.port === '8090') return `ws://${location.host}/ws`;
  // Only on a laptop where someone switched on "This laptop runs Psalter Hub" (browsers ask
  // permission before a website may talk to this computer, so we don't try it for everyone).
  if (!hubEnabled()) return null;
  return `ws://${HUB_HOST}/ws`;
}

const HUB_KEY = 'psalter-use-hub';
// The Windows app always runs the hub, so it never needs the opt-in.
export const hubEnabled = () => IS_DESKTOP_APP || tabletHubWanted() || localStorage.getItem(HUB_KEY) === '1';
// The Android app's own pages are served from http://localhost (inside the app), so its hub is reached by number.
const HUB_HOST = IS_ANDROID_APP ? '127.0.0.1:8090' : 'localhost:8090';
export const setHubEnabled = (on: boolean) => (on ? localStorage.setItem(HUB_KEY, '1') : localStorage.removeItem(HUB_KEY));

export interface HubInfo {
  /** The laptop's addresses on the Wi-Fi / hotspot. */
  ips: string[];
  port: number;
}

/** Asks the Psalter Hub on this laptop (or the hub this page came from) for its network addresses. */
export async function hubInfo(): Promise<HubInfo | null> {
  const base = location.port === '8090' ? '' : `http://${HUB_HOST}`;
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 2000);
    const r = await fetch(`${base}/hub-info`, { signal: ctl.signal, cache: 'no-store' });
    clearTimeout(t);
    if (!r.ok) return null;
    return (await r.json()) as HubInfo;
  } catch {
    return null;
  }
}

/** Hub link: a WebSocket relay on the laptop (works with no internet). */
function hubLink(code: string, role: Role, deliver: (w: Wire, from: Link) => void, onCounts: () => void): Promise<Link | null> {
  const url = hubSocketUrl();
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      return resolve(null);
    }
    let counts: PeerCounts = { total: 0 };
    let open = false;
    const link: Link = {
      id: 'hub',
      kind: 'hub',
      send: (w) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(w)),
      close: () => ws.close(),
      counts: () => counts,
    };
    const timer = setTimeout(() => {
      if (!open) {
        ws.close();
        resolve(null);
      }
    }, 2500);
    ws.onopen = () => {
      open = true;
      clearTimeout(timer);
      ws.send(JSON.stringify({ join: code, role }));
      resolve(link);
    };
    ws.onerror = () => {
      if (!open) {
        clearTimeout(timer);
        resolve(null);
      }
    };
    ws.onmessage = (e) => {
      try {
        const data = JSON.parse(String(e.data));
        if (data && data.peers) {
          counts = data.peers as PeerCounts;
          onCounts();
        } else deliver(data as Wire, link);
      } catch {
        /* ignore */
      }
    };
    ws.onclose = () => {
      if (open) (link as Link & { onGone?: () => void }).onGone?.();
    };
  });
}

/** Messages leaders send to everyone (relayed less aggressively than requests going up to the leader). */
const DOWNSTREAM = new Set(['set', 'pos']);

export async function connect(
  code: string,
  role: Role,
  onMsg: (m: LiveMsg) => void,
  onPeers: (counts: PeerCounts) => void,
): Promise<Transport> {
  const links = new Map<string, Link>();
  const seen = new Set<string>();
  const statusCbs = new Set<(s: LiveStatus) => void>();
  const linkCbs = new Set<(l: Link) => void>();
  let online: LiveStatus['online'] = canGoOnline() ? 'connecting' : 'off';
  let closed = false;

  const remember = (id: string) => {
    seen.add(id);
    if (seen.size > 600) seen.delete(seen.values().next().value as string);
  };
  const status = (): LiveStatus => ({
    online,
    hub: links.has('hub'),
    peers: [...links.values()].filter((l) => l.kind === 'peer').map((l) => ({ id: l.id, label: l.label ?? 'Phone' })),
  });
  const counts = () => {
    const c: PeerCounts = { total: 0 };
    for (const l of links.values()) {
      const lc = l.counts?.();
      if (!lc) continue;
      c.total += lc.total;
      for (const [k, v] of Object.entries(lc)) if (k !== 'total') c[k as Role] = (c[k as Role] ?? 0) + (v as number);
    }
    onPeers(c);
  };
  const changed = () => {
    const s = status();
    statusCbs.forEach((cb) => cb(s));
    counts();
  };

  /** Pass a message on to the other links (see the relay rules above). */
  const relay = (w: Wire, from: Link | null) => {
    for (const l of links.values()) {
      if (from && l.id === from.id) continue;
      if (from && from.kind !== 'peer' && l.kind === from.kind) continue; // same broadcast medium already has it
      // The leader's lineup/position only goes into the internet channel from a direct phone link (bridging).
      if (l.kind === 'online' && from && from.kind !== 'peer' && from.kind !== 'local' && DOWNSTREAM.has(w.t)) continue;
      try {
        l.send(w);
      } catch {
        /* a link that just closed */
      }
    }
  };
  const deliver = (w: Wire, from: Link) => {
    if (!w || typeof w !== 'object' || !w._id || seen.has(w._id)) return;
    remember(w._id);
    const { _id, ...m } = w;
    void _id;
    onMsg(m as LiveMsg);
    relay(w, from);
  };

  const attach = (link: Link) => {
    if (closed) return link.close();
    links.get(link.id)?.close();
    links.set(link.id, link);
    (link as Link & { onGone?: () => void }).onGone = () => {
      if (links.get(link.id) === link) {
        links.delete(link.id);
        changed();
        if (link.kind === 'hub') scheduleHub();
      }
    };
    changed();
    linkCbs.forEach((cb) => cb(link));
  };

  // Same device: always on.
  const bc = new BroadcastChannel(`psalter-live-${code}`);
  const local: Link = { id: 'local', kind: 'local', send: (w) => bc.postMessage(w), close: () => bc.close() };
  bc.onmessage = (e: MessageEvent<Wire>) => deliver(e.data, local);
  links.set('local', local);

  // Internet (retried when the connection comes back).
  let tryingOnline = false;
  const goOnline = async () => {
    if (closed || tryingOnline || links.has('online')) return;
    if (!canGoOnline()) {
      online = 'off';
      return changed();
    }
    tryingOnline = true;
    online = 'connecting';
    changed();
    const l = await onlineLink(code, role, deliver, counts);
    tryingOnline = false;
    if (closed) return l?.close();
    online = l ? 'on' : 'off';
    if (l) attach(l);
    else changed();
  };
  const onOnline = () => {
    void goOnline();
    if (!links.has('hub')) void tryHub();
  };
  window.addEventListener('online', onOnline);
  // Phone screen back on: reconnect now instead of waiting for the next retry.
  const onVisible = () => {
    if (document.visibilityState === 'visible') onOnline();
  };
  document.addEventListener('visibilitychange', onVisible);
  const retry = setInterval(() => {
    if (online === 'off' && navigator.onLine) void goOnline();
  }, 30_000);

  // Laptop hub (quietly skipped when there isn't one).
  let hubTimer: ReturnType<typeof setTimeout> | undefined;
  const tryHub = async () => {
    if (closed || links.has('hub')) return;
    const l = await hubLink(code, role, deliver, counts);
    if (closed) return l?.close();
    if (l) attach(l);
    // The hub may be started (or switched on) later: keep looking now and then. Without a hub
    // address this costs nothing (no network request).
    else {
      clearTimeout(hubTimer);
      hubTimer = setTimeout(() => void tryHub(), 15_000);
    }
  };
  const scheduleHub = () => {
    clearTimeout(hubTimer);
    hubTimer = setTimeout(() => void tryHub(), 5000);
  };

  const transport: Transport = {
    get kind() {
      return links.has('online') ? 'online' : 'local';
    },
    send: (m) => {
      const w = { ...m, _id: randomId() } as Wire;
      remember(w._id);
      relay(w, null);
    },
    close: () => {
      closed = true;
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(retry);
      clearTimeout(hubTimer);
      for (const l of links.values()) l.close();
      links.clear();
    },
    attach,
    deliver,
    status,
    onStatus: (cb) => {
      statusCbs.add(cb);
      return () => statusCbs.delete(cb);
    },
    onLink: (cb) => {
      linkCbs.add(cb);
      return () => linkCbs.delete(cb);
    },
    role,
    code,
  };

  // Don't wait for the internet: same-device and offline links work right away.
  void goOnline();
  void tryHub();
  counts();
  return transport;
}

/** Secret for "let a helper control" links (never shown on follower screens). */
export function newControlKey(): string {
  const a = new Uint8Array(9);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a)).replace(/[+/=]/g, '').slice(0, 12);
}

/** The same control key for a lineup while its session lasts. */
export function controlKeyFor(setId: string): string {
  const k = `psalter-live-key-${setId}`;
  const saved = localStorage.getItem(k);
  if (saved) return saved;
  const key = newControlKey();
  localStorage.setItem(k, key);
  return key;
}

export function controlUrl(code: string, key: string, message = false): string {
  return `${webOrigin()}/live/${code}?role=controller&key=${encodeURIComponent(key)}${message ? '&part=message' : ''}`;
}

/** Snapshot for followers: includes every song's text so audience phones don't need the library. */
/** Pictures above this size don't fit through every connection. */
const SLIDES_MAX = 150_000;
const noPicture = <T extends { background?: SlideStyle['background'] }>(s: T): T => {
  if (s.background?.kind !== 'image' && s.background?.kind !== 'video') return s;
  const { background: _b, ...rest } = s;
  return rest as T;
};

/** The leader's slide look and slides, small enough to send. */
function liveLook(id: string, look: { style: SlideStyle; deck?: DeckSlide[] }): Partial<SharedSet> {
  const full: Partial<SharedSet> = { lineupId: id, style: look.style, deck: look.deck };
  if (JSON.stringify(full).length <= SLIDES_MAX) return full;
  return {
    lineupId: id,
    trimmed: true,
    style: { ...noPicture(look.style), cover: look.style.cover && noPicture(look.style.cover) },
    deck: look.deck?.map((s) => (s.style ? { ...s, style: noPicture(s.style) } : s)),
  };
}

export function liveSnapshot(folder: Folder, byId: Map<string, SongRecord>, look?: { style: SlideStyle; deck?: DeckSlide[] }): SharedSet {
  const base = packSet(folder, byId);
  const songs = folder.items
    .map((i) => (i.songId ? byId.get(i.songId) : undefined))
    .filter((s): s is SongRecord => !!s);
  const { profile, announcements, loop } = useChurch.getState();
  const { name, color } = profile;
  // The welcome loop travels with the lineup so projector screens can show it offline.
  // Pictures only when they're small enough for every connection.
  const shown = announcements.filter((a) => !a.hidden);
  const size = shown.reduce((n, a) => n + (a.image?.length ?? 0), 0);
  const designed = loopSlidesNow().filter(isDesigned);
  const full = designed.map((d) => ({ title: d.deck.title ?? '', body: d.deck.lines.join('\n'), layout: 'cover' as const, deck: d.deck, style: d.style }));
  // Designed slides: pictures only when they're small enough for every connection.
  const light = JSON.stringify(full).length <= SLIDES_MAX ? full : full.map((d) => ({ ...d, style: noPicture(d.style), deck: d.deck.style ? { ...d.deck, style: noPicture(d.deck.style) } : d.deck }));
  const slides = designed.length ? light : shown.map((a) => ({ title: a.title, body: a.body, layout: a.layout, ...(size < 180_000 && a.image ? { image: a.image } : {}) }));
  return {
    ...base,
    ...(look ? liveLook(folder.id, look) : {}),
    songs: [...new Map(songs.map((s) => [s.id, s])).values()],
    church: name || loop.showCountdown ? { name, color, ...(loop.showCountdown ? { countdown: true, serviceTime: profile.serviceTime, services: profile.services } : {}) } : undefined,
    loop: { seconds: loop.seconds, slides, welcome: loop.showWelcome && !designed.length ? profile.welcome : undefined },
  };
}

export function joinUrl(code: string): string {
  return `${webOrigin()}/live/${code}`;
}

// ---------------- Rejoin: the last session this phone followed ----------------

export interface LastSession {
  code: string;
  role: Role;
  /** The hub this phone came through (a page opened from the hub knows it by its own address). */
  hub?: string;
  at: number;
  /** A helper's or the pastor's remote: coming back keeps the control. */
  key?: string;
  part?: string;
}
const LAST_KEY = 'psalter-last-session';
const LAST_FOR_MS = 8 * 60 * 60 * 1000; // a service, not forever

export function rememberSession(code: string, role: Role, control?: { key: string; part?: string }): void {
  const hub = new URLSearchParams(location.search).get('hub') ?? sessionStorage.getItem('psalter-hub') ?? undefined;
  const v: LastSession = { code, role, hub, at: Date.now(), ...(control?.key ? control : {}) };
  localStorage.setItem(LAST_KEY, JSON.stringify(v));
}

export function lastSession(): LastSession | null {
  try {
    const v = JSON.parse(localStorage.getItem(LAST_KEY) ?? '') as LastSession;
    if (!v?.code || !v.role || Date.now() - v.at > LAST_FOR_MS) return null;
    return v;
  } catch {
    return null;
  }
}

export const forgetSession = () => localStorage.removeItem(LAST_KEY);

/**
 * What a scanned (or pasted) QR means for a phone that wants to join:
 *  - "1234"                                   → join that code (internet / hub this page came from)
 *  - https://…/live/1234?role=…               → the internet QR (or helper / projector QR): open it here
 *  - http://192.168.x.x:8090/live/1234?…      → the church laptop / tablet hub QR
 * Offline invite codes (two-scan pairing) are not handled here: the caller checks those.
 */
export type JoinTarget = { path: string } | { hubPage: string };

export function joinTarget(text: string): JoinTarget | null {
  const t = text.trim();
  const pin = t.replace(/\s/g, '');
  if (/^\d{4}$/.test(pin)) return { path: `/live/${pin}` };
  let u: URL;
  try {
    u = new URL(t);
  } catch {
    return null;
  }
  const m = u.pathname.match(/^\/live\/(\d{4})\/?$/);
  if (!m || !/^https?:$/.test(u.protocol)) return null;
  const path = `/live/${m[1]}${u.search}`;
  const isHub = u.protocol === 'http:' && !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && u.port !== '';
  if (!isHub) return { path };
  // A page served over http (the Android app, or a page already opened from a hub) may talk to the hub
  // directly. A https website can't (the browser blocks it), so it opens the hub's own page instead.
  if (location.protocol === 'http:') {
    sessionStorage.setItem('psalter-hub', `ws://${u.host}/ws`);
    return { path };
  }
  return { hubPage: u.toString() };
}

/** Address that reopens the last session. */
export function rejoinPath(v: LastSession): string {
  if (v.hub) sessionStorage.setItem('psalter-hub', v.hub);
  return `/live/${v.code}?role=${v.role}${v.key ? `&key=${encodeURIComponent(v.key)}` : ''}${v.part ? `&part=${v.part}` : ''}`;
}
