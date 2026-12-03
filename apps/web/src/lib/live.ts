/**
 * Live sync: one leader drives, every connected device follows.
 * Transports share one message format, so the mobile app's Wi-Fi (LAN) server can plug in later.
 *  - Supabase Realtime broadcast (online, any network)
 *  - BroadcastChannel (same device: projector window, stage view, testing)
 */
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { SongRecord } from '@psalter/core';
import type { Folder } from './db';
import { packSet, type SharedSet } from './share';
import { useChurch } from './church';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from './supabase';

export type Role = 'leader' | 'musician' | 'audience' | 'stage' | 'display' | 'controller' | 'overlay';

/** How many devices of each kind are connected. */
export type PeerCounts = Partial<Record<Role, number>> & { total: number };

export interface LivePos {
  item: number;
  section: number;
  black: boolean;
  /** Silent stage cue shown as a colored border on musician/stage screens. */
  cue: null | 'yellow' | 'red';
  /** Flash banner (e.g. "↺ CHORUS") with a timestamp so repeats re-trigger. */
  flash: null | { text: string; at: number };
  /** Countdown ("Pastor in 3:00"): epoch ms when it ends. */
  timer: null | { label: string; endsAt: number };
}

export type LiveMsg =
  | { t: 'hello'; role: Role }
  | { t: 'set'; set: SharedSet }
  | { t: 'pos'; pos: LivePos }
  /** A helper with the leader's control key asks to move; only the leader applies + re-broadcasts it. */
  | { t: 'ctl'; key: string; pos: LivePos };

export interface Transport {
  kind: 'online' | 'local';
  send: (m: LiveMsg) => void;
  close: () => void;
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

export function canGoOnline(): boolean {
  return supabaseConfigured && navigator.onLine;
}

export async function connect(
  code: string,
  role: Role,
  onMsg: (m: LiveMsg) => void,
  onPeers: (counts: PeerCounts) => void,
): Promise<Transport> {
  if (canGoOnline()) {
    const sb = await supabase();
    const ch: RealtimeChannel = sb.channel(`psalter-live-${code}`, {
      config: { broadcast: { self: false, ack: false }, presence: { key: `${role}-${Math.random().toString(36).slice(2, 8)}` } },
    });
    ch.on('broadcast', { event: 'm' }, ({ payload }) => onMsg(payload as LiveMsg));
    ch.on('presence', { event: 'sync' }, () => {
      const counts: PeerCounts = { total: 0 };
      for (const metas of Object.values(ch.presenceState())) {
        const r = (metas[0] as { role?: Role } | undefined)?.role;
        counts.total++;
        if (r) counts[r] = (counts[r] ?? 0) + 1;
      }
      onPeers(counts);
    });
    await new Promise<void>((resolve) =>
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void ch.track({ role });
          resolve();
        }
      }),
    );
    return {
      kind: 'online',
      send: (m) => void ch.send({ type: 'broadcast', event: 'm', payload: m }),
      close: () => void sb.removeChannel(ch),
    };
  }
  // Same-device fallback.
  const bc = new BroadcastChannel(`psalter-live-${code}`);
  bc.onmessage = (e: MessageEvent<LiveMsg>) => onMsg(e.data);
  onPeers({ total: 1, [role]: 1 });
  return { kind: 'local', send: (m) => bc.postMessage(m), close: () => bc.close() };
}

/** Secret for "let a helper control" links (never shown on follower screens). */
export function newControlKey(): string {
  const a = new Uint8Array(9);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a)).replace(/[+/=]/g, '').slice(0, 12);
}

export function controlUrl(code: string, key: string): string {
  return `${location.origin}/live/${code}?role=controller&key=${encodeURIComponent(key)}`;
}

/** Snapshot for followers: includes every song's text so audience phones don't need the library. */
export function liveSnapshot(folder: Folder, byId: Map<string, SongRecord>): SharedSet {
  const base = packSet(folder, byId);
  const songs = folder.items
    .map((i) => (i.songId ? byId.get(i.songId) : undefined))
    .filter((s): s is SongRecord => !!s);
  const { name, color } = useChurch.getState().profile;
  return { ...base, songs: [...new Map(songs.map((s) => [s.id, s])).values()], church: name ? { name, color } : undefined };
}

export function joinUrl(code: string): string {
  return `${location.origin}/live/${code}`;
}
