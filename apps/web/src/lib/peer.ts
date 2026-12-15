/**
 * Direct phone-to-phone links with no internet (same Wi-Fi or hotspot), paired by QR codes.
 *
 * Why two scans: a browser can't wait for incoming connections like a server. Both phones have to
 * hand each other their network details: the inviter's QR carries theirs, the joiner's reply QR
 * carries the joiner's. After that the phones talk directly (WebRTC data channel, encrypted).
 *
 * The QR text is kept tiny by sending only what WebRTC really needs (ICE user/password, the DTLS
 * fingerprint and the phone's addresses) and rebuilding the full session description on arrival.
 */
import type { Link, LiveMsg, Role, Wire } from './live';
import { randomId } from './live';

const PREFIX = 'PSL1';
/** Shown instead of the browser's technical WebRTC message. */
const UNREADABLE = 'That code didn’t come through in one piece. Copy it again (just once) and paste it, or scan the QR instead.';

export interface PairInfo {
  code: string;
  role: Role;
  ufrag: string;
  pwd: string;
  fingerprint: string; // hex, no colons
  candidates: string[]; // "ip:port" (udp host / srflx)
}

function b64(hex: string): string {
  const bytes = hex.match(/../g)!.map((h) => parseInt(h, 16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64(s: string): string {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Array.from(bin, (c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('').toUpperCase();
}

const ROLES: Role[] = ['leader', 'musician', 'audience', 'stage', 'display', 'controller', 'overlay'];

/** "PSL1~1234~m~ufrag~pwd~fp~ip:port,ip:port" */
export function encodePair(p: PairInfo): string {
  return [PREFIX, p.code, ROLES.indexOf(p.role), p.ufrag, p.pwd, b64(p.fingerprint), p.candidates.join(',')].join('~');
}

/** "192.168.1.46:54464" → kept; junk glued on after the port ("…:54464PSL1") is cut off. */
function cleanCandidate(c: string): string | null {
  const m = /^(\[[0-9a-fA-F:]+\]|[A-Za-z0-9.-]+):(\d{1,5})/.exec(c.trim());
  if (!m) return null;
  const port = Number(m[2]);
  return port > 0 && port < 65536 ? `${m[1]}:${port}` : null;
}

export function decodePair(text: string): PairInfo | null {
  let t = text.trim();
  try {
    // A QR may hold a link like https://…/live/join#PSL1~… (encoded)
    t = decodeURIComponent(t);
  } catch {
    /* already plain text */
  }
  // Pasted text can hold more than the code: the "Send it" message around it, the code twice, line breaks.
  // Read only the first code, up to the first space or the start of a second code.
  const start = t.indexOf(`${PREFIX}~`);
  if (start < 0) return null;
  let raw = t.slice(start).split(/\s/)[0]!;
  const again = raw.indexOf(PREFIX, PREFIX.length);
  if (again > 0) raw = raw.slice(0, again);
  const parts = raw.split('~');
  if (parts[0] !== PREFIX || parts.length < 7) return null;
  const candidates = [...new Set(parts[6]!.split(',').map(cleanCandidate).filter((c): c is string => !!c))];
  if (!/^\d{4}$/.test(parts[1]!) || !parts[3] || !parts[4] || !candidates.length) return null;
  let fingerprint: string;
  try {
    fingerprint = unb64(parts[5]!);
  } catch {
    return null;
  }
  if (fingerprint.length !== 64) return null; // sha-256
  return {
    code: parts[1]!,
    role: ROLES[Number(parts[2])] ?? 'musician',
    ufrag: parts[3]!,
    pwd: parts[4]!,
    fingerprint,
    candidates,
  };
}

function parseSdp(sdp: string, code: string, role: Role): PairInfo {
  const get = (re: RegExp) => re.exec(sdp)?.[1] ?? '';
  const candidates: string[] = [];
  for (const m of sdp.matchAll(/a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (host|srflx)/gi)) {
    const addr = `${m[1]}:${m[2]}`;
    if (!candidates.includes(addr)) candidates.push(addr);
  }
  return {
    code,
    role,
    ufrag: get(/a=ice-ufrag:(\S+)/),
    pwd: get(/a=ice-pwd:(\S+)/),
    fingerprint: get(/a=fingerprint:sha-256 (\S+)/i).replace(/:/g, ''),
    candidates: candidates.slice(0, 6),
  };
}

function buildSdp(p: PairInfo, type: 'offer' | 'answer'): string {
  const fp = p.fingerprint.match(/../g)!.join(':');
  const lines = [
    'v=0',
    `o=- ${Date.now()} 2 IN IP4 127.0.0.1`,
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'a=msid-semantic: WMS',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    `a=ice-ufrag:${p.ufrag}`,
    `a=ice-pwd:${p.pwd}`,
    'a=ice-options:trickle',
    `a=fingerprint:sha-256 ${fp}`,
    `a=setup:${type === 'offer' ? 'actpass' : 'active'}`,
    'a=mid:0',
    'a=sctp-port:5000',
    'a=max-message-size:262144',
  ];
  p.candidates.forEach((c, i) => {
    const at = c.lastIndexOf(':');
    const ip = c.slice(0, at);
    const port = c.slice(at + 1);
    lines.push(`a=candidate:${i + 1} 1 udp ${2122260223 - i} ${ip} ${port} typ host generation 0`);
  });
  lines.push('a=end-of-candidates');
  return lines.join('\r\n') + '\r\n';
}

/** Wait until the phone has found its own addresses (or 2.5 s, whichever comes first). */
function gathered(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      pc.removeEventListener('icegatheringstatechange', check);
      resolve();
    };
    const check = () => pc.iceGatheringState === 'complete' && done();
    pc.addEventListener('icegatheringstatechange', check);
    setTimeout(done, 2500);
  });
}

function newPc(): { pc: RTCPeerConnection; dc: RTCDataChannel } {
  // No STUN/TURN servers: this is for phones on the same Wi-Fi or hotspot, with no internet.
  const pc = new RTCPeerConnection({ iceServers: [] });
  const dc = pc.createDataChannel('psalter', { negotiated: true, id: 0, ordered: true });
  // Hold anything that arrives before the link is handed to the app (the other phone may say
  // hello the instant it opens); makeLink replays it.
  const early: MessageEvent[] = [];
  dc.onmessage = (e) => early.push(e);
  (dc as RTCDataChannel & { early?: MessageEvent[] }).early = early;
  return { pc, dc };
}

const LABEL: Record<Role, string> = {
  leader: 'Leader', musician: 'Musician', audience: 'Congregation phone', stage: 'Stage screen',
  display: 'Projector screen', controller: 'Co-leader', overlay: 'Livestream',
};

/** Big messages (a whole lineup) are cut into pieces so every phone can take them. */
const CHUNK = 12_000;

function makeLink(pc: RTCPeerConnection, dc: RTCDataChannel, remoteRole: Role, deliver: (w: Wire, from: Link) => void): Link {
  const parts = new Map<string, string[]>();
  const link: Link & { onGone?: () => void } = {
    id: `peer-${randomId(6)}`,
    kind: 'peer',
    label: `${LABEL[remoteRole]} (direct)`,
    send: (w) => {
      if (dc.readyState !== 'open') return;
      const s = JSON.stringify(w);
      if (s.length <= CHUNK) return dc.send(s);
      const id = randomId(6);
      const n = Math.ceil(s.length / CHUNK);
      for (let i = 0; i < n; i++) dc.send(JSON.stringify({ _c: id, i, n, d: s.slice(i * CHUNK, (i + 1) * CHUNK) }));
    },
    close: () => {
      dc.close();
      pc.close();
    },
    counts: () => ({ total: 1, [remoteRole]: 1 }),
  };
  const onMessage = (e: MessageEvent) => {
    try {
      const data = JSON.parse(String(e.data));
      if (data._c) {
        const got = parts.get(data._c) ?? new Array<string>(data.n);
        got[data.i] = data.d;
        parts.set(data._c, got);
        if (got.filter((x) => x !== undefined).length === data.n) {
          parts.delete(data._c);
          deliver(JSON.parse(got.join('')) as Wire, link);
        }
        return;
      }
      deliver(data as Wire, link);
    } catch {
      /* ignore broken message */
    }
  };
  dc.onmessage = onMessage;
  const early = (dc as RTCDataChannel & { early?: MessageEvent[] }).early ?? [];
  early.splice(0).forEach(onMessage);
  const gone = () => link.onGone?.();
  dc.onclose = gone;
  pc.addEventListener('connectionstatechange', () => {
    if (pc.connectionState === 'failed' || pc.connectionState === 'closed') gone();
  });
  return link;
}

function opened(dc: RTCDataChannel, pc: RTCPeerConnection, ms = 30_000): Promise<void> {
  return new Promise((resolve, reject) => {
    if (dc.readyState === 'open') return resolve();
    const t = setTimeout(() => reject(new Error('The phones couldn’t reach each other. Are both on the same Wi-Fi or hotspot?')), ms);
    dc.addEventListener('open', () => {
      clearTimeout(t);
      resolve();
    });
    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState === 'failed') {
        clearTimeout(t);
        reject(new Error('The connection failed. Make sure both phones are on the same Wi-Fi or hotspot, then try again.'));
      }
    });
  });
}

export interface Invite {
  /** Text for the QR code the other phone scans. */
  qr: string;
  /** Give it the reply QR's text; resolves when the phones are linked. */
  accept: (reply: string) => Promise<Link>;
  cancel: () => void;
}

/**
 * The inviting phone (leader, or anyone already connected): make a QR for one person.
 * `deliver` is the mesh's receiver (pass transport.attach the resolved link).
 */
export async function createInvite(code: string, myRole: Role, deliver: (w: Wire, from: Link) => void): Promise<Invite> {
  const { pc, dc } = newPc();
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc);
  const info = parseSdp(pc.localDescription!.sdp, code, myRole);
  return {
    qr: encodePair(info),
    accept: async (reply) => {
      const ans = decodePair(reply);
      if (!ans) throw new Error('That isn’t a Psalter reply code. Scan the QR shown on the other phone after it scanned yours.');
      try {
        await pc.setRemoteDescription({ type: 'answer', sdp: buildSdp(ans, 'answer') });
      } catch {
        throw new Error(UNREADABLE);
      }
      await opened(dc, pc);
      return makeLink(pc, dc, ans.role, deliver);
    },
    cancel: () => pc.close(),
  };
}

export interface Joining {
  code: string;
  inviterRole: Role;
  /** Text for the reply QR the inviter scans. */
  reply: string;
  /** Resolves when the inviter has scanned the reply. */
  link: Promise<Link>;
  cancel: () => void;
}

/** The joining phone: read the inviter's QR, make the reply QR. */
export async function joinInvite(qr: string, myRole: Role, deliver: (w: Wire, from: Link) => void): Promise<Joining> {
  const inv = decodePair(qr);
  if (!inv) throw new Error('That isn’t a Psalter invite code. Ask the leader for the “Join without internet” QR.');
  const { pc, dc } = newPc();
  try {
    await pc.setRemoteDescription({ type: 'offer', sdp: buildSdp(inv, 'offer') });
    await pc.setLocalDescription(await pc.createAnswer());
  } catch {
    pc.close();
    throw new Error(UNREADABLE);
  }
  await gathered(pc);
  const mine = parseSdp(pc.localDescription!.sdp, inv.code, myRole);
  return {
    code: inv.code,
    inviterRole: inv.role,
    reply: encodePair(mine),
    link: opened(dc, pc, 120_000).then(() => makeLink(pc, dc, inv.role, deliver)),
    cancel: () => pc.close(),
  };
}

/** Peek at an invite's session code without connecting (to open the right page). */
export function inviteCode(qr: string): string | null {
  return decodePair(qr)?.code ?? null;
}

export type { LiveMsg };
