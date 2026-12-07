/**
 * Built-in artistic slide backgrounds, drawn with <canvas> (no image files → works offline,
 * stays tiny, and exports to PowerPoint as real images). Each design is deterministic.
 */

import { LOOP_PALETTES, cross as crossShape, dove, heart, ridge, star } from './loops';

export interface Design {
  id: string;
  name: string;
  /** Library group (the built-in originals have none: “Classic”). */
  cat?: string;
  /** Text colour that reads best on this design. */
  text: string;
  /** Static background (also the base layer of live designs). */
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, rnd: () => number) => void;
  /** Live (moving) layer drawn on top of `draw`, on a transparent canvas. */
  live?: LiveLayer;
}

export interface LiveLayer {
  init: (w: number, h: number, rnd: () => number) => unknown;
  /** t = seconds since start. Clear is done by the caller. */
  frame: (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, state: unknown) => void;
}

/** Small deterministic PRNG so a design always looks the same. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lin = (ctx: CanvasRenderingContext2D, w: number, h: number, stops: [number, string][], angle = 90) => {
  const a = (angle * Math.PI) / 180;
  const cx = w / 2, cy = h / 2, r = Math.hypot(w, h) / 2;
  const g = ctx.createLinearGradient(cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
};

const blob = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha = 1) => {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
};

const vignette = (ctx: CanvasRenderingContext2D, w: number, h: number, strength = 0.55) => {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) / 1.6);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
};

const grain = (ctx: CanvasRenderingContext2D, w: number, h: number, rnd: () => number, amount = 0.04) => {
  const n = Math.floor((w * h) / 900);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${amount})` : `rgba(0,0,0,${amount})`;
    ctx.fillRect(rnd() * w, rnd() * h, 1.5, 1.5);
  }
};

export const DESIGNS: Design[] = [
  {
    id: 'aurora', name: 'Aurora', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#060b1d'], [1, '#0d1530']]);
      c.globalCompositeOperation = 'screen';
      blob(c, w * 0.2, h * 0.3, w * 0.55, '#14b8a6', 0.55);
      blob(c, w * 0.75, h * 0.25, w * 0.5, '#7c3aed', 0.6);
      blob(c, w * 0.55, h * 0.9, w * 0.5, '#e0b15a', 0.35);
      c.globalCompositeOperation = 'source-over';
      vignette(c, w, h, 0.5);
      grain(c, w, h, r, 0.03);
    },
  },
  {
    id: 'light-rays', name: 'Light Rays', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#0b1a3a'], [1, '#03060f']]);
      c.save();
      c.translate(w / 2, -h * 0.15);
      for (let i = 0; i < 14; i++) {
        const a = (-0.9 + (i / 13) * 1.8) + (r() - 0.5) * 0.06;
        const spread = 0.035 + r() * 0.05;
        const g = c.createLinearGradient(0, 0, 0, h * 1.3);
        g.addColorStop(0, `rgba(255,236,190,${0.18 + r() * 0.12})`);
        g.addColorStop(1, 'rgba(255,236,190,0)');
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(Math.sin(a - spread) * h * 1.4, Math.cos(a - spread) * h * 1.4);
        c.lineTo(Math.sin(a + spread) * h * 1.4, Math.cos(a + spread) * h * 1.4);
        c.closePath();
        c.fill();
      }
      c.restore();
      blob(c, w / 2, 0, w * 0.35, 'rgba(255,230,170,0.7)', 0.8);
      vignette(c, w, h, 0.45);
    },
  },
  {
    id: 'sunrise', name: 'Sunrise', text: '#FFFFFF',
    draw: (c, w, h) => {
      lin(c, w, h, [[0, '#1b1446'], [0.45, '#7a2e6e'], [0.75, '#e2734a'], [1, '#f6c66b']]);
      blob(c, w * 0.5, h * 0.86, w * 0.32, 'rgba(255,220,150,0.95)', 0.9);
      const hill = (y: number, amp: number, color: string, phase: number) => {
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(0, h);
        for (let x = 0; x <= w; x += 20) c.lineTo(x, y + Math.sin(x / w * Math.PI * 2 + phase) * amp + Math.sin(x / w * 7 + phase) * amp * 0.3);
        c.lineTo(w, h);
        c.fill();
      };
      hill(h * 0.86, h * 0.04, 'rgba(60,20,50,0.75)', 0.4);
      hill(h * 0.93, h * 0.035, 'rgba(25,10,30,0.92)', 2.1);
    },
  },
  {
    id: 'starry', name: 'Starry Night', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#020617'], [1, '#111a3a']]);
      c.save();
      c.translate(w / 2, h / 2);
      c.rotate(-0.35);
      const band = c.createLinearGradient(0, -h * 0.3, 0, h * 0.3);
      band.addColorStop(0, 'rgba(120,140,255,0)');
      band.addColorStop(0.5, 'rgba(160,170,255,0.14)');
      band.addColorStop(1, 'rgba(120,140,255,0)');
      c.fillStyle = band;
      c.fillRect(-w, -h * 0.3, w * 2, h * 0.6);
      c.restore();
      for (let i = 0; i < (w * h) / 2600; i++) {
        const s = r() ** 3 * 2.4 + 0.4;
        c.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.65})`;
        c.beginPath();
        c.arc(r() * w, r() * h, s, 0, Math.PI * 2);
        c.fill();
      }
      vignette(c, w, h, 0.5);
    },
  },
  {
    id: 'bokeh', name: 'Bokeh', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#1a0f2e'], [1, '#3b1c4a']], 120);
      const colors = ['255,190,110', '255,140,160', '170,150,255', '255,230,170'];
      c.filter = `blur(${Math.round(w / 220)}px)`;
      for (let i = 0; i < 46; i++) {
        const rad = (0.02 + r() * 0.07) * w;
        c.fillStyle = `rgba(${colors[i % colors.length]},${0.08 + r() * 0.22})`;
        c.beginPath();
        c.arc(r() * w, r() * h, rad, 0, Math.PI * 2);
        c.fill();
      }
      c.filter = 'none';
      vignette(c, w, h, 0.45);
    },
  },
  {
    id: 'waves', name: 'Waves', text: '#FFFFFF',
    draw: (c, w, h) => {
      lin(c, w, h, [[0, '#041c32'], [1, '#04293a']]);
      for (let k = 0; k < 7; k++) {
        c.beginPath();
        const y0 = h * (0.45 + k * 0.08);
        c.moveTo(0, h);
        for (let x = 0; x <= w; x += 16) c.lineTo(x, y0 + Math.sin(x / w * Math.PI * (2 + k * 0.4) + k) * h * 0.05);
        c.lineTo(w, h);
        c.fillStyle = `rgba(${40 + k * 10},${150 + k * 12},${190 + k * 8},${0.1 + k * 0.03})`;
        c.fill();
      }
      blob(c, w * 0.8, h * 0.15, w * 0.3, 'rgba(120,220,255,0.35)');
      vignette(c, w, h, 0.4);
    },
  },
  {
    id: 'cross-glow', name: 'Cross', text: '#FFFFFF',
    draw: (c, w, h) => {
      lin(c, w, h, [[0, '#0b0b12'], [1, '#191326']]);
      blob(c, w / 2, h * 0.45, h * 0.75, 'rgba(224,177,90,0.35)');
      const cw = h * 0.035, ch = h * 0.7;
      c.save();
      c.shadowColor = 'rgba(255,214,140,0.9)';
      c.shadowBlur = h * 0.08;
      c.fillStyle = 'rgba(255,226,170,0.16)';
      c.fillRect(w / 2 - cw / 2, h * 0.1, cw, ch);
      c.fillRect(w / 2 - ch * 0.28, h * 0.27, ch * 0.56, cw);
      c.restore();
      vignette(c, w, h, 0.6);
    },
  },
  {
    id: 'mosaic', name: 'Stained Glass', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      const palette = ['#7c2d12', '#1e3a8a', '#065f46', '#7e22ce', '#b45309', '#0e7490', '#9f1239'];
      const size = w / 14;
      for (let y = -1; y < h / size + 1; y++) {
        for (let x = -1; x < w / size + 1; x++) {
          const pts = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map(([px, py]) => [px! * size + (r() - 0.5) * size * 0.5, py! * size + (r() - 0.5) * size * 0.5]);
          for (const tri of [[0, 1, 2], [0, 2, 3]]) {
            c.beginPath();
            tri.forEach((i, k) => (k ? c.lineTo(pts[i]![0]!, pts[i]![1]!) : c.moveTo(pts[i]![0]!, pts[i]![1]!)));
            c.closePath();
            c.fillStyle = palette[Math.floor(r() * palette.length)]!;
            c.fill();
            c.strokeStyle = 'rgba(10,10,10,0.85)';
            c.lineWidth = w / 500;
            c.stroke();
          }
        }
      }
      blob(c, w / 2, h / 2, w * 0.6, 'rgba(255,240,200,0.25)');
      c.fillStyle = 'rgba(0,0,0,0.45)';
      c.fillRect(0, 0, w, h);
      vignette(c, w, h, 0.5);
    },
  },
  {
    id: 'forest-mist', name: 'Forest Mist', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#a7c4b5'], [0.5, '#3f6b5a'], [1, '#0f2a22']]);
      for (let layer = 0; layer < 4; layer++) {
        c.fillStyle = `rgba(${15 + layer * 8},${45 + layer * 10},${35 + layer * 8},${0.5 + layer * 0.15})`;
        const base = h * (0.55 + layer * 0.12);
        c.beginPath();
        c.moveTo(0, h);
        for (let x = 0; x <= w; x += w / 60) {
          const tree = (r() * 0.6 + 0.4) * h * (0.18 - layer * 0.025);
          c.lineTo(x, base - tree);
          c.lineTo(x + w / 120, base);
        }
        c.lineTo(w, h);
        c.fill();
        c.fillStyle = 'rgba(220,235,228,0.12)';
        c.fillRect(0, base - h * 0.05, w, h * 0.08);
      }
      vignette(c, w, h, 0.35);
    },
  },
  {
    id: 'royal', name: 'Royal Gold', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#1a0b3b'], [0.6, '#3b1a66'], [1, '#7a5a1c']], 140);
      for (let i = 0; i < 90; i++) {
        const x = r() * w, y = r() * h, s = r() * w * 0.004 + 1;
        blob(c, x, y, s * 6, 'rgba(255,215,130,0.9)', r() * 0.35);
      }
      vignette(c, w, h, 0.45);
    },
  },
  {
    id: 'rose', name: 'Rose Mesh', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#4a1d3f'], [1, '#2a1033']]);
      c.globalCompositeOperation = 'screen';
      blob(c, w * 0.15, h * 0.2, w * 0.5, '#f472b6', 0.55);
      blob(c, w * 0.85, h * 0.7, w * 0.55, '#fb923c', 0.45);
      blob(c, w * 0.6, h * 0.1, w * 0.35, '#c084fc', 0.4);
      c.globalCompositeOperation = 'source-over';
      vignette(c, w, h, 0.4);
      grain(c, w, h, r, 0.03);
    },
  },
  {
    id: 'deep-ocean', name: 'Deep Ocean', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#0a4d68'], [1, '#021526']]);
      c.strokeStyle = 'rgba(150,230,255,0.07)';
      c.lineWidth = w / 600;
      for (let i = 0; i < 40; i++) {
        c.beginPath();
        let x = r() * w, y = r() * h * 0.6;
        c.moveTo(x, y);
        for (let k = 0; k < 6; k++) {
          x += (r() - 0.5) * w * 0.15;
          y += r() * h * 0.08;
          c.quadraticCurveTo(x + (r() - 0.5) * 80, y - 30, x, y);
        }
        c.stroke();
      }
      blob(c, w * 0.5, -h * 0.1, w * 0.6, 'rgba(160,235,255,0.4)');
      vignette(c, w, h, 0.5);
    },
  },
  {
    id: 'charcoal', name: 'Charcoal', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#26272b'], [1, '#121316']], 135);
      grain(c, w, h, r, 0.05);
      vignette(c, w, h, 0.55);
    },
  },
  {
    id: 'paper', name: 'Cream Paper', text: '#2A2118',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#fbf6ea'], [1, '#efe3c8']], 120);
      grain(c, w, h, r, 0.035);
      const g = c.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.75);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(120,80,20,0.18)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    },
  },
];

// ---------------------------------------------------------------- glow sprites (fast particles)

const sprites = new Map<string, HTMLCanvasElement>();
/** A soft round glow, pre-rendered once per colour and stamped with drawImage (fast enough for hundreds of particles). */
function sprite(rgb: string): HTMLCanvasElement {
  let s = sprites.get(rgb);
  if (!s) {
    s = document.createElement('canvas');
    s.width = s.height = 64;
    const c = s.getContext('2d')!;
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, `rgba(${rgb},1)`);
    g.addColorStop(0.25, `rgba(${rgb},0.65)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    sprites.set(rgb, s);
  }
  return s;
}
const stamp = (c: CanvasRenderingContext2D, rgb: string, x: number, y: number, r: number, a: number) => {
  c.globalAlpha = Math.max(0, Math.min(1, a));
  c.drawImage(sprite(rgb), x - r, y - r, r * 2, r * 2);
  c.globalAlpha = 1;
};

const cross = (c: CanvasRenderingContext2D, cx: number, top: number, height: number, color: string, glow = 0, glowColor = color) => {
  const bw = height * 0.075;
  const arm = height * 0.62;
  c.save();
  if (glow) {
    c.shadowColor = glowColor;
    c.shadowBlur = glow;
  }
  c.fillStyle = color;
  c.fillRect(cx - bw / 2, top, bw, height);
  c.fillRect(cx - arm / 2, top + height * 0.24, arm, bw);
  c.restore();
};

/** Crowd silhouette with raised hands along the bottom edge. */
const crowd = (c: CanvasRenderingContext2D, w: number, h: number, rnd: () => number, color: string, density = 1) => {
  c.fillStyle = color;
  c.strokeStyle = color;
  c.lineCap = 'round';
  const n = Math.round(18 * density);
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5 + (rnd() - 0.5) * 0.6) * (w / n);
    const headY = h * (0.86 + rnd() * 0.06);
    const r = h * (0.03 + rnd() * 0.012);
    c.beginPath();
    c.arc(x, headY, r, 0, Math.PI * 2);
    c.fill();
    c.fillRect(x - r * 1.6, headY + r * 0.8, r * 3.2, h);
    if (rnd() < 0.7) {
      c.lineWidth = r * 0.55;
      for (const side of [-1, 1]) {
        if (rnd() < 0.35) continue;
        const handX = x + side * r * (1.6 + rnd() * 1.6);
        const handY = headY - r * (3.4 + rnd() * 2.4);
        c.beginPath();
        c.moveTo(x + side * r * 1.2, headY + r);
        c.lineTo(handX, handY);
        c.stroke();
        c.beginPath();
        c.ellipse(handX, handY - r * 0.45, r * 0.42, r * 0.7, side * 0.3, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
};

type P = { x: number; y: number; vx: number; vy: number; r: number; a: number; ph: number; c: string };
const particles = (n: number, w: number, h: number, rnd: () => number, make: (rnd: () => number) => Partial<P>): P[] =>
  Array.from({ length: n }, () => ({ x: rnd() * w, y: rnd() * h, vx: 0, vy: 0, r: 2, a: 1, ph: rnd() * 6.28, c: '255,210,120', ...make(rnd) }));

// ---------------------------------------------------------------- more designs (inspired by worship-slide styles; all original drawings)

DESIGNS.push(
  {
    id: 'blue-bokeh-cross', name: 'Blue Bokeh Cross', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#04122a'], [1, '#020814']], 120);
      for (let i = 0; i < 40; i++) stamp(c, r() < 0.8 ? '40,110,220' : '30,170,200', r() * w, r() * h, w * (0.04 + r() * 0.08), 0.15 + r() * 0.3);
      cross(c, w * 0.5, h * 0.16, h * 0.68, 'rgba(5,20,40,0.85)');
      vignette(c, w, h, 0.55);
    },
  },
  {
    id: 'golden-stage', name: 'Golden Stage', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#000000'], [1, '#120c02']]);
      for (let i = 0; i < 26; i++) {
        const x = r() * w, bw = w * (0.004 + r() * 0.02);
        const g = c.createLinearGradient(0, 0, 0, h * 0.8);
        g.addColorStop(0, 'rgba(230,180,60,0)');
        g.addColorStop(0.4, `rgba(230,180,60,${0.05 + r() * 0.12})`);
        g.addColorStop(1, 'rgba(230,180,60,0)');
        c.fillStyle = g;
        c.fillRect(x, h * 0.05, bw, h * 0.75);
      }
      c.save();
      c.scale(1, 0.22);
      stamp(c, '255,205,90', w / 2, (h * 0.8) / 0.22, w * 0.42, 0.9);
      c.restore();
      for (let i = 0; i < 1400; i++) {
        const y = h * (0.62 + r() ** 2 * 0.38), x = w / 2 + (r() - 0.5) * w * (0.4 + (y / h - 0.6) * 2);
        c.fillStyle = `rgba(255,${190 + r() * 50},${70 + r() * 60},${0.3 + r() * 0.7})`;
        c.fillRect(x, y, 1.5 + r() * 2, 1.5 + r() * 2);
      }
      for (let i = 0; i < 500; i++) {
        c.fillStyle = `rgba(255,210,110,${0.2 + r() * 0.6})`;
        c.fillRect(w * (0.15 + r() * 0.7), h * (0.08 + r() ** 2 * 0.25), 1.5 + r() * 1.5, 1.5 + r() * 1.5);
      }
    },
    live: {
      init: (w, h, rnd) => particles(220, w, h, rnd, (q) => ({ vy: 8 + q() * 28, vx: (q() - 0.5) * 6, r: 1 + q() * 3, a: 0.4 + q() * 0.6, c: q() < 0.7 ? '255,205,95' : '255,235,170' })),
      frame: (c, w, h, t, s) => {
        for (const p of s as P[]) {
          const y = (p.y + p.vy * t) % h;
          const x = (p.x + p.vx * t + Math.sin(t * 0.6 + p.ph) * 6 + w) % w;
          stamp(c, p.c, x, y, p.r * 3, p.a * (0.55 + 0.45 * Math.sin(t * 2 + p.ph)));
        }
      },
    },
  },
  {
    id: 'embers', name: 'Fire & Embers', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      c.fillStyle = '#050201';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) stamp(c, i % 2 ? '255,120,20' : '255,170,60', w * (0.15 + r() * 0.7), h * (1 + r() * 0.1), w * (0.12 + r() * 0.12), 0.45);
      c.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 7; k++) {
        c.beginPath();
        const x0 = w * (0.1 + r() * 0.8);
        c.moveTo(x0, h);
        for (let y = h; y > h * (0.45 + r() * 0.3); y -= h / 40) c.lineTo(x0 + Math.sin(y / (h * 0.06) + k) * w * 0.02, y);
        c.strokeStyle = 'rgba(255,140,40,0.12)';
        c.lineWidth = w * 0.03;
        c.stroke();
      }
      c.globalCompositeOperation = 'source-over';
    },
    live: {
      init: (w, h, rnd) => particles(160, w, h, rnd, (q) => ({ vy: -(25 + q() * 70), vx: (q() - 0.5) * 20, r: 1 + q() * 2.4, a: 0.5 + q() * 0.5, c: q() < 0.6 ? '255,150,40' : '255,200,90' })),
      frame: (c, w, h, t, s) => {
        c.globalCompositeOperation = 'lighter';
        for (const p of s as P[]) {
          // Rise from the bottom, loop, and fade out towards the top.
          const y = h - ((h - p.y + -p.vy * t) % (h * 1.1));
          const x = (((p.x + p.vx * t + Math.sin(t * 1.5 + p.ph) * 14) % w) + w) % w;
          const fade = Math.max(0, Math.min(1, y / (h * 0.6)));
          stamp(c, p.c, x, y, p.r * 3, p.a * fade * (0.6 + 0.4 * Math.sin(t * 6 + p.ph)));
        }
        c.globalCompositeOperation = 'source-over';
      },
    },
  },
  {
    id: 'gold-rain', name: 'Gold Rain', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#3a2408'], [1, '#120a02']]);
      stamp(c, '255,190,90', w * 0.5, -h * 0.1, w * 0.5, 0.35);
      for (let i = 0; i < 140; i++) {
        c.fillStyle = `rgba(255,220,150,${0.3 + r() * 0.6})`;
        c.fillRect(r() * w, r() * h, 1.5, 1.5);
      }
    },
    live: {
      init: (w, h, rnd) => particles(34, w, h, rnd, (q) => ({ vy: 40 + q() * 90, r: h * (0.06 + q() * 0.22), a: 0.35 + q() * 0.5 })),
      frame: (c, w, h, t, s) => {
        for (const p of s as P[]) {
          const y = ((p.y + p.vy * t) % (h + p.r)) - p.r;
          const g = c.createLinearGradient(0, y, 0, y + p.r);
          g.addColorStop(0, 'rgba(255,215,140,0)');
          g.addColorStop(1, `rgba(255,225,160,${p.a})`);
          c.fillStyle = g;
          c.fillRect(p.x, y, 1.6, p.r);
          stamp(c, '255,230,170', p.x + 0.8, y + p.r, 4, p.a);
        }
      },
    },
  },
  {
    id: 'parchment-crosses', name: 'Three Crosses', text: '#3A1F0A',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#e9b47a'], [1, '#c98546']], 135);
      stamp(c, '255,235,200', w * 0.65, h * 0.4, w * 0.45, 0.55);
      grain(c, w, h, r, 0.05);
      const g = c.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.7);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(90,40,10,0.35)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      cross(c, w * 0.21, h * 0.33, h * 0.75, 'rgba(70,45,30,0.75)');
      cross(c, w * 0.09, h * 0.55, h * 0.5, 'rgba(70,45,30,0.7)');
      cross(c, w * 0.31, h * 0.68, h * 0.38, 'rgba(70,45,30,0.7)');
    },
  },
  {
    id: 'stone-cross', name: 'Light on Stone', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#3a3125'], [1, '#14110c']], 120);
      for (let i = 0; i < 900; i++) {
        c.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '180,150,110'},${r() * 0.12})`;
        const s = w * (0.004 + r() * 0.03);
        c.fillRect(r() * w, r() * h, s, s * (0.4 + r()));
      }
      vignette(c, w, h, 0.6);
      const x = w * 0.78, top = h * 0.12, len = h * 0.72;
      stamp(c, '255,200,90', x, top + len * 0.26, h * 0.35, 0.55);
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (const [wd, a] of [[w * 0.012, 0.25], [w * 0.004, 0.9]] as const) {
        c.fillStyle = `rgba(255,215,130,${a})`;
        c.fillRect(x - wd / 2, top, wd, len);
        c.fillRect(x - len * 0.16, top + len * 0.26 - wd / 2, len * 0.32, wd);
      }
      c.restore();
    },
  },
  {
    id: 'heaven-rays', name: 'Heaven Rays', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#2a3a52'], [0.6, '#8a6a3a'], [1, '#1a1208']]);
      stamp(c, '255,230,160', w / 2, h * 0.05, w * 0.45, 0.9);
      crowd(c, w, h, r, 'rgba(15,10,5,0.92)', 1.2);
    },
    live: {
      init: (w, h, rnd) => ({
        rays: Array.from({ length: 16 }, () => ({ a: (rnd() - 0.5) * 1.5, s: 0.02 + rnd() * 0.05, o: 0.06 + rnd() * 0.12, ph: rnd() * 6 })),
        dust: particles(120, w, h, rnd, (q) => ({ vy: -(4 + q() * 10), vx: (q() - 0.5) * 6, r: 1 + q() * 2, a: 0.3 + q() * 0.6 })),
      }),
      frame: (c, w, h, t, s) => {
        const { rays, dust } = s as { rays: { a: number; s: number; o: number; ph: number }[]; dust: P[] };
        c.save();
        c.translate(w / 2, -h * 0.1);
        c.globalCompositeOperation = 'lighter';
        for (const ry of rays) {
          const a = ry.a + Math.sin(t * 0.25 + ry.ph) * 0.05;
          const g = c.createLinearGradient(0, 0, 0, h * 1.2);
          g.addColorStop(0, `rgba(255,235,180,${ry.o})`);
          g.addColorStop(1, 'rgba(255,235,180,0)');
          c.fillStyle = g;
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(Math.sin(a - ry.s) * h * 1.3, Math.cos(a - ry.s) * h * 1.3);
          c.lineTo(Math.sin(a + ry.s) * h * 1.3, Math.cos(a + ry.s) * h * 1.3);
          c.fill();
        }
        c.restore();
        for (const p of dust) {
          const y = (((p.y + p.vy * t) % h) + h) % h;
          stamp(c, '255,230,170', (p.x + p.vx * t + w) % w, y, p.r * 3, p.a * (0.5 + 0.5 * Math.sin(t + p.ph)));
        }
      },
    },
  },
  {
    id: 'purple-haze', name: 'Purple Haze', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#2a1450'], [1, '#6b3fa0']], 160);
      stamp(c, '255,220,120', w * 0.45, h * 0.2, w * 0.38, 0.75);
      for (let i = 0; i < 18; i++) stamp(c, '190,150,255', r() * w, r() * h, w * (0.05 + r() * 0.1), 0.18);
      vignette(c, w, h, 0.4);
    },
  },
  {
    id: 'red-glory', name: 'Red Glory', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#8a0f12'], [1, '#3a0406']], 120);
      c.save();
      c.translate(w * 0.08, h * 0.4);
      for (let i = 0; i < 30; i++) {
        const a = (i / 30) * Math.PI - Math.PI / 2;
        c.fillStyle = `rgba(255,120,90,${0.05 + r() * 0.06})`;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(Math.cos(a - 0.03) * w * 1.3, Math.sin(a - 0.03) * w * 1.3);
        c.lineTo(Math.cos(a + 0.03) * w * 1.3, Math.sin(a + 0.03) * w * 1.3);
        c.fill();
      }
      c.restore();
      for (let i = 0; i < 260; i++) stamp(c, '255,200,90', w * r() * 0.35, h * (0.15 + r() * 0.6), 2 + r() * 3, 0.3 + r() * 0.6);
      crowd(c, w, h, r, 'rgba(60,0,0,0.55)', 0.6);
      vignette(c, w, h, 0.45);
    },
  },
  {
    id: 'sunset-cross', name: 'Sunset Cross', text: '#3A2410',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#f3c48b'], [0.7, '#fbe2b8'], [1, '#c99b5c']]);
      for (let i = 0; i < 14; i++) stamp(c, '255,245,225', r() * w, h * (0.1 + r() * 0.45), w * (0.08 + r() * 0.12), 0.35);
      c.fillStyle = 'rgba(120,85,40,0.55)';
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += w / 160) c.lineTo(x, h * 0.84 - r() * h * 0.05);
      c.lineTo(w, h);
      c.fill();
      cross(c, w * 0.5, h * 0.52, h * 0.32, 'rgba(90,55,25,0.9)');
    },
  },
  {
    id: 'neon-chevrons', name: 'Neon Chevrons', text: '#FFFFFF',
    draw: (c, w, h) => {
      lin(c, w, h, [[0, '#14112a'], [1, '#1d1535']]);
      stamp(c, '200,70,90', w * 0.12, h * 0.8, w * 0.3, 0.45);
      c.lineWidth = w * 0.006;
      c.lineCap = 'round';
      const draw = (x: number, dir: 1 | -1, color: string) => {
        for (let k = 0; k < 3; k++) {
          const off = k * w * 0.014 * dir;
          c.strokeStyle = color;
          c.shadowColor = color;
          c.shadowBlur = w * 0.01;
          c.beginPath();
          c.moveTo(x + off - dir * w * 0.12, -h * 0.05);
          c.lineTo(x + off, h * 0.5);
          c.lineTo(x + off - dir * w * 0.12, h * 1.05);
          c.stroke();
        }
      };
      draw(w * 0.15, 1, '#5eead4');
      draw(w * 0.3, 1, '#a7f3d0');
      draw(w * 0.45, 1, '#e9d5ff');
      draw(w * 0.55, -1, '#e9d5ff');
      draw(w * 0.7, -1, '#f0abfc');
      draw(w * 0.85, -1, '#f472b6');
      c.shadowBlur = 0;
    },
  },
  {
    id: 'smoke-cross', name: 'Smoke & Cross', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#0b1220'], [1, '#1a0a0a']], 90);
      for (let i = 0; i < 60; i++) {
        const x = w * (0.3 + r() * 0.7), y = h * r();
        stamp(c, r() < 0.5 ? '235,120,60' : '255,180,120', x, y, w * (0.06 + r() * 0.12), 0.12);
      }
      for (let i = 0; i < 30; i++) stamp(c, '60,90,160', w * r() * 0.5, h * r(), w * (0.06 + r() * 0.1), 0.12);
      cross(c, w * 0.72, h * 0.12, h * 0.78, 'rgba(40,15,8,0.92)', w * 0.02, 'rgba(255,160,80,0.6)');
      vignette(c, w, h, 0.45);
    },
  },
  {
    id: 'amber-bokeh-cross', name: 'Amber Glow Cross', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      lin(c, w, h, [[0, '#2a1103'], [1, '#120601']], 120);
      for (let i = 0; i < 55; i++) stamp(c, r() < 0.6 ? '230,140,40' : '255,190,90', r() * w, r() * h, w * (0.02 + r() * 0.07), 0.15 + r() * 0.35);
      cross(c, w * 0.14, h * 0.1, h * 0.36, 'rgba(255,225,160,0.95)', w * 0.02, 'rgba(255,190,90,0.9)');
      vignette(c, w, h, 0.4);
    },
    live: {
      init: (w, h, rnd) => particles(26, w, h, rnd, (q) => ({ vx: (q() - 0.5) * 10, vy: (q() - 0.5) * 6, r: w * (0.015 + q() * 0.05), a: 0.12 + q() * 0.2, c: q() < 0.6 ? '230,140,40' : '255,200,110' })),
      frame: (c, w, h, t, s) => {
        for (const p of s as P[]) stamp(c, p.c, (p.x + p.vx * t + w * 2) % w, (p.y + p.vy * t + h * 2) % h, p.r, p.a * (0.7 + 0.3 * Math.sin(t * 0.8 + p.ph)));
      },
    },
  },
  {
    id: 'golden-path', name: 'Golden Path', text: '#FFFFFF',
    draw: (c, w, h, r) => {
      c.fillStyle = '#0c0703';
      c.fillRect(0, 0, w, h);
      stamp(c, '255,180,60', w * 0.8, 0, w * 0.22, 0.9);
      const g = c.createLinearGradient(w * 0.8, 0, w * 0.8, h * 0.4);
      g.addColorStop(0, 'rgba(255,200,100,0.5)');
      g.addColorStop(1, 'rgba(255,200,100,0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(w * 0.78, 0);
      c.lineTo(w * 0.82, 0);
      c.lineTo(w * 0.86, h * 0.4);
      c.lineTo(w * 0.74, h * 0.4);
      c.fill();
      c.beginPath();
      for (let k = 0; k <= 60; k++) {
        const tt = k / 60;
        const y = h * (0.32 + tt * 0.68);
        const x = w * (0.8 - tt * 0.08) + Math.sin(tt * 9) * w * 0.06 * tt;
        k ? c.lineTo(x, y) : c.moveTo(x, y);
      }
      c.strokeStyle = 'rgba(255,200,110,0.85)';
      c.lineWidth = w * 0.01;
      c.shadowColor = 'rgba(255,180,80,0.9)';
      c.shadowBlur = w * 0.02;
      c.stroke();
      c.shadowBlur = 0;
      vignette(c, w, h, 0.3);
      grain(c, w, h, r, 0.02);
    },
  },
  {
    id: 'twinkle-night', name: 'Twinkling Night', text: '#FFFFFF',
    draw: (c, w, h) => {
      lin(c, w, h, [[0, '#06132e'], [0.7, '#123a5a'], [1, '#1f5a3a']]);
      for (let i = 0; i < 6; i++) stamp(c, '220,235,255', w * (0.1 + i * 0.17), h * 0.3, w * 0.14, 0.12);
      c.fillStyle = '#163d22';
      c.beginPath();
      c.moveTo(0, h);
      c.lineTo(0, h * 0.82);
      c.quadraticCurveTo(w * 0.5, h * 0.7, w, h * 0.78);
      c.lineTo(w, h);
      c.fill();
    },
    live: {
      init: (w, h, rnd) => particles(220, w, h * 0.7, rnd, (q) => ({ r: 0.6 + q() ** 3 * 2.2, a: 0.4 + q() * 0.6 })),
      frame: (c, _w, _h, t, s) => {
        for (const p of s as P[]) stamp(c, '255,255,255', p.x, p.y, p.r * 2.5, p.a * (0.5 + 0.5 * Math.sin(t * (1 + p.ph * 0.3) + p.ph)));
      },
    },
  },
);

// ------------------------------------------------------------------ the looks library
// Hundreds of ready-made still backgrounds: a few drawings (cross, dove, crown, hills, waves,
// patterns…) in many colour sets. All drawn here, so they work offline.

export const LOOK_CATEGORIES = ['Worship', 'Creation', 'Patterns', 'Gradients', 'Words', 'Events', 'Classic'] as const;

const hx = (hex: string, a = 1) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
const mixHex = (a: string, b: string, t: number) => {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
};
type Pal = { m: string; a: string; b: string };
const glowAt = (c: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, al: number) => blob(c, x, y, r, hx(col, 1), al);
const LOOK_WORDS = ['GRACE', 'HOLY', 'FAITH', 'HOPE', 'LOVE', 'PEACE', 'JOY', 'AMEN', 'GLORY', 'WORTHY', 'BLESSED', 'REJOICE', 'PURIHIN', 'BANAL', 'HOSANNA', 'SHALOM', 'MERCY', 'PRAISE', 'SELAH', 'ABBA'];

const LOOK_STYLES: { id: string; name: string; cat: (typeof LOOK_CATEGORIES)[number]; draw: (c: CanvasRenderingContext2D, w: number, h: number, r: () => number, p: Pal, k: number) => void }[] = [
  {
    id: 'cross-glow', name: 'Cross of Light', cat: 'Worship',
    draw: (c, w, h, _r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.35)]]);
      c.globalCompositeOperation = 'screen';
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        c.fillStyle = hx(p.a, 0.05);
        c.beginPath();
        c.moveTo(w / 2, h * 0.48);
        c.lineTo(w / 2 + Math.cos(a - 0.06) * w, h * 0.48 + Math.sin(a - 0.06) * w);
        c.lineTo(w / 2 + Math.cos(a + 0.06) * w, h * 0.48 + Math.sin(a + 0.06) * w);
        c.fill();
      }
      glowAt(c, w / 2, h * 0.45, h * 0.6, p.m, 0.6);
      glowAt(c, w / 2, h * 0.45, h * 0.2, p.a, 0.9);
      c.globalCompositeOperation = 'source-over';
      c.shadowColor = hx(p.a, 0.9);
      c.shadowBlur = h * 0.06;
      c.fillStyle = hx(mixHex(p.a, '#ffffff', 0.6), 0.95);
      crossShape(c, w / 2, h * 0.82, h * 0.6);
      c.shadowBlur = 0;
      vignette(c, w, h, 0.5);
    },
  },
  {
    id: 'dove-halo', name: 'Dove', cat: 'Worship',
    draw: (c, w, h, _r, p) => {
      lin(c, w, h, [[0, mixHex(p.b, p.m, 0.4)], [1, p.b]], 120);
      c.globalCompositeOperation = 'screen';
      glowAt(c, w * 0.5, h * 0.42, h * 0.55, p.a, 0.6);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = hx('#ffffff', 0.92);
      c.shadowColor = hx(p.a, 0.8);
      c.shadowBlur = h * 0.05;
      dove(c, w * 0.5, h * 0.44, h * 0.22, 0.8);
      c.shadowBlur = 0;
      vignette(c, w, h, 0.45);
    },
  },
  {
    id: 'crown', name: 'Crown', cat: 'Worship',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.3)]]);
      c.globalCompositeOperation = 'screen';
      glowAt(c, w / 2, h * 0.45, h * 0.5, p.m, 0.55);
      for (let i = 0; i < 40; i++) glowAt(c, r() * w, r() * h, h * 0.01, p.a, 0.8);
      c.globalCompositeOperation = 'source-over';
      const s = h * 0.32, x = w / 2 - s, y = h * 0.6;
      const g = c.createLinearGradient(0, y - s, 0, y);
      g.addColorStop(0, mixHex(p.a, '#ffffff', 0.4));
      g.addColorStop(1, p.m);
      c.fillStyle = g;
      c.shadowColor = hx(p.m, 0.8);
      c.shadowBlur = h * 0.05;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x, y - s * 0.75);
      c.lineTo(x + s * 0.5, y - s * 0.35);
      c.lineTo(x + s, y - s);
      c.lineTo(x + s * 1.5, y - s * 0.35);
      c.lineTo(x + s * 2, y - s * 0.75);
      c.lineTo(x + s * 2, y);
      c.closePath();
      c.fill();
      c.fillRect(x, y + s * 0.06, s * 2, s * 0.16);
      c.shadowBlur = 0;
      vignette(c, w, h, 0.5);
    },
  },
  {
    id: 'heaven-rays', name: 'Heaven Rays', cat: 'Worship',
    draw: (c, w, h, _r, p) => {
      lin(c, w, h, [[0, mixHex(p.m, '#ffffff', 0.2)], [0.5, mixHex(p.b, p.m, 0.5)], [1, p.b]]);
      c.globalCompositeOperation = 'screen';
      for (let i = 0; i < 14; i++) {
        const x = w * (i / 13);
        const g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, hx(p.a, 0.22));
        g.addColorStop(1, hx(p.a, 0));
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(w / 2 - w * 0.02, -h * 0.05);
        c.lineTo(x - w * 0.03, h);
        c.lineTo(x + w * 0.03, h);
        c.lineTo(w / 2 + w * 0.02, -h * 0.05);
        c.fill();
      }
      glowAt(c, w / 2, 0, h * 0.5, '#ffffff', 0.7);
      c.globalCompositeOperation = 'source-over';
      vignette(c, w, h, 0.35);
    },
  },
  {
    id: 'calvary', name: 'Calvary Hill', cat: 'Worship',
    draw: (c, w, h, _r, p, k) => {
      lin(c, w, h, [[0, p.b], [0.6, mixHex(p.b, p.m, 0.6)], [1, mixHex(p.m, p.a, 0.5)]]);
      c.globalCompositeOperation = 'screen';
      glowAt(c, w / 2, h * 0.68, h * 0.55, p.a, 0.7);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = mixHex(p.b, '#000000', 0.5);
      ridge(c, w, h, h * 0.8, h * 0.08, 1.4, k, 3);
      c.beginPath();
      c.ellipse(w / 2, h * 0.86, w * 0.3, h * 0.13, 0, Math.PI, 0);
      c.fill();
      crossShape(c, w / 2, h * 0.75, h * 0.32);
      crossShape(c, w * 0.4, h * 0.79, h * 0.2);
      crossShape(c, w * 0.6, h * 0.79, h * 0.2);
    },
  },
  {
    id: 'pentecost', name: 'Pentecost Flames', cat: 'Worship',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.4)]]);
      c.globalCompositeOperation = 'screen';
      for (let i = 0; i < 9; i++) {
        const x = w * (0.1 + i * 0.1) + (r() - 0.5) * w * 0.04, y = h * (0.45 + r() * 0.3), s = h * (0.1 + r() * 0.1);
        glowAt(c, x, y - s * 0.3, s * 1.5, p.m, 0.5);
        const g = c.createLinearGradient(0, y - s, 0, y);
        g.addColorStop(0, hx(p.a, 0));
        g.addColorStop(0.5, hx(p.a, 0.9));
        g.addColorStop(1, hx(p.m, 0.9));
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(x, y - s * 1.3);
        c.bezierCurveTo(x + s * 0.5, y - s * 0.6, x + s * 0.45, y, x, y);
        c.bezierCurveTo(x - s * 0.45, y, x - s * 0.5, y - s * 0.6, x, y - s * 1.3);
        c.fill();
      }
      c.globalCompositeOperation = 'source-over';
      vignette(c, w, h, 0.5);
    },
  },
  {
    id: 'mountains', name: 'Mountains', cat: 'Creation',
    draw: (c, w, h, _r, p, k) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.m, p.a, 0.5)]]);
      c.globalCompositeOperation = 'screen';
      glowAt(c, w * 0.65, h * 0.5, h * 0.4, p.a, 0.6);
      c.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 5; i++) {
        c.fillStyle = mixHex(p.m, p.b, 0.3 + i * 0.16);
        ridge(c, w, h, h * (0.5 + i * 0.11), h * (0.2 - i * 0.03), 1.6 + i * 0.5, k + i, i * 7 + 1);
      }
    },
  },
  {
    id: 'waves', name: 'Still Waters', cat: 'Creation',
    draw: (c, w, h, _r, p, k) => {
      lin(c, w, h, [[0, mixHex(p.b, p.m, 0.3)], [1, p.b]]);
      c.globalCompositeOperation = 'screen';
      glowAt(c, w / 2, h * 0.25, h * 0.35, p.a, 0.6);
      c.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 7; i++) {
        c.fillStyle = hx(mixHex(p.m, p.b, 0.2 + i * 0.1), 0.65);
        c.beginPath();
        c.moveTo(0, h);
        for (let x = 0; x <= w + 8; x += w / 60) c.lineTo(x, h * (0.45 + i * 0.08) + Math.sin(x / w * (5 + i) + k + i) * h * 0.025);
        c.lineTo(w, h);
        c.fill();
      }
    },
  },
  {
    id: 'stars', name: 'Starry Host', cat: 'Creation',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.35)]]);
      c.globalCompositeOperation = 'screen';
      glowAt(c, w * (0.2 + r() * 0.6), h * (0.3 + r() * 0.4), w * 0.4, p.m, 0.45);
      glowAt(c, w * (0.2 + r() * 0.6), h * (0.3 + r() * 0.4), w * 0.3, p.a, 0.3);
      for (let i = 0; i < 380; i++) {
        c.fillStyle = hx('#ffffff', 0.3 + r() * 0.7);
        c.beginPath();
        c.arc(r() * w, r() * h, Math.max(0.5, r() ** 4 * h * 0.006), 0, 6.283);
        c.fill();
      }
      c.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'clouds', name: 'Glory Clouds', cat: 'Creation',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, mixHex(p.m, '#000000', 0.2)], [1, mixHex(p.m, '#ffffff', 0.35)]]);
      c.globalCompositeOperation = 'screen';
      glowAt(c, w * 0.5, h * 0.3, h * 0.45, p.a, 0.75);
      c.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 26; i++) {
        const x = r() * w, y = h * (0.35 + r() * 0.65), s = w * (0.06 + r() * 0.1);
        blob(c, x, y, s, 'rgba(255,255,255,1)', 0.45);
      }
    },
  },
  {
    id: 'lowpoly', name: 'Facets', cat: 'Patterns',
    draw: (c, w, h, r, p) => {
      const cols = 9, rows = 6, cw = w / cols, ch = h / rows;
      const pts: [number, number][][] = [];
      for (let j = 0; j <= rows; j++) { pts.push([]); for (let i = 0; i <= cols; i++) pts[j]!.push([i * cw + (i && i < cols ? (r() - 0.5) * cw * 0.6 : 0), j * ch + (j && j < rows ? (r() - 0.5) * ch * 0.6 : 0)]); }
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const [a, b, cc, d] = [pts[j]![i]!, pts[j]![i + 1]!, pts[j + 1]![i + 1]!, pts[j + 1]![i]!];
        for (const tri of [[a, b, cc], [a, cc, d]]) {
          const t = (tri[0]![0] + tri[0]![1]) / (w + h);
          c.fillStyle = mixHex(mixHex(p.b, p.m, t), p.a, r() * 0.25);
          c.beginPath();
          tri.forEach(([x, y]) => c.lineTo(x, y));
          c.fill();
        }
      }
      vignette(c, w, h, 0.45);
    },
  },
  {
    id: 'stained', name: 'Stained Glass', cat: 'Patterns',
    draw: (c, w, h, r, p) => {
      const cols = 12, rows = 7, cw = w / cols, ch = h / rows;
      const pal = [p.m, p.a, mixHex(p.m, p.a, 0.5), mixHex(p.m, '#ffffff', 0.3), mixHex(p.a, p.b, 0.4)];
      c.fillStyle = '#0a0a0a';
      c.fillRect(0, 0, w, h);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const x = i * cw, y = j * ch, half = r() > 0.5;
        for (let tIdx = 0; tIdx < 2; tIdx++) {
          c.fillStyle = hx(pal[Math.floor(r() * pal.length)]!, 0.85);
          c.beginPath();
          if (half === !tIdx) { c.moveTo(x, y); c.lineTo(x + cw, y); c.lineTo(x, y + ch); }
          else if (half) { c.moveTo(x + cw, y); c.lineTo(x + cw, y + ch); c.lineTo(x, y + ch); }
          else if (tIdx) { c.moveTo(x + cw, y); c.lineTo(x + cw, y + ch); c.lineTo(x, y + ch); }
          else { c.moveTo(x, y); c.lineTo(x + cw, y); c.lineTo(x, y + ch); }
          c.fill();
        }
      }
      c.strokeStyle = '#0d0d0d';
      c.lineWidth = Math.max(2, h * 0.008);
      for (let j = 0; j <= rows; j++) { c.beginPath(); c.moveTo(0, j * ch); c.lineTo(w, j * ch); c.stroke(); }
      for (let i = 0; i <= cols; i++) { c.beginPath(); c.moveTo(i * cw, 0); c.lineTo(i * cw, h); c.stroke(); }
      c.globalCompositeOperation = 'screen';
      glowAt(c, w / 2, h * 0.3, w * 0.5, '#ffffff', 0.35);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.fillRect(0, 0, w, h);
    },
  },
  {
    id: 'hex', name: 'Honeycomb', cat: 'Patterns',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.4)]], 135);
      const s = h * 0.07;
      c.lineWidth = Math.max(1, h * 0.003);
      for (let row = -1; row * s * 1.5 < h + s; row++) for (let col = -1; col * s * 1.732 < w + s; col++) {
        const x = col * s * 1.732 + (row % 2 ? s * 0.866 : 0), y = row * s * 1.5;
        const d = 1 - Math.hypot(x - w / 2, y - h / 2) / (w * 0.6);
        c.strokeStyle = hx(p.a, Math.max(0.04, d * 0.45));
        const lit = r() < 0.07;
        c.fillStyle = hx(p.m, 0.35);
        c.beginPath();
        for (let i = 0; i < 6; i++) c.lineTo(x + Math.cos(Math.PI / 6 + (i * Math.PI) / 3) * s * 0.95, y + Math.sin(Math.PI / 6 + (i * Math.PI) / 3) * s * 0.95);
        c.closePath();
        if (lit) c.fill();
        c.stroke();
      }
      vignette(c, w, h, 0.5);
    },
  },
  {
    id: 'rings', name: 'Ripples', cat: 'Patterns',
    draw: (c, w, h, _r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.3)]]);
      c.globalCompositeOperation = 'screen';
      glowAt(c, w / 2, h / 2, h * 0.4, p.m, 0.5);
      c.globalCompositeOperation = 'source-over';
      for (let i = 1; i < 26; i++) {
        c.strokeStyle = hx(i % 3 ? p.m : p.a, 0.5 - i * 0.017);
        c.lineWidth = Math.max(1, h * 0.004);
        c.beginPath();
        c.arc(w / 2, h / 2, i * h * 0.045, 0, 6.283);
        c.stroke();
      }
    },
  },
  {
    id: 'flow', name: 'Flowing Lines', cat: 'Patterns',
    draw: (c, w, h, _r, p, k) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.25)]]);
      c.lineWidth = Math.max(1, h * 0.0025);
      for (let i = 0; i < 40; i++) {
        c.strokeStyle = hx(mixHex(p.m, p.a, i / 40), 0.15 + 0.4 * Math.sin((i / 40) * Math.PI));
        c.beginPath();
        for (let x = 0; x <= w + 8; x += w / 80) c.lineTo(x, h * 0.5 + Math.sin(x / w * 4 + k + i * 0.08) * h * (0.15 + i * 0.004) + (i - 20) * h * 0.008);
        c.stroke();
      }
      vignette(c, w, h, 0.4);
    },
  },
  {
    id: 'bokeh', name: 'Soft Lights', cat: 'Patterns',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.3)]]);
      c.globalCompositeOperation = 'screen';
      for (let i = 0; i < 45; i++) {
        const s = h * (0.03 + r() ** 2 * 0.12);
        c.fillStyle = hx(r() > 0.5 ? p.m : p.a, 0.08 + r() * 0.22);
        c.beginPath();
        c.arc(r() * w, r() * h, s, 0, 6.283);
        c.fill();
      }
      c.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'mesh', name: 'Mesh Glow', cat: 'Gradients',
    draw: (c, w, h, r, p) => {
      c.fillStyle = p.b;
      c.fillRect(0, 0, w, h);
      c.globalCompositeOperation = 'screen';
      glowAt(c, w * r(), h * r(), w * 0.6, p.m, 0.8);
      glowAt(c, w * r(), h * r(), w * 0.55, p.a, 0.6);
      glowAt(c, w * r(), h * r(), w * 0.5, mixHex(p.m, p.a, 0.5), 0.5);
      c.globalCompositeOperation = 'source-over';
      grain(c, w, h, r, 0.03);
    },
  },
  {
    id: 'duotone', name: 'Duotone', cat: 'Gradients',
    draw: (c, w, h, r, p, k) => {
      lin(c, w, h, [[0, p.b], [0.55, mixHex(p.m, p.b, 0.3)], [1, p.a]], 30 + (k * 40) % 120);
      grain(c, w, h, r, 0.03);
      vignette(c, w, h, 0.35);
    },
  },
  {
    id: 'word', name: 'Word', cat: 'Words',
    draw: (c, w, h, _r, p, k) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.35)]], 135);
      const word = LOOK_WORDS[Math.round(k * 7) % LOOK_WORDS.length]!;
      c.font = `900 ${h * 0.4}px "Arial Black", Impact, sans-serif`;
      const tw = c.measureText(word).width;
      const size = Math.min(h * 0.4, (h * 0.4 * w * 0.95) / tw);
      c.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = hx(p.m, 0.12);
      c.fillText(word, w / 2, h / 2);
      c.strokeStyle = hx(p.a, 0.22);
      c.lineWidth = Math.max(1, h * 0.003);
      c.strokeText(word, w / 2, h / 2);
      vignette(c, w, h, 0.45);
    },
  },
  {
    id: 'confetti', name: 'Confetti', cat: 'Events',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.35)]]);
      const cols = [p.m, p.a, '#FFD93D', '#FF6B9A', '#6EE7B7', '#ffffff'];
      for (let i = 0; i < 160; i++) {
        c.save();
        c.translate(r() * w, r() * h);
        c.rotate(r() * 6.28);
        c.fillStyle = hx(cols[Math.floor(r() * cols.length)]!, 0.5 + r() * 0.5);
        const s = h * (0.008 + r() * 0.012);
        if (r() > 0.5) c.fillRect(-s, -s * 0.4, s * 2, s * 0.8);
        else { c.beginPath(); c.arc(0, 0, s * 0.6, 0, 6.283); c.fill(); }
        c.restore();
      }
      c.globalCompositeOperation = 'screen';
      glowAt(c, w / 2, h / 2, w * 0.4, p.m, 0.3);
      c.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'hearts', name: 'Hearts', cat: 'Events',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.4)]], 120);
      for (let i = 0; i < 40; i++) {
        c.fillStyle = hx(r() > 0.5 ? p.m : p.a, 0.12 + r() * 0.35);
        heart(c, r() * w, r() * h, h * (0.02 + r() ** 2 * 0.08));
      }
      c.globalCompositeOperation = 'screen';
      glowAt(c, w / 2, h / 2, w * 0.4, p.m, 0.35);
      c.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'starry-fun', name: 'Stars', cat: 'Events',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.a, 0.35)]], 60);
      const cols = [p.m, p.a, '#FFD93D', '#ffffff'];
      for (let i = 0; i < 50; i++) {
        c.fillStyle = hx(cols[Math.floor(r() * cols.length)]!, 0.25 + r() * 0.6);
        star(c, r() * w, r() * h, h * (0.012 + r() ** 2 * 0.05), 5, 0.45, r() * 6.28);
      }
      vignette(c, w, h, 0.35);
    },
  },
];

// ---- more drawings (each category gets 200+ looks)
const LOOK_WORDS2 = [...LOOK_WORDS, 'EMMANUEL', 'REDEEMED', 'FORGIVEN', 'CHOSEN', 'BELOVED', 'FAITHFUL', 'RISEN', 'ALIVE', 'KING', 'SAVIOR', 'HALLELUJAH', 'DAKILA', 'SALAMAT', 'PAG-IBIG', 'PANANAMPALATAYA', 'BIYAYA', 'KAPAYAPAAN', 'WORSHIP', 'TRUST', 'FREEDOM'];
const VERSES: [string, string][] = [
  ['The Lord is my shepherd; I shall not want.', 'Psalm 23:1'], ['Be still, and know that I am God.', 'Psalm 46:10'], ['I can do all things through Christ who strengthens me.', 'Philippians 4:13'],
  ['For God so loved the world.', 'John 3:16'], ['The joy of the Lord is your strength.', 'Nehemiah 8:10'], ['Your word is a lamp to my feet.', 'Psalm 119:105'],
  ['Trust in the Lord with all your heart.', 'Proverbs 3:5'], ['His mercies are new every morning.', 'Lamentations 3:23'], ['Let everything that has breath praise the Lord.', 'Psalm 150:6'],
  ['Give thanks to the Lord, for He is good.', 'Psalm 107:1'], ['Love is patient, love is kind.', '1 Corinthians 13:4'], ['Do not fear, for I am with you.', 'Isaiah 41:10'],
  ['This is the day the Lord has made.', 'Psalm 118:24'], ['Come to me, all who are weary.', 'Matthew 11:28'], ['He is not here; He has risen.', 'Matthew 28:6'],
  ['In the beginning God created the heavens and the earth.', 'Genesis 1:1'], ['The Lord bless you and keep you.', 'Numbers 6:24'], ['Seek first the kingdom of God.', 'Matthew 6:33'],
  ['Ang Panginoon ang aking pastol.', 'Awit 23:1'], ['Magpasalamat kayo sa Panginoon, sapagkat Siya ay mabuti.', 'Awit 107:1'],
];
const wordFont = (c: CanvasRenderingContext2D, word: string, maxW: number, maxH: number, weight: number, family: string) => {
  c.font = `${weight} 100px ${family}`;
  const size = Math.min(maxH, (100 * maxW) / Math.max(1, c.measureText(word).width));
  c.font = `${weight} ${size}px ${family}`;
  return size;
};
const wrapText = (c: CanvasRenderingContext2D, text: string, maxW: number) => {
  const out: string[] = [];
  let line = '';
  for (const w of text.split(' ')) {
    const t = line ? `${line} ${w}` : w;
    if (c.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  return out;
};
const sky = (c: CanvasRenderingContext2D, w: number, h: number, p: Pal) => lin(c, w, h, [[0, p.b], [0.6, mixHex(p.b, p.m, 0.45)], [1, mixHex(p.m, p.a, 0.4)]]);
const SERIF = 'Georgia, "Times New Roman", serif';
const BLOCK = '"Arial Black", Impact, sans-serif';

LOOK_STYLES.push(
  // ---------- Worship
  {
    id: 'bible', name: 'Open Bible', cat: 'Worship',
    draw: (c, w, h, _r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.35)]]);
      c.globalCompositeOperation = 'screen';
      glowAt(c, w / 2, h * 0.45, h * 0.6, p.a, 0.6);
      c.globalCompositeOperation = 'source-over';
      const cx = w / 2, cy = h * 0.66, pw = h * 0.42, ph = h * 0.28;
      for (const s of [-1, 1]) {
        const g = c.createLinearGradient(cx, 0, cx + s * pw, 0);
        g.addColorStop(0, mixHex('#d8cbb0', p.a, 0.2));
        g.addColorStop(1, '#fbf6ea');
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(cx, cy);
        c.quadraticCurveTo(cx + s * pw * 0.5, cy - ph * 0.25, cx + s * pw, cy - ph * 0.12);
        c.lineTo(cx + s * pw, cy - ph * 0.12 - ph);
        c.quadraticCurveTo(cx + s * pw * 0.5, cy - ph * 1.25, cx, cy - ph);
        c.closePath();
        c.fill();
        c.strokeStyle = 'rgba(90,70,40,0.25)';
        c.lineWidth = Math.max(1, h * 0.002);
        for (let i = 1; i < 9; i++) {
          const y = cy - ph + (ph * i) / 9.5;
          c.beginPath();
          c.moveTo(cx + s * pw * 0.12, y);
          c.lineTo(cx + s * pw * 0.88, y - ph * 0.08);
          c.stroke();
        }
      }
      vignette(c, w, h, 0.5);
    },
  },
  {
    id: 'chalice', name: 'Communion', cat: 'Worship',
    draw: (c, w, h, _r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.3)]]);
      c.globalCompositeOperation = 'screen';
      glowAt(c, w * 0.5, h * 0.45, h * 0.55, p.a, 0.55);
      c.globalCompositeOperation = 'source-over';
      const x = w * 0.42, y = h * 0.3, s = h * 0.5;
      const g = c.createLinearGradient(x - s * 0.3, 0, x + s * 0.3, 0);
      g.addColorStop(0, mixHex(p.m, '#000000', 0.2));
      g.addColorStop(0.5, mixHex(p.a, '#ffffff', 0.35));
      g.addColorStop(1, mixHex(p.m, '#000000', 0.3));
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(x - s * 0.28, y);
      c.quadraticCurveTo(x - s * 0.26, y + s * 0.42, x - s * 0.04, y + s * 0.5);
      c.lineTo(x - s * 0.04, y + s * 0.82);
      c.lineTo(x - s * 0.2, y + s * 0.9);
      c.lineTo(x + s * 0.2, y + s * 0.9);
      c.lineTo(x + s * 0.04, y + s * 0.82);
      c.lineTo(x + s * 0.04, y + s * 0.5);
      c.quadraticCurveTo(x + s * 0.26, y + s * 0.42, x + s * 0.28, y);
      c.closePath();
      c.fill();
      c.fillStyle = mixHex('#c99a5b', p.a, 0.2);
      c.beginPath();
      c.ellipse(w * 0.64, h * 0.7, h * 0.16, h * 0.08, -0.1, 0, 6.283);
      c.fill();
      c.strokeStyle = 'rgba(80,50,20,0.4)';
      c.lineWidth = Math.max(1, h * 0.004);
      c.beginPath();
      c.moveTo(w * 0.64 - h * 0.1, h * 0.7);
      c.lineTo(w * 0.64 + h * 0.1, h * 0.7);
      c.stroke();
      vignette(c, w, h, 0.5);
    },
  },
  {
    id: 'arch-window', name: 'Chapel Window', cat: 'Worship',
    draw: (c, w, h, r, p) => {
      c.fillStyle = mixHex(p.b, '#000000', 0.3);
      c.fillRect(0, 0, w, h);
      const ww = h * 0.36, x0 = w / 2 - ww / 2, top = h * 0.12, bot = h * 0.9;
      c.save();
      c.beginPath();
      c.moveTo(x0, bot);
      c.lineTo(x0, top + ww * 0.6);
      c.quadraticCurveTo(x0, top, w / 2, top - ww * 0.05);
      c.quadraticCurveTo(x0 + ww, top, x0 + ww, top + ww * 0.6);
      c.lineTo(x0 + ww, bot);
      c.closePath();
      c.clip();
      const cols = [p.m, p.a, mixHex(p.m, p.a, 0.5), mixHex(p.a, '#ffffff', 0.4)];
      for (let j = 0; j < 9; j++) for (let i = 0; i < 4; i++) {
        c.fillStyle = cols[Math.floor(r() * cols.length)]!;
        c.fillRect(x0 + (i * ww) / 4, top - ww * 0.1 + j * h * 0.1, ww / 4, h * 0.1);
      }
      c.fillStyle = 'rgba(255,255,255,0.85)';
      crossShape(c, w / 2, h * 0.62, h * 0.34);
      c.strokeStyle = '#111';
      c.lineWidth = Math.max(2, h * 0.008);
      for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(x0 + (i * ww) / 4, 0); c.lineTo(x0 + (i * ww) / 4, h); c.stroke(); }
      for (let j = 1; j < 9; j++) { c.beginPath(); c.moveTo(0, top + j * h * 0.09); c.lineTo(w, top + j * h * 0.09); c.stroke(); }
      c.restore();
      c.globalCompositeOperation = 'screen';
      glowAt(c, w / 2, h * 0.5, h * 0.7, p.a, 0.35);
      c.globalCompositeOperation = 'source-over';
      vignette(c, w, h, 0.6);
    },
  },
  {
    id: 'ichthys', name: 'Fish Symbol', cat: 'Worship',
    draw: (c, w, h, _r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.4)]], 120);
      c.globalCompositeOperation = 'screen';
      glowAt(c, w / 2, h / 2, h * 0.5, p.m, 0.5);
      c.globalCompositeOperation = 'source-over';
      const s = h * 0.32, x = w / 2, y = h / 2;
      c.strokeStyle = mixHex(p.a, '#ffffff', 0.5);
      c.lineWidth = h * 0.018;
      c.lineCap = 'round';
      c.shadowColor = hx(p.a, 0.8);
      c.shadowBlur = h * 0.03;
      c.beginPath();
      c.moveTo(x - s, y - s * 0.45);
      c.quadraticCurveTo(x, y + s * 0.9, x + s * 0.9, y - s * 0.05);
      c.moveTo(x - s, y + s * 0.45);
      c.quadraticCurveTo(x, y - s * 0.9, x + s * 0.9, y + s * 0.05);
      c.stroke();
      c.shadowBlur = 0;
      vignette(c, w, h, 0.45);
    },
  },
  {
    id: 'anchor', name: 'Anchor of Hope', cat: 'Worship',
    draw: (c, w, h, _r, p, k) => {
      lin(c, w, h, [[0, mixHex(p.b, p.m, 0.3)], [1, p.b]]);
      for (let i = 0; i < 4; i++) {
        c.fillStyle = hx(p.m, 0.12);
        c.beginPath();
        c.moveTo(0, h);
        for (let x = 0; x <= w + 8; x += w / 50) c.lineTo(x, h * (0.72 + i * 0.07) + Math.sin(x / w * 6 + k + i) * h * 0.02);
        c.lineTo(w, h);
        c.fill();
      }
      const x = w / 2, y = h * 0.2, s = h * 0.55;
      c.strokeStyle = mixHex(p.a, '#ffffff', 0.4);
      c.lineWidth = h * 0.025;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(x, y + s * 0.06, s * 0.07, 0, 6.283);
      c.moveTo(x, y + s * 0.13);
      c.lineTo(x, y + s);
      c.moveTo(x - s * 0.22, y + s * 0.28);
      c.lineTo(x + s * 0.22, y + s * 0.28);
      c.moveTo(x - s * 0.42, y + s * 0.62);
      c.quadraticCurveTo(x - s * 0.35, y + s * 1.02, x, y + s);
      c.quadraticCurveTo(x + s * 0.35, y + s * 1.02, x + s * 0.42, y + s * 0.62);
      c.stroke();
      vignette(c, w, h, 0.45);
    },
  },
  {
    id: 'olive', name: 'Olive Branch', cat: 'Worship',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.35)]], 135);
      c.globalCompositeOperation = 'screen';
      glowAt(c, w * 0.6, h * 0.4, h * 0.5, p.a, 0.45);
      c.globalCompositeOperation = 'source-over';
      c.strokeStyle = mixHex(p.m, '#ffffff', 0.25);
      c.lineWidth = h * 0.008;
      c.beginPath();
      c.moveTo(w * 0.15, h * 0.8);
      c.quadraticCurveTo(w * 0.5, h * 0.55, w * 0.85, h * 0.2);
      c.stroke();
      for (let i = 0; i < 18; i++) {
        const t = i / 18, x = w * (0.15 + 0.7 * t), y = h * (0.8 - 0.6 * t) + Math.sin(t * 3) * h * 0.04;
        c.fillStyle = hx(mixHex(p.m, p.a, r() * 0.5), 0.9);
        for (const s of [-1, 1]) {
          c.save();
          c.translate(x, y);
          c.rotate(-0.7 + s * 0.9);
          c.beginPath();
          c.ellipse(h * 0.045, 0, h * 0.05, h * 0.016, 0, 0, 6.283);
          c.fill();
          c.restore();
        }
      }
      vignette(c, w, h, 0.4);
    },
  },
  {
    id: 'church', name: 'Little Church', cat: 'Worship',
    draw: (c, w, h, r, p, k) => {
      sky(c, w, h, p);
      c.globalCompositeOperation = 'screen';
      glowAt(c, w * 0.7, h * 0.62, h * 0.4, p.a, 0.7);
      for (let i = 0; i < 70; i++) glowAt(c, r() * w, r() * h * 0.5, h * 0.004, '#ffffff', 0.8);
      c.globalCompositeOperation = 'source-over';
      const dark = mixHex(p.b, '#000000', 0.55);
      c.fillStyle = dark;
      ridge(c, w, h, h * 0.84, h * 0.05, 1.2, k, 2);
      const x = w * 0.35, y = h * 0.8, s = h * 0.22;
      c.fillRect(x - s * 0.6, y - s * 0.6, s * 1.2, s * 0.6);
      c.beginPath();
      c.moveTo(x - s * 0.7, y - s * 0.6);
      c.lineTo(x, y - s * 1.05);
      c.lineTo(x + s * 0.7, y - s * 0.6);
      c.fill();
      c.fillRect(x + s * 0.3, y - s * 1.25, s * 0.3, s * 0.8);
      c.beginPath();
      c.moveTo(x + s * 0.25, y - s * 1.25);
      c.lineTo(x + s * 0.45, y - s * 1.6);
      c.lineTo(x + s * 0.65, y - s * 1.25);
      c.fill();
      crossShape(c, x + s * 0.45, y - s * 1.6, s * 0.35);
      c.fillStyle = hx(p.a, 0.9);
      c.fillRect(x - s * 0.1, y - s * 0.35, s * 0.2, s * 0.35);
    },
  },
  {
    id: 'staff', name: 'Good Shepherd', cat: 'Worship',
    draw: (c, w, h, _r, p, k) => {
      sky(c, w, h, p);
      c.globalCompositeOperation = 'screen';
      glowAt(c, w * 0.3, h * 0.55, h * 0.45, p.a, 0.7);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = mixHex(p.b, '#000000', 0.4);
      ridge(c, w, h, h * 0.78, h * 0.1, 1.5, k, 5);
      c.strokeStyle = mixHex(p.b, '#000000', 0.6);
      c.lineWidth = h * 0.014;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(w * 0.66, h * 0.9);
      c.lineTo(w * 0.66, h * 0.3);
      c.arc(w * 0.62, h * 0.3, w * 0.04, 0, Math.PI, true);
      c.stroke();
    },
  },

  // ---------- Creation
  {
    id: 'sunset-sea', name: 'Sunset Sea', cat: 'Creation',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, p.b], [0.5, mixHex(p.m, p.a, 0.5)], [0.56, p.a], [1, mixHex(p.b, p.m, 0.4)]]);
      c.globalCompositeOperation = 'screen';
      glowAt(c, w / 2, h * 0.55, h * 0.5, p.a, 0.8);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = mixHex(p.a, '#ffffff', 0.5);
      c.beginPath();
      c.arc(w / 2, h * 0.55, h * 0.1, Math.PI, 0);
      c.fill();
      c.fillStyle = mixHex(p.b, p.m, 0.3);
      c.fillRect(0, h * 0.55, w, h * 0.45);
      for (let i = 0; i < 40; i++) {
        const y = h * (0.57 + r() * 0.4), len = w * (0.02 + r() * 0.08) * (1 - (y / h - 0.55));
        c.fillStyle = hx(p.a, 0.2 + r() * 0.5);
        c.fillRect(w / 2 - len / 2 + (r() - 0.5) * w * 0.1, y, len, Math.max(1, h * 0.004));
      }
    },
  },
  {
    id: 'dunes', name: 'Desert Dunes', cat: 'Creation',
    draw: (c, w, h, _r, p, k) => {
      sky(c, w, h, p);
      c.globalCompositeOperation = 'screen';
      glowAt(c, w * 0.7, h * 0.35, h * 0.25, p.a, 0.9);
      c.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 4; i++) {
        c.fillStyle = mixHex(p.a, p.b, 0.35 + i * 0.15);
        c.beginPath();
        c.moveTo(0, h);
        for (let x = 0; x <= w + 8; x += w / 60) c.lineTo(x, h * (0.6 + i * 0.1) - Math.sin(x / w * (2 + i) + k + i * 2) * h * 0.06);
        c.lineTo(w, h);
        c.fill();
      }
    },
  },
  {
    id: 'pines', name: 'Pine Forest', cat: 'Creation',
    draw: (c, w, h, r, p) => {
      sky(c, w, h, p);
      for (let row = 0; row < 3; row++) {
        c.fillStyle = mixHex(p.b, '#000000', 0.2 + row * 0.25);
        for (let i = 0; i < 26; i++) {
          const x = r() * w, base = h * (0.7 + row * 0.12), th = h * (0.18 + r() * 0.15) * (1 + row * 0.2), tw = th * 0.35;
          c.beginPath();
          c.moveTo(x, base - th);
          c.lineTo(x + tw / 2, base);
          c.lineTo(x - tw / 2, base);
          c.fill();
        }
        c.fillRect(0, h * (0.7 + row * 0.12), w, h);
      }
    },
  },
  {
    id: 'aurora-sky', name: 'Northern Lights', cat: 'Creation',
    draw: (c, w, h, r, p, k) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, '#000000', 0.4)]]);
      c.globalCompositeOperation = 'screen';
      for (let i = 0; i < 3; i++) {
        c.strokeStyle = hx(i % 2 ? p.a : p.m, 0.06);
        for (let j = 0; j < 40; j++) {
          c.lineWidth = h * 0.02;
          c.beginPath();
          for (let x = 0; x <= w + 8; x += w / 40) c.lineTo(x, h * (0.3 + i * 0.1) + Math.sin(x / w * 3 + k + i) * h * 0.1 - j * h * 0.006);
          c.stroke();
        }
      }
      for (let i = 0; i < 150; i++) glowAt(c, r() * w, r() * h * 0.6, h * 0.003, '#ffffff', 0.8);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#05070a';
      ridge(c, w, h, h * 0.85, h * 0.06, 2, k, 4);
    },
  },
  {
    id: 'moon', name: 'Moonlight', cat: 'Creation',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.3)]]);
      for (let i = 0; i < 200; i++) { c.fillStyle = hx('#ffffff', r() * 0.8); c.fillRect(r() * w, r() * h, 1.2, 1.2); }
      c.globalCompositeOperation = 'screen';
      glowAt(c, w * 0.72, h * 0.3, h * 0.4, p.a, 0.5);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = mixHex(p.a, '#ffffff', 0.7);
      c.beginPath();
      c.arc(w * 0.72, h * 0.3, h * 0.12, 0, 6.283);
      c.fill();
      c.fillStyle = hx(p.b, 0.15);
      for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(w * 0.72 + (r() - 0.5) * h * 0.15, h * 0.3 + (r() - 0.5) * h * 0.15, h * 0.02 * (1 + r()), 0, 6.283); c.fill(); }
      vignette(c, w, h, 0.4);
    },
  },
  {
    id: 'flowers', name: 'Field of Flowers', cat: 'Creation',
    draw: (c, w, h, r, p) => {
      sky(c, w, h, p);
      c.fillStyle = mixHex(p.b, '#1f4d2b', 0.6);
      c.fillRect(0, h * 0.65, w, h);
      const cols = [p.m, p.a, '#ffffff', '#FFD93D', '#FF8FAB'];
      for (let i = 0; i < 260; i++) {
        const y = h * (0.66 + r() ** 0.7 * 0.34), s = h * 0.004 + (y / h - 0.65) * h * 0.04;
        c.fillStyle = hx(cols[Math.floor(r() * cols.length)]!, 0.9);
        c.beginPath();
        c.arc(r() * w, y, s, 0, 6.283);
        c.fill();
      }
    },
  },
  {
    id: 'lake', name: 'Still Lake', cat: 'Creation',
    draw: (c, w, h, _r, p, k) => {
      sky(c, w, h, p);
      c.fillStyle = mixHex(p.b, '#000000', 0.35);
      ridge(c, w, h, h * 0.55, h * 0.18, 1.8, k, 3);
      c.save();
      c.translate(0, h * 1.1);
      c.scale(1, -1);
      c.globalAlpha = 0.35;
      sky(c, w, h * 0.55, p);
      c.fillStyle = mixHex(p.b, '#000000', 0.35);
      ridge(c, w, h, h * 0.55, h * 0.18, 1.8, k, 3);
      c.restore();
      c.fillStyle = 'rgba(255,255,255,0.08)';
      for (let i = 0; i < 20; i++) c.fillRect(0, h * (0.58 + i * 0.02), w, 1);
    },
  },
  {
    id: 'galaxy', name: 'Galaxy', cat: 'Creation',
    draw: (c, w, h, r, p) => {
      c.fillStyle = p.b;
      c.fillRect(0, 0, w, h);
      c.globalCompositeOperation = 'screen';
      glowAt(c, w / 2, h / 2, h * 0.5, p.m, 0.5);
      for (let i = 0; i < 1400; i++) {
        const arm = i % 3, t = r() * 6, a = t + (arm * 2 * Math.PI) / 3, d = t * h * 0.07 + r() * h * 0.04;
        c.fillStyle = hx(r() > 0.5 ? p.a : '#ffffff', 0.3 + r() * 0.6);
        c.fillRect(w / 2 + Math.cos(a) * d * 1.4, h / 2 + Math.sin(a) * d * 0.7, 1.3, 1.3);
      }
      glowAt(c, w / 2, h / 2, h * 0.08, '#ffffff', 0.9);
      c.globalCompositeOperation = 'source-over';
    },
  },

  // ---------- Patterns
  {
    id: 'dots', name: 'Dots', cat: 'Patterns',
    draw: (c, w, h, _r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.35)]], 135);
      const s = h * 0.05;
      for (let y = s / 2; y < h; y += s) for (let x = s / 2; x < w; x += s) {
        const d = Math.hypot(x - w * 0.3, y - h * 0.3) / w;
        c.fillStyle = hx(p.a, Math.max(0.05, 0.5 - d * 0.6));
        c.beginPath();
        c.arc(x, y, s * 0.16 * (1.4 - d), 0, 6.283);
        c.fill();
      }
    },
  },
  {
    id: 'chevron', name: 'Chevrons', cat: 'Patterns',
    draw: (c, w, h, _r, p) => {
      c.fillStyle = p.b;
      c.fillRect(0, 0, w, h);
      const s = h * 0.08;
      c.lineWidth = Math.max(1, h * 0.006);
      for (let row = 0; row * s < h + s; row++) {
        c.strokeStyle = hx(row % 2 ? p.m : p.a, 0.35);
        c.beginPath();
        for (let x = 0, i = 0; x <= w + s; x += s, i++) c.lineTo(x, row * s + (i % 2 ? s * 0.5 : 0));
        c.stroke();
      }
      vignette(c, w, h, 0.5);
    },
  },
  {
    id: 'crosshatch', name: 'Linen', cat: 'Patterns',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, mixHex(p.b, p.m, 0.2)], [1, p.b]]);
      c.lineWidth = 1;
      for (let i = 0; i < w + h; i += 4) {
        c.strokeStyle = hx(p.a, 0.04 + r() * 0.04);
        c.beginPath(); c.moveTo(i, 0); c.lineTo(i - h, h); c.stroke();
        c.beginPath(); c.moveTo(i - h, 0); c.lineTo(i, h); c.stroke();
      }
      vignette(c, w, h, 0.45);
    },
  },
  {
    id: 'terrazzo', name: 'Terrazzo', cat: 'Patterns',
    draw: (c, w, h, r, p) => {
      c.fillStyle = mixHex(p.b, p.m, 0.15);
      c.fillRect(0, 0, w, h);
      const cols = [p.m, p.a, mixHex(p.m, '#ffffff', 0.4), mixHex(p.a, p.b, 0.4)];
      for (let i = 0; i < 220; i++) {
        c.fillStyle = hx(cols[Math.floor(r() * cols.length)]!, 0.75);
        c.beginPath();
        const x = r() * w, y = r() * h, s = h * (0.006 + r() * 0.02);
        for (let j = 0; j < 5; j++) { const a = (j / 5) * 6.283 + r(); c.lineTo(x + Math.cos(a) * s * (0.6 + r()), y + Math.sin(a) * s * (0.6 + r())); }
        c.fill();
      }
    },
  },
  {
    id: 'arcs', name: 'Overlapping Circles', cat: 'Patterns',
    draw: (c, w, h, _r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.3)]]);
      const s = h * 0.12;
      c.lineWidth = Math.max(1, h * 0.003);
      for (let y = 0; y < h + s; y += s) for (let x = 0; x < w + s; x += s) {
        c.strokeStyle = hx((x / s + y / s) % 2 ? p.a : p.m, 0.22);
        c.beginPath();
        c.arc(x, y, s, 0, 6.283);
        c.stroke();
      }
      vignette(c, w, h, 0.55);
    },
  },
  {
    id: 'mosaic', name: 'Mosaic', cat: 'Patterns',
    draw: (c, w, h, r, p) => {
      const s = h / 12;
      for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) {
        c.fillStyle = mixHex(mixHex(p.b, p.m, (x / w) * 0.7), p.a, r() * 0.3);
        c.fillRect(x + 1, y + 1, s - 2, s - 2);
      }
      vignette(c, w, h, 0.5);
    },
  },
  {
    id: 'stripes', name: 'Diagonal Stripes', cat: 'Patterns',
    draw: (c, w, h, _r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.4)]]);
      c.lineWidth = h * 0.02;
      for (let i = -h; i < w + h; i += h * 0.07) {
        c.strokeStyle = hx(p.a, 0.08);
        c.beginPath();
        c.moveTo(i, 0);
        c.lineTo(i + h, h);
        c.stroke();
      }
      vignette(c, w, h, 0.4);
    },
  },
  {
    id: 'crosses', name: 'Little Crosses', cat: 'Patterns',
    draw: (c, w, h, _r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.35)]], 120);
      const s = h * 0.09;
      for (let row = 0, y = s / 2; y < h + s; y += s, row++) for (let x = (row % 2) * s / 2; x < w + s; x += s) {
        c.fillStyle = hx(p.a, 0.16);
        crossShape(c, x, y + s * 0.25, s * 0.35);
      }
      vignette(c, w, h, 0.5);
    },
  },
  {
    id: 'star-grid', name: 'Star Pattern', cat: 'Patterns',
    draw: (c, w, h, _r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.a, 0.25)]], 45);
      const s = h * 0.1;
      for (let row = 0, y = s / 2; y < h + s; y += s, row++) for (let x = (row % 2) * s / 2; x < w + s; x += s) {
        c.fillStyle = hx(row % 2 ? p.m : p.a, 0.2);
        star(c, x, y, s * 0.18, 5, 0.45);
      }
    },
  },

  // ---------- Gradients
  {
    id: 'radial', name: 'Radial Glow', cat: 'Gradients',
    draw: (c, w, h, r, p) => {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
      g.addColorStop(0, p.m);
      g.addColorStop(0.55, mixHex(p.m, p.b, 0.7));
      g.addColorStop(1, p.b);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      grain(c, w, h, r, 0.025);
    },
  },
  {
    id: 'conic', name: 'Sweep', cat: 'Gradients',
    draw: (c, w, h, r, p, k) => {
      if (typeof c.createConicGradient === 'function') {
        const g = c.createConicGradient(k, w / 2, h / 2);
        g.addColorStop(0, p.m); g.addColorStop(0.35, p.b); g.addColorStop(0.65, p.a); g.addColorStop(1, p.m);
        c.fillStyle = g;
      } else (c as CanvasRenderingContext2D).fillStyle = p.m;
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.fillRect(0, 0, w, h);
      grain(c, w, h, r, 0.03);
    },
  },
  {
    id: 'tri', name: 'Three Tone', cat: 'Gradients',
    draw: (c, w, h, r, p, k) => {
      lin(c, w, h, [[0, p.m], [0.5, p.b], [1, p.a]], 20 + (k * 53) % 140);
      c.fillStyle = 'rgba(0,0,0,0.3)';
      c.fillRect(0, 0, w, h);
      grain(c, w, h, r, 0.03);
    },
  },
  {
    id: 'spotlight', name: 'Spotlight', cat: 'Gradients',
    draw: (c, w, h, _r, p) => {
      c.fillStyle = p.b;
      c.fillRect(0, 0, w, h);
      const g = c.createRadialGradient(w / 2, -h * 0.2, 0, w / 2, -h * 0.2, h * 1.3);
      g.addColorStop(0, hx(p.a, 0.9));
      g.addColorStop(0.5, hx(p.m, 0.35));
      g.addColorStop(1, hx(p.b, 0));
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      vignette(c, w, h, 0.4);
    },
  },
  {
    id: 'bands', name: 'Aurora Bands', cat: 'Gradients',
    draw: (c, w, h, _r, p, k) => {
      c.fillStyle = p.b;
      c.fillRect(0, 0, w, h);
      c.globalCompositeOperation = 'screen';
      for (let i = 0; i < 5; i++) {
        const y = h * (0.15 + i * 0.18) + Math.sin(k + i) * h * 0.05;
        const g = c.createLinearGradient(0, y - h * 0.15, 0, y + h * 0.15);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.5, hx(i % 2 ? p.a : p.m, 0.4));
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g;
        c.fillRect(0, y - h * 0.15, w, h * 0.3);
      }
      c.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'horizon', name: 'Horizon', cat: 'Gradients',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, p.b], [0.55, mixHex(p.m, p.b, 0.4)], [0.62, p.a], [0.63, mixHex(p.b, p.m, 0.25)], [1, p.b]]);
      grain(c, w, h, r, 0.02);
    },
  },
  {
    id: 'frost', name: 'Frosted Glass', cat: 'Gradients',
    draw: (c, w, h, r, p) => {
      c.fillStyle = p.b;
      c.fillRect(0, 0, w, h);
      c.globalCompositeOperation = 'screen';
      for (let i = 0; i < 5; i++) glowAt(c, r() * w, r() * h, w * (0.2 + r() * 0.3), i % 2 ? p.a : p.m, 0.6);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = 'rgba(255,255,255,0.06)';
      c.fillRect(w * 0.08, h * 0.12, w * 0.84, h * 0.76);
      c.strokeStyle = 'rgba(255,255,255,0.18)';
      c.lineWidth = Math.max(1, h * 0.003);
      c.strokeRect(w * 0.08, h * 0.12, w * 0.84, h * 0.76);
      grain(c, w, h, r, 0.03);
    },
  },
  {
    id: 'silk', name: 'Silk', cat: 'Gradients',
    draw: (c, w, h, _r, p, k) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.5)]]);
      for (let i = 0; i < 12; i++) {
        const g = c.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, hx(p.m, 0));
        g.addColorStop(0.5, hx(i % 2 ? p.a : p.m, 0.12));
        g.addColorStop(1, hx(p.m, 0));
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(0, h);
        for (let x = 0; x <= w + 8; x += w / 40) c.lineTo(x, h * (0.3 + i * 0.05) + Math.sin(x / w * 3 + k + i * 0.3) * h * 0.15);
        c.lineTo(w, h);
        c.fill();
      }
    },
  },

  // ---------- Words
  {
    id: 'word-outline', name: 'Outline Word', cat: 'Words',
    draw: (c, w, h, _r, p, k) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.3)]]);
      const word = LOOK_WORDS2[Math.round(k) % LOOK_WORDS2.length]!;
      const size = wordFont(c, word, w * 0.9, h * 0.5, 900, BLOCK);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineWidth = Math.max(1, size * 0.012);
      for (let i = 0; i < 5; i++) {
        c.strokeStyle = hx(i ? p.m : p.a, i ? 0.12 : 0.5);
        c.strokeText(word, w / 2, h / 2 + (i - 2) * size * 0.35);
      }
      vignette(c, w, h, 0.45);
    },
  },
  {
    id: 'word-stack', name: 'Stacked Word', cat: 'Words',
    draw: (c, w, h, _r, p, k) => {
      c.fillStyle = p.b;
      c.fillRect(0, 0, w, h);
      const word = LOOK_WORDS2[(Math.round(k) + 7) % LOOK_WORDS2.length]!;
      const size = wordFont(c, word, w * 1.1, h * 0.22, 900, BLOCK);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (let i = 0; i < 6; i++) {
        c.fillStyle = hx(i % 2 ? p.a : p.m, 0.05 + 0.05 * (3 - Math.abs(i - 2.5)));
        c.fillText(word, w / 2 + (i % 2 ? size * 0.3 : -size * 0.3), (i + 0.5) * (h / 6));
      }
    },
  },
  {
    id: 'word-scatter', name: 'Word Cloud', cat: 'Words',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.3)]], 135);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (let i = 0; i < 40; i++) {
        const word = LOOK_WORDS2[Math.floor(r() * LOOK_WORDS2.length)]!;
        c.font = `${r() > 0.6 ? 900 : 600} ${h * (0.025 + r() ** 2 * 0.07)}px ${r() > 0.5 ? SERIF : BLOCK}`;
        c.fillStyle = hx(r() > 0.5 ? p.a : p.m, 0.08 + r() * 0.18);
        c.fillText(word, r() * w, r() * h);
      }
      vignette(c, w, h, 0.5);
    },
  },
  {
    id: 'verse', name: 'Verse', cat: 'Words',
    draw: (c, w, h, _r, p, k) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.35)]]);
      c.globalCompositeOperation = 'screen';
      glowAt(c, w / 2, h / 2, h * 0.5, p.m, 0.3);
      c.globalCompositeOperation = 'source-over';
      const [text, ref] = VERSES[Math.round(k) % VERSES.length]!;
      c.font = `italic 400 ${h * 0.07}px ${SERIF}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const lines = wrapText(c, `“${text}”`, w * 0.75);
      c.fillStyle = hx('#ffffff', 0.22);
      lines.forEach((l, i) => c.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * h * 0.09 - h * 0.04));
      c.font = `600 ${h * 0.035}px ${SERIF}`;
      c.fillStyle = hx(p.a, 0.4);
      c.fillText(ref.toUpperCase(), w / 2, h / 2 + (lines.length / 2) * h * 0.09 + h * 0.03);
      vignette(c, w, h, 0.45);
    },
  },
  {
    id: 'word-serif', name: 'Serif Word', cat: 'Words',
    draw: (c, w, h, _r, p, k) => {
      lin(c, w, h, [[0, mixHex(p.b, p.m, 0.2)], [1, p.b]]);
      const word = LOOK_WORDS2[(Math.round(k) + 13) % LOOK_WORDS2.length]!;
      const t = word[0] + word.slice(1).toLowerCase();
      const size = wordFont(c, t, w * 0.8, h * 0.4, 400, SERIF);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = hx(p.a, 0.16);
      c.fillText(t, w / 2, h / 2);
      c.strokeStyle = hx(p.a, 0.25);
      c.lineWidth = Math.max(1, h * 0.002);
      c.beginPath();
      c.moveTo(w * 0.2, h / 2 + size * 0.55); c.lineTo(w * 0.8, h / 2 + size * 0.55);
      c.moveTo(w * 0.2, h / 2 - size * 0.55); c.lineTo(w * 0.8, h / 2 - size * 0.55);
      c.stroke();
    },
  },
  {
    id: 'word-grid', name: 'Word Pattern', cat: 'Words',
    draw: (c, w, h, _r, p, k) => {
      c.fillStyle = p.b;
      c.fillRect(0, 0, w, h);
      const word = LOOK_WORDS2[(Math.round(k) + 21) % LOOK_WORDS2.length]!;
      c.font = `800 ${h * 0.045}px ${BLOCK}`;
      c.textBaseline = 'middle';
      const tw = c.measureText(`${word}  `).width;
      for (let row = 0; row < 16; row++) for (let x = -(row % 2) * tw / 2; x < w; x += tw) {
        c.fillStyle = hx(row % 3 ? p.m : p.a, 0.1);
        c.fillText(word, x, (row + 0.5) * (h / 16));
      }
      vignette(c, w, h, 0.6);
    },
  },

  // ---------- Events
  {
    id: 'balloons', name: 'Balloons', cat: 'Events',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, mixHex(p.b, p.m, 0.3)], [1, p.b]]);
      const cols = [p.m, p.a, '#FFD93D', '#6EE7B7', '#FF8FAB'];
      for (let i = 0; i < 16; i++) {
        const x = r() * w, y = h * (0.15 + r() * 0.7), s = h * (0.05 + r() * 0.04);
        c.strokeStyle = 'rgba(255,255,255,0.3)';
        c.lineWidth = 1;
        c.beginPath(); c.moveTo(x, y + s * 1.2); c.quadraticCurveTo(x + s * 0.4, y + s * 2.2, x, y + s * 3.5); c.stroke();
        const col = cols[Math.floor(r() * cols.length)]!;
        const g = c.createRadialGradient(x - s * 0.3, y - s * 0.4, s * 0.1, x, y, s * 1.2);
        g.addColorStop(0, mixHex(col, '#ffffff', 0.5));
        g.addColorStop(1, col);
        c.fillStyle = g;
        c.beginPath(); c.ellipse(x, y, s, s * 1.2, 0, 0, 6.283); c.fill();
      }
    },
  },
  {
    id: 'bulbs', name: 'String Lights', cat: 'Events',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.3)]]);
      const cols = [p.m, p.a, '#FFD93D', '#6EE7B7', '#FF8FAB'];
      for (let s = 0; s < 3; s++) {
        const y0 = h * (0.15 + s * 0.3);
        c.strokeStyle = 'rgba(0,0,0,0.6)';
        c.lineWidth = Math.max(1, h * 0.003);
        c.beginPath();
        for (let x = 0; x <= w; x += w / 40) c.lineTo(x, y0 + Math.sin((x / w) * Math.PI * 3) ** 2 * h * 0.06);
        c.stroke();
        c.globalCompositeOperation = 'screen';
        for (let i = 0; i < 18; i++) {
          const x = (i + 0.5) * (w / 18), y = y0 + Math.sin((x / w) * Math.PI * 3) ** 2 * h * 0.06 + h * 0.015;
          const col = cols[(i + s) % cols.length]!;
          glowAt(c, x, y, h * 0.05, col, 0.6);
          glowAt(c, x, y, h * 0.012, '#ffffff', 0.9);
        }
        c.globalCompositeOperation = 'source-over';
      }
    },
  },
  {
    id: 'streamers', name: 'Streamers', cat: 'Events',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.4)]], 120);
      const cols = [p.m, p.a, '#FFD93D', '#ffffff'];
      c.lineWidth = h * 0.008;
      for (let i = 0; i < 16; i++) {
        c.strokeStyle = hx(cols[i % cols.length]!, 0.6);
        const x0 = r() * w, amp = w * 0.02, f = 6 + r() * 6;
        c.beginPath();
        for (let y = 0; y < h * (0.5 + r() * 0.5); y += 4) c.lineTo(x0 + Math.sin(y / h * f) * amp, y);
        c.stroke();
      }
    },
  },
  {
    id: 'fireworks', name: 'Fireworks', cat: 'Events',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, '#000000', 0.3)]]);
      c.globalCompositeOperation = 'screen';
      const cols = [p.m, p.a, '#FFD93D', '#ffffff'];
      for (let f = 0; f < 6; f++) {
        const x = w * (0.1 + r() * 0.8), y = h * (0.15 + r() * 0.45), R = h * (0.1 + r() * 0.12), col = cols[f % cols.length]!;
        glowAt(c, x, y, R * 1.2, col, 0.2);
        c.strokeStyle = hx(col, 0.8);
        c.lineWidth = Math.max(1, h * 0.003);
        for (let i = 0; i < 36; i++) {
          const a = (i / 36) * 6.283;
          c.beginPath();
          c.moveTo(x + Math.cos(a) * R * 0.3, y + Math.sin(a) * R * 0.3);
          c.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
          c.stroke();
        }
      }
      c.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'candles', name: 'Birthday Candles', cat: 'Events',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.3)]]);
      const cols = [p.m, p.a, '#FFD93D', '#6EE7B7', '#FF8FAB'];
      for (let i = 0; i < 7; i++) {
        const x = w * (0.2 + i * 0.1), top = h * (0.5 + r() * 0.08), cw = w * 0.03;
        c.fillStyle = cols[i % cols.length]!;
        c.fillRect(x - cw / 2, top, cw, h * 0.4);
        c.globalCompositeOperation = 'screen';
        glowAt(c, x, top - h * 0.05, h * 0.1, '#FFB547', 0.6);
        c.globalCompositeOperation = 'source-over';
        c.fillStyle = '#FFE7A3';
        c.beginPath();
        c.ellipse(x, top - h * 0.04, cw * 0.3, h * 0.035, 0, 0, 6.283);
        c.fill();
      }
    },
  },
  {
    id: 'rings', name: 'Wedding Rings', cat: 'Events',
    draw: (c, w, h, _r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.35)]]);
      c.globalCompositeOperation = 'screen';
      glowAt(c, w / 2, h / 2, h * 0.5, p.a, 0.4);
      c.globalCompositeOperation = 'source-over';
      c.lineWidth = h * 0.025;
      for (const [dx, col] of [[-0.07, '#E8C766'], [0.07, '#F1F1F1']] as const) {
        c.strokeStyle = col;
        c.shadowColor = 'rgba(0,0,0,0.5)';
        c.shadowBlur = h * 0.02;
        c.beginPath();
        c.ellipse(w / 2 + dx * h * 2, h / 2, h * 0.16, h * 0.16, 0, 0, 6.283);
        c.stroke();
      }
      c.shadowBlur = 0;
      vignette(c, w, h, 0.4);
    },
  },
  {
    id: 'xmas-tree', name: 'Christmas Tree', cat: 'Events',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.3)]]);
      c.fillStyle = hx('#ffffff', 0.7);
      for (let i = 0; i < 120; i++) { c.beginPath(); c.arc(r() * w, r() * h, h * 0.003 * (1 + r() * 2), 0, 6.283); c.fill(); }
      const x = w / 2;
      c.fillStyle = mixHex('#1E6B3A', p.b, 0.3);
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.moveTo(x, h * (0.15 + i * 0.15));
        c.lineTo(x + h * (0.16 + i * 0.07), h * (0.42 + i * 0.15));
        c.lineTo(x - h * (0.16 + i * 0.07), h * (0.42 + i * 0.15));
        c.fill();
      }
      c.fillStyle = '#5a3a1a';
      c.fillRect(x - h * 0.03, h * 0.72, h * 0.06, h * 0.08);
      c.fillStyle = '#FFD93D';
      star(c, x, h * 0.14, h * 0.045, 5, 0.45);
      const cols = [p.m, p.a, '#FFD93D', '#FF5A5A'];
      c.globalCompositeOperation = 'screen';
      for (let i = 0; i < 26; i++) {
        const t = r(), yy = h * (0.22 + t * 0.48), half = h * (0.04 + t * 0.26);
        glowAt(c, x + (r() - 0.5) * half * 1.6, yy, h * 0.02, cols[i % cols.length]!, 0.9);
      }
      c.globalCompositeOperation = 'source-over';
    },
  },
  {
    id: 'snow', name: 'Snowfall', cat: 'Events',
    draw: (c, w, h, r, p, k) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.4)]]);
      c.fillStyle = '#eef4ff';
      ridge(c, w, h, h * 0.85, h * 0.05, 1.3, k, 6);
      for (let i = 0; i < 260; i++) {
        c.fillStyle = hx('#ffffff', 0.4 + r() * 0.6);
        c.beginPath();
        c.arc(r() * w, r() * h, h * 0.002 * (1 + r() * 3), 0, 6.283);
        c.fill();
      }
    },
  },
  {
    id: 'gift', name: 'Gifts', cat: 'Events',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, p.m, 0.35)]], 135);
      const cols = [p.m, p.a, '#FFD93D', '#6EE7B7'];
      for (let i = 0; i < 9; i++) {
        const s = h * (0.08 + r() * 0.08), x = r() * (w - s), y = r() * (h - s);
        c.save();
        c.translate(x + s / 2, y + s / 2);
        c.rotate((r() - 0.5) * 0.6);
        c.fillStyle = hx(cols[i % cols.length]!, 0.85);
        c.fillRect(-s / 2, -s / 2, s, s);
        c.fillStyle = 'rgba(255,255,255,0.8)';
        c.fillRect(-s * 0.08, -s / 2, s * 0.16, s);
        c.fillRect(-s / 2, -s * 0.08, s, s * 0.16);
        c.restore();
      }
      vignette(c, w, h, 0.4);
    },
  },
  {
    id: 'wheat', name: 'Harvest Wheat', cat: 'Events',
    draw: (c, w, h, r, p) => {
      sky(c, w, h, p);
      for (let i = 0; i < 70; i++) {
        const x = r() * w, base = h, top = h * (0.45 + r() * 0.3), bend = (r() - 0.5) * w * 0.05;
        c.strokeStyle = hx(mixHex('#C9A043', p.a, 0.3), 0.8);
        c.lineWidth = Math.max(1, h * 0.003);
        c.beginPath(); c.moveTo(x, base); c.quadraticCurveTo(x, (base + top) / 2, x + bend, top); c.stroke();
        c.fillStyle = mixHex('#E0B95A', p.a, 0.2);
        for (let j = 0; j < 6; j++) { c.beginPath(); c.ellipse(x + bend + (j % 2 ? 3 : -3), top + j * h * 0.012, h * 0.006, h * 0.012, j % 2 ? 0.5 : -0.5, 0, 6.283); c.fill(); }
      }
    },
  },
  {
    id: 'sparklers', name: 'Sparklers', cat: 'Events',
    draw: (c, w, h, r, p) => {
      lin(c, w, h, [[0, p.b], [1, mixHex(p.b, '#000000', 0.3)]]);
      c.globalCompositeOperation = 'screen';
      for (let s = 0; s < 3; s++) {
        const x = w * (0.25 + s * 0.25), y = h * 0.4;
        glowAt(c, x, y, h * 0.15, p.a, 0.5);
        c.strokeStyle = hx(p.a, 0.8);
        c.lineWidth = 1;
        for (let i = 0; i < 60; i++) {
          const a = r() * 6.283, l = h * (0.03 + r() * 0.12);
          c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
        }
      }
      c.globalCompositeOperation = 'source-over';
    },
  },
);

/** Every drawing in many colour sets: at least 200 looks in each category. */
function makeLooks(perCat = 210): Design[] {
  const out: (Design & { j: number })[] = [];
  const P = LOOP_PALETTES.length;
  const countIn = (cat: string) => LOOK_STYLES.filter((x) => x.cat === cat).length;
  LOOK_STYLES.forEach((st, si) => {
    const per = Math.min(P, Math.ceil(perCat / countIn(st.cat)));
    for (let j = 0; j < per; j++) {
      const [pn, m, a, b] = LOOP_PALETTES[(j * 3 + si * 5) % P]!;
      const k = j + si;
      const word = st.id === 'word' ? LOOK_WORDS[Math.round(k * 7) % LOOK_WORDS.length]! : null;
      const name = word ? `${word[0]}${word.slice(1).toLowerCase()} · ${pn}` : `${st.name} · ${pn}`;
      out.push({ j, id: `look-${st.id}-${pn.toLowerCase()}`, name, cat: st.cat, text: '#FFFFFF', draw: (c, w, h, r) => st.draw(c, w, h, r, { m, a, b }, k) });
    }
  });
  // Mix the drawings, so the first screen of each group shows every kind.
  return out.sort((x, y) => x.j - y.j).map(({ j: _j, ...d }) => d);
}
DESIGNS.push(...makeLooks());

/** Designs that move on screen. */
export const isLive = (id: string): boolean => !!DESIGNS.find((d) => d.id === id)?.live;

const cache = new Map<string, string>();

/** Render a design to a data URL (cached). Thumbnails use a small size; slides 1280; PowerPoint 1920. */
const seedOf = (id: string) => rng(id.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));

/**
 * Render a design to a data URL (cached). Thumbnails use a small size; slides 1280; PowerPoint 1920.
 * Live designs include one still frame of their moving layer, unless base=true (the animated layer is drawn on top on screen).
 */
export function renderDesign(id: string, width = 1280, base = false): string {
  const key = `${id}@${width}${base ? ':base' : ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const d = DESIGNS.find((x) => x.id === id) ?? DESIGNS[0]!;
  const w = width, h = Math.round((width * 9) / 16);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  d.draw(ctx, w, h, seedOf(id));
  if (d.live && !base) d.live.frame(ctx, w, h, 3, d.live.init(w, h, seedOf(id + ':live')));
  const url = canvas.toDataURL('image/jpeg', width >= 1280 ? 0.9 : 0.8);
  cache.set(key, url);
  return url;
}

export { seedOf };
