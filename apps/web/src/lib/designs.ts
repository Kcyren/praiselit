/**
 * Built-in artistic slide backgrounds, drawn with <canvas> (no image files → works offline,
 * stays tiny, and exports to PowerPoint as real images). Each design is deterministic.
 */

export interface Design {
  id: string;
  name: string;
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
