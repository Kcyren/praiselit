/**
 * Motion loops: animated slide backgrounds drawn live on a <canvas>. Every loop is made from a few
 * settings (colours, speed, intensity, brightness, vignette, text, pattern seed), so a loop is tiny
 * to save, travels with the lineup to every screen, and can be exported as a video.
 */

export interface LoopParams {
  main: string;
  accent: string;
  bg: string;
  /** 0.25 … 3 */
  speed: number;
  /** 0 … 2: how much is going on (particles, glow, flashes…) */
  intensity: number;
  /** 0.3 … 1.8 */
  brightness: number;
  /** 0 … 1: dark edges */
  vignette: number;
  /** Words for typography loops. */
  text?: string;
  /** Changes the random pattern. */
  seed: number;
}

export type LoopCategory = 'Worship' | 'Seasons' | 'Creation' | 'Events' | 'Typography' | 'Glass' | 'Galaxy' | 'Celebration' | 'Rain' | 'Lightning' | 'Light' | 'Bokeh' | 'Mesh';
export const LOOP_CATEGORIES: LoopCategory[] = ['Worship', 'Seasons', 'Creation', 'Events', 'Typography', 'Glass', 'Galaxy', 'Celebration', 'Rain', 'Lightning', 'Light', 'Bokeh', 'Mesh'];

type Ctx = CanvasRenderingContext2D;
interface LoopDef<S = any> {
  id: string;
  name: string;
  cat: LoopCategory;
  desc: string;
  defaults: Pick<LoopParams, 'main' | 'accent' | 'bg'> & { text?: string };
  /** Text colour that reads best on top. */
  ink?: string;
  /** A ready-made version of another loop (its id). */
  base?: string;
  /** Speed, intensity… this version starts with. */
  tune?: Partial<LoopParams>;
  /** Set up anything that depends on size, seed or colours. */
  init: (w: number, h: number, rnd: () => number, p: LoopParams) => S;
  /** Draw one whole frame. t = seconds × speed. */
  frame: (ctx: Ctx, w: number, h: number, t: number, p: LoopParams, s: S) => void;
}

// ------------------------------------------------------------------ helpers

export function rng(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type RGB = [number, number, number];
const rgbCache = new Map<string, RGB>();
export function hexRgb(hex: string): RGB {
  const hit = rgbCache.get(hex);
  if (hit) return hit;
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16) || 0;
  const v: RGB = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  rgbCache.set(hex, v);
  return v;
}
const rgba = (c: string | RGB, a = 1) => {
  const [r, g, b] = typeof c === 'string' ? hexRgb(c) : c;
  return `rgba(${r | 0},${g | 0},${b | 0},${Math.max(0, Math.min(1, a))})`;
};
const mix = (a: string, b: string, t: number): RGB => {
  const x = hexRgb(a), y = hexRgb(b);
  return [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t];
};
const lighten = (c: string, t: number): RGB => mix(c, '#ffffff', t);
const darken = (c: string, t: number): RGB => mix(c, '#000000', t);
const glow = (ctx: Ctx, x: number, y: number, r: number, c: string | RGB, a: number) => {
  if (r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(c, a));
  g.addColorStop(1, rgba(c, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
};
const fill = (ctx: Ctx, w: number, h: number, c: string) => {
  ctx.fillStyle = c;
  ctx.fillRect(0, 0, w, h);
};
const vgrad = (ctx: Ctx, w: number, h: number, top: string | RGB, bottom: string | RGB) => {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, rgba(top));
  g.addColorStop(1, rgba(bottom));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
};
const wrap = (v: number, m: number) => ((v % m) + m) % m;
/** Smooth pseudo-noise from layered sines (cheap and endlessly smooth). */
const wave = (x: number, y: number, t: number, k: number) =>
  Math.sin(x * 1.7 + t * 0.6 + k) * 0.5 + Math.sin(y * 2.3 - t * 0.45 + k * 2.1) * 0.3 + Math.sin((x + y) * 1.3 + t * 0.35 + k * 0.7) * 0.4;

/** Small offscreen canvas, scaled up smoothly (soft gradients and fields at almost no cost). */
function lowRes(cw: number, ch: number) {
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const x = c.getContext('2d')!;
  return { c, x, img: x.createImageData(cw, ch) };
}

/** Steady random number for (item, cycle): the same every frame, different each cycle. */
const hash = (a: number, b: number) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** A plain cross (symbol only), centred at x, with its foot at y. */
export function cross(ctx: Ctx, x: number, y: number, hgt: number) {
  const bw = hgt * 0.085;
  ctx.fillRect(x - bw / 2, y - hgt, bw, hgt);
  ctx.fillRect(x - hgt * 0.3, y - hgt * 0.76, hgt * 0.6, bw);
}
/** Dove of peace (silhouette). flap: -1 … 1 */
export function dove(ctx: Ctx, x: number, y: number, s: number, flap: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.55, 0.17, -0.12, 0, 6.283);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0.55, -0.13, 0.13, 0, 6.283);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0.66, -0.14);
  ctx.lineTo(0.82, -0.1);
  ctx.lineTo(0.66, -0.07);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-0.42, 0);
  ctx.lineTo(-0.95, -0.2);
  ctx.lineTo(-0.88, 0.14);
  ctx.closePath();
  ctx.fill();
  const wing = (k: number) => {
    ctx.beginPath();
    ctx.moveTo(-0.15, -0.06);
    ctx.quadraticCurveTo(-0.15 * k, -0.55 * flap * k - 0.15, -0.7 * k, -0.95 * flap * k - 0.1);
    ctx.quadraticCurveTo(0.05, -0.45 * flap * k - 0.05, 0.28, -0.06);
    ctx.fill();
  };
  ctx.save();
  ctx.globalAlpha *= 0.7; // the far wing, a little fainter
  wing(0.75);
  ctx.restore();
  wing(1);
  ctx.restore();
}
export function heart(ctx: Ctx, x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.3);
  ctx.bezierCurveTo(x - s * 0.9, y - s * 0.3, x - s * 0.45, y - s * 0.95, x, y - s * 0.45);
  ctx.bezierCurveTo(x + s * 0.45, y - s * 0.95, x + s * 0.9, y - s * 0.3, x, y + s * 0.3);
  ctx.fill();
}
export function star(ctx: Ctx, x: number, y: number, r: number, points = 5, inner = 0.45, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = rot + (i * Math.PI) / points - Math.PI / 2;
    const rr = i % 2 ? r * inner : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}
/** Four-point sparkle (star of Bethlehem, twinkles). */
function sparkle(ctx: Ctx, x: number, y: number, r: number, c: string | RGB, a: number) {
  glow(ctx, x, y, r * 0.5, c, a);
  ctx.fillStyle = rgba(c, a);
  for (const [dx, dy] of [[1, 0.06], [0.06, 1]] as const) {
    ctx.beginPath();
    ctx.ellipse(x, y, r * dx, r * dy, 0, 0, 6.283);
    ctx.fill();
  }
}
/** A ridge line across the screen (hills, mountains, waves). */
export function ridge(ctx: Ctx, w: number, h: number, base: number, amp: number, freq: number, shift: number, seed: number) {
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 8; x += w / 80) {
    const u = x / w * freq + shift;
    const y = base - amp * (0.55 * Math.sin(u * 1.0 + seed) + 0.3 * Math.sin(u * 2.3 + seed * 2) + 0.15 * Math.sin(u * 5.1 + seed * 3));
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
}

// ---------------- text helpers (typography loops)

const FONT = {
  block: '"Arial Black", Impact, Montserrat, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  sans: 'Montserrat, Inter, "Segoe UI", sans-serif',
  mono: '"JetBrains Mono", Consolas, monospace',
};
let measure: Ctx | undefined;
const meas = () => (measure ??= document.createElement('canvas').getContext('2d')!);
/** Phrases in the loop's words: "/" (or a new line) starts the next phrase. */
function phrasesOf(text: string | undefined, fallback: string): string[] {
  const list = (text || fallback).toUpperCase().split(/[/|\n]+/).map((x) => x.trim()).filter(Boolean);
  return (list.length ? list : [fallback]).slice(0, 8);
}
function wordsOf(text: string | undefined, fallback: string): string[] {
  const list = (text || fallback).toUpperCase().split(/[\s/|]+/).filter(Boolean);
  return list.length ? list : [fallback];
}
interface Fit { lines: string[]; size: number; font: string }
/** The biggest font that fits the phrase in maxW × maxH, on one line or split over two. */
function fitText(text: string, maxW: number, maxH: number, weight: number, family: string): Fit {
  const m = meas();
  m.font = `${weight} 100px ${family}`;
  const words = text.split(/\s+/);
  const options: string[][] = [[text]];
  if (words.length > 1) {
    let best = 1, bd = Infinity;
    for (let i = 1; i < words.length; i++) {
      const d = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length);
      if (d < bd) { bd = d; best = i; }
    }
    options.push([words.slice(0, best).join(' '), words.slice(best).join(' ')]);
  }
  let res: { lines: string[]; size: number } | undefined;
  for (const lines of options) {
    const wmax = Math.max(1, ...lines.map((l) => m.measureText(l).width));
    const size = Math.min((100 * maxW) / wmax, maxH / (lines.length * 1.08));
    if (!res || size > res.size * 1.05) res = { lines, size };
  }
  return { ...res!, font: `${weight} ${res!.size}px ${family}` };
}
/** Draw fitted lines centred on (x, y). */
function drawLines(ctx: Ctx, f: Fit, x: number, y: number, mode: 'fill' | 'stroke' = 'fill') {
  ctx.font = f.font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lh = f.size * 1.05;
  f.lines.forEach((l, i) => {
    const ly = y + (i - (f.lines.length - 1) / 2) * lh;
    if (mode === 'fill') ctx.fillText(l, x, ly);
    else ctx.strokeText(l, x, ly);
  });
}
/** Which phrase shows at time t (each for `period` seconds) and how far through it is (0 … 1). */
function cycle(t: number, n: number, period: number) {
  const u = (t + period * 0.3) / period;
  return { i: Math.floor(u) % n, k: u - Math.floor(u) };
}
/** Like cycle, timed so the still frame (at 4 s) shows a phrase fully in. */
const cycleMid = (t: number, n: number, period: number) => cycle(t + 1.2 * period - 4, n, period);
const fadeInOut = (k: number, n: number, edge = 0.12) => (n < 2 ? 1 : Math.max(0, Math.min(1, k / edge, (1 - k) / edge)));
const easeOut = (x: number) => 1 - (1 - Math.max(0, Math.min(1, x))) ** 3;
/** Points inside the letters (sampled from a small drawing), for sparks and embers. */
function letterPoints(f: Fit, w: number, h: number, rnd: () => number, n = 360): { x: number; y: number }[] {
  const sc = 0.25;
  const c = document.createElement('canvas');
  c.width = Math.max(8, Math.round(w * sc));
  c.height = Math.max(8, Math.round(h * sc));
  const x = c.getContext('2d')!;
  x.scale(sc, sc);
  x.fillStyle = '#fff';
  drawLines(x, f, w / 2, h / 2);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  const all: { x: number; y: number }[] = [];
  for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) if (d[(j * c.width + i) * 4 + 3]! > 128) all.push({ x: i / sc, y: j / sc });
  if (!all.length) return [{ x: w / 2, y: h / 2 }];
  return Array.from({ length: n }, () => all[Math.floor(rnd() * all.length)]!);
}

// ------------------------------------------------------------------ loops

const LOOP_LIST: LoopDef[] = [
  // ---------------- Worship
  {
    id: 'cross-light', name: 'Cross of Light', cat: 'Worship', desc: 'A glowing cross with soft rays and drifting light',
    defaults: { main: '#FFE9B8', accent: '#E8A33D', bg: '#0E0904' },
    init: (w, h, rnd) => ({ motes: Array.from({ length: 70 }, () => ({ x: rnd(), y: rnd(), r: 0.5 + rnd() * 1.6, ph: rnd() * 6.28 })) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, darken(p.accent, 0.7), p.bg);
      const cx = w / 2, cy = h * 0.47, breathe = 0.85 + 0.15 * Math.sin(t * 0.6);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + t * 0.03;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a);
        const len = Math.hypot(w, h);
        const g = ctx.createLinearGradient(0, 0, len * 0.7, 0);
        g.addColorStop(0, rgba(p.main, 0.13 * breathe * Math.min(1.6, p.intensity + 0.2)));
        g.addColorStop(1, rgba(p.main, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(len, -len * 0.05);
        ctx.lineTo(len, len * 0.05);
        ctx.fill();
        ctx.restore();
      }
      glow(ctx, cx, cy, h * 0.55 * breathe, p.accent, 0.35);
      glow(ctx, cx, cy, h * 0.25, p.main, 0.5 * breathe);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = rgba(lighten(p.main, 0.5), 0.95);
      cross(ctx, cx, cy + h * 0.3, h * 0.6);
      ctx.globalCompositeOperation = 'lighter';
      for (const m of s.motes) {
        const x = wrap(m.x * w + Math.sin(t * 0.3 + m.ph) * 18, w), y = wrap(m.y * h - t * 8, h);
        ctx.fillStyle = rgba(p.main, 0.2 + 0.4 * Math.sin(t * 0.8 + m.ph) ** 2);
        ctx.beginPath();
        ctx.arc(x, y, m.r * (w / 1280), 0, 6.283);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'dove-peace', name: 'Dove of Peace', cat: 'Worship', desc: 'A dove gliding through soft light (Holy Spirit)',
    defaults: { main: '#FFFFFF', accent: '#8EC5FF', bg: '#0A1730' },
    init: (w, h, rnd) => ({ motes: Array.from({ length: 60 }, () => ({ x: rnd(), y: rnd(), r: 0.6 + rnd() * 1.8, ph: rnd() * 6.28 })) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, lighten(p.bg, 0.12), darken(p.bg, 0.5));
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, w * 0.5, h * 0.1, w * 0.6, p.accent, 0.35 * Math.min(1.5, p.intensity + 0.3));
      for (let i = 0; i < 9; i++) {
        const x = w * (0.2 + i * 0.075) + Math.sin(t * 0.2 + i) * w * 0.02;
        const g = ctx.createLinearGradient(x, 0, x + w * 0.1, h);
        g.addColorStop(0, rgba(p.main, 0.1));
        g.addColorStop(1, rgba(p.main, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x, -10);
        ctx.lineTo(x + w * 0.03, -10);
        ctx.lineTo(x + w * 0.2, h);
        ctx.lineTo(x + w * 0.1, h);
        ctx.fill();
      }
      for (const m of s.motes) {
        const x = wrap(m.x * w + t * 10, w), y = wrap(m.y * h + Math.sin(t * 0.5 + m.ph) * 12, h);
        ctx.fillStyle = rgba(p.main, 0.15 + 0.35 * Math.sin(t + m.ph) ** 2);
        ctx.beginPath();
        ctx.arc(x, y, m.r * (w / 1280), 0, 6.283);
        ctx.fill();
      }
      const dx = w * 0.5 + Math.sin(t * 0.25) * w * 0.12, dy = h * 0.42 + Math.sin(t * 0.5) * h * 0.05;
      glow(ctx, dx, dy, h * 0.35, p.main, 0.35);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = rgba(p.main, 0.95);
      dove(ctx, dx, dy, h * 0.2, Math.sin(t * 2.2));
    },
  },
  {
    id: 'holy-glow', name: 'Holy Light', cat: 'Worship', desc: 'A radiant light that breathes and shines',
    defaults: { main: '#FFF6DA', accent: '#F2C46B', bg: '#100B05' },
    init: () => ({}),
    frame: (ctx, w, h, t, p) => {
      fill(ctx, w, h, p.bg);
      ctx.globalCompositeOperation = 'lighter';
      const cx = w / 2, cy = h / 2, k = Math.min(1.6, p.intensity + 0.2);
      for (let r = 0; r < 4; r++) {
        const life = (t * 0.12 + r / 4) % 1;
        ctx.strokeStyle = rgba(p.accent, (1 - life) * 0.25 * k);
        ctx.lineWidth = h * 0.006;
        ctx.beginPath();
        ctx.arc(cx, cy, h * (0.1 + life * 0.7), 0, 6.283);
        ctx.stroke();
      }
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2 - t * 0.05 * (i % 2 ? 1 : -1);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a);
        const len = Math.hypot(w, h) * 0.6;
        const g = ctx.createLinearGradient(0, 0, len, 0);
        g.addColorStop(0, rgba(p.main, 0.12 * k));
        g.addColorStop(1, rgba(p.main, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(len, -len * 0.03);
        ctx.lineTo(len, len * 0.03);
        ctx.fill();
        ctx.restore();
      }
      const b = 0.8 + 0.2 * Math.sin(t * 0.7);
      glow(ctx, cx, cy, h * 0.75 * b, p.accent, 0.35 * k);
      glow(ctx, cx, cy, h * 0.3 * b, p.main, 0.85);
      ctx.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'candle-vigil', name: 'Candlelight', cat: 'Worship', desc: 'Rows of flickering candles (prayer, vigil, Christmas Eve)',
    defaults: { main: '#FFB547', accent: '#FFF1C9', bg: '#0B0603' },
    init: (w, h, rnd) => ({
      candles: Array.from({ length: 34 }, () => { const d = rnd(); return { x: rnd(), d, ph: rnd() * 100, hgt: 0.06 + rnd() * 0.08 }; }).sort((a, b) => a.d - b.d),
    }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.main, 0.85));
      for (const c of s.candles) {
        const scale = 0.35 + c.d * 0.9;
        const x = c.x * w, base = h * (0.62 + c.d * 0.36);
        const cw = h * 0.035 * scale, ch = h * c.hgt * scale * 2;
        const fl = 0.85 + 0.15 * Math.sin(t * 9 + c.ph) * Math.sin(t * 5.3 + c.ph * 2);
        ctx.globalCompositeOperation = 'lighter';
        glow(ctx, x, base - ch - cw * 0.9, cw * 7 * fl, p.main, 0.22 * Math.min(1.6, p.intensity + 0.3) * scale);
        ctx.globalCompositeOperation = 'source-over';
        const g = ctx.createLinearGradient(x - cw / 2, 0, x + cw / 2, 0);
        g.addColorStop(0, rgba(darken('#F3E6CF', 0.35 + (1 - c.d) * 0.4)));
        g.addColorStop(0.5, rgba(darken('#F3E6CF', (1 - c.d) * 0.45)));
        g.addColorStop(1, rgba(darken('#F3E6CF', 0.45 + (1 - c.d) * 0.4)));
        ctx.fillStyle = g;
        ctx.fillRect(x - cw / 2, base - ch, cw, ch);
        const fx = x + Math.sin(t * 3 + c.ph) * cw * 0.08, fy = base - ch - cw * 0.15;
        const fh = cw * 1.5 * fl;
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = rgba(p.main, 0.9);
        ctx.beginPath();
        ctx.ellipse(fx, fy - fh * 0.45, cw * 0.28, fh * 0.55, 0, 0, 6.283);
        ctx.fill();
        ctx.fillStyle = rgba(p.accent, 0.9);
        ctx.beginPath();
        ctx.ellipse(fx, fy - fh * 0.35, cw * 0.13, fh * 0.3, 0, 0, 6.283);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
    },
  },
  {
    id: 'stage-beams', name: 'Worship Lights', cat: 'Worship', desc: 'Stage beams sweeping through haze',
    defaults: { main: '#4F8BFF', accent: '#B45CFF', bg: '#04050C' },
    init: (w, h, rnd) => ({ beams: Array.from({ length: 8 }, (_, i) => ({ x: (i + 0.5) / 8, ph: rnd() * 6.28, sp: 0.4 + rnd() * 0.5 })) }),
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      ctx.globalCompositeOperation = 'lighter';
      const k = Math.min(1.6, p.intensity + 0.2);
      s.beams.forEach((b: { x: number; ph: number; sp: number }, i: number) => {
        const a = -Math.PI / 2 + Math.sin(t * b.sp + b.ph) * 0.55;
        const x = b.x * w, y = h * 1.02, len = h * 1.5;
        const c = i % 2 ? p.accent : p.main;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a);
        const g = ctx.createLinearGradient(0, 0, len, 0);
        g.addColorStop(0, rgba(c, 0.5 * k));
        g.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, -h * 0.01);
        ctx.lineTo(len, -len * 0.09);
        ctx.lineTo(len, len * 0.09);
        ctx.lineTo(0, h * 0.01);
        ctx.fill();
        ctx.restore();
        glow(ctx, x, y - h * 0.02, h * 0.07, lighten(c, 0.6), 0.9);
      });
      for (let i = 0; i < 5; i++) glow(ctx, w * (i / 4), h * (0.75 + 0.08 * Math.sin(t * 0.3 + i)), w * 0.3, p.main, 0.06 * k);
      ctx.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'remembrance', name: 'Remembrance', cat: 'Worship', desc: 'Deep red and gold, slow and reverent (communion)',
    defaults: { main: '#8E1B2C', accent: '#E9B95A', bg: '#120306' },
    init: (w, h, rnd) => ({ dust: Array.from({ length: 70 }, () => ({ x: rnd(), y: rnd(), r: 0.5 + rnd() * 1.5, ph: rnd() * 6.28 })) }),
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      for (let i = 0; i < 6; i++) {
        const k = i / 6;
        ctx.fillStyle = rgba(mix(p.main, p.bg, k * 0.7), 0.35);
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w + 8; x += w / 50) {
          const u = x / w;
          ctx.lineTo(x, h * (0.35 + k * 0.1) + Math.sin(u * 3 + t * 0.25 + i) * h * 0.08 + Math.sin(u * 7 - t * 0.15 + i * 2) * h * 0.03);
        }
        ctx.lineTo(w, h);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, w * 0.5, h * 0.3, w * 0.35, p.accent, 0.18 * Math.min(1.6, p.intensity + 0.2));
      for (const d of s.dust) {
        const x = wrap(d.x * w + Math.sin(t * 0.2 + d.ph) * 20, w), y = wrap(d.y * h - t * 4, h);
        ctx.fillStyle = rgba(p.accent, 0.25 + 0.45 * Math.sin(t * 0.7 + d.ph) ** 2);
        ctx.beginPath();
        ctx.arc(x, y, d.r * (w / 1280), 0, 6.283);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },

  // ---------------- Seasons
  {
    id: 'silent-night', name: 'Silent Night', cat: 'Seasons', desc: 'Snow, quiet hills and the star of Bethlehem',
    defaults: { main: '#FFFFFF', accent: '#FFE6A3', bg: '#07102A' },
    init: (w, h, rnd) => ({
      flakes: Array.from({ length: 160 }, () => ({ x: rnd(), y: rnd(), r: 0.6 + rnd() ** 2 * 3, sp: 0.4 + rnd(), ph: rnd() * 6.28 })),
      stars: Array.from({ length: 90 }, () => ({ x: rnd(), y: rnd() * 0.6, r: 0.4 + rnd(), ph: rnd() * 6.28 })),
    }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, darken(p.bg, 0.4), lighten(p.bg, 0.15));
      for (const st of s.stars) {
        ctx.fillStyle = rgba('#ffffff', 0.3 + 0.5 * Math.sin(t * 1.3 + st.ph) ** 2);
        ctx.fillRect(st.x * w, st.y * h, st.r * (w / 1280) * 1.5, st.r * (w / 1280) * 1.5);
      }
      ctx.globalCompositeOperation = 'lighter';
      const sx = w * 0.72, sy = h * 0.18, tw = 0.85 + 0.15 * Math.sin(t * 1.5);
      glow(ctx, sx, sy, h * 0.5, p.accent, 0.18);
      sparkle(ctx, sx, sy, h * 0.16 * tw, p.accent, 0.85);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = rgba(darken(p.bg, 0.35));
      ridge(ctx, w, h, h * 0.8, h * 0.08, 2.2, 0, 1);
      ctx.fillStyle = rgba(darken(p.bg, 0.6));
      ridge(ctx, w, h, h * 0.9, h * 0.06, 3, 1.5, 4);
      const n = Math.round(s.flakes.length * Math.min(1, 0.35 + p.intensity * 0.5));
      for (let i = 0; i < n; i++) {
        const f = s.flakes[i];
        const x = wrap(f.x * w + Math.sin(t * 0.6 + f.ph) * 25 * f.sp, w), y = wrap(f.y * h + t * f.sp * h * 0.06, h);
        ctx.fillStyle = rgba(p.main, 0.55 + f.r * 0.1);
        ctx.beginPath();
        ctx.arc(x, y, f.r * (w / 1280), 0, 6.283);
        ctx.fill();
      }
    },
  },
  {
    id: 'christmas-lights', name: 'Christmas Lights', cat: 'Seasons', desc: 'Twinkling strings of lights',
    defaults: { main: '#FF4D4D', accent: '#FFD45C', bg: '#06140D' },
    init: (w, h, rnd) => ({ ph: Array.from({ length: 200 }, () => rnd() * 6.28), bokeh: Array.from({ length: 24 }, () => ({ x: rnd(), y: rnd(), r: 0.03 + rnd() * 0.06, c: Math.floor(rnd() * 4) })) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.bg, 0.6));
      const cols = [p.main, p.accent, '#4CD964', '#5AB4FF'];
      ctx.globalCompositeOperation = 'lighter';
      for (const b of s.bokeh) glow(ctx, b.x * w, b.y * h, b.r * w, cols[b.c]!, 0.12);
      ctx.globalCompositeOperation = 'source-over';
      let k = 0;
      for (let row = 0; row < 3; row++) {
        const y0 = h * (0.18 + row * 0.3), sag = h * 0.12, sway = Math.sin(t * 0.6 + row) * h * 0.01;
        const yAt = (u: number) => y0 + sag * 4 * u * (1 - u) + sway;
        ctx.strokeStyle = 'rgba(20,30,20,0.9)';
        ctx.lineWidth = Math.max(1, h * 0.004);
        ctx.beginPath();
        for (let x = 0; x <= w; x += w / 40) ctx.lineTo(x, yAt(x / w));
        ctx.stroke();
        const bulbs = 14;
        for (let i = 0; i <= bulbs; i++, k++) {
          const u = (i + (row % 2) * 0.5) / bulbs;
          const x = u * w, y = yAt(u) + h * 0.022;
          const c = cols[(i + row) % 4]!;
          const on = 0.55 + 0.45 * Math.sin(t * 2.2 + s.ph[k % s.ph.length]) ** 2;
          ctx.globalCompositeOperation = 'lighter';
          glow(ctx, x, y, h * 0.06, c, 0.45 * on * Math.min(1.6, p.intensity + 0.3));
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = rgba(lighten(c, 0.35 * on), 0.95);
          ctx.beginPath();
          ctx.ellipse(x, y, h * 0.011, h * 0.018, 0, 0, 6.283);
          ctx.fill();
        }
      }
    },
  },
  {
    id: 'easter-dawn', name: 'Easter Dawn', cat: 'Seasons', desc: 'Sunrise behind three crosses on a hill (He is risen)',
    defaults: { main: '#FFC76B', accent: '#FF7A59', bg: '#1B1033' },
    init: () => ({}),
    frame: (ctx, w, h, t, p) => {
      const rise = 0.5 + 0.5 * Math.sin(t * 0.08);
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, rgba(p.bg));
      g.addColorStop(0.55, rgba(mix(p.accent, p.bg, 0.5 - rise * 0.3)));
      g.addColorStop(0.8, rgba(p.main));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      const sx = w * 0.5, sy = h * (0.74 - rise * 0.06);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 20; i++) {
        const a = Math.PI + (i / 19) * Math.PI + Math.sin(t * 0.1) * 0.03;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(a);
        const len = w;
        const lg = ctx.createLinearGradient(0, 0, len, 0);
        lg.addColorStop(0, rgba(p.main, 0.16 * Math.min(1.6, p.intensity + 0.2)));
        lg.addColorStop(1, rgba(p.main, 0));
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(len, -len * 0.03);
        ctx.lineTo(len, len * 0.03);
        ctx.fill();
        ctx.restore();
      }
      glow(ctx, sx, sy, h * 0.5, p.main, 0.55);
      glow(ctx, sx, sy, h * 0.12, '#FFF6E0', 0.95);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#0B0710';
      ridge(ctx, w, h, h * 0.8, h * 0.05, 1.2, 0, 2);
      ctx.beginPath();
      ctx.moveTo(w * 0.15, h);
      ctx.quadraticCurveTo(w * 0.33, h * 0.66, w * 0.55, h * 0.7);
      ctx.quadraticCurveTo(w * 0.75, h * 0.74, w * 0.9, h);
      ctx.fill();
      cross(ctx, w * 0.36, h * 0.72, h * 0.2);
      cross(ctx, w * 0.44, h * 0.7, h * 0.27);
      cross(ctx, w * 0.52, h * 0.71, h * 0.2);
    },
  },
  {
    id: 'pentecost-fire', name: 'Tongues of Fire', cat: 'Seasons', desc: 'Rising flames and wind (Pentecost, revival)',
    defaults: { main: '#FF5A1F', accent: '#FFC845', bg: '#0D0302' },
    init: (w, h, rnd) => ({ flames: Array.from({ length: 140 }, () => ({ x: rnd(), ph: rnd(), sp: 0.5 + rnd() * 0.8, r: 0.02 + rnd() * 0.05 })) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.main, 0.6));
      ctx.globalCompositeOperation = 'lighter';
      const n = Math.round(s.flames.length * Math.min(1, 0.35 + p.intensity * 0.5));
      for (let i = 0; i < n; i++) {
        const f = s.flames[i];
        const life = (t * 0.25 * f.sp + f.ph) % 1;
        const x = f.x * w + Math.sin(t * 1.4 + f.ph * 9) * w * 0.02 * life + Math.sin(life * 6 + i) * w * 0.01;
        const y = h * (1.05 - life * 0.75);
        const r = f.r * w * (1 - life) * 1.2;
        glow(ctx, x, y, r * 2, mix(p.accent, p.main, life), (1 - life) * 0.5);
      }
      for (let i = 0; i < 5; i++) {
        const x = w * (0.18 + i * 0.16), y = h * (0.28 + 0.03 * Math.sin(t * 2 + i)), fl = 0.85 + 0.15 * Math.sin(t * 7 + i * 3);
        glow(ctx, x, y, h * 0.09 * fl, p.main, 0.55);
        ctx.fillStyle = rgba(p.accent, 0.8);
        ctx.beginPath();
        ctx.ellipse(x, y - h * 0.02, h * 0.016 * fl, h * 0.045 * fl, Math.sin(t * 3 + i) * 0.15, 0, 6.283);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'harvest-fields', name: 'Harvest Fields', cat: 'Seasons', desc: 'Golden wheat swaying at sunset (thanksgiving)',
    defaults: { main: '#E8B04A', accent: '#FF8A3D', bg: '#2A1408' },
    init: (w, h, rnd) => ({ stalks: Array.from({ length: 150 }, () => ({ x: rnd(), d: rnd(), ph: rnd() * 6.28 })).sort((a, b) => a.d - b.d) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, mix(p.accent, p.bg, 0.35), p.main);
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, w * 0.5, h * 0.58, h * 0.6, p.accent, 0.45);
      glow(ctx, w * 0.5, h * 0.58, h * 0.12, '#FFF1C9', 0.9);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = rgba(darken(p.main, 0.55));
      ridge(ctx, w, h, h * 0.66, h * 0.03, 2, 0, 3);
      for (const st of s.stalks) {
        const base = h * (0.7 + st.d * 0.33), len = h * (0.18 + st.d * 0.25);
        const bend = (Math.sin(t * 0.9 + st.x * 6 + st.ph * 0.2) * 0.5 + Math.sin(t * 0.4 + st.x * 3) * 0.5) * len * 0.15 * Math.min(1.6, p.intensity + 0.3);
        const x = st.x * w, tx = x + bend, ty = base - len;
        const c = darken(p.main, 0.55 - st.d * 0.45);
        ctx.strokeStyle = rgba(c);
        ctx.lineWidth = Math.max(1, h * 0.003 * (0.5 + st.d));
        ctx.beginPath();
        ctx.moveTo(x, base);
        ctx.quadraticCurveTo(x, base - len * 0.5, tx, ty);
        ctx.stroke();
        ctx.fillStyle = rgba(c);
        ctx.beginPath();
        ctx.ellipse(tx, ty, h * 0.007 * (0.6 + st.d), h * 0.03 * (0.6 + st.d), bend / len, 0, 6.283);
        ctx.fill();
      }
    },
  },
  {
    id: 'fireworks', name: 'Fireworks', cat: 'Seasons', desc: 'Bursts of light (New Year, anniversaries, celebrations)',
    defaults: { main: '#FFD45C', accent: '#FF5FA2', bg: '#050816' },
    init: () => ({}),
    frame: (ctx, w, h, t, p) => {
      vgrad(ctx, w, h, p.bg, darken(p.accent, 0.85));
      ctx.globalCompositeOperation = 'lighter';
      const cols = [p.main, p.accent, '#5AB4FF', '#7CFFB2'];
      const bursts = 3 + Math.round(p.intensity * 2);
      for (let b = 0; b < bursts; b++) {
        const period = 3.2, tt = t + (b * period) / bursts;
        const cyc = Math.floor(tt / period), age = (tt % period) / period;
        const x = w * (0.15 + 0.7 * hash(b, cyc)), y = h * (0.2 + 0.35 * hash(b + 9, cyc));
        const c = cols[Math.floor(hash(b + 3, cyc) * cols.length)]!;
        if (age < 0.18) {
          const k = age / 0.18;
          glow(ctx, x, h - (h - y) * k, h * 0.015, c, 0.9);
          continue;
        }
        const a = (age - 0.18) / 0.82;
        const n = 46, R = h * (0.12 + 0.12 * hash(b + 5, cyc)) * Math.sqrt(a);
        glow(ctx, x, y, R * 1.6, c, 0.18 * (1 - a));
        for (let i = 0; i < n; i++) {
          const ang = (i / n) * 6.283;
          const px = x + Math.cos(ang) * R, py = y + Math.sin(ang) * R + a * a * h * 0.08;
          ctx.fillStyle = rgba(lighten(c, 0.3), (1 - a) * 0.95);
          ctx.beginPath();
          ctx.arc(px, py, h * 0.004 * (1 - a * 0.5), 0, 6.283);
          ctx.fill();
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },

  // ---------------- Typography
  {
    id: 'name-wall', name: 'Name Wall', cat: 'Typography', desc: 'Rows of words sliding left and right',
    defaults: { main: '#E53935', accent: '#FF7043', bg: '#120607', text: 'THE NAME ABOVE ALL NAMES' },
    init: (w, h, rnd, p) => {
      const rows = 9;
      const rowH = h / rows;
      const size = rowH * 0.78;
      const font = `900 ${size}px "Arial Black", Montserrat, Inter, sans-serif`;
      const meas = document.createElement('canvas').getContext('2d')!;
      meas.font = font;
      const text = `${(p.text || 'JESUS').toUpperCase()}   `;
      const tw = Math.max(40, meas.measureText(text).width);
      return { rows, rowH, font, text, tw, speeds: Array.from({ length: rows }, () => 0.5 + rnd() * 0.8), offs: Array.from({ length: rows }, () => rnd() * tw) };
    },
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      glow(ctx, w / 2, h / 2, Math.max(w, h) * 0.6, p.main, 0.35 * p.intensity);
      ctx.font = s.font;
      ctx.textBaseline = 'middle';
      for (let r = 0; r < s.rows; r++) {
        const y = (r + 0.5) * s.rowH;
        const dir = r % 2 ? 1 : -1;
        const x0 = wrap(s.offs[r] + dir * t * s.speeds[r] * w * 0.06, s.tw) - s.tw;
        const centre = 1 - Math.abs(r - (s.rows - 1) / 2) / (s.rows / 2);
        const solid = (r + Math.floor(t * 0.15)) % 3 === 0;
        ctx.lineWidth = Math.max(1, s.rowH * 0.025);
        for (let x = x0; x < w; x += s.tw) {
          if (solid) {
            ctx.fillStyle = rgba(p.main, 0.25 + 0.45 * centre * Math.min(1, p.intensity));
            ctx.fillText(s.text, x, y);
          }
          ctx.strokeStyle = rgba(r % 2 ? p.accent : p.main, 0.35 + 0.4 * centre);
          ctx.strokeText(s.text, x, y);
        }
      }
    },
  },
  {
    id: 'word-drift', name: 'Word Drift', cat: 'Typography', desc: 'Words float in and fade away',
    defaults: { main: '#F5E6C8', accent: '#D4A64A', bg: '#0E0B14', text: 'HOLY WORTHY GLORY GRACE LOVE HOPE PEACE JOY KING' },
    init: (w, h, rnd, p) => {
      const words = (p.text || 'HOLY').toUpperCase().split(/\s+/).filter(Boolean);
      return { items: Array.from({ length: 22 }, () => ({ word: words[Math.floor(rnd() * words.length)] ?? 'HOLY', x: rnd() * w, y: rnd() * h, size: h * (0.04 + rnd() * 0.1), ph: rnd() * 10, sp: 0.3 + rnd() * 0.7, c: rnd() > 0.7 })) };
    },
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.bg, 0.4));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const it of s.items) {
        const life = (t * 0.12 * it.sp + it.ph) % 1;
        const a = Math.sin(life * Math.PI) * 0.55 * Math.min(1.4, p.intensity + 0.3);
        ctx.font = `700 ${it.size}px Montserrat, Inter, sans-serif`;
        ctx.fillStyle = rgba(it.c ? p.accent : p.main, a);
        ctx.fillText(it.word, it.x + Math.sin(t * 0.2 + it.ph) * w * 0.02, it.y - life * h * 0.08);
      }
    },
  },
  {
    id: 'scripture-code', name: 'Falling Letters', cat: 'Typography', desc: 'Columns of letters raining down',
    defaults: { main: '#5EEAD4', accent: '#E0FFFA', bg: '#03100F', text: 'IN THE BEGINNING WAS THE WORD' },
    init: (w, h, rnd, p) => {
      const size = Math.max(10, h / 34);
      const cols = Math.ceil(w / size);
      const chars = (p.text || 'WORD').toUpperCase().replace(/\s+/g, '');
      return { size, chars, cols: Array.from({ length: cols }, () => ({ y: rnd() * h * 1.5, sp: 0.4 + rnd() * 1.1, len: 6 + Math.floor(rnd() * 18), k: Math.floor(rnd() * 100) })) };
    },
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      ctx.font = `600 ${s.size}px "JetBrains Mono", Consolas, monospace`;
      ctx.textAlign = 'center';
      const show = Math.max(0.2, Math.min(1, p.intensity));
      s.cols.forEach((c: { y: number; sp: number; len: number; k: number }, i: number) => {
        if ((i * 7919) % 100 > show * 100) return;
        const head = wrap(c.y + t * c.sp * h * 0.25, h + c.len * s.size);
        for (let j = 0; j < c.len; j++) {
          const y = head - j * s.size;
          if (y < -s.size || y > h + s.size) continue;
          const ch = s.chars[(c.k + j + Math.floor(t * 3 * c.sp)) % s.chars.length] ?? 'A';
          ctx.fillStyle = j === 0 ? rgba(p.accent, 0.95) : rgba(p.main, (1 - j / c.len) * 0.75);
          ctx.fillText(ch, (i + 0.5) * s.size, y);
        }
      });
    },
  },

  {
    id: 'fire-word', name: 'Fire Word', cat: 'Typography', desc: 'Words burning with rising embers (use / between phrases)',
    defaults: { main: '#FF4500', accent: '#FFD23F', bg: '#0F0300', text: 'SET ON FIRE / HOLY SPIRIT' },
    init: (w, h, rnd, p) => {
      const list = phrasesOf(p.text, 'ON FIRE');
      const fits = list.map((ph) => fitText(ph, w * 0.82, h * 0.46, 900, FONT.block));
      return { fits, pts: fits.map((f) => letterPoints(f, w, h, rnd, 420)), em: Array.from({ length: 420 }, () => ({ off: rnd(), sp: 0.35 + rnd() * 0.5, ph: rnd() * 6.28, r: 0.5 + rnd(), len: 0.5 + rnd() })) };
    },
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.main, 0.55));
      const { i, k } = cycle(t, s.fits.length, 4.5);
      const f: Fit = s.fits[i], pts = s.pts[i];
      const a = fadeInOut(k, s.fits.length);
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, w / 2, h * 0.6, w * 0.55, p.main, 0.3 * a * Math.min(1.5, p.intensity + 0.3));
      ctx.globalCompositeOperation = 'source-over';
      const g = ctx.createLinearGradient(0, h / 2 - f.size, 0, h / 2 + f.size * 0.7);
      g.addColorStop(0, rgba(lighten(p.accent, 0.6), a));
      g.addColorStop(0.45 + 0.05 * Math.sin(t * 3), rgba(p.accent, a));
      g.addColorStop(1, rgba(p.main, a));
      ctx.shadowColor = rgba(p.main, a);
      ctx.shadowBlur = f.size * (0.25 + 0.08 * Math.sin(t * 7));
      ctx.fillStyle = g;
      drawLines(ctx, f, w / 2, h / 2);
      ctx.shadowBlur = 0;
      ctx.globalCompositeOperation = 'lighter';
      const n = Math.round(s.em.length * Math.min(1, 0.3 + p.intensity * 0.5));
      for (let j = 0; j < n; j++) {
        const e = s.em[j], src = pts[j % pts.length];
        const age = wrap(t * e.sp + e.off, 1);
        const x = src.x + Math.sin(age * 6 + e.ph + t) * h * 0.015;
        const y = src.y - age * h * 0.28 * e.len;
        const r = Math.max(0.6, h * 0.006 * (1 - age) * e.r);
        ctx.fillStyle = rgba(mix(p.accent, p.main, age), (1 - age) * 0.9 * a);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 6.283);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'neon-sign', name: 'Neon Sign', cat: 'Typography', desc: 'Glowing neon tubes on a brick wall, with a flicker',
    defaults: { main: '#FF2E97', accent: '#2EF2FF', bg: '#0B0710', text: 'WORSHIP NIGHT / JESUS IS LORD' },
    init: (w, h, rnd, p) => ({ fits: phrasesOf(p.text, 'PRAISE').map((ph) => fitText(ph, w * 0.8, h * 0.42, 700, FONT.sans)) }),
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      const bh = h / 18, bw = bh * 2.6;
      ctx.fillStyle = rgba(lighten(p.bg, 0.07));
      for (let r = 0; r < 19; r++) for (let c = -1; c < w / bw + 1; c++) ctx.fillRect(c * bw + (r % 2 ? bw / 2 : 0) + 2, r * bh + 2, bw - 4, bh - 4);
      const { i, k } = cycle(t, s.fits.length, 5);
      const f: Fit = s.fits[i];
      const col = i % 2 ? p.accent : p.main;
      const flick = k < 0.08 ? (hash(Math.floor(t * 18), i) > 0.45 ? 1 : 0.15) : (t % 6.3 < 0.25 && hash(Math.floor(t * 25), 3) < 0.5 ? 0.3 : 1);
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, w / 2, h / 2, w * 0.45, col, 0.25 * flick * Math.min(1.5, p.intensity + 0.3));
      ctx.globalCompositeOperation = 'source-over';
      ctx.lineJoin = 'round';
      ctx.shadowColor = rgba(col, flick);
      ctx.shadowBlur = f.size * 0.4;
      ctx.strokeStyle = rgba(col, 0.9 * flick);
      ctx.lineWidth = f.size * 0.07;
      drawLines(ctx, f, w / 2, h / 2, 'stroke');
      ctx.shadowBlur = f.size * 0.15;
      ctx.strokeStyle = rgba(lighten(col, 0.75), flick);
      ctx.lineWidth = f.size * 0.025;
      drawLines(ctx, f, w / 2, h / 2, 'stroke');
      ctx.shadowBlur = 0;
    },
  },
  {
    id: 'kinetic-stack', name: 'Word Slam', cat: 'Typography', desc: 'Words slam in one by one and stack up',
    defaults: { main: '#FFFFFF', accent: '#FFC400', bg: '#101010', text: 'GOD IS GOOD ALL THE TIME' },
    init: (w, h, rnd, p) => {
      const words = wordsOf(p.text, 'PRAISE');
      const groups: string[][] = [];
      for (let i = 0; i < words.length; i += 4) groups.push(words.slice(i, i + 4));
      return {
        groups: groups.map((g) => {
          const lh = (h * 0.8) / g.length;
          return g.map((wd) => fitText(wd, w * 0.78, lh * 0.9, 900, FONT.block));
        }),
      };
    },
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      const step = 0.4;
      const dur = (g: Fit[]) => g.length * step + 2.2;
      const total = s.groups.reduce((a: number, g: Fit[]) => a + dur(g), 0);
      let lt = wrap(t + 1, total), gi = 0;
      while (lt > dur(s.groups[gi]) && gi < s.groups.length - 1) { lt -= dur(s.groups[gi]); gi++; }
      const g: Fit[] = s.groups[gi];
      const out = Math.max(0, (lt - (dur(g) - 0.3)) / 0.3);
      const total_h = g.reduce((a, f) => a + f.size * 1.02, 0);
      let y = h / 2 - total_h / 2;
      g.forEach((f, j) => {
        const lh = f.size * 1.02;
        const a = easeOut((lt - j * step) / 0.28);
        if (a > 0) {
          const sc = 1 + (1 - a) * 1.6;
          ctx.save();
          ctx.translate(w / 2, y + lh / 2);
          ctx.scale(sc * (1 - out * 0.3), sc * (1 - out * 0.3));
          ctx.globalAlpha = a * (1 - out);
          ctx.font = f.font;
          const tw = ctx.measureText(f.lines[0]!).width;
          if (j % 2) {
            ctx.fillStyle = rgba(p.accent);
            ctx.fillRect(-tw / 2 - f.size * 0.15, -lh / 2, tw + f.size * 0.3, lh * 0.96);
            ctx.fillStyle = rgba(p.bg);
          } else ctx.fillStyle = rgba(p.main);
          drawLines(ctx, f, 0, f.size * 0.04);
          ctx.restore();
        }
        y += lh;
      });
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, w / 2, h / 2, w * 0.4, p.accent, 0.1 * p.intensity);
      ctx.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'halo-ring', name: 'Halo Rings', cat: 'Typography', desc: 'Words circling a glowing centre',
    defaults: { main: '#F5E6C8', accent: '#D4A64A', bg: '#0A0812', text: 'HOLY HOLY HOLY' },
    init: (w, h, rnd, p) => {
      const ph = phrasesOf(p.text, 'HOLY').join(' • ');
      const ring = (r: number, size: number) => {
        const m = meas();
        m.font = `700 ${size}px ${FONT.sans}`;
        const unit = `${ph} • `;
        const uw = m.measureText(unit).width;
        const reps = Math.max(1, Math.round((2 * Math.PI * r) / uw));
        const text = unit.repeat(reps);
        const scale = (2 * Math.PI * r) / (uw * reps);
        const chars: { c: string; a: number }[] = [];
        let acc = 0;
        for (const c of text) {
          const cw = m.measureText(c).width * scale;
          chars.push({ c, a: (acc + cw / 2) / r });
          acc += cw;
        }
        return { r, size, chars };
      };
      return { rings: [ring(h * 0.38, h * 0.06), ring(h * 0.27, h * 0.045), ring(h * 0.18, h * 0.032)] };
    },
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, w / 2, h / 2, h * 0.5, p.accent, 0.35 * Math.min(1.5, p.intensity + 0.3));
      glow(ctx, w / 2, h / 2, h * 0.1, p.main, 0.9);
      ctx.globalCompositeOperation = 'source-over';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      s.rings.forEach((rg: { r: number; size: number; chars: { c: string; a: number }[] }, i: number) => {
        const rot = t * (i % 2 ? -0.12 : 0.09) * (1 + i * 0.3);
        ctx.font = `700 ${rg.size}px ${FONT.sans}`;
        ctx.fillStyle = rgba(i === 1 ? p.accent : p.main, 0.85 - i * 0.15);
        for (const ch of rg.chars) {
          const a = ch.a + rot;
          ctx.save();
          ctx.translate(w / 2 + Math.cos(a) * rg.r, h / 2 + Math.sin(a) * rg.r);
          ctx.rotate(a + Math.PI / 2);
          ctx.fillText(ch.c, 0, 0);
          ctx.restore();
        }
      });
    },
  },
  {
    id: 'typewriter', name: 'Typewriter', cat: 'Typography', desc: 'A verse typed out letter by letter',
    defaults: { main: '#E8F1FF', accent: '#5AC8FA', bg: '#05080F', text: 'BE STILL AND KNOW THAT I AM GOD / PSALM 46:10' },
    init: (w, h, rnd, p) => ({ list: phrasesOf(p.text, 'IN THE BEGINNING').map((ph) => ({ ph, f: fitText(ph, w * 0.82, h * 0.34, 600, FONT.mono) })) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.accent, 0.82));
      ctx.fillStyle = rgba(p.accent, 0.04);
      for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
      const per = 0.075;
      const dur = (x: { ph: string }) => x.ph.length * per + 2.6;
      const total = s.list.reduce((a: number, x: { ph: string }) => a + dur(x), 0);
      let lt = wrap(t, total), i = 0;
      while (lt > dur(s.list[i]) && i < s.list.length - 1) { lt -= dur(s.list[i]); i++; }
      const { ph, f } = s.list[i] as { ph: string; f: Fit };
      let shown = Math.min(ph.length, Math.floor(lt / per));
      const fade = Math.max(0, Math.min(1, (dur(s.list[i]) - lt) / 0.4));
      ctx.font = f.font;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      const lh = f.size * 1.05;
      let cx = 0, cy = 0;
      f.lines.forEach((l, j) => {
        const lw = ctx.measureText(l).width;
        const x0 = w / 2 - lw / 2, y = h / 2 + (j - (f.lines.length - 1) / 2) * lh;
        const part = l.slice(0, Math.max(0, shown));
        shown -= l.length + 1;
        ctx.shadowColor = rgba(p.accent, 0.6);
        ctx.shadowBlur = f.size * 0.2;
        ctx.fillStyle = rgba(p.main, fade);
        ctx.fillText(part, x0, y);
        if (part.length || j === 0) { cx = x0 + ctx.measureText(part).width; cy = y; }
      });
      ctx.shadowBlur = 0;
      if (Math.floor(t * 2.2) % 2 === 0) {
        ctx.fillStyle = rgba(p.accent, fade);
        ctx.fillRect(cx + f.size * 0.05, cy - f.size * 0.42, f.size * 0.08, f.size * 0.84);
      }
    },
  },
  {
    id: 'word-tunnel', name: 'Word Tunnel', cat: 'Typography', desc: 'Words fly out towards you',
    defaults: { main: '#FFFFFF', accent: '#7B5CFF', bg: '#04020C', text: 'GLORY HONOR POWER PRAISE WORTHY HOLY' },
    init: (w, h, rnd, p) => {
      const words = wordsOf(p.text, 'GLORY');
      return { items: Array.from({ length: 16 }, (_, k) => ({ word: words[k % words.length]!, off: k / 16, ang: rnd() * 6.28 })) };
    },
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, w / 2, h / 2, h * 0.35, p.accent, 0.4 * Math.min(1.5, p.intensity + 0.3));
      ctx.globalCompositeOperation = 'source-over';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const list = s.items.map((it: { word: string; off: number; ang: number }) => ({ ...it, z: wrap(t * 0.13 + it.off, 1) })).sort((a: { z: number }, b: { z: number }) => a.z - b.z);
      for (const it of list) {
        const size = h * 0.02 * Math.pow(22, it.z);
        const rr = it.z * it.z * w * 0.35;
        const x = w / 2 + Math.cos(it.ang + t * 0.15) * rr, y = h / 2 + Math.sin(it.ang + t * 0.15) * rr * 0.6;
        const a = Math.sin(it.z * Math.PI) ** 0.7;
        ctx.font = `900 ${size}px ${FONT.block}`;
        if (it.z > 0.6) {
          ctx.lineWidth = Math.max(1, size * 0.03);
          ctx.strokeStyle = rgba(p.accent, a);
          ctx.strokeText(it.word, x, y);
        } else {
          ctx.fillStyle = rgba(mix(p.accent, p.main, it.z * 1.5), a);
          ctx.fillText(it.word, x, y);
        }
      }
    },
  },
  {
    id: 'marquee-bands', name: 'Marquee Bands', cat: 'Typography', desc: 'Tilted bands of words scrolling across',
    defaults: { main: '#FFD60A', accent: '#FF2E63', bg: '#0D0D0D', text: 'PRAISE THE LORD' },
    init: (w, h, rnd, p) => {
      const size = h * 0.11;
      const m = meas();
      m.font = `900 ${size}px ${FONT.block}`;
      const unit = `${phrasesOf(p.text, 'PRAISE').join(' • ')} • `;
      return { size, unit, uw: Math.max(20, m.measureText(unit).width) };
    },
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(-0.14);
      const bandH = s.size * 1.5;
      const cols: [string | RGB, string | RGB][] = [[p.main, p.bg], [p.accent, p.bg], [lighten(p.bg, 0.12), p.main], [p.main, p.bg], [p.accent, p.bg]];
      ctx.font = `900 ${s.size}px ${FONT.block}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      for (let b = -2; b <= 2; b++) {
        const y = b * bandH * 1.25;
        const [bgc, fg] = cols[b + 2]!;
        ctx.fillStyle = rgba(bgc, b === 0 ? 1 : 0.85);
        ctx.fillRect(-w, y - bandH / 2, w * 2, bandH);
        ctx.fillStyle = rgba(fg);
        const dir = b % 2 ? 1 : -1;
        const x0 = wrap(dir * t * w * 0.08 * (1 + Math.abs(b) * 0.2), s.uw) - s.uw - w;
        for (let x = x0; x < w; x += s.uw) ctx.fillText(s.unit, x, y + s.size * 0.04);
      }
      ctx.restore();
    },
  },
  {
    id: 'glitch-word', name: 'Glitch', cat: 'Typography', desc: 'Colour-split words with digital glitches (youth nights)',
    defaults: { main: '#FF2E63', accent: '#08D9D6', bg: '#07070C', text: 'YOUTH NIGHT / NO OTHER NAME' },
    init: (w, h, rnd, p) => ({ fits: phrasesOf(p.text, 'REVIVAL').map((ph) => fitText(ph, w * 0.82, h * 0.42, 900, FONT.block)) }),
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      ctx.fillStyle = 'rgba(255,255,255,0.025)';
      for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
      const { i } = cycle(t, s.fits.length, 4);
      const f: Fit = s.fits[i];
      const tick = Math.floor(t * 12);
      const burst = hash(Math.floor(t * 2), 9) < 0.35 * Math.min(2, p.intensity + 0.2);
      const dx = f.size * (0.03 + (burst ? 0.05 * hash(tick, 1) : 0));
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = rgba(p.main, 0.9);
      drawLines(ctx, f, w / 2 - dx, h / 2);
      ctx.fillStyle = rgba(p.accent, 0.9);
      drawLines(ctx, f, w / 2 + dx, h / 2);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#FFFFFF';
      drawLines(ctx, f, w / 2, h / 2);
      if (burst) {
        for (let k = 0; k < 6; k++) {
          const y = h * hash(tick, k + 2), sh = h * 0.02 * (1 + 3 * hash(tick, k + 9));
          const off = (hash(tick, k + 20) - 0.5) * w * 0.08;
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, y, w, sh);
          ctx.clip();
          fill(ctx, w, h, p.bg);
          ctx.fillStyle = rgba(k % 2 ? p.main : p.accent);
          drawLines(ctx, f, w / 2 + off, h / 2);
          ctx.restore();
        }
      }
    },
  },
  {
    id: 'gold-shine', name: 'Gold Shine', cat: 'Typography', desc: 'Polished gold letters with a light sweep',
    defaults: { main: '#C9962E', accent: '#FFF4CC', bg: '#0C0904', text: 'KING OF KINGS / LORD OF LORDS' },
    init: (w, h, rnd, p) => ({ fits: phrasesOf(p.text, 'GLORY').map((ph) => fitText(ph, w * 0.8, h * 0.44, 700, FONT.serif)), sp: Array.from({ length: 40 }, () => ({ x: rnd(), y: rnd(), ph: rnd() * 6.28 })) }),
    frame: (ctx, w, h, t, p, s) => {
      const g0 = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
      g0.addColorStop(0, rgba(mix(p.bg, p.main, 0.25)));
      g0.addColorStop(1, rgba(p.bg));
      fill(ctx, w, h, g0 as unknown as string);
      const { i, k } = cycle(t, s.fits.length, 5);
      const f: Fit = s.fits[i];
      const a = fadeInOut(k, s.fits.length);
      const top = h / 2 - f.size * f.lines.length * 0.55, bot = h / 2 + f.size * f.lines.length * 0.55;
      const g = ctx.createLinearGradient(0, top, 0, bot);
      g.addColorStop(0, rgba(lighten(p.main, 0.45), a));
      g.addColorStop(0.48, rgba(p.main, a));
      g.addColorStop(0.52, rgba(darken(p.main, 0.35), a));
      g.addColorStop(1, rgba(lighten(p.main, 0.2), a));
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = f.size * 0.12;
      ctx.shadowOffsetY = f.size * 0.04;
      ctx.fillStyle = g;
      drawLines(ctx, f, w / 2, h / 2);
      ctx.shadowColor = 'transparent';
      const u = wrap(t * 0.35, 1.6) - 0.3;
      const sx = ctx.createLinearGradient(w * (u - 0.15), 0, w * (u + 0.15), h * 0.3);
      sx.addColorStop(0, rgba(p.accent, 0));
      sx.addColorStop(0.5, rgba(p.accent, 0.85 * a));
      sx.addColorStop(1, rgba(p.accent, 0));
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = sx;
      drawLines(ctx, f, w / 2, h / 2);
      for (const q of s.sp) sparkle(ctx, q.x * w, q.y * h, h * 0.012, p.accent, 0.6 * Math.max(0, Math.sin(t * 1.5 + q.ph)) ** 4 * p.intensity);
      ctx.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'word-rain', name: 'Word Rain', cat: 'Typography', desc: 'Words falling gently like rain',
    defaults: { main: '#9CC8F0', accent: '#FFFFFF', bg: '#06101C', text: 'GRACE MERCY LOVE PEACE HOPE FAITH JOY' },
    init: (w, h, rnd, p) => {
      const words = wordsOf(p.text, 'GRACE');
      return { items: Array.from({ length: 46 }, () => ({ word: words[Math.floor(rnd() * words.length)]!, x: rnd(), y: rnd(), d: rnd(), sp: 0.5 + rnd() * 0.5 })).sort((a, b) => a.d - b.d) };
    },
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.main, 0.75));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const n = Math.round(s.items.length * Math.min(1, 0.35 + p.intensity * 0.5));
      for (let i = 0; i < n; i++) {
        const it = s.items[i];
        const size = h * (0.025 + it.d * 0.07);
        const y = wrap(it.y * h + t * h * 0.06 * it.sp * (0.5 + it.d), h + size * 2) - size;
        ctx.font = `${it.d > 0.6 ? 800 : 600} ${size}px ${FONT.sans}`;
        ctx.fillStyle = rgba(it.d > 0.8 ? p.accent : p.main, 0.15 + it.d * 0.7);
        ctx.fillText(it.word, it.x * w, y);
      }
    },
  },
  {
    id: 'outline-echo', name: 'Echo', cat: 'Typography', desc: 'A word with outlines echoing outwards',
    defaults: { main: '#FFFFFF', accent: '#00C2FF', bg: '#020814', text: 'SHINE / RISE UP' },
    init: (w, h, rnd, p) => ({ fits: phrasesOf(p.text, 'SHINE').map((ph) => fitText(ph, w * 0.6, h * 0.3, 900, FONT.block)) }),
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      const { i, k } = cycle(t, s.fits.length, 5);
      const f: Fit = s.fits[i];
      const a = fadeInOut(k, s.fits.length);
      ctx.lineJoin = 'round';
      for (let j = 7; j >= 0; j--) {
        const z = wrap(t * 0.35 + j / 8, 1);
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.scale(1 + z * 1.8, 1 + z * 1.8);
        ctx.strokeStyle = rgba(j % 2 ? p.accent : p.main, (1 - z) * 0.6 * a * Math.min(1.5, p.intensity + 0.3));
        ctx.lineWidth = Math.max(1, f.size * 0.025);
        drawLines(ctx, f, 0, 0, 'stroke');
        ctx.restore();
      }
      ctx.shadowColor = rgba(p.accent, a);
      ctx.shadowBlur = f.size * 0.3;
      ctx.fillStyle = rgba(p.main, a);
      drawLines(ctx, f, w / 2, h / 2);
      ctx.shadowBlur = 0;
    },
  },
  {
    id: 'letter-wave', name: 'Letter Wave', cat: 'Typography', desc: 'Letters bouncing in a colourful wave (kids, celebrations)',
    defaults: { main: '#FF6B6B', accent: '#4ECDC4', bg: '#14102A', text: 'HALLELUJAH' },
    init: (w, h, rnd, p) => {
      const ph = phrasesOf(p.text, 'HALLELUJAH');
      return {
        list: ph.map((x) => {
          const f = fitText(x, w * 0.84, h * 0.4, 900, FONT.block);
          const m = meas();
          m.font = f.font;
          return { f, lines: f.lines.map((l) => { const lw = m.measureText(l).width; return [...l].map((c, i) => ({ c, x: -lw / 2 + m.measureText(l.slice(0, i)).width + m.measureText(c).width / 2 })); }) };
        }),
      };
    },
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.accent, 0.7));
      const { i, k } = cycle(t, s.list.length, 5);
      const { f, lines } = s.list[i] as { f: Fit; lines: { c: string; x: number }[][] };
      const a = fadeInOut(k, s.list.length);
      const cols = [p.main, p.accent, '#FFD93D', '#A78BFA', '#6EE7B7'];
      ctx.font = f.font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      let n = 0;
      lines.forEach((ln, j) => {
        const y0 = h / 2 + (j - (lines.length - 1) / 2) * f.size * 1.1;
        for (const ch of ln) {
          const b = Math.sin(t * 3.2 - n * 0.45);
          ctx.save();
          ctx.translate(w / 2 + ch.x, y0 - Math.max(0, b) * f.size * 0.18 * Math.min(1.6, p.intensity + 0.3));
          ctx.scale(1 + Math.max(0, -b) * 0.06, 1 - Math.max(0, -b) * 0.06);
          ctx.fillStyle = rgba(darken(cols[n % cols.length]!, 0.55), a);
          ctx.fillText(ch.c, f.size * 0.04, f.size * 0.05);
          ctx.fillStyle = rgba(cols[n % cols.length]!, a);
          ctx.fillText(ch.c, 0, 0);
          ctx.restore();
          n++;
        }
      });
    },
  },
  {
    id: 'spotlight-word', name: 'Spotlight', cat: 'Typography', desc: 'A moving spotlight reveals the words',
    defaults: { main: '#FFFFFF', accent: '#FFE3A3', bg: '#050505', text: 'LIGHT OF THE WORLD' },
    init: (w, h, rnd, p) => ({ fits: phrasesOf(p.text, 'LIGHT').map((ph) => fitText(ph, w * 0.84, h * 0.5, 900, FONT.block)) }),
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      const { i } = cycle(t, s.fits.length, 6);
      const f: Fit = s.fits[i];
      ctx.fillStyle = rgba(p.main, 0.07);
      drawLines(ctx, f, w / 2, h / 2);
      const sx = w / 2 + Math.sin(t * 0.5) * w * 0.32, sy = h / 2 + Math.sin(t * 0.83) * h * 0.18, R = h * (0.3 + 0.1 * p.intensity);
      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, R, 0, 6.283);
      ctx.clip();
      glow(ctx, sx, sy, R, p.accent, 0.35);
      ctx.shadowColor = rgba(p.accent);
      ctx.shadowBlur = f.size * 0.2;
      ctx.fillStyle = rgba(p.main);
      drawLines(ctx, f, w / 2, h / 2);
      ctx.restore();
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, sx, sy, R * 1.2, p.accent, 0.12);
      ctx.globalCompositeOperation = 'source-over';
    },
  },

  // ---------------- Typography: concerts, fire, events, worship and praise
  {
    id: 'concert-stage', name: 'Concert Stage', cat: 'Typography', desc: 'Moving stage beams, haze and a crowd with hands raised',
    defaults: { main: '#7B5CFF', accent: '#2EF2FF', bg: '#05030C', text: 'WORSHIP NIGHT / LIFT YOUR HANDS' },
    init: (w, h, rnd, p) => ({
      fits: phrasesOf(p.text, 'WORSHIP').map((ph) => fitText(ph, w * 0.8, h * 0.32, 900, FONT.block)),
      crowd: Array.from({ length: 36 }, (_, j) => ({ x: (j + rnd() * 0.8) / 36, s: 0.8 + rnd() * 0.5, up: rnd() < 0.6, both: rnd() < 0.3, side: rnd() < 0.5 ? -1 : 1, ph: rnd() * 6.28, row: j % 2 })),
      beams: Array.from({ length: 6 }, (_, j) => ({ x: 0.08 + (0.84 * j) / 5, ph: rnd() * 6.28, sp: 0.4 + rnd() * 0.5 })),
    }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.main, 0.75));
      const inten = Math.min(1.6, p.intensity + 0.2), beat = Math.exp(-((t % 0.6) / 0.6) * 5);
      ctx.globalCompositeOperation = 'lighter';
      s.beams.forEach((b: { x: number; ph: number; sp: number }, j: number) => {
        const col = j % 2 ? p.accent : p.main;
        const ox = b.x * w, oy = -h * 0.04, ang = Math.PI / 2 + Math.sin(t * b.sp + b.ph) * 0.5, len = h * 1.3, sp = 0.07;
        const g = ctx.createLinearGradient(ox, oy, ox + Math.cos(ang) * len, oy + Math.sin(ang) * len);
        g.addColorStop(0, rgba(lighten(col, 0.4), 0.38 * inten));
        g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox + Math.cos(ang - sp) * len, oy + Math.sin(ang - sp) * len);
        ctx.lineTo(ox + Math.cos(ang + sp) * len, oy + Math.sin(ang + sp) * len);
        ctx.closePath();
        ctx.fill();
        glow(ctx, ox, oy + h * 0.02, h * 0.06, lighten(col, 0.6), 0.8);
      });
      glow(ctx, w / 2, h * 0.42, w * 0.5, p.main, (0.16 + 0.12 * beat) * inten);
      ctx.globalCompositeOperation = 'source-over';
      const { i, k } = cycleMid(t, s.fits.length, 5);
      const f: Fit = s.fits[i], a = fadeInOut(k, s.fits.length);
      ctx.save();
      ctx.translate(w / 2, h * 0.4);
      ctx.scale(1 + 0.025 * beat, 1 + 0.025 * beat);
      ctx.shadowColor = rgba(p.accent, a);
      ctx.shadowBlur = f.size * 0.35;
      ctx.fillStyle = rgba(lighten(p.main, 0.85), a);
      drawLines(ctx, f, 0, 0);
      ctx.restore();
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, w / 2, h * 1.02, w * 0.6, p.accent, 0.25 * inten);
      ctx.globalCompositeOperation = 'source-over';
      // The crowd: silhouettes only, some with hands raised.
      ctx.fillStyle = ctx.strokeStyle = 'rgba(0,0,0,0.93)';
      ctx.lineCap = 'round';
      for (const c of s.crowd) {
        const sz = h * 0.05 * c.s, x = c.x * w + Math.sin(t * 0.8 + c.ph) * sz * 0.15, y = h * (c.row ? 1.0 : 0.965) - sz * (c.row ? 0.5 : 1.1);
        ctx.beginPath();
        ctx.arc(x, y, sz * 0.42, 0, 6.283);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(x, y + sz * 1.3, sz * 0.95, sz * 0.9, 0, 0, 6.283);
        ctx.fill();
        if (!c.up) continue;
        ctx.lineWidth = sz * 0.28;
        for (const side of c.both ? [-1, 1] : [c.side]) {
          const ang = side * (0.22 + 0.12 * Math.sin(t * 1.6 + c.ph)), L = sz * 2.5, sx = x + side * sz * 0.6, sy = y + sz * 0.8;
          const ex = sx + Math.sin(ang) * L, ey = sy - Math.cos(ang) * L;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(ex, ey, sz * 0.24, 0, 6.283);
          ctx.fill();
        }
      }
    },
  },
  {
    id: 'wall-of-fire', name: 'Wall of Fire', cat: 'Typography', desc: 'A wall of flames rising behind blazing words',
    defaults: { main: '#FF3D00', accent: '#FFD23F', bg: '#0A0200', text: 'CONSUMING FIRE / FIRE FALL DOWN' },
    init: (w, h, rnd, p) => ({
      fits: phrasesOf(p.text, 'ON FIRE').map((ph) => fitText(ph, w * 0.82, h * 0.38, 900, FONT.block)),
      tongues: Array.from({ length: 56 }, (_, j) => ({ x: (j + rnd()) / 56, ph: rnd() * 6.28, sp: 1.6 + rnd() * 2.2, hg: 0.55 + rnd() * 0.75, wd: 0.7 + rnd() * 0.8 })),
      em: Array.from({ length: 170 }, () => ({ x: rnd(), off: rnd(), sp: 0.5 + rnd() * 0.8, r: 0.5 + rnd(), ph: rnd() * 6.28 })),
    }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.main, 0.45));
      const inten = Math.min(1.6, p.intensity + 0.2);
      ctx.globalCompositeOperation = 'lighter';
      for (let layer = 0; layer < 2; layer++) {
        for (const c of s.tongues) {
          const x = c.x * w, wd = (w / 56) * 2.4 * c.wd * (layer ? 0.6 : 1);
          const H = h * (0.3 + 0.18 * inten) * c.hg * (0.7 + 0.3 * Math.sin(t * c.sp + c.ph)) * (layer ? 0.7 : 1);
          const sw = Math.sin(t * c.sp * 0.7 + c.ph) * wd * 0.7;
          const g = ctx.createLinearGradient(0, h, 0, h - H);
          g.addColorStop(0, rgba(lighten(p.accent, layer ? 0.5 : 0.2), layer ? 0.5 : 0.4));
          g.addColorStop(0.45, rgba(layer ? p.accent : p.main, 0.3));
          g.addColorStop(1, rgba(p.main, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(x - wd, h);
          ctx.quadraticCurveTo(x - wd * 0.6 + sw * 0.4, h - H * 0.55, x + sw, h - H);
          ctx.quadraticCurveTo(x + wd * 0.6 + sw * 0.4, h - H * 0.55, x + wd, h);
          ctx.closePath();
          ctx.fill();
        }
      }
      glow(ctx, w / 2, h, w * 0.7, p.main, 0.35 * inten);
      ctx.globalCompositeOperation = 'source-over';
      const { i, k } = cycleMid(t, s.fits.length, 4.5);
      const f: Fit = s.fits[i], a = fadeInOut(k, s.fits.length), y = h * 0.42;
      const g = ctx.createLinearGradient(0, y - f.size, 0, y + f.size * 0.7);
      g.addColorStop(0, rgba(lighten(p.accent, 0.75), a));
      g.addColorStop(0.5, rgba(p.accent, a));
      g.addColorStop(1, rgba(p.main, a));
      ctx.shadowColor = rgba(p.main, a);
      ctx.shadowBlur = f.size * (0.3 + 0.08 * Math.sin(t * 9));
      ctx.fillStyle = g;
      drawLines(ctx, f, w / 2, y);
      ctx.shadowBlur = 0;
      ctx.globalCompositeOperation = 'lighter';
      for (const e of s.em) {
        const age = wrap(t * e.sp * 0.22 + e.off, 1);
        ctx.fillStyle = rgba(mix(p.accent, p.main, age), (1 - age) * 0.85);
        ctx.beginPath();
        ctx.arc(e.x * w + Math.sin(age * 7 + e.ph + t) * h * 0.03, h * (1 - age * 1.05), Math.max(0.6, h * 0.0045 * e.r * (1 - age * 0.6)), 0, 6.283);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'laser-show', name: 'Laser Show', cat: 'Typography', desc: 'Sweeping laser fans and chrome letters (concerts)',
    defaults: { main: '#00F5A0', accent: '#FF2E97', bg: '#020208', text: 'MAKE SOME NOISE / FOR JESUS' },
    init: (w, h, rnd, p) => ({ fits: phrasesOf(p.text, 'PRAISE').map((ph) => fitText(ph, w * 0.8, h * 0.36, 900, FONT.block)) }),
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      const inten = Math.min(1.6, p.intensity + 0.2);
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, w / 2, h / 2, w * 0.55, p.main, 0.08 * inten);
      const srcs = [{ x: w / 2, y: h * 1.02, a: -Math.PI / 2 }, { x: 0, y: 0, a: Math.PI / 4 }, { x: w, y: 0, a: (3 * Math.PI) / 4 }];
      srcs.forEach((o, si) => {
        if (hash(Math.floor(t * 1.5), si) < 0.18) return; // strobe
        const col = si % 2 ? p.accent : p.main, n = 9, spread = 0.9 + 0.5 * Math.sin(t * 0.7 + si * 2);
        const wide = new Path2D(), L = Math.hypot(w, h);
        for (let l = 0; l < n; l++) {
          const ang = o.a + (l / (n - 1) - 0.5) * spread + Math.sin(t * 0.9 + si) * 0.35;
          wide.moveTo(o.x, o.y);
          wide.lineTo(o.x + Math.cos(ang) * L, o.y + Math.sin(ang) * L);
        }
        ctx.strokeStyle = rgba(col, 0.12 * inten);
        ctx.lineWidth = Math.max(3, h * 0.012);
        ctx.stroke(wide);
        ctx.strokeStyle = rgba(col, 0.55 * inten);
        ctx.lineWidth = Math.max(1, h * 0.0028);
        ctx.stroke(wide);
        glow(ctx, o.x, o.y, h * 0.08, col, 0.6);
      });
      ctx.globalCompositeOperation = 'source-over';
      const { i, k } = cycleMid(t, s.fits.length, 4.5);
      const f: Fit = s.fits[i], a = fadeInOut(k, s.fits.length);
      const g = ctx.createLinearGradient(0, h / 2 - f.size * 0.6, 0, h / 2 + f.size * 0.6);
      g.addColorStop(0, rgba('#FFFFFF', a));
      g.addColorStop(0.48, rgba(lighten(p.main, 0.7), a));
      g.addColorStop(0.52, rgba(darken(p.main, 0.15), a));
      g.addColorStop(1, rgba(lighten(p.accent, 0.5), a));
      ctx.shadowColor = rgba(p.accent, a);
      ctx.shadowBlur = f.size * 0.25;
      ctx.fillStyle = g;
      drawLines(ctx, f, w / 2, h / 2);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = rgba('#FFFFFF', 0.6 * a);
      ctx.lineWidth = Math.max(1, f.size * 0.012);
      drawLines(ctx, f, w / 2, h / 2, 'stroke');
    },
  },
  {
    id: 'led-wall', name: 'LED Screen', cat: 'Typography', desc: 'Words lit up on a big LED wall, like a concert screen',
    defaults: { main: '#FF2E97', accent: '#FFD23F', bg: '#050507', text: 'PRAISE PARTY / GOD IS HERE' },
    init: (w, h, rnd, p) => {
      const cols = 112, rows = 63;
      const masks = phrasesOf(p.text, 'PRAISE').map((ph) => {
        const c = document.createElement('canvas');
        c.width = cols;
        c.height = rows;
        const x = c.getContext('2d')!;
        x.fillStyle = '#fff';
        drawLines(x, fitText(ph, cols * 0.9, rows * 0.66, 900, FONT.block), cols / 2, rows / 2);
        const d = x.getImageData(0, 0, cols, rows).data, m = new Uint8Array(cols * rows);
        for (let j = 0; j < m.length; j++) m[j] = d[j * 4 + 3]! > 110 ? 1 : 0;
        return m;
      });
      return { cols, rows, masks };
    },
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      const { cols, rows } = s, cw = w / cols, chh = h / rows, d = Math.min(cw, chh) * 0.72;
      const { i, k } = cycleMid(t, s.masks.length, 5);
      const m: Uint8Array = s.masks[i], reveal = Math.min(1, k / 0.1), out = s.masks.length > 1 && k > 0.9 ? (k - 0.9) / 0.1 : 0;
      const B = 8, paths = Array.from({ length: B }, () => new Path2D()), halos = Array.from({ length: B }, () => new Path2D()), dim = new Path2D(), hd = d * 1.9;
      for (let y = 0; y < rows; y++)
        for (let x = 0; x < cols; x++) {
          const px = x * cw + (cw - d) / 2, py = y * chh + (chh - d) / 2;
          const on = m[y * cols + x] && x / cols <= reveal && x / cols >= out;
          if (!on) { dim.rect(px, py, d, d); continue; }
          const u = 0.5 + 0.5 * Math.sin(x * 0.12 + y * 0.08 - t * 2.2);
          const bi = Math.min(B - 1, Math.floor(u * B));
          paths[bi]!.rect(px, py, d, d);
          halos[bi]!.rect(px - (hd - d) / 2, py - (hd - d) / 2, hd, hd);
        }
      ctx.fillStyle = rgba(p.main, 0.06);
      ctx.fill(dim);
      ctx.globalCompositeOperation = 'lighter';
      halos.forEach((path, b) => {
        ctx.fillStyle = rgba(mix(p.main, p.accent, b / (B - 1)), 0.16 * Math.min(1.5, p.intensity + 0.2));
        ctx.fill(path);
      });
      ctx.globalCompositeOperation = 'source-over';
      paths.forEach((path, b) => {
        ctx.fillStyle = rgba(mix(p.main, p.accent, b / (B - 1)));
        ctx.fill(path);
      });
      ctx.globalCompositeOperation = 'lighter';
      const sy = wrap(t * 0.35, 1.4) * h - h * 0.2;
      const g = ctx.createLinearGradient(0, sy - h * 0.12, 0, sy + h * 0.12);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.06)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, sy - h * 0.12, w, h * 0.24);
      ctx.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'fireworks-word', name: 'Fireworks', cat: 'Typography', desc: 'Fireworks bursting behind the words (celebrations, New Year)',
    defaults: { main: '#FFD66B', accent: '#FF5C8A', bg: '#03051A', text: 'HAPPY NEW YEAR / CELEBRATE' },
    init: (w, h, rnd, p) => ({
      fits: phrasesOf(p.text, 'CELEBRATE').map((ph) => fitText(ph, w * 0.8, h * 0.32, 900, FONT.block)),
      slots: Array.from({ length: 7 }, () => ({ ph: rnd(), parts: Array.from({ length: 90 }, () => ({ a: rnd() * 6.283, v: 0.55 + rnd() * 0.45 })) })),
    }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.main, 0.85));
      const inten = Math.min(1.6, p.intensity + 0.2), cols = [p.main, p.accent, '#FFFFFF', lighten(p.accent, 0.4)];
      ctx.globalCompositeOperation = 'lighter';
      s.slots.forEach((sl: { ph: number; parts: { a: number; v: number }[] }, j: number) => {
        const u = t / 2.8 + sl.ph, cy = Math.floor(u), age = u - cy;
        const cx = (0.08 + 0.84 * hash(cy, j)) * w, cyy = (0.1 + 0.4 * hash(cy, j + 9)) * h, col = cols[Math.floor(hash(cy, j + 3) * cols.length)]!;
        const R = h * (0.22 + 0.14 * hash(cy, j + 5)) * inten;
        if (age < 0.12) glow(ctx, cx, cyy, R * 0.6, col, (0.12 - age) * 4);
        const al = (1 - age) ** 1.6;
        ctx.fillStyle = rgba(col, al);
        for (const q of sl.parts) {
          const r = Math.sqrt(age) * R * q.v;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(q.a) * r, cyy + Math.sin(q.a) * r + age * age * h * 0.12, Math.max(0.9, h * 0.0065 * (1 - age * 0.5)), 0, 6.283);
          ctx.fill();
        }
      });
      ctx.globalCompositeOperation = 'source-over';
      const { i, k } = cycleMid(t, s.fits.length, 5);
      const f: Fit = s.fits[i], a = fadeInOut(k, s.fits.length);
      ctx.shadowColor = rgba(p.main, a);
      ctx.shadowBlur = f.size * 0.3;
      ctx.fillStyle = rgba('#FFFFFF', a);
      drawLines(ctx, f, w / 2, h * 0.62);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = rgba(p.main, 0.8 * a);
      ctx.lineWidth = Math.max(1, f.size * 0.02);
      drawLines(ctx, f, w / 2, h * 0.62, 'stroke');
    },
  },
  {
    id: 'glory-rays', name: 'Glory Rays', cat: 'Typography', desc: 'Words in a burst of heavenly light (worship)',
    defaults: { main: '#FFF1C1', accent: '#E8A33D', bg: '#120A02', text: 'HOLY GROUND / HOLY HOLY HOLY' },
    init: (w, h, rnd, p) => ({
      fits: phrasesOf(p.text, 'GLORY').map((ph) => fitText(ph, w * 0.8, h * 0.36, 700, FONT.serif)),
      motes: Array.from({ length: 70 }, () => ({ x: rnd(), y: rnd(), r: 0.5 + rnd() * 1.6, ph: rnd() * 6.28 })),
    }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, darken(p.accent, 0.55), p.bg);
      const cx = w / 2, cy = h * 0.46, R = Math.hypot(w, h), inten = Math.min(1.6, p.intensity + 0.2);
      ctx.globalCompositeOperation = 'lighter';
      for (let r = 0; r < 28; r++) {
        const a0 = (r / 28) * 6.283 + t * 0.05, a1 = a0 + (6.283 / 28) * 0.45;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.75);
        g.addColorStop(0, rgba(p.main, (r % 2 ? 0.1 : 0.17) * inten));
        g.addColorStop(1, rgba(p.main, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, R, a0, a1);
        ctx.closePath();
        ctx.fill();
      }
      glow(ctx, cx, cy, h * 0.6, p.accent, 0.35);
      glow(ctx, cx, cy, h * 0.22, p.main, 0.22 + 0.08 * Math.sin(t * 0.8));
      ctx.globalCompositeOperation = 'source-over';
      const { i, k } = cycleMid(t, s.fits.length, 6);
      const f: Fit = s.fits[i], a = fadeInOut(k, s.fits.length);
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = f.size * 0.5;
      ctx.fillStyle = rgba(darken(p.accent, 0.7), 0.6 * a);
      drawLines(ctx, f, cx, cy);
      ctx.shadowColor = rgba(p.accent, a);
      ctx.shadowBlur = f.size * 0.35;
      ctx.fillStyle = rgba(lighten(p.main, 0.6), a);
      drawLines(ctx, f, cx, cy);
      ctx.shadowBlur = 0;
      ctx.globalCompositeOperation = 'lighter';
      for (const m of s.motes) {
        ctx.fillStyle = rgba(p.main, 0.2 + 0.4 * Math.sin(t * 0.8 + m.ph) ** 2);
        ctx.beginPath();
        ctx.arc(wrap(m.x * w + Math.sin(t * 0.3 + m.ph) * 18, w), wrap(m.y * h - t * 10, h), m.r * (w / 1280), 0, 6.283);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'split-reveal', name: 'Split Reveal', cat: 'Typography', desc: 'Two halves slide in and lock together (event titles)',
    defaults: { main: '#FFFFFF', accent: '#FFC400', bg: '#0B0B0F', text: 'YOUTH CONFERENCE / WELCOME' },
    init: (w, h, rnd, p) => ({ fits: phrasesOf(p.text, 'WELCOME').map((ph) => fitText(ph, w * 0.84, h * 0.4, 900, FONT.block)) }),
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      ctx.strokeStyle = rgba(p.main, 0.045);
      ctx.lineWidth = h * 0.03;
      const step = h * 0.09, off = wrap(t * h * 0.04, step);
      for (let x = -h - step + off; x < w + h; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, h);
        ctx.lineTo(x + h, 0);
        ctx.stroke();
      }
      const { i, k } = cycleMid(t, s.fits.length, 5);
      const f: Fit = s.fits[i], e = easeOut(k / 0.22), out = k > 0.86 ? easeOut((k - 0.86) / 0.14) : 0;
      const dx = (1 - e) * w * 0.7 + out * w * 0.7;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h / 2);
      ctx.clip();
      ctx.fillStyle = rgba(p.main);
      drawLines(ctx, f, w / 2 - dx, h / 2);
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, h / 2, w, h / 2);
      ctx.clip();
      ctx.fillStyle = rgba(p.accent);
      drawLines(ctx, f, w / 2 + dx, h / 2);
      ctx.restore();
      const lw = w * 0.86 * e * (1 - out);
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, w / 2, h / 2, lw * 0.5, p.accent, 0.18 * Math.min(1.5, p.intensity + 0.3));
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = rgba(p.accent);
      ctx.fillRect(w / 2 - lw / 2, h / 2 - h * 0.003, lw, h * 0.006);
    },
  },
  {
    id: 'raised-hands', name: 'Raised Hands', cat: 'Typography', desc: 'Hands lifted in worship against a glowing sky',
    defaults: { main: '#FFFFFF', accent: '#8EC5FF', bg: '#06102A', text: 'LIFT YOUR HANDS / SURRENDER' },
    init: (w, h, rnd, p) => ({
      fits: phrasesOf(p.text, 'WORSHIP').map((ph) => fitText(ph, w * 0.76, h * 0.28, 700, FONT.serif)),
      arms: Array.from({ length: 26 }, (_, j) => ({ x: (j + 0.2 + rnd() * 0.6) / 26, len: rnd(), ang: (rnd() - 0.5) * 0.5, ph: rnd() * 6.28 })),
    }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.accent, 0.45));
      const cx = w / 2, cy = h * 0.3, inten = Math.min(1.6, p.intensity + 0.2);
      ctx.globalCompositeOperation = 'lighter';
      for (let r = 0; r < 18; r++) {
        const a0 = (r / 18) * 6.283 + t * 0.04;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, h);
        g.addColorStop(0, rgba(p.accent, 0.14 * inten));
        g.addColorStop(1, rgba(p.accent, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, h * 1.4, a0, a0 + 0.14);
        ctx.closePath();
        ctx.fill();
      }
      glow(ctx, cx, cy, h * 0.75, p.accent, 0.4);
      glow(ctx, cx, cy, h * 0.22, p.main, 0.18 + 0.06 * Math.sin(t * 0.7));
      ctx.globalCompositeOperation = 'source-over';
      const { i, k } = cycleMid(t, s.fits.length, 6);
      const f: Fit = s.fits[i], a = fadeInOut(k, s.fits.length);
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = f.size * 0.5;
      ctx.fillStyle = rgba(darken(p.accent, 0.7), 0.6 * a);
      drawLines(ctx, f, cx, cy);
      ctx.shadowColor = rgba(p.accent, a);
      ctx.shadowBlur = f.size * 0.3;
      ctx.fillStyle = rgba(lighten(p.main, 0.6), a);
      drawLines(ctx, f, cx, cy);
      ctx.shadowBlur = 0;
      const ink = rgba(darken(p.bg, 0.6), 0.96);
      ctx.fillStyle = ctx.strokeStyle = ink;
      ctx.lineCap = 'round';
      for (const m of s.arms) {
        const ang = m.ang + Math.sin(t * 0.6 + m.ph) * 0.07, L = h * (0.3 + 0.2 * m.len);
        const bx = m.x * w, by = h * 1.04, ex = bx + Math.sin(ang) * L, ey = by - Math.cos(ang) * L;
        ctx.lineWidth = h * 0.032;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.ellipse(0, -h * 0.02, h * 0.024, h * 0.034, 0, 0, 6.283);
        ctx.fill();
        ctx.lineWidth = h * 0.011;
        for (let q = 0; q < 4; q++) {
          const fx = (q - 1.5) * h * 0.0115;
          ctx.beginPath();
          ctx.moveTo(fx, -h * 0.04);
          ctx.lineTo(fx * 1.15, -h * (0.068 + (q === 1 || q === 2 ? 0.008 : 0)));
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(h * 0.02, -h * 0.02);
        ctx.lineTo(h * 0.04, -h * 0.045);
        ctx.stroke();
        ctx.restore();
      }
    },
  },
  {
    id: 'event-title', name: 'Event Title', cat: 'Typography', desc: 'Wide letters closing in, with rings and a light sweep',
    defaults: { main: '#FFFFFF', accent: '#D4A64A', bg: '#0A0F1E', text: 'CHURCH ANNIVERSARY / WELCOME HOME' },
    init: (w, h, rnd, p) => ({ fits: phrasesOf(p.text, 'WELCOME').map((ph) => fitText(ph, w * 0.7, h * 0.32, 900, FONT.block)) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.accent, 0.75));
      const cx = w / 2, cy = h / 2;
      ctx.lineCap = 'round';
      ctx.lineWidth = h * 0.006;
      ctx.strokeStyle = rgba(p.accent, 0.3);
      ctx.beginPath();
      ctx.arc(cx, cy, h * 0.42, t * 0.3, t * 0.3 + 4.4);
      ctx.stroke();
      ctx.strokeStyle = rgba(p.main, 0.14);
      ctx.beginPath();
      ctx.arc(cx, cy, h * 0.47, -t * 0.22, -t * 0.22 + 3.6);
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      const sx = wrap(t * 0.25, 1.6) * w * 1.6 - w * 0.3;
      const g = ctx.createLinearGradient(sx - w * 0.15, 0, sx + w * 0.15, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, rgba(p.accent, 0.12 * Math.min(1.5, p.intensity + 0.3)));
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
      const c = h * 0.06, m = h * 0.07;
      ctx.strokeStyle = rgba(p.accent, 0.8);
      ctx.lineWidth = h * 0.004;
      for (const [x, y, sx2, sy2] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]] as const) {
        ctx.beginPath();
        ctx.moveTo(x, y + c * sy2);
        ctx.lineTo(x, y);
        ctx.lineTo(x + c * sx2, y);
        ctx.stroke();
      }
      const { i, k } = cycleMid(t, s.fits.length, 5.5);
      const f: Fit = s.fits[i], a = fadeInOut(k, s.fits.length), e = easeOut(k / 0.35);
      const cc = ctx as Ctx & { letterSpacing?: string };
      if ('letterSpacing' in cc) cc.letterSpacing = `${(1 - e) * f.size * 0.5}px`;
      ctx.fillStyle = rgba(p.main, a * (0.3 + 0.7 * e));
      drawLines(ctx, f, cx, cy);
      if ('letterSpacing' in cc) cc.letterSpacing = '0px';
      const lw = w * 0.5 * e, ly = f.size * f.lines.length * 0.62;
      ctx.fillStyle = rgba(p.accent, a);
      ctx.fillRect(cx - lw / 2, cy - ly - h * 0.002, lw, h * 0.004);
      ctx.fillRect(cx - lw / 2, cy + ly - h * 0.002, lw, h * 0.004);
    },
  },
  {
    id: 'smoke-word', name: 'Smoke Rise', cat: 'Typography', desc: 'Words come into focus through drifting stage smoke',
    defaults: { main: '#E3F6FF', accent: '#5AC8FA', bg: '#04080F', text: 'BE STILL / AND KNOW' },
    init: (w, h, rnd, p) => ({
      fits: phrasesOf(p.text, 'BE STILL').map((ph) => fitText(ph, w * 0.8, h * 0.36, 800, FONT.sans)),
      puffs: Array.from({ length: 36 }, () => ({ x: rnd(), y: rnd(), r: 0.18 + rnd() * 0.3, sp: 0.02 + rnd() * 0.04, ph: rnd() * 6.28 })),
    }),
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      const smoke = mix(p.bg, p.accent, 0.5);
      for (const q of s.puffs) glow(ctx, wrap(q.x * w + Math.sin(t * 0.2 + q.ph) * w * 0.05, w), wrap(q.y - t * q.sp, 1.3) * h - h * 0.15, q.r * h, smoke, 0.16 * Math.min(1.5, p.intensity + 0.3));
      const { i, k } = cycleMid(t, s.fits.length, 6);
      const f: Fit = s.fits[i], a = fadeInOut(k, s.fits.length, 0.2), e = easeOut(k / 0.4);
      ctx.filter = `blur(${((1 - e) * f.size * 0.18).toFixed(1)}px)`;
      ctx.shadowColor = rgba(p.accent, a);
      ctx.shadowBlur = f.size * 0.3;
      ctx.fillStyle = rgba(p.main, a);
      drawLines(ctx, f, w / 2, h / 2);
      ctx.filter = 'none';
      ctx.shadowBlur = 0;
    },
  },
  {
    id: 'beat-drop', name: 'Beat Drop', cat: 'Typography', desc: 'Words pulsing to the beat with equaliser bars (praise)',
    defaults: { main: '#FF2E97', accent: '#2EF2FF', bg: '#06020E', text: 'SHOUT TO THE LORD / CLAP YOUR HANDS' },
    init: (w, h, rnd, p) => ({
      fits: phrasesOf(p.text, 'PRAISE').map((ph) => fitText(ph, w * 0.78, h * 0.34, 900, FONT.block)),
      bars: Array.from({ length: 48 }, () => ({ ph: rnd() * 6.28, f: 2 + rnd() * 5 })),
    }),
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      const per = 0.55, fr = (t % per) / per, beat = Math.exp(-fr * 6), inten = Math.min(1.6, p.intensity + 0.2);
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, w / 2, h / 2, w * 0.5, p.main, (0.1 + 0.15 * beat) * inten);
      ctx.strokeStyle = rgba(p.accent, (1 - fr) * 0.45);
      ctx.lineWidth = h * 0.006;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, fr * w * 0.6, 0, 6.283);
      ctx.stroke();
      const n = s.bars.length, bw = w / n;
      s.bars.forEach((b: { ph: number; f: number }, j: number) => {
        const v = Math.abs(Math.sin(t * b.f * 0.5 + b.ph)) * (0.45 + 0.55 * beat);
        const bh = h * (0.03 + 0.2 * v) * inten;
        const g = ctx.createLinearGradient(0, h, 0, h - bh);
        g.addColorStop(0, rgba(p.main, 0.85));
        g.addColorStop(1, rgba(p.accent, 0.85));
        ctx.fillStyle = g;
        ctx.fillRect(j * bw + bw * 0.15, h - bh, bw * 0.7, bh);
        ctx.fillStyle = rgba(p.accent, 0.25);
        ctx.fillRect(j * bw + bw * 0.15, 0, bw * 0.7, bh * 0.45);
      });
      ctx.globalCompositeOperation = 'source-over';
      const { i, k } = cycleMid(t, s.fits.length, 4.4);
      const f: Fit = s.fits[i], a = fadeInOut(k, s.fits.length);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(1 + 0.06 * beat, 1 + 0.06 * beat);
      ctx.globalCompositeOperation = 'lighter';
      const o = f.size * 0.035 * beat;
      ctx.fillStyle = rgba(p.main, 0.7 * a);
      drawLines(ctx, f, -o, 0);
      ctx.fillStyle = rgba(p.accent, 0.7 * a);
      drawLines(ctx, f, o, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = rgba('#FFFFFF', a);
      drawLines(ctx, f, 0, 0);
      ctx.restore();
    },
  },
  {
    id: 'block-3d', name: 'Block 3D', cat: 'Typography', desc: 'Big 3D letters over a glowing grid floor (concerts)',
    defaults: { main: '#7B5CFF', accent: '#FF7A59', bg: '#0A0418', text: 'WE ARE ONE / ONE VOICE' },
    init: (w, h, rnd, p) => ({ fits: phrasesOf(p.text, 'PRAISE').map((ph) => fitText(ph, w * 0.72, h * 0.36, 900, FONT.block)) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.accent, 0.55));
      const hz = h * 0.64;
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, w / 2, hz, w * 0.5, p.accent, 0.3 * Math.min(1.5, p.intensity + 0.3));
      ctx.strokeStyle = rgba(p.main, 0.45);
      ctx.lineWidth = Math.max(1, h * 0.002);
      for (let j = -12; j <= 12; j++) {
        ctx.beginPath();
        ctx.moveTo(w / 2 + j * w * 0.012, hz);
        ctx.lineTo(w / 2 + j * w * 0.16, h);
        ctx.stroke();
      }
      for (let j = 0; j < 12; j++) {
        const z = wrap(j / 12 + t * 0.12, 1), y = hz + (h - hz) * z * z;
        ctx.strokeStyle = rgba(p.main, 0.5 * z);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
      const { i, k } = cycleMid(t, s.fits.length, 5);
      const f: Fit = s.fits[i], a = fadeInOut(k, s.fits.length), y = h * 0.4;
      const dx = Math.cos(t * 0.5) * f.size * 0.012, dy = f.size * 0.012, L = 16;
      for (let l = L; l >= 1; l--) {
        ctx.fillStyle = rgba(darken(p.main, 0.25 + (0.45 * l) / L), a);
        drawLines(ctx, f, w / 2 + dx * l, y + dy * l);
      }
      const g = ctx.createLinearGradient(0, y - f.size * 0.6, 0, y + f.size * 0.6);
      g.addColorStop(0, rgba('#FFFFFF', a));
      g.addColorStop(1, rgba(lighten(p.accent, 0.35), a));
      ctx.fillStyle = g;
      drawLines(ctx, f, w / 2, y);
    },
  },
  {
    id: 'confetti-word', name: 'Confetti Pop', cat: 'Typography', desc: 'Words pop in under falling confetti (praise, birthdays)',
    defaults: { main: '#FFD66B', accent: '#FF5C8A', bg: '#140A24', text: 'PRAISE PARTY / CELEBRATE' },
    init: (w, h, rnd, p) => ({
      fits: phrasesOf(p.text, 'CELEBRATE').map((ph) => fitText(ph, w * 0.8, h * 0.38, 900, FONT.block)),
      bits: Array.from({ length: 150 }, () => ({ x: rnd(), off: rnd(), sp: 0.6 + rnd() * 0.8, ph: rnd() * 6.28, rs: (rnd() - 0.5) * 6, s: 0.6 + rnd() * 0.8, c: Math.floor(rnd() * 4) })),
    }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.main, 0.7));
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, w / 2, h / 2, w * 0.45, p.accent, 0.18);
      ctx.globalCompositeOperation = 'source-over';
      const { i, k } = cycleMid(t, s.fits.length, 4.5);
      const f: Fit = s.fits[i], a = fadeInOut(k, s.fits.length);
      const pop = k < 0.2 ? 1 + 0.18 * Math.sin((k / 0.2) * Math.PI) * (1 - k / 0.2) : 1;
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(pop, pop);
      ctx.fillStyle = rgba(p.accent, a);
      drawLines(ctx, f, f.size * 0.05, f.size * 0.06);
      ctx.fillStyle = rgba('#FFFFFF', a);
      drawLines(ctx, f, 0, 0);
      ctx.restore();
      const cols = [p.main, p.accent, '#FFFFFF', '#5AC8FA'];
      const n = Math.round(s.bits.length * Math.min(1, 0.4 + p.intensity * 0.45));
      for (let j = 0; j < n; j++) {
        const b = s.bits[j], y = wrap(b.off + t * b.sp * 0.12, 1) * h * 1.1 - h * 0.05;
        ctx.save();
        ctx.translate(b.x * w + Math.sin(t * 1.3 + b.ph) * h * 0.03, y);
        ctx.rotate(t * b.rs * 0.3 + b.ph);
        ctx.scale(1, Math.cos(t * 3 + b.ph));
        ctx.fillStyle = cols[b.c]!;
        ctx.fillRect(-h * 0.008 * b.s, -h * 0.004 * b.s, h * 0.016 * b.s, h * 0.008 * b.s);
        ctx.restore();
      }
    },
  },
  {
    id: 'candle-word', name: 'Candlelight', cat: 'Typography', desc: 'Rows of candles glowing under the words (vigils, Christmas)',
    defaults: { main: '#FFE3A3', accent: '#FF9F1C', bg: '#0A0603', text: 'SILENT NIGHT / O COME LET US ADORE HIM' },
    init: (w, h, rnd, p) => ({
      fits: phrasesOf(p.text, 'PEACE').map((ph) => fitText(ph, w * 0.78, h * 0.3, 600, FONT.serif)),
      candles: Array.from({ length: 44 }, () => ({ x: rnd(), d: rnd(), ph: rnd() * 6.28 })).sort((a, b) => a.d - b.d),
      bokeh: Array.from({ length: 16 }, () => ({ x: rnd(), y: rnd() * 0.6, r: 0.04 + rnd() * 0.08, ph: rnd() * 6.28 })),
    }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.accent, 0.75));
      ctx.globalCompositeOperation = 'lighter';
      for (const b of s.bokeh) glow(ctx, b.x * w, b.y * h, b.r * h, p.accent, 0.08 + 0.05 * Math.sin(t * 0.5 + b.ph));
      ctx.globalCompositeOperation = 'source-over';
      const { i, k } = cycleMid(t, s.fits.length, 6);
      const f: Fit = s.fits[i], a = fadeInOut(k, s.fits.length);
      ctx.shadowColor = rgba(p.accent, a);
      ctx.shadowBlur = f.size * 0.3;
      ctx.fillStyle = rgba(p.main, a);
      drawLines(ctx, f, w / 2, h * 0.34);
      ctx.shadowBlur = 0;
      for (const c of s.candles) {
        const sz = h * (0.018 + 0.03 * c.d), x = c.x * w, y = h * (0.7 + 0.27 * c.d);
        const fl = 1 + 0.12 * Math.sin(t * 9 + c.ph) + 0.06 * Math.sin(t * 23 + c.ph * 2);
        ctx.fillStyle = rgba(mix('#F5E6C8', p.bg, 0.35 - 0.25 * c.d));
        ctx.fillRect(x - sz * 0.32, y, sz * 0.64, sz * 2.2);
        ctx.globalCompositeOperation = 'lighter';
        glow(ctx, x, y - sz * 0.6, sz * 3.2, p.accent, 0.22 * Math.min(1.5, p.intensity + 0.3));
        ctx.fillStyle = rgba(lighten(p.main, 0.4), 0.95);
        ctx.beginPath();
        ctx.ellipse(x + Math.sin(t * 3 + c.ph) * sz * 0.05, y - sz * 0.55 * fl, sz * 0.2, sz * 0.5 * fl, 0, 0, 6.283);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
    },
  },

  // ---------------- Glass
  ...(['warm', 'cool'] as const).map((v): LoopDef => ({
    id: v === 'warm' ? 'stained-glass' : 'stained-glass-cool',
    name: v === 'warm' ? 'Stained Glass' : 'Stained Glass Cool',
    cat: 'Glass',
    desc: v === 'warm' ? 'Coloured window with a moving back light' : 'Violet and teal panes',
    defaults: v === 'warm' ? { main: '#D32F2F', accent: '#FBC02D', bg: '#1565C0' } : { main: '#7C4DFF', accent: '#26A69A', bg: '#3949AB' },
    init: (w, h, rnd, p) => {
      const cw = Math.min(480, Math.round(w / 2)), ch = Math.round((cw * h) / w);
      const sites = Array.from({ length: 46 }, () => ({ x: rnd() * cw, y: rnd() * ch, c: [p.main, p.accent, p.bg, '#43A047', '#FFFFFF'][Math.floor(rnd() * (v === 'warm' ? 5 : 3))]! }));
      const { c, x, img } = lowRes(cw, ch);
      const lead = Math.max(1.2, cw / 220);
      for (let py = 0; py < ch; py++)
        for (let px = 0; px < cw; px++) {
          let d1 = 1e9, d2 = 1e9, best = 0;
          for (let k = 0; k < sites.length; k++) {
            const dx = px - sites[k]!.x, dy = py - sites[k]!.y;
            const d = dx * dx + dy * dy;
            if (d < d1) { d2 = d1; d1 = d; best = k; } else if (d < d2) d2 = d;
          }
          const o = (py * cw + px) * 4;
          const edge = Math.sqrt(d2) - Math.sqrt(d1);
          if (edge < lead) { img.data[o] = 18; img.data[o + 1] = 16; img.data[o + 2] = 20; }
          else {
            const [r, g, b] = hexRgb(sites[best]!.c);
            const shade = 0.75 + 0.25 * Math.min(1, edge / 18);
            img.data[o] = r * shade; img.data[o + 1] = g * shade; img.data[o + 2] = b * shade;
          }
          img.data[o + 3] = 255;
        }
      x.putImageData(img, 0, 0);
      return { c };
    },
    frame: (ctx, w, h, t, p, s) => {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(s.c, 0, 0, w, h);
      const lx = w * (0.5 + 0.38 * Math.sin(t * 0.25)), ly = h * (0.45 + 0.3 * Math.cos(t * 0.18));
      const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, Math.max(w, h) * 0.75);
      g.addColorStop(0, 'rgba(255,250,235,0.18)');
      g.addColorStop(0.35, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(0,0,0,${0.35 + 0.35 * Math.min(1, p.intensity)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    },
  })),

  // ---------------- Galaxy
  {
    id: 'galaxy-drift', name: 'Galaxy Drift', cat: 'Galaxy', desc: 'Gas clouds, dust lanes and stars',
    defaults: { main: '#3D7BFF', accent: '#9B5DE5', bg: '#02040C' },
    init: (w, h, rnd) => ({
      stars: Array.from({ length: 260 }, () => ({ x: rnd() * w, y: rnd() * h, r: rnd() ** 3 * 1.8 + 0.3, ph: rnd() * 6.28 })),
      clouds: Array.from({ length: 9 }, () => ({ x: rnd(), y: rnd(), r: 0.25 + rnd() * 0.35, a: rnd() > 0.5, ph: rnd() * 6.28 })),
      dust: Array.from({ length: 5 }, () => ({ x: rnd(), y: rnd(), r: 0.15 + rnd() * 0.2 })),
    }),
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      ctx.globalCompositeOperation = 'lighter';
      for (const c of s.clouds) {
        const x = (c.x + 0.04 * Math.sin(t * 0.07 + c.ph)) * w, y = (c.y + 0.04 * Math.cos(t * 0.05 + c.ph)) * h;
        glow(ctx, x, y, c.r * w, c.a ? p.accent : p.main, 0.22 * p.intensity);
      }
      ctx.globalCompositeOperation = 'source-over';
      for (const d of s.dust) glow(ctx, (d.x + t * 0.004) % 1.2 * w, d.y * h, d.r * w, p.bg, 0.7);
      for (const st of s.stars) {
        const x = wrap(st.x + t * 4, w);
        ctx.fillStyle = `rgba(255,255,255,${0.4 + 0.6 * Math.abs(Math.sin(t * 0.8 + st.ph))})`;
        ctx.fillRect(x, st.y, st.r, st.r);
      }
    },
  },
  {
    id: 'star-warp', name: 'Star Warp', cat: 'Galaxy', desc: 'Flying through the stars',
    defaults: { main: '#BFD7FF', accent: '#6C8CFF', bg: '#01020A' },
    init: (w, h, rnd) => ({ stars: Array.from({ length: 320 }, () => ({ a: rnd() * 6.283, d: rnd(), sp: 0.3 + rnd() })) }),
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      glow(ctx, w / 2, h / 2, w * 0.35, p.accent, 0.18 * p.intensity);
      const R = Math.hypot(w, h) / 2;
      for (const st of s.stars) {
        const d = ((st.d + t * 0.08 * st.sp) % 1) ** 2;
        const d2 = Math.max(0, d - 0.02 * st.sp * (0.5 + p.intensity));
        const c = Math.cos(st.a), sn = Math.sin(st.a);
        ctx.strokeStyle = rgba(p.main, Math.min(1, d * 2.5));
        ctx.lineWidth = 0.6 + d * 2.2;
        ctx.beginPath();
        ctx.moveTo(w / 2 + c * d2 * R, h / 2 + sn * d2 * R);
        ctx.lineTo(w / 2 + c * d * R, h / 2 + sn * d * R);
        ctx.stroke();
      }
    },
  },

  // ---------------- Celebration
  {
    id: 'ember-flare', name: 'Ember Flare', cat: 'Celebration', desc: 'Blue flame, sparks and stars',
    defaults: { main: '#3D8BFF', accent: '#FFB13D', bg: '#03060F' },
    init: (w, h, rnd) => ({ sparks: Array.from({ length: 140 }, () => ({ x: rnd(), ph: rnd(), sp: 0.4 + rnd(), r: 0.6 + rnd() * 2.2, sw: rnd() * 6.28, hot: rnd() > 0.6 })) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.main, 0.75));
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) glow(ctx, w * (0.15 + i * 0.18), h * (1.02 + 0.03 * Math.sin(t * 2 + i)), w * 0.22, p.main, 0.35 * p.intensity);
      const n = Math.round(s.sparks.length * Math.min(1, 0.3 + p.intensity * 0.5));
      for (let i = 0; i < n; i++) {
        const k = s.sparks[i];
        const life = (k.ph + t * 0.12 * k.sp) % 1;
        const x = (k.x + 0.03 * Math.sin(t * 1.3 + k.sw)) * w, y = h * (1.05 - life * 1.15);
        glow(ctx, x, y, k.r * 4, k.hot ? p.accent : p.main, (1 - life) * 0.9);
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'confetti', name: 'Confetti', cat: 'Celebration', desc: 'Falling, spinning confetti',
    defaults: { main: '#FFD166', accent: '#EF476F', bg: '#14102A' },
    init: (w, h, rnd, p) => ({
      bits: Array.from({ length: 160 }, () => ({ x: rnd(), y: rnd(), sp: 0.3 + rnd() * 0.8, rot: rnd() * 6.28, vr: (rnd() - 0.5) * 6, s: 4 + rnd() * 8, c: [p.main, p.accent, '#06D6A0', '#118AB2', '#FFFFFF'][Math.floor(rnd() * 5)]! })),
    }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.bg, 0.5));
      const n = Math.round(s.bits.length * Math.min(1, 0.25 + p.intensity * 0.5));
      const u = w / 1280;
      for (let i = 0; i < n; i++) {
        const b = s.bits[i];
        const y = wrap(b.y * h + t * b.sp * h * 0.12, h + 40) - 20;
        const x = b.x * w + Math.sin(t * 1.2 + b.rot) * 18 * u;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(b.rot + t * b.vr * 0.3);
        ctx.scale(1, Math.cos(t * 2 + b.rot));
        ctx.fillStyle = b.c;
        ctx.fillRect(-b.s * u, -b.s * u * 0.4, b.s * 2 * u, b.s * 0.8 * u);
        ctx.restore();
      }
    },
  },
  {
    id: 'pulse-rings', name: 'Pulse Rings', cat: 'Celebration', desc: 'Soft rings beating outward',
    defaults: { main: '#F72585', accent: '#4CC9F0', bg: '#0B0420' },
    init: () => ({}),
    frame: (ctx, w, h, t, p) => {
      fill(ctx, w, h, p.bg);
      const R = Math.hypot(w, h) / 2;
      for (let i = 0; i < 7; i++) {
        const k = (t * 0.18 + i / 7) % 1;
        ctx.strokeStyle = rgba(i % 2 ? p.accent : p.main, (1 - k) * 0.6 * Math.min(1.5, p.intensity + 0.2));
        ctx.lineWidth = (2 + 10 * (1 - k)) * (w / 1280);
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, k * R, 0, Math.PI * 2);
        ctx.stroke();
      }
      glow(ctx, w / 2, h / 2, R * 0.4, p.main, 0.25);
    },
  },

  // ---------------- Rain
  {
    id: 'rain-drops', name: 'Rain Drops', cat: 'Rain', desc: 'Layered rain under heavy clouds',
    defaults: { main: '#A9C7E8', accent: '#3B5B85', bg: '#0A1424' },
    init: (w, h, rnd) => ({ drops: Array.from({ length: 420 }, () => ({ x: rnd(), y: rnd(), z: rnd() })) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.accent, p.bg);
      glow(ctx, w * 0.3, -h * 0.1, w * 0.6, lighten(p.accent, 0.3), 0.35);
      const n = Math.round(s.drops.length * Math.min(1, 0.25 + p.intensity * 0.5));
      ctx.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const d = s.drops[i];
        const sp = 0.6 + d.z * 1.4;
        const y = wrap(d.y * h + t * sp * h * 0.9, h + 60) - 30;
        const x = wrap(d.x * w - y * 0.12, w);
        ctx.strokeStyle = rgba(p.main, 0.15 + d.z * 0.45);
        ctx.lineWidth = 0.6 + d.z * 1.4;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 2.4 * sp, y + 14 * sp * (h / 720));
        ctx.stroke();
      }
    },
  },
  {
    id: 'cloudy-sky', name: 'Cloudy Sky', cat: 'Rain', desc: 'Heavy drifting clouds, no rain',
    defaults: { main: '#C9D6EA', accent: '#5E7CA8', bg: '#24364F' },
    init: (w, h, rnd) => ({ puffs: Array.from({ length: 34 }, () => ({ x: rnd(), y: rnd() * 0.85, r: 0.08 + rnd() * 0.16, sp: 0.4 + rnd() * 0.8, a: 0.25 + rnd() * 0.4 })) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.accent, p.bg);
      for (const c of s.puffs) {
        const x = (wrap(c.x + t * 0.012 * c.sp, 1.4) - 0.2) * w;
        glow(ctx, x, c.y * h, c.r * w, p.main, c.a * Math.min(1, 0.4 + p.intensity * 0.5));
        glow(ctx, x + c.r * w * 0.4, c.y * h + c.r * h * 0.3, c.r * w * 0.7, darken(p.main, 0.35), c.a * 0.6);
      }
    },
  },
  {
    id: 'falling-water', name: 'Falling Water', cat: 'Rain', desc: 'Cascading streams of light',
    defaults: { main: '#6FA8FF', accent: '#C7DCFF', bg: '#050B1E' },
    init: (w, h, rnd) => ({ streams: Array.from({ length: 70 }, () => ({ x: rnd(), sp: 0.5 + rnd(), len: 0.15 + rnd() * 0.4, ph: rnd(), wid: 1 + rnd() * 5 })) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, darken(p.main, 0.7), p.bg);
      ctx.globalCompositeOperation = 'lighter';
      const n = Math.round(s.streams.length * Math.min(1, 0.3 + p.intensity * 0.5));
      for (let i = 0; i < n; i++) {
        const st = s.streams[i];
        const y = (wrap(st.ph + t * 0.18 * st.sp, 1 + st.len) - st.len) * h;
        const x = st.x * w + (y / h) * w * 0.12;
        const g = ctx.createLinearGradient(x, y, x, y + st.len * h);
        g.addColorStop(0, rgba(p.accent, 0));
        g.addColorStop(0.8, rgba(p.main, 0.4));
        g.addColorStop(1, rgba(p.accent, 0.8));
        ctx.strokeStyle = g;
        ctx.lineWidth = st.wid * (w / 1280);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + st.len * h * 0.12, y + st.len * h);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },

  // ---------------- Lightning
  {
    id: 'storm-flicker', name: 'Storm Flicker', cat: 'Lightning', desc: 'Dark sky, distant rain, lightning',
    defaults: { main: '#CFE0FF', accent: '#4A5F8A', bg: '#05070D' },
    init: (w, h, rnd) => ({
      puffs: Array.from({ length: 20 }, () => ({ x: rnd(), y: rnd() * 0.5, r: 0.12 + rnd() * 0.2 })),
      drops: Array.from({ length: 200 }, () => ({ x: rnd(), y: rnd(), z: rnd() })),
    }),
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      // Flash: once every few seconds, pattern changes each time.
      const slot = Math.floor(t / 3.2);
      const r = rng(slot * 97 + p.seed);
      const at = r() * 2.4, on = r() < 0.35 + 0.3 * Math.min(1, p.intensity);
      const dt = t - slot * 3.2 - at;
      const flash = on && dt > 0 && dt < 0.45 ? (dt < 0.08 ? 1 : dt < 0.16 ? 0.3 : dt < 0.24 ? 0.85 : Math.max(0, 1 - (dt - 0.24) / 0.2) * 0.5) : 0;
      for (const c of s.puffs) glow(ctx, (wrap(c.x + t * 0.006, 1.4) - 0.2) * w, c.y * h, c.r * w, lighten(p.accent, flash * 0.6), 0.45 + flash * 0.4);
      if (flash > 0.25) {
        let x = (0.2 + r() * 0.6) * w, y = 0;
        ctx.strokeStyle = rgba(p.main, flash);
        ctx.lineWidth = 2.2 * (w / 1280);
        ctx.shadowColor = rgba(p.main, 1);
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.moveTo(x, y);
        while (y < h * 0.75) {
          x += (r() - 0.5) * w * 0.06;
          y += h * (0.03 + r() * 0.05);
          ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
        fill(ctx, w, h, rgba(p.main, flash * 0.12));
      }
      for (const d of s.drops) {
        const y = wrap(d.y * h + t * h * (0.8 + d.z), h);
        ctx.fillStyle = rgba(p.main, 0.08 + d.z * 0.2);
        ctx.fillRect(d.x * w - y * 0.05, y, 1, 10 * (h / 720));
      }
    },
  },
  {
    id: 'electric-sky', name: 'Electric Sky', cat: 'Lightning', desc: 'Glowing threads of energy',
    defaults: { main: '#9D7BFF', accent: '#50E3FF', bg: '#06031A' },
    init: () => ({}),
    frame: (ctx, w, h, t, p) => {
      fill(ctx, w, h, p.bg);
      ctx.globalCompositeOperation = 'lighter';
      const lines = 4 + Math.round(p.intensity * 4);
      for (let i = 0; i < lines; i++) {
        const r = rng(i * 31 + Math.floor(t * 6) + p.seed * 7);
        ctx.strokeStyle = rgba(i % 2 ? p.accent : p.main, 0.35 + r() * 0.3);
        ctx.lineWidth = 1 + r() * 2;
        ctx.beginPath();
        let x = 0, y = h * (0.2 + 0.6 * ((Math.sin(t * 0.3 + i) + 1) / 2));
        ctx.moveTo(x, y);
        while (x < w) {
          x += w * 0.03;
          y += (r() - 0.5) * h * 0.06 + Math.sin(x / w * 6 + t + i) * h * 0.004;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },

  // ---------------- Light
  {
    id: 'light-shafts', name: 'Light Shafts', cat: 'Light', desc: 'Beams of light through drifting haze',
    defaults: { main: '#F2B84B', accent: '#FFE7B0', bg: '#140C02' },
    init: (w, h, rnd) => ({
      beams: Array.from({ length: 7 }, () => ({ x: rnd() * 1.4 - 0.2, wid: 0.04 + rnd() * 0.1, ph: rnd() * 6.28, sp: 0.5 + rnd() })),
      motes: Array.from({ length: 80 }, () => ({ x: rnd(), y: rnd(), ph: rnd() * 6.28, r: 0.6 + rnd() * 1.6 })),
    }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, darken(p.main, 0.65), p.bg);
      ctx.globalCompositeOperation = 'lighter';
      for (const b of s.beams) {
        const x = (b.x + 0.06 * Math.sin(t * 0.15 * b.sp + b.ph)) * w;
        const bw = b.wid * w;
        const a = (0.12 + 0.1 * Math.sin(t * 0.4 * b.sp + b.ph)) * Math.min(1.6, p.intensity + 0.2);
        ctx.save();
        ctx.translate(x, -h * 0.1);
        ctx.rotate(0.38);
        const g = ctx.createLinearGradient(-bw, 0, bw, 0);
        g.addColorStop(0, rgba(p.main, 0));
        g.addColorStop(0.5, rgba(p.accent, a));
        g.addColorStop(1, rgba(p.main, 0));
        ctx.fillStyle = g;
        ctx.fillRect(-bw, 0, bw * 2, h * 1.6);
        ctx.restore();
      }
      for (const m of s.motes) {
        const x = wrap(m.x * w + Math.sin(t * 0.3 + m.ph) * 20 + t * 6, w), y = wrap(m.y * h - t * 5, h);
        ctx.fillStyle = rgba(p.accent, 0.25 + 0.35 * Math.sin(t + m.ph) ** 2);
        ctx.beginPath();
        ctx.arc(x, y, m.r * (w / 1280), 0, 6.283);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'aurora-veil', name: 'Aurora Veil', cat: 'Light', desc: 'Northern lights waving softly',
    defaults: { main: '#2EE6A6', accent: '#7B61FF', bg: '#020A14' },
    init: (w, h, rnd) => ({ stars: Array.from({ length: 120 }, () => ({ x: rnd() * w, y: rnd() * h * 0.7, r: rnd() * 1.3 + 0.3 })) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.accent, 0.8));
      for (const st of s.stars) {
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(st.x, st.y, st.r, st.r);
      }
      ctx.globalCompositeOperation = 'lighter';
      const strips = 90;
      for (let band = 0; band < 2; band++) {
        const c = band ? p.accent : p.main;
        for (let i = 0; i < strips; i++) {
          const u = i / strips;
          const x = u * w;
          const y = h * (0.35 + band * 0.08) + Math.sin(u * 5 + t * 0.35 + band) * h * 0.08 + Math.sin(u * 13 - t * 0.5) * h * 0.02;
          const len = h * (0.25 + 0.15 * Math.sin(u * 7 + t * 0.6 + band * 2));
          const a = (0.12 + 0.1 * Math.sin(u * 9 + t)) * Math.min(1.5, p.intensity + 0.2);
          const g = ctx.createLinearGradient(0, y - len, 0, y + len * 0.2);
          g.addColorStop(0, rgba(c, 0));
          g.addColorStop(0.8, rgba(c, a));
          g.addColorStop(1, rgba(c, 0));
          ctx.fillStyle = g;
          ctx.fillRect(x, y - len, w / strips + 1, len * 1.2);
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'heaven-rays', name: 'Heaven Rays', cat: 'Light', desc: 'Rays turning slowly from above',
    defaults: { main: '#FFF3D6', accent: '#F0B65A', bg: '#1A1206' },
    init: () => ({}),
    frame: (ctx, w, h, t, p) => {
      vgrad(ctx, w, h, darken(p.accent, 0.45), p.bg);
      ctx.globalCompositeOperation = 'lighter';
      const cx = w / 2, cy = -h * 0.15;
      const n = 18;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI + t * 0.04 + Math.PI * 0.02;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a);
        const len = Math.hypot(w, h) * 1.2;
        const g = ctx.createLinearGradient(0, 0, len, 0);
        g.addColorStop(0, rgba(p.main, 0.18 * Math.min(1.6, p.intensity + 0.2)));
        g.addColorStop(1, rgba(p.main, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(len, -len * 0.035);
        ctx.lineTo(len, len * 0.035);
        ctx.fill();
        ctx.restore();
      }
      glow(ctx, cx, cy + h * 0.1, w * 0.4, p.main, 0.4);
      ctx.globalCompositeOperation = 'source-over';
    },
  },

  // ---------------- Bokeh
  {
    id: 'bokeh-rise', name: 'Bokeh Rise', cat: 'Bokeh', desc: 'Soft lens discs floating up',
    defaults: { main: '#F5B942', accent: '#FFE2A8', bg: '#120A02' },
    init: (w, h, rnd) => ({ discs: Array.from({ length: 60 }, () => ({ x: rnd(), y: rnd(), r: 0.015 + rnd() ** 2 * 0.06, sp: 0.3 + rnd(), a: 0.15 + rnd() * 0.4, c: rnd() > 0.6 })) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.main, 0.8));
      ctx.globalCompositeOperation = 'lighter';
      const n = Math.round(s.discs.length * Math.min(1, 0.3 + p.intensity * 0.5));
      for (let i = 0; i < n; i++) {
        const d = s.discs[i];
        const r = d.r * w;
        const y = wrap(d.y * h - t * d.sp * h * 0.05, h + r * 2) - r;
        const x = d.x * w + Math.sin(t * 0.3 + i) * r * 0.5;
        ctx.fillStyle = rgba(d.c ? p.accent : p.main, d.a * 0.5);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 6.283);
        ctx.fill();
        ctx.strokeStyle = rgba(d.c ? p.accent : p.main, d.a * 0.6);
        ctx.lineWidth = Math.max(1, r * 0.06);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'colour-haze', name: 'Colour Haze', cat: 'Bokeh', desc: 'Big soft colours drifting',
    defaults: { main: '#7B2FF7', accent: '#2FD3F7', bg: '#0A0618' },
    init: (w, h, rnd) => ({ blobs: Array.from({ length: 8 }, () => ({ x: rnd(), y: rnd(), r: 0.25 + rnd() * 0.3, ph: rnd() * 6.28, sp: 0.4 + rnd() * 0.6, c: rnd() > 0.5 })) }),
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      ctx.globalCompositeOperation = 'lighter';
      for (const b of s.blobs) {
        const x = (b.x + 0.18 * Math.sin(t * 0.1 * b.sp + b.ph)) * w, y = (b.y + 0.15 * Math.cos(t * 0.08 * b.sp + b.ph)) * h;
        glow(ctx, x, y, b.r * w, b.c ? p.accent : p.main, 0.4 * Math.min(1.5, p.intensity + 0.2));
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },

  // ---------------- Mesh
  {
    id: 'iridescent', name: 'Iridescent', cat: 'Mesh', desc: 'Flowing mesh of colour',
    defaults: { main: '#FF5FA2', accent: '#38E8C6', bg: '#5B3DF5' },
    init: () => lowRes(32, 18),
    frame: (ctx, w, h, t, p, s) => {
      const A = hexRgb(p.main), B = hexRgb(p.accent), C = hexRgb(p.bg);
      const { c, x, img } = s;
      const k = 0.4 + 0.6 * Math.min(1.5, p.intensity);
      for (let j = 0; j < 18; j++)
        for (let i = 0; i < 32; i++) {
          const u = i / 32, v = j / 18;
          const a = (wave(u * 2, v * 2, t * 0.5, 1) * k + 1) / 2, b = (wave(u * 2.5, v * 1.5, t * 0.4, 4) * k + 1) / 2;
          const o = (j * 32 + i) * 4;
          for (let ch = 0; ch < 3; ch++) {
            const m = A[ch]! * a + B[ch]! * (1 - a);
            img.data[o + ch] = m * b + C[ch]! * (1 - b);
          }
          img.data[o + 3] = 255;
        }
      x.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(c, 0, 0, w, h);
    },
  },
  {
    id: 'smoke-wisps', name: 'Smoke Wisps', cat: 'Mesh', desc: 'Slow curling smoke',
    defaults: { main: '#B8C4D6', accent: '#6C7A96', bg: '#07090E' },
    init: () => lowRes(64, 36),
    frame: (ctx, w, h, t, p, s) => {
      const A = hexRgb(p.main), B = hexRgb(p.bg);
      const { c, x, img } = s;
      for (let j = 0; j < 36; j++)
        for (let i = 0; i < 64; i++) {
          const u = i / 64, v = j / 36;
          const n = wave(u * 3 + wave(u, v, t * 0.3, 2) * 0.6, v * 3, t * 0.25, 3);
          const a = Math.max(0, Math.min(1, (n - 0.1) * 0.9 * Math.min(1.6, p.intensity + 0.2)));
          const o = (j * 64 + i) * 4;
          for (let ch = 0; ch < 3; ch++) img.data[o + ch] = B[ch]! + (A[ch]! - B[ch]!) * a * 0.75;
          img.data[o + 3] = 255;
        }
      x.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(c, 0, 0, w, h);
    },
  },
  {
    id: 'silk-waves', name: 'Silk Waves', cat: 'Mesh', desc: 'Layers of flowing lines',
    defaults: { main: '#5AC8FA', accent: '#AF52DE', bg: '#050816' },
    init: () => ({}),
    frame: (ctx, w, h, t, p) => {
      fill(ctx, w, h, p.bg);
      ctx.globalCompositeOperation = 'lighter';
      const lines = 26 + Math.round(p.intensity * 14);
      for (let i = 0; i < lines; i++) {
        const k = i / lines;
        const col = mix(p.main, p.accent, k);
        ctx.strokeStyle = rgba(col, 0.25);
        ctx.lineWidth = 1.2 * (w / 1280);
        ctx.beginPath();
        for (let x = 0; x <= w; x += w / 60) {
          const u = x / w;
          const y = h * (0.5 + 0.22 * Math.sin(u * 3.2 + t * 0.4 + k * 2.2) * Math.sin(u * 1.3 - t * 0.2 + k) + (k - 0.5) * 0.25);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },

  // ---------------- Creation
  {
    id: 'starry-host', name: 'Starry Host', cat: 'Creation', desc: 'Twinkling stars and shooting stars (He calls them by name)',
    defaults: { main: '#DDE8FF', accent: '#8A7CFF', bg: '#03040C' },
    init: (w, h, rnd) => ({ stars: Array.from({ length: 260 }, () => ({ x: rnd(), y: rnd(), r: 0.3 + rnd() ** 3 * 2.2, ph: rnd() * 6.28, sp: 0.5 + rnd() * 2 })) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.accent, 0.8));
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, w * 0.3, h * 0.4, w * 0.45, p.accent, 0.12);
      glow(ctx, w * 0.75, h * 0.6, w * 0.35, p.main, 0.06);
      for (const st of s.stars) {
        const a = 0.25 + 0.75 * Math.sin(t * st.sp + st.ph) ** 2;
        const r = st.r * (w / 1280);
        if (st.r > 1.8) sparkle(ctx, st.x * w, st.y * h, r * 5, p.main, a * 0.7);
        ctx.fillStyle = rgba(p.main, a);
        ctx.beginPath();
        ctx.arc(st.x * w, st.y * h, r, 0, 6.283);
        ctx.fill();
      }
      for (let k = 0; k < Math.max(1, Math.round(p.intensity * 2)); k++) {
        const period = 5, cyc = Math.floor((t + k * 2.3) / period), age = ((t + k * 2.3) % period) / period;
        if (age > 0.25) continue;
        const a = age / 0.25;
        const x0 = w * (0.2 + 0.6 * hash(k, cyc)), y0 = h * 0.1 * hash(k + 4, cyc);
        const x = x0 + a * w * 0.35, y = y0 + a * h * 0.25;
        const g = ctx.createLinearGradient(x - w * 0.12, y - h * 0.085, x, y);
        g.addColorStop(0, rgba(p.main, 0));
        g.addColorStop(1, rgba(p.main, (1 - a) * 0.9));
        ctx.strokeStyle = g;
        ctx.lineWidth = Math.max(1, h * 0.003);
        ctx.beginPath();
        ctx.moveTo(x - w * 0.12, y - h * 0.085);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'mountain-majesty', name: 'Mountains', cat: 'Creation', desc: 'Layered mountains with drifting mist',
    defaults: { main: '#6FA8DC', accent: '#F6C28B', bg: '#0B1526' },
    init: () => ({}),
    frame: (ctx, w, h, t, p) => {
      vgrad(ctx, w, h, p.bg, p.accent);
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, w * 0.62, h * 0.5, h * 0.45, p.accent, 0.4);
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 5; i++) {
        const k = i / 4;
        ctx.fillStyle = rgba(mix(p.main, p.bg, 0.25 + k * 0.7));
        ridge(ctx, w, h, h * (0.5 + k * 0.12), h * (0.2 - k * 0.03), 1.6 + i * 0.5, t * 0.01 * (i + 1), i * 7 + 1);
        ctx.globalCompositeOperation = 'lighter';
        for (let m = 0; m < 3; m++) {
          const mx = wrap(w * (m / 3) + t * w * 0.012 * (i + 1), w * 1.3) - w * 0.15;
          glow(ctx, mx, h * (0.55 + k * 0.12), w * 0.25, p.main, 0.05 * Math.min(1.6, p.intensity + 0.3));
        }
        ctx.globalCompositeOperation = 'source-over';
      }
    },
  },
  {
    id: 'living-water', name: 'Living Water', cat: 'Creation', desc: 'Moonlit ocean waves rolling in',
    defaults: { main: '#3BA5E0', accent: '#E6F4FF', bg: '#020B18' },
    init: (w, h, rnd) => ({ glints: Array.from({ length: 90 }, () => ({ x: rnd(), y: rnd(), ph: rnd() * 6.28 })) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.main, 0.6));
      const mx = w * 0.5, my = h * 0.22;
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, mx, my, h * 0.4, p.accent, 0.25);
      glow(ctx, mx, my, h * 0.07, p.accent, 0.95);
      ctx.globalCompositeOperation = 'source-over';
      const horizon = h * 0.45;
      for (let i = 0; i < 10; i++) {
        const k = i / 9;
        const y0 = horizon + (h - horizon) * k ** 1.4;
        ctx.fillStyle = rgba(mix(p.main, p.bg, 0.75 - k * 0.45));
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w + 8; x += w / 60) {
          const u = x / w;
          ctx.lineTo(x, y0 + Math.sin(u * (8 - k * 5) + t * (0.8 + k * 0.6) + i) * h * 0.012 * (1 + k * 3));
        }
        ctx.lineTo(w, h);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'lighter';
      for (const g of s.glints) {
        const y = horizon + (h - horizon) * g.y, spread = (0.04 + g.y * 0.18) * w;
        const x = mx + (g.x - 0.5) * spread * 2;
        const a = Math.max(0, Math.sin(t * 2 + g.ph)) * 0.8 * Math.min(1.5, p.intensity + 0.3);
        ctx.fillStyle = rgba(p.accent, a);
        ctx.fillRect(x, y, w * 0.012 * (0.5 + g.y), Math.max(1, h * 0.002));
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'river-of-life', name: 'River of Life', cat: 'Creation', desc: 'A flowing stream of sparkling light',
    defaults: { main: '#36E2C8', accent: '#7AA8FF', bg: '#03121A' },
    init: (w, h, rnd) => ({ parts: Array.from({ length: 260 }, () => ({ u: rnd(), lane: rnd() * 2 - 1, sp: 0.4 + rnd(), r: 0.5 + rnd() * 1.8, c: rnd() > 0.6 })) }),
    frame: (ctx, w, h, t, p, s) => {
      fill(ctx, w, h, p.bg);
      const path = (u: number, lane: number) => {
        const x = u * w * 1.2 - w * 0.1;
        return [x, h * 0.5 + Math.sin(u * 4 + t * 0.2) * h * 0.18 + lane * h * (0.09 + 0.04 * Math.sin(u * 3 + t * 0.3))] as const;
      };
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i <= 20; i++) {
        const [x, y] = path(i / 20, 0);
        glow(ctx, x, y, h * 0.2, p.main, 0.05 * Math.min(1.6, p.intensity + 0.3));
      }
      const n = Math.round(s.parts.length * Math.min(1, 0.35 + p.intensity * 0.5));
      for (let i = 0; i < n; i++) {
        const q = s.parts[i];
        const u = wrap(q.u + t * 0.03 * q.sp, 1);
        const [x, y] = path(u, q.lane);
        ctx.fillStyle = rgba(q.c ? p.accent : p.main, 0.35 + 0.5 * Math.sin(t * 2 + i) ** 2);
        ctx.beginPath();
        ctx.arc(x, y, q.r * (w / 1280), 0, 6.283);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'rainbow-promise', name: 'Rainbow Promise', cat: 'Creation', desc: 'A soft rainbow after the rain (God keeps His promises)',
    defaults: { main: '#9CC8F0', accent: '#FFFFFF', bg: '#3B5C86' },
    init: (w, h, rnd) => ({ clouds: Array.from({ length: 10 }, () => ({ x: rnd(), y: rnd() * 0.35, r: 0.1 + rnd() * 0.12, sp: 0.4 + rnd() * 0.6 })), drops: Array.from({ length: 80 }, () => ({ x: rnd(), y: rnd(), sp: 0.6 + rnd() })) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, p.main);
      const cx = w * 0.5, cy = h * 1.05, R = h * 0.85;
      const bands = ['#FF5A5A', '#FF9F43', '#FFE66D', '#6BE38A', '#4FB3FF', '#6C7BFF', '#B57BFF'];
      const shine = 0.55 + 0.25 * Math.sin(t * 0.3);
      ctx.globalCompositeOperation = 'lighter';
      bands.forEach((c, i) => {
        ctx.strokeStyle = rgba(c, 0.22 * shine * Math.min(1.6, p.intensity + 0.4));
        ctx.lineWidth = h * 0.028;
        ctx.beginPath();
        ctx.arc(cx, cy, R - i * h * 0.026, Math.PI, 0);
        ctx.stroke();
      });
      for (const c of s.clouds) glow(ctx, wrap(c.x * w + t * c.sp * w * 0.01, w * 1.3) - w * 0.15, c.y * h, c.r * w, p.accent, 0.3);
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = rgba(p.accent, 0.25);
      ctx.lineWidth = Math.max(1, h * 0.0015);
      for (const d of s.drops) {
        const x = d.x * w, y = wrap(d.y * h + t * d.sp * h * 0.5, h);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - h * 0.004, y + h * 0.025);
        ctx.stroke();
      }
    },
  },
  {
    id: 'glory-clouds', name: 'Glory Clouds', cat: 'Creation', desc: 'Sunlight breaking through moving clouds',
    defaults: { main: '#FFFFFF', accent: '#FFD27A', bg: '#5D7FB0' },
    init: (w, h, rnd) => ({ puffs: Array.from({ length: 26 }, () => ({ x: rnd(), y: 0.25 + rnd() * 0.75, r: 0.08 + rnd() * 0.14, sp: 0.3 + rnd() * 0.7 })) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, darken(p.bg, 0.25), lighten(p.bg, 0.35));
      const sx = w * 0.5, sy = h * 0.32;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2 + t * 0.025;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(a);
        const len = Math.hypot(w, h);
        const g = ctx.createLinearGradient(0, 0, len * 0.6, 0);
        g.addColorStop(0, rgba(p.accent, 0.2 * Math.min(1.6, p.intensity + 0.2)));
        g.addColorStop(1, rgba(p.accent, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(len, -len * 0.04);
        ctx.lineTo(len, len * 0.04);
        ctx.fill();
        ctx.restore();
      }
      glow(ctx, sx, sy, h * 0.3, p.accent, 0.7);
      glow(ctx, sx, sy, h * 0.08, p.main, 1);
      ctx.globalCompositeOperation = 'source-over';
      for (const c of s.puffs) {
        const x = wrap(c.x * w + t * c.sp * w * 0.012, w * 1.4) - w * 0.2, y = c.y * h;
        glow(ctx, x, y, c.r * w, p.main, 0.55);
        glow(ctx, x + c.r * w * 0.4, y + c.r * w * 0.1, c.r * w * 0.7, p.main, 0.45);
      }
    },
  },

  // ---------------- Events
  {
    id: 'baptism-waters', name: 'Baptism Waters', cat: 'Events', desc: 'Clear water with gentle ripples',
    defaults: { main: '#2FB7E8', accent: '#E8FBFF', bg: '#04304A' },
    init: () => lowRes(64, 36),
    frame: (ctx, w, h, t, p, s) => {
      const A = hexRgb(p.main), B = hexRgb(p.bg), C = hexRgb(p.accent);
      const { c, x, img } = s;
      for (let j = 0; j < 36; j++)
        for (let i = 0; i < 64; i++) {
          const u = i / 64, v = j / 36;
          const n = Math.abs(Math.sin(u * 9 + wave(u * 2, v * 2, t * 0.6, 1) * 2)) * Math.abs(Math.sin(v * 7 - wave(v * 2, u * 2, t * 0.5, 5) * 2));
          const caustic = Math.pow(1 - n, 6);
          const o = (j * 64 + i) * 4;
          for (let ch = 0; ch < 3; ch++) img.data[o + ch] = B[ch]! + (A[ch]! - B[ch]!) * (0.45 + v * 0.3) + (C[ch]! - A[ch]!) * caustic * 0.35 * Math.min(1.5, p.intensity + 0.3);
          img.data[o + 3] = 255;
        }
      x.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(c, 0, 0, w, h);
      for (let r = 0; r < 4; r++) {
        const period = 4, cyc = Math.floor((t + r) / period), age = ((t + r) % period) / period;
        const rx = w * (0.2 + 0.6 * hash(r, cyc)), ry = h * (0.25 + 0.5 * hash(r + 7, cyc));
        for (let k = 0; k < 3; k++) {
          const a = age - k * 0.08;
          if (a <= 0) continue;
          ctx.strokeStyle = rgba(p.accent, (1 - a) * 0.4);
          ctx.lineWidth = Math.max(1, h * 0.003);
          ctx.beginPath();
          ctx.ellipse(rx, ry, a * w * 0.18, a * h * 0.12, 0, 0, 6.283);
          ctx.stroke();
        }
      }
    },
  },
  {
    id: 'sky-lanterns', name: 'Sky Lanterns', cat: 'Events', desc: 'Lanterns rising into the night (prayer night, vigil)',
    defaults: { main: '#FFAA3B', accent: '#FFE2A0', bg: '#060A1C' },
    init: (w, h, rnd) => ({ lan: Array.from({ length: 36 }, () => ({ x: rnd(), y: rnd(), d: rnd(), ph: rnd() * 6.28 })).sort((a, b) => a.d - b.d) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.main, 0.75));
      const n = Math.round(s.lan.length * Math.min(1, 0.35 + p.intensity * 0.5));
      for (let i = 0; i < n; i++) {
        const l = s.lan[i];
        const sc = 0.3 + l.d * 0.9;
        const lw = h * 0.045 * sc, lh = h * 0.06 * sc;
        const x = l.x * w + Math.sin(t * 0.3 + l.ph) * w * 0.02, y = wrap(l.y * h - t * h * 0.02 * (0.4 + l.d), h + lh * 3) - lh;
        const fl = 0.85 + 0.15 * Math.sin(t * 4 + l.ph);
        ctx.globalCompositeOperation = 'lighter';
        glow(ctx, x, y, lw * 3, p.main, 0.3 * fl * sc);
        ctx.globalCompositeOperation = 'source-over';
        const g = ctx.createLinearGradient(0, y - lh / 2, 0, y + lh / 2);
        g.addColorStop(0, rgba(darken(p.main, 0.25)));
        g.addColorStop(1, rgba(p.accent, 0.95 * fl));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x - lw * 0.45, y - lh / 2);
        ctx.lineTo(x + lw * 0.45, y - lh / 2);
        ctx.lineTo(x + lw * 0.32, y + lh / 2);
        ctx.lineTo(x - lw * 0.32, y + lh / 2);
        ctx.closePath();
        ctx.fill();
      }
    },
  },
  {
    id: 'wedding-petals', name: 'Wedding Petals', cat: 'Events', desc: 'Rose petals drifting down with soft light',
    defaults: { main: '#F7A1B5', accent: '#FFF3E6', bg: '#2A0F1A' },
    init: (w, h, rnd) => ({ pet: Array.from({ length: 70 }, () => ({ x: rnd(), y: rnd(), r: 0.6 + rnd(), ph: rnd() * 6.28, sp: 0.4 + rnd() * 0.7 })), bok: Array.from({ length: 18 }, () => ({ x: rnd(), y: rnd(), r: 0.03 + rnd() * 0.05 })) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.main, 0.7));
      ctx.globalCompositeOperation = 'lighter';
      for (const b of s.bok) glow(ctx, b.x * w, b.y * h, b.r * w, p.accent, 0.12);
      ctx.globalCompositeOperation = 'source-over';
      const n = Math.round(s.pet.length * Math.min(1, 0.35 + p.intensity * 0.5));
      for (let i = 0; i < n; i++) {
        const q = s.pet[i];
        const x = wrap(q.x * w + Math.sin(t * 0.7 * q.sp + q.ph) * w * 0.05 + t * w * 0.01, w), y = wrap(q.y * h + t * h * 0.05 * q.sp, h * 1.1) - h * 0.05;
        const r = h * 0.018 * q.r;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(t * q.sp + q.ph);
        ctx.scale(1, 0.55 + 0.45 * Math.sin(t * 1.5 * q.sp + q.ph));
        ctx.fillStyle = rgba(i % 3 ? p.main : lighten(p.main, 0.35), 0.9);
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * 0.65, 0, 0, 6.283);
        ctx.fill();
        ctx.restore();
      }
    },
  },
  {
    id: 'floating-hearts', name: 'Floating Hearts', cat: 'Events', desc: 'Hearts rising softly (fellowship, couples, love feast)',
    defaults: { main: '#FF5C7A', accent: '#FFC2CF', bg: '#1C0710' },
    init: (w, h, rnd) => ({ hs: Array.from({ length: 40 }, () => ({ x: rnd(), y: rnd(), r: 0.5 + rnd(), ph: rnd() * 6.28, sp: 0.4 + rnd() * 0.6 })) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, p.bg, darken(p.main, 0.6));
      const n = Math.round(s.hs.length * Math.min(1, 0.35 + p.intensity * 0.5));
      for (let i = 0; i < n; i++) {
        const q = s.hs[i];
        const sz = h * 0.05 * q.r;
        const x = q.x * w + Math.sin(t * 0.6 + q.ph) * w * 0.03, y = wrap(q.y * h - t * h * 0.04 * q.sp, h + sz * 2) - sz;
        ctx.globalCompositeOperation = 'lighter';
        glow(ctx, x, y, sz * 1.8, p.main, 0.18);
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = rgba(i % 3 ? p.main : p.accent, 0.75);
        heart(ctx, x, y, sz);
      }
    },
  },
  {
    id: 'balloons', name: 'Balloons', cat: 'Events', desc: 'Colourful balloons floating up (birthdays, kids, anniversaries)',
    defaults: { main: '#FF6B6B', accent: '#4ECDC4', bg: '#FFF4E0' },
    ink: '#1E1E1E',
    init: (w, h, rnd) => ({ bs: Array.from({ length: 26 }, () => ({ x: rnd(), y: rnd(), r: 0.6 + rnd() * 0.6, ph: rnd() * 6.28, c: Math.floor(rnd() * 5), d: rnd() })).sort((a, b) => a.d - b.d) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, lighten(p.bg, 0.3), p.bg);
      const cols = [p.main, p.accent, '#FFD93D', '#6C5CE7', '#FF9FF3'];
      const n = Math.round(s.bs.length * Math.min(1, 0.35 + p.intensity * 0.5));
      for (let i = 0; i < n; i++) {
        const b = s.bs[i];
        const r = h * 0.05 * b.r * (0.6 + b.d * 0.6);
        const x = b.x * w + Math.sin(t * 0.5 + b.ph) * w * 0.02, y = wrap(b.y * h - t * h * 0.05 * (0.5 + b.d), h + r * 5) - r * 1.2;
        const c = cols[b.c]!;
        ctx.strokeStyle = 'rgba(80,80,80,0.5)';
        ctx.lineWidth = Math.max(1, h * 0.0015);
        ctx.beginPath();
        ctx.moveTo(x, y + r * 1.2);
        ctx.quadraticCurveTo(x + Math.sin(t + b.ph) * r * 0.5, y + r * 2.2, x, y + r * 3.2);
        ctx.stroke();
        const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r * 1.2);
        g.addColorStop(0, rgba(lighten(c, 0.55)));
        g.addColorStop(1, rgba(c));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 1.2, 0, 0, 6.283);
        ctx.fill();
      }
    },
  },
  {
    id: 'youth-neon', name: 'Youth Night', cat: 'Events', desc: 'Neon shapes over a moving grid',
    defaults: { main: '#FF2E97', accent: '#2EF2FF', bg: '#0A0016' },
    init: () => ({}),
    frame: (ctx, w, h, t, p) => {
      vgrad(ctx, w, h, p.bg, darken(p.main, 0.7));
      const hz = h * 0.58;
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, w / 2, hz, w * 0.5, p.main, 0.25);
      ctx.strokeStyle = rgba(p.accent, 0.45);
      ctx.lineWidth = Math.max(1, h * 0.002);
      for (let i = -12; i <= 12; i++) {
        ctx.beginPath();
        ctx.moveTo(w / 2 + i * w * 0.02, hz);
        ctx.lineTo(w / 2 + i * w * 0.18, h);
        ctx.stroke();
      }
      for (let i = 0; i < 12; i++) {
        const k = wrap(i / 12 + t * 0.08, 1), y = hz + (h - hz) * k * k;
        ctx.strokeStyle = rgba(p.accent, 0.15 + 0.4 * k);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      const pulse = 0.75 + 0.25 * Math.sin(t * 2.2);
      const k = Math.min(1.6, p.intensity + 0.3);
      for (let pass = 0; pass < 2; pass++) {
        ctx.lineWidth = h * (pass ? 0.005 : 0.018);
        const a = (pass ? 0.95 : 0.25) * pulse * k;
        ctx.strokeStyle = rgba(p.main, a);
        ctx.beginPath();
        ctx.arc(w / 2, h * 0.36, h * 0.2, 0, 6.283);
        ctx.stroke();
        ctx.strokeStyle = rgba(p.accent, a);
        ctx.save();
        ctx.translate(w / 2, h * 0.36);
        ctx.rotate(t * 0.2);
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const ang = (i / 3) * 6.283 - Math.PI / 2;
          ctx.lineTo(Math.cos(ang) * h * 0.3, Math.sin(ang) * h * 0.3);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'kids-church', name: 'Kids Church', cat: 'Events', desc: 'Bouncy colourful stars, hearts and circles',
    defaults: { main: '#FF8A00', accent: '#00B8FF', bg: '#FFF7E8' },
    ink: '#1E1E1E',
    init: (w, h, rnd) => ({ sh: Array.from({ length: 30 }, () => ({ x: rnd(), y: rnd(), r: 0.5 + rnd(), ph: rnd() * 6.28, kind: Math.floor(rnd() * 3), c: Math.floor(rnd() * 5), sp: 0.5 + rnd() })) }),
    frame: (ctx, w, h, t, p, s) => {
      vgrad(ctx, w, h, lighten(p.bg, 0.4), p.bg);
      const cols = [p.main, p.accent, '#FFD000', '#7ED957', '#FF5FA2'];
      const n = Math.round(s.sh.length * Math.min(1, 0.35 + p.intensity * 0.5));
      for (let i = 0; i < n; i++) {
        const q = s.sh[i];
        const bounce = Math.abs(Math.sin(t * 1.2 * q.sp + q.ph));
        const x = wrap(q.x * w + t * w * 0.015 * q.sp, w * 1.1) - w * 0.05, y = q.y * h - bounce * h * 0.04;
        const r = h * 0.035 * q.r;
        ctx.fillStyle = rgba(cols[q.c]!, 0.85);
        if (q.kind === 0) star(ctx, x, y, r * 1.2, 5, 0.48, t * 0.5 * q.sp);
        else if (q.kind === 1) heart(ctx, x, y, r * 1.1);
        else {
          ctx.beginPath();
          ctx.arc(x, y, r * 0.8, 0, 6.283);
          ctx.fill();
        }
      }
    },
  },
];

// ------------------------------------------------------------------ the big library
// Every loop also comes in many ready-made versions (colours × moods, and for typography a
// phrase), made here from the loops above. Ids are stable, so saved slides keep their loop.

/** Named colour sets: main, accent, background. */
export const LOOP_PALETTES: [name: string, main: string, accent: string, bg: string][] = [
  ['Ember', '#FF5A1F', '#FFC94A', '#140400'], ['Blaze', '#FF2E2E', '#FF9F1C', '#120202'], ['Gold', '#D4A64A', '#FFF1C1', '#120C02'],
  ['Royal', '#7B5CFF', '#E0C3FF', '#0B0620'], ['Glory', '#FFD66B', '#FFFFFF', '#1A1206'], ['Ocean', '#1FA2FF', '#A6FFCB', '#021424'],
  ['Mercy', '#5AC8FA', '#E3F6FF', '#04101E'], ['Rose', '#FF5C8A', '#FFD1DC', '#1A0610'], ['Grace', '#C3B1E1', '#FFFFFF', '#120E1F'],
  ['Forest', '#3DDC84', '#C8FF9E', '#03140A'], ['Olive', '#A3B15B', '#F2E8C9', '#12140A'], ['Crimson', '#D7263D', '#F46036', '#0C0204'],
  ['Sapphire', '#2E5BFF', '#8EC5FF', '#020618'], ['Amethyst', '#9B5DE5', '#F15BB5', '#0E0418'], ['Teal', '#14B8A6', '#99F6E4', '#02110F'],
  ['Sunrise', '#FF7A59', '#FFD166', '#1B0B14'], ['Dusk', '#F72585', '#7209B7', '#0A0218'], ['Midnight', '#4361EE', '#4CC9F0', '#03051A'],
  ['Lavender', '#B794F4', '#FBD38D', '#140F24'], ['Coral', '#FF6F61', '#FFE0B2', '#1A0806'], ['Mint', '#2EE6A6', '#E0FFF4', '#021410'],
  ['Frost', '#A9D6FF', '#FFFFFF', '#061120'], ['Sky', '#38BDF8', '#FDE68A', '#04121F'], ['Sand', '#E9C46A', '#F4A261', '#16110A'],
  ['Copper', '#C8743B', '#FFD8A8', '#140A04'], ['Ruby', '#E0115F', '#FF8FAB', '#14020A'], ['Emerald', '#10B981', '#FDE047', '#02140C'],
  ['Indigo', '#6366F1', '#C7D2FE', '#06061A'], ['Neon', '#FF2E97', '#2EF2FF', '#0A0016'], ['Lime', '#A3E635', '#22D3EE', '#071405'],
  ['Peach', '#FFB4A2', '#FFE5D9', '#1A0E0C'], ['Ivory', '#F5E6C8', '#D4A64A', '#0E0B14'], ['Silver', '#E5E7EB', '#9CA3AF', '#0B0B0C'],
  ['Heaven', '#FFFFFF', '#BFDBFE', '#0B1530'], ['Wine', '#9D174D', '#FBCFE8', '#12030A'], ['Pine', '#2F855A', '#F6E05E', '#06120B'],
  ['Flame', '#FF4500', '#FFD700', '#0F0300'], ['Aurora', '#00F5A0', '#8B5CF6', '#020617'], ['Cobalt', '#0047AB', '#00C2FF', '#00040F'],
  ['Plum', '#8E4585', '#F0B6E5', '#120612'], ['Harvest', '#F59E0B', '#B45309', '#140A02'], ['Celeste', '#7DD3FC', '#C4B5FD', '#081026'],
  ['Lily', '#FDF2F8', '#F9A8D4', '#1E0B16'], ['Jade', '#00A86B', '#B9F6CA', '#02120A'],
];
const MOODS: { key: string; label: string; tune: Partial<LoopParams> }[] = [
  { key: '', label: '', tune: {} },
  { key: 'slow', label: 'Slow', tune: { speed: 0.55 } },
  { key: 'bold', label: 'Bold', tune: { intensity: 1.6, speed: 1.15 } },
  { key: 'soft', label: 'Soft', tune: { intensity: 0.55, vignette: 0.7 } },
  { key: 'fast', label: 'Fast', tune: { speed: 1.8 } },
];
/** Words for the typography library (“/” starts the next phrase). */
export const LOOP_PHRASES: string[] = [
  'HOLY HOLY HOLY', 'WORTHY IS THE LAMB', 'GOD IS GOOD / ALL THE TIME', 'HALLELUJAH', 'AMEN', 'GREAT IS THY FAITHFULNESS',
  'HOSANNA IN THE HIGHEST', 'EMMANUEL / GOD WITH US', 'KING OF KINGS / LORD OF LORDS', 'PRAISE THE LORD', 'JESUS', 'THE NAME ABOVE ALL NAMES',
  'HOLY SPIRIT / FILL THIS PLACE', 'SET ON FIRE', 'REVIVAL', 'FAITH / HOPE / LOVE', 'AMAZING GRACE', 'HE IS RISEN',
  'BLESSED ASSURANCE', 'HOW GREAT IS OUR GOD', 'YOUR KINGDOM COME', 'BE STILL AND KNOW', 'THE LORD IS MY SHEPHERD', 'LIGHT OF THE WORLD',
  'ROCK OF AGES', 'ALPHA / OMEGA', 'GLORY TO GOD', 'WAY MAKER / PROMISE KEEPER', 'NO OTHER NAME', 'COME HOLY SPIRIT',
  'FOREVER FAITHFUL', 'GOD OF WONDERS', 'WELCOME HOME', 'WELCOME / YOU BELONG HERE', 'YOUTH NIGHT', 'PRAYER NIGHT',
  'WORSHIP NIGHT', 'FAMILY SUNDAY', 'HAPPY BIRTHDAY', 'MERRY CHRISTMAS', 'HAPPY NEW YEAR', 'HAPPY EASTER',
  'THANKSGIVING', 'CELEBRATE', 'PURIHIN ANG PANGINOON', 'BANAL / BANAL / BANAL', 'ANG DIYOS AY MABUTI', 'SALAMAT PANGINOON',
  'MALIGAYANG PASKO', 'MANIGONG BAGONG TAON', 'MABUHAY', 'DAKILA KA', 'GIVE THANKS', 'JOY TO THE WORLD',
  'PEACE BE WITH YOU', 'LOVE ONE ANOTHER', 'SHINE', 'RISE UP', 'ON FIRE FOR GOD', 'GO AND MAKE DISCIPLES',
];
/** More words for the concert, fire, event, worship and praise styles. */
export const LOOP_PHRASES_MORE: string[] = [
  'LIFT YOUR HANDS', 'MAKE SOME NOISE / FOR JESUS', 'SHOUT TO THE LORD', 'CLAP YOUR HANDS', 'DANCE BEFORE THE LORD', 'SING A NEW SONG',
  'LET EVERYTHING THAT HAS BREATH / PRAISE THE LORD', 'PRAISE PARTY', 'WORSHIP CONCERT', 'NIGHT OF WORSHIP', 'ONE VOICE / ONE HEART', 'WE ARE ONE',
  'GOD IS HERE', 'HERE AS IN HEAVEN', 'OPEN HEAVEN', 'FREEDOM', 'VICTORY', 'UNSTOPPABLE GOD',
  'FIRE FALL DOWN', 'CONSUMING FIRE', "REFINER'S FIRE", 'PENTECOST', 'IGNITE', 'BURN FOR YOU',
  'HOLY GROUND', 'SURRENDER', 'I SURRENDER ALL', 'POUR IT OUT', 'ALL FOR JESUS', 'JESUS IS LORD',
  'CROWN HIM', 'MAJESTY', 'AWESOME GOD', 'MIGHTY TO SAVE', 'SPIRIT LEAD ME', 'WELCOME TO CHURCH',
  'YOUTH CAMP', 'YOUTH CONFERENCE', 'KIDS CHURCH', "WOMEN'S CONFERENCE", "MEN'S NIGHT", 'BAPTISM SUNDAY',
  'CHURCH ANNIVERSARY', 'GRADUATION / GOD IS FAITHFUL', "HAPPY MOTHER'S DAY", "HAPPY FATHER'S DAY", 'HAPPY ANNIVERSARY', 'WEDDING CELEBRATION',
  'GOOD FRIDAY', 'PALM SUNDAY', 'ADVENT', 'SILENT NIGHT', 'O COME LET US ADORE HIM', 'GLORIA',
  'MARANATHA', 'ITAAS ANG KAMAY', 'SAMBAHIN SIYA', 'PURIHIN SIYA', 'MAHAL KA NG DIYOS', 'SIYA AY BUHAY',
  'PAGSAMBA', 'PAPURI SA DIYOS', 'GOD OF REVIVAL', 'THIS IS OUR ANTHEM', 'NO LONGER SLAVES', 'GREATER THINGS',
];
/** Colour sets that suit each newer typography style (fire stays fiery, concerts stay neon…). */
const FIRE = ['Ember', 'Blaze', 'Flame', 'Gold', 'Crimson', 'Harvest', 'Copper', 'Sunrise', 'Ruby', 'Coral'];
const STAGE = ['Neon', 'Dusk', 'Midnight', 'Royal', 'Aurora', 'Cobalt', 'Amethyst', 'Teal', 'Lime', 'Sapphire', 'Indigo', 'Ocean'];
const HOLY = ['Glory', 'Gold', 'Heaven', 'Ivory', 'Mercy', 'Grace', 'Frost', 'Celeste', 'Sunrise', 'Lavender', 'Sky', 'Lily'];
const PARTY = ['Gold', 'Rose', 'Neon', 'Sunrise', 'Coral', 'Peach', 'Lime', 'Sky', 'Amethyst', 'Mint', 'Ruby', 'Dusk'];
const TYPO_PALETTES: Record<string, string[]> = {
  'concert-stage': STAGE, 'wall-of-fire': FIRE, 'laser-show': STAGE, 'led-wall': [...STAGE, ...PARTY], 'fireworks-word': PARTY,
  'glory-rays': HOLY, 'raised-hands': HOLY, 'candle-word': ['Gold', 'Ember', 'Ivory', 'Glory', 'Copper', 'Harvest', 'Sand', 'Peach', 'Crimson', 'Pine'],
  'beat-drop': STAGE, 'block-3d': [...STAGE, ...FIRE], 'confetti-word': PARTY, 'smoke-word': [...HOLY, ...STAGE],
};
/** Pace and strength per version (with the seed, it changes where the beams, flames and sparks fall). */
const TYPO_MOODS: Partial<LoopParams>[] = [{}, { speed: 0.6 }, { intensity: 1.5, speed: 1.15 }, { intensity: 0.65, vignette: 0.7 }, { speed: 1.4, intensity: 1.25 }, { brightness: 1.15 }];
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s/])(\S)/g, (_m, a: string, b: string) => a + b.toUpperCase());

function makeVariants(perCat = 210): LoopDef[] {
  const out: LoopDef[] = [];
  const P = LOOP_PALETTES.length;
  // Typography: each engine with a phrase and colours (16 engines × 60 phrases gives 240 different pairs).
  // (Only the first 16 styles here, so these ids never change.)
  const allEngines = LOOP_LIST.filter((l) => l.cat === 'Typography');
  const engines = allEngines.slice(0, 16);
  const n = Math.min(240, engines.length * LOOP_PHRASES.length);
  for (let i = 0; i < n; i++) {
    const e = engines[i % engines.length]!;
    const phrase = LOOP_PHRASES[(i * 7) % LOOP_PHRASES.length]!;
    const [, main, accent, bg] = LOOP_PALETTES[(i * 5 + Math.floor(i / engines.length)) % P]!;
    out.push({ ...e, id: `${e.id}~${slug(phrase)}`, base: e.id, name: `${e.name} · ${titleCase(phrase)}`, defaults: { main, accent, bg, text: phrase } });
  }
  // The newer styles (concerts, fire, events, worship, praise): each version has its own phrase,
  // a colour set that suits the style, and its own pace, so no two look the same. 1000 typography in all.
  const fresh = allEngines.slice(16);
  const phrases = [...LOOP_PHRASES_MORE, ...LOOP_PHRASES];
  const room = 1000 - allEngines.length - n;
  const seen = new Set(out.map((l) => l.id));
  for (let i = 0; fresh.length && out.length - n < room && i < room * 4; i++) {
    const e = fresh[i % fresh.length]!, r = Math.floor(i / fresh.length), j = fresh.indexOf(e);
    const phrase = phrases[(r * 17 + j * 29) % phrases.length]!;
    const pals = TYPO_PALETTES[e.id] ?? LOOP_PALETTES.map((x) => x[0]);
    const pn = pals[(r * 3 + j) % pals.length]!;
    const [, main, accent, bg] = LOOP_PALETTES.find((x) => x[0] === pn) ?? LOOP_PALETTES[0]!;
    const mood = TYPO_MOODS[(r + j) % TYPO_MOODS.length]!;
    const id = `${e.id}~${slug(phrase)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ ...e, id, base: e.id, name: `${e.name} · ${titleCase(phrase)}`, defaults: { main, accent, bg, text: phrase }, tune: { ...mood, seed: 1 + ((r * 7 + j) % 9) } });
  }
  // Everything else: colours × moods.
  for (const cat of LOOP_CATEGORIES) {
    if (cat === 'Typography') continue;
    const bases = LOOP_LIST.filter((l) => l.cat === cat);
    if (!bases.length) continue;
    const max = Math.min(perCat, bases.length * P * MOODS.length);
    for (let i = 0; i < max; i++) {
      const b = bases[i % bases.length]!;
      const r = Math.floor(i / bases.length);
      const [pn, main, accent, bg] = LOOP_PALETTES[(r + bases.indexOf(b) * 11) % P]!;
      const mood = MOODS[Math.floor(r / P) % MOODS.length]!;
      // Loops on a light background keep it (and their dark text); only the colours on top change.
      const d = b.ink ? { main, accent, bg: b.defaults.bg } : { main, accent, bg };
      out.push({
        ...b, id: `${b.id}~${slug(pn)}${mood.key ? `-${mood.key}` : ''}`, base: b.id,
        name: `${b.name} · ${pn}${mood.label ? ` ${mood.label}` : ''}`, defaults: { ...d, text: b.defaults.text }, tune: mood.tune,
      });
    }
  }
  return out;
}

export const LOOPS: LoopDef[] = [...LOOP_LIST, ...makeVariants()];
const byId = new Map(LOOPS.map((l) => [l.id, l]));
export const loopById = (id: string) => byId.get(id) ?? byId.get(id.split('~')[0]!) ?? LOOPS[0]!;
/** How many loops each category has (for the filter chips). */
export const loopCount = (cat: string) => (cat === 'All' ? LOOPS.length : LOOPS.filter((l) => l.cat === cat).length);

export function defaultParams(id: string): LoopParams {
  const l = loopById(id);
  const d = l.defaults;
  return { main: d.main, accent: d.accent, bg: d.bg, text: d.text, speed: 1, intensity: 1, brightness: 1, vignette: 0.5, seed: 1, ...l.tune };
}

/** Brightness and dark edges, on top of any loop. */
function finish(ctx: Ctx, w: number, h: number, p: LoopParams) {
  if (p.brightness < 1) fill(ctx, w, h, `rgba(0,0,0,${Math.min(0.85, 1 - p.brightness)})`);
  else if (p.brightness > 1) {
    ctx.globalCompositeOperation = 'screen';
    fill(ctx, w, h, `rgba(255,255,255,${Math.min(0.6, (p.brightness - 1) * 0.45)})`);
    ctx.globalCompositeOperation = 'source-over';
  }
  if (p.vignette > 0) {
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) / 1.7);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${p.vignette * 0.85})`);
    fill(ctx, w, h, g as unknown as string);
  }
}

/** A running loop on one canvas. Call draw(seconds) each frame; call setParams when settings change. */
export function makeLoopRenderer(id: string, canvas: HTMLCanvasElement, params: LoopParams) {
  const def = loopById(id);
  const ctx = canvas.getContext('2d')!;
  let p = params;
  let state: unknown = null;
  let key = '';
  const bakeKey = (q: LoopParams) => `${canvas.width}x${canvas.height}|${q.seed}|${q.main}|${q.accent}|${q.bg}|${q.text ?? ''}`;
  const ensure = () => {
    const k = bakeKey(p);
    if (k !== key) {
      key = k;
      state = def.init(canvas.width, canvas.height, rng(p.seed * 1013 + id.length), p);
    }
  };
  return {
    setParams: (q: LoopParams) => { p = q; },
    draw: (seconds: number) => {
      ensure();
      const w = canvas.width, h = canvas.height;
      ctx.save();
      def.frame(ctx, w, h, seconds * p.speed, p, state);
      ctx.restore();
      finish(ctx, w, h, p);
    },
  };
}

const stills = new Map<string, string>();
/** One still frame as an image (thumbnails, PowerPoint, phones that don't animate). */
export function renderLoopStill(id: string, params: LoopParams, width = 640): string {
  const key = `${id}@${width}:${JSON.stringify(params)}`;
  const hit = stills.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = width;
  c.height = Math.round((width * 9) / 16);
  makeLoopRenderer(id, c, params).draw(4);
  const url = c.toDataURL('image/jpeg', width >= 1280 ? 0.9 : 0.8);
  if (stills.size > 600) stills.delete(stills.keys().next().value!);
  stills.set(key, url);
  return url;
}

/** Record the loop as a .webm video (real time: a 20 s loop takes 20 s). */
export async function exportLoopVideo(id: string, params: LoopParams, seconds: number, onProgress?: (f: number) => void, width = 1920): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = Math.round((width * 9) / 16);
  const r = makeLoopRenderer(id, c, params);
  r.draw(0);
  const stream = c.captureStream(30);
  const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  if (!type) throw new Error('This browser can’t record video. Try Chrome or Edge.');
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<Blob>((res) => (rec.onstop = () => res(new Blob(chunks, { type: 'video/webm' }))));
  rec.start(500);
  const start = performance.now();
  await new Promise<void>((res) => {
    const tick = () => {
      const s = (performance.now() - start) / 1000;
      r.draw(s);
      onProgress?.(Math.min(1, s / seconds));
      if (s >= seconds) res();
      else setTimeout(tick, 1000 / 30);
    };
    tick();
  });
  rec.stop();
  return done;
}
