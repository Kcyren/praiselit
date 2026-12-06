#!/usr/bin/env node
/**
 * Psalter Hub: makes the church laptop the meeting point when there is no internet.
 *
 *  - Serves the Psalter app to phones on the same hotspot / Wi-Fi:  http://<laptop-ip>:8090
 *  - Relays live slides between everyone in a session (WebSocket at /ws).
 *  - OBS on this laptop can use http://localhost:8090/live/CODE?role=overlay
 *
 * Plain Node.js only (no downloads, no installs, nothing for Windows to block).
 * Start:  node hub.mjs            (or double-click "Start Psalter Hub.cmd")
 * Options: PORT=8090, APP_DIR=<folder with the built app>
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
/** Started with `node hub.mjs` (not imported by the Windows app). */
const IS_MAIN = !!process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
const PORT = Number(process.env.PORT) || 8090;
const APP_DIR = [process.env.APP_DIR, path.join(here, 'app'), path.join(here, '..', '..', 'apps', 'web', 'dist')]
  .filter(Boolean)
  .find((d) => fs.existsSync(path.join(d, 'index.html')));

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8', '.traineddata': 'application/octet-stream', '.gz': 'application/gzip',
};

export function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family !== 'IPv4' && a.family !== 4) continue;
      if (a.internal || a.address.startsWith('169.254.')) continue;
      // Hotspot / Wi-Fi first, virtual adapters (VirtualBox, WSL, VPN) last.
      const virtual = /virtual|vbox|vmware|wsl|hyper-v|vethernet|loopback|tailscale|zerotier|docker/i.test(name);
      out.push({ address: a.address, virtual });
    }
  }
  out.sort((a, b) => Number(a.virtual) - Number(b.virtual));
  return out.map((a) => a.address);
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Private-Network': 'true',
};

function serveFile(req, res) {
  if (!APP_DIR) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h1>Psalter Hub is running</h1><p>The app files were not found next to the hub. The live relay still works for OBS and the installed app on this laptop.</p>');
    return;
  }
  let p;
  try {
    p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  } catch {
    p = '/';
  }
  const file = path.normalize(path.join(APP_DIR, p));
  const inside = file.startsWith(path.normalize(APP_DIR + path.sep)) || file === path.normalize(APP_DIR);
  let target = inside && fs.existsSync(file) && fs.statSync(file).isFile() ? file : null;
  // Page addresses (/live/1234) get the app; missing files with an extension are a real 404.
  if (!target) {
    if (path.extname(p) && !p.endsWith('.html')) {
      res.writeHead(404, cors);
      res.end('Not found');
      return;
    }
    target = path.join(APP_DIR, 'index.html');
  }
  const ext = path.extname(target).toLowerCase();
  const immutable = p.startsWith('/assets/');
  res.writeHead(200, {
    ...cors,
    'Content-Type': TYPES[ext] ?? 'application/octet-stream',
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(target).pipe(res);
}

// ---------------------------------------------------------------- WebSocket (RFC 6455, text only)

/** @typedef {{ socket: import('node:net').Socket, room?: string, role?: string, alive: boolean, buf: Buffer, frag: Buffer[] }} Client */
/** @type {Map<string, Set<Client>>} */
const rooms = new Map();

function frame(text, opcode = 1) {
  const data = Buffer.from(text);
  const len = data.length;
  let head;
  if (len < 126) head = Buffer.from([0x80 | opcode, len]);
  else if (len < 65536) {
    head = Buffer.alloc(4);
    head[0] = 0x80 | opcode;
    head[1] = 126;
    head.writeUInt16BE(len, 2);
  } else {
    head = Buffer.alloc(10);
    head[0] = 0x80 | opcode;
    head[1] = 127;
    head.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([head, data]);
}

function send(c, text) {
  if (!c.socket.destroyed) c.socket.write(frame(text));
}

function countsFor(room, me) {
  const counts = { total: 0 };
  for (const c of rooms.get(room) ?? []) {
    if (c === me || !c.role) continue;
    counts.total++;
    counts[c.role] = (counts[c.role] ?? 0) + 1;
  }
  return counts;
}

function announce(room) {
  for (const c of rooms.get(room) ?? []) send(c, JSON.stringify({ peers: countsFor(room, c) }));
}

function leave(c) {
  if (!c.room) return;
  const set = rooms.get(c.room);
  set?.delete(c);
  if (set && !set.size) rooms.delete(c.room);
  else announce(c.room);
  log(`- ${c.role ?? 'someone'} left session ${c.room}`);
  c.room = undefined;
}

function onText(c, text) {
  if (!c.room) {
    try {
      const m = JSON.parse(text);
      if (m && typeof m.join === 'string' && m.join.length <= 64) {
        c.room = m.join;
        c.role = typeof m.role === 'string' ? m.role.slice(0, 20) : 'audience';
        if (!rooms.has(c.room)) rooms.set(c.room, new Set());
        rooms.get(c.room).add(c);
        log(`+ ${c.role} joined session ${c.room} (${rooms.get(c.room).size} here)`);
        announce(c.room);
      }
    } catch {
      /* not a join */
    }
    return;
  }
  for (const other of rooms.get(c.room) ?? []) if (other !== c) send(other, text);
}

const MAX = 32 * 1024 * 1024;

function onData(c, chunk) {
  c.buf = c.buf.length ? Buffer.concat([c.buf, chunk]) : chunk;
  while (c.buf.length >= 2) {
    const b0 = c.buf[0];
    const b1 = c.buf[1];
    const fin = (b0 & 0x80) !== 0;
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let off = 2;
    if (len === 126) {
      if (c.buf.length < 4) return;
      len = c.buf.readUInt16BE(2);
      off = 4;
    } else if (len === 127) {
      if (c.buf.length < 10) return;
      const big = c.buf.readBigUInt64BE(2);
      if (big > BigInt(MAX)) return c.socket.destroy();
      len = Number(big);
      off = 10;
    }
    if (len > MAX) return c.socket.destroy();
    const maskOff = off;
    if (masked) off += 4;
    if (c.buf.length < off + len) return;
    let payload = c.buf.subarray(off, off + len);
    if (masked) {
      const mask = c.buf.subarray(maskOff, maskOff + 4);
      payload = Buffer.from(payload);
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
    }
    c.buf = c.buf.subarray(off + len);

    if (opcode === 0x8) {
      // close
      if (!c.socket.destroyed) c.socket.end(Buffer.from([0x88, 0]));
      return;
    }
    if (opcode === 0x9) {
      c.socket.write(Buffer.concat([Buffer.from([0x8a, payload.length]), payload.subarray(0, 125)]));
      continue;
    }
    if (opcode === 0xa) {
      c.alive = true;
      continue;
    }
    if (opcode === 0x1 || opcode === 0x2 || opcode === 0x0) {
      c.frag.push(payload);
      if (fin) {
        const text = Buffer.concat(c.frag).toString('utf8');
        c.frag = [];
        if (opcode !== 0x2) onText(c, text);
      }
    }
  }
}

function upgrade(req, socket) {
  const key = req.headers['sec-websocket-key'];
  if (!key || new URL(req.url, 'http://x').pathname !== '/ws') {
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    return;
  }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' + `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
  );
  socket.setNoDelay(true);
  /** @type {Client} */
  const c = { socket, alive: true, buf: Buffer.alloc(0), frag: [] };
  clients.add(c);
  socket.on('data', (d) => {
    try {
      onData(c, d);
    } catch (e) {
      log(`! bad message: ${e.message}`);
      socket.destroy();
    }
  });
  const gone = () => {
    clients.delete(c);
    leave(c);
  };
  socket.on('close', gone);
  socket.on('error', gone);
}

/** @type {Set<Client>} */
const clients = new Set();

// Drop phones that went away without saying goodbye (screen off, left the Wi-Fi).
setInterval(() => {
  for (const c of clients) {
    if (!c.alive) {
      c.socket.destroy();
      continue;
    }
    c.alive = false;
    if (!c.socket.destroyed) c.socket.write(Buffer.from([0x89, 0]));
  }
}, 20_000).unref();

function log(msg) {
  const t = new Date().toLocaleTimeString();
  console.log(`[${t}] ${msg}`);
}

// ---------------------------------------------------------------- start

export function start(port = PORT) {
  const server = http.createServer((req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors);
      return res.end();
    }
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/hub-info') {
      res.writeHead(200, { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ips: lanAddresses(), port, sessions: rooms.size, app: !!APP_DIR }));
      return;
    }
    serveFile(req, res);
  });
  server.on('upgrade', upgrade);
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') {
      console.error(`\nPort ${port} is already in use: Psalter Hub is probably already running. Close the other window first.\n`);
      // Inside the Windows app the app must keep running without its hub (don't quit the whole app).
      if (IS_MAIN) process.exit(1);
      return;
    }
    if (IS_MAIN) throw e;
    console.error('Psalter Hub error:', e);
  });
  server.listen(port, '0.0.0.0', () => {
    const ips = lanAddresses();
    const line = '='.repeat(60);
    console.log(`\n${line}\n  PSALTER HUB is running. Keep this window open.\n${line}`);
    if (ips.length) {
      console.log('\n  Phones on the same hotspot / Wi-Fi open:\n');
      for (const ip of ips) console.log(`      http://${ip}:${port}`);
    } else {
      console.log('\n  Not connected to any Wi-Fi or hotspot yet. Connect, then restart the hub.');
    }
    console.log(`\n  On this laptop (and for OBS):  http://localhost:${port}`);
    console.log(`  In Psalter: Lead > Connect > Phones > tick "This laptop runs Psalter Hub" for the QR.`);
    if (!APP_DIR) console.log('\n  (App files not found: only the live relay is running.)');
    console.log(`\n  To stop: close this window or press Ctrl+C.\n${line}\n`);
  });
  return server;
}

if (IS_MAIN) start();
