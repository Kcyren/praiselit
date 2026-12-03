/**
 * Built-in artistic slide backgrounds, drawn with <canvas> (no image files → works offline,
 * stays tiny, and exports to PowerPoint as real images). Each design is deterministic.
 */

export interface Design {
  id: string;
  name: string;
  /** Text colour that reads best on this design. */
  text: string;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, rnd: () => number) => void;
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

const cache = new Map<string, string>();

/** Render a design to a data URL (cached). Thumbnails use a small size; slides 1280; PowerPoint 1920. */
export function renderDesign(id: string, width = 1280): string {
  const key = `${id}@${width}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const d = DESIGNS.find((x) => x.id === id) ?? DESIGNS[0]!;
  const w = width, h = Math.round((width * 9) / 16);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  d.draw(ctx, w, h, rng(id.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7)));
  const url = canvas.toDataURL('image/jpeg', width >= 1280 ? 0.9 : 0.8);
  cache.set(key, url);
  return url;
}
