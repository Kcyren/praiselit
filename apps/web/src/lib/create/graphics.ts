/**
 * Graphics: painted, illustrated elements (watercolour clouds, doves, wooden crosses, gates of heaven,
 * sketchy flowers, leaves, scrolls…). All drawn here with the canvas, no image files, so they are our
 * own and stay sharp at any size. A picture layer uses one through its src: `art:<id>`.
 *
 * Christian art here uses symbols only (cross, dove, light, Bible, hands): never a face of Jesus.
 */

type Ctx = CanvasRenderingContext2D;
interface Paint { c: Ctx; W: number; H: number; R: () => number; pal: string[]; style: string; k: number }
interface Painter {
  id: string;
  name: string;
  tags: string;
  /** Width ÷ height. */
  aspect: number | ((style: string) => number);
  pals: string[][];
  styles: string[];
  count: number;
  paint: (p: Paint) => void;
}
export interface Graphic { id: string; name: string; collection: string; tags: string; aspect: number }

// ------------------------------------------------------------------ colour and drawing helpers

function rng(seed: number) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hex = (h: string) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgba = (h: string, a: number) => { const [r, g, b] = hex(h); return `rgba(${r},${g},${b},${a})`; };
function mix(a: string, b: string, t: number) {
  const x = hex(a), y = hex(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, '0')).join('');
}
const shade = (h: string, t: number) => (t > 0 ? mix(h, '#ffffff', t) : mix(h, '#000000', -t));
const TAU = Math.PI * 2;

function glow(c: Ctx, x: number, y: number, r: number, col: string, a = 1) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, a));
  g.addColorStop(0.4, rgba(col, a * 0.45));
  g.addColorStop(1, rgba(col, 0));
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}
function puff(c: Ctx, x: number, y: number, r: number, inner: string, outer: string, a = 1) {
  const g = c.createRadialGradient(x - r * 0.25, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, rgba(inner, a));
  g.addColorStop(0.65, rgba(mix(inner, outer, 0.5), a * 0.85));
  g.addColorStop(1, rgba(outer, 0));
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}
/** Soft watercolour edges (where the browser can blur). */
function soft(p: Paint, px: number, f: () => void) {
  const { c } = p;
  c.save();
  try { c.filter = `blur(${Math.max(0.5, px * p.k)}px)`; } catch { /* no filter */ }
  f();
  c.restore();
}
function cloudBank(p: Paint, cx: number, cy: number, w: number, h: number, cols: string[], n = 9) {
  const { c, R } = p;
  for (let layer = 0; layer < 3; layer++) {
    const col = cols[Math.min(layer, cols.length - 1)]!;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1) - 0.5;
      const r = h * (0.35 + R() * 0.35) * (1 - Math.abs(t) * 0.8) * (1 - layer * 0.12);
      puff(c, cx + t * w * (0.9 - layer * 0.1) + (R() - 0.5) * w * 0.06, cy - layer * h * 0.12 + (R() - 0.5) * h * 0.2 + Math.abs(t) * h * 0.3, r, shade(col, 0.5 + layer * 0.15), col, 0.8);
    }
  }
}
function leafPath(c: Ctx, len: number, wid: number, tip = 0.15) {
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(wid, -len * 0.25, wid * 0.9, -len * (0.75 - tip), 0, -len);
  c.bezierCurveTo(-wid * 0.9, -len * (0.75 - tip), -wid, -len * 0.25, 0, 0);
  c.closePath();
}
function leaf(p: Paint, x: number, y: number, len: number, wid: number, ang: number, a: string, b: string, veins = true, line = '') {
  const { c } = p;
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  leafPath(c, len, wid);
  if (line) { c.strokeStyle = line; c.lineWidth = len * 0.025; c.stroke(); }
  else {
    const g = c.createLinearGradient(-wid, 0, wid, -len);
    g.addColorStop(0, a); g.addColorStop(1, b);
    c.fillStyle = g; c.fill();
  }
  if (veins) {
    c.strokeStyle = line || rgba('#ffffff', 0.35);
    c.lineWidth = len * 0.012;
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(wid * 0.08, -len * 0.5, 0, -len * 0.95); c.stroke();
    for (let i = 1; i < 6; i++) {
      const yy = -len * i * 0.15;
      c.beginPath(); c.moveTo(0, yy); c.quadraticCurveTo(wid * 0.4, yy - len * 0.04, wid * 0.62 * (1 - i * 0.1), yy - len * 0.1); c.stroke();
      c.beginPath(); c.moveTo(0, yy); c.quadraticCurveTo(-wid * 0.4, yy - len * 0.04, -wid * 0.62 * (1 - i * 0.1), yy - len * 0.1); c.stroke();
    }
  }
  c.restore();
}
function flame(c: Ctx, x: number, y: number, w: number, h: number, cols: string[], lean = 0) {
  cols.forEach((col, i) => {
    const s = 1 - i * 0.24;
    c.beginPath();
    c.moveTo(x, y);
    c.bezierCurveTo(x - w * s, y - h * s * 0.2, x - w * s * 0.6, y - h * s * 0.7, x + lean * s, y - h * s);
    c.bezierCurveTo(x + w * s * 0.5, y - h * s * 0.65, x + w * s, y - h * s * 0.25, x, y);
    const g = c.createLinearGradient(x, y, x, y - h * s);
    g.addColorStop(0, col); g.addColorStop(1, rgba(col, 0.75));
    c.fillStyle = g;
    c.fill();
  });
}
function noteGlyph(c: Ctx, x: number, y: number, s: number, col: string, two = false) {
  c.fillStyle = col;
  c.save(); c.translate(x, y); c.rotate(-0.35);
  c.beginPath(); c.ellipse(0, 0, s * 0.32, s * 0.22, 0, 0, TAU); c.fill(); c.restore();
  c.fillRect(x + s * 0.24, y - s * 1.2, s * 0.08, s * 1.2);
  if (two) {
    c.save(); c.translate(x + s * 0.9, y - s * 0.2); c.rotate(-0.35); c.beginPath(); c.ellipse(0, 0, s * 0.32, s * 0.22, 0, 0, TAU); c.fill(); c.restore();
    c.fillRect(x + s * 1.14, y - s * 1.4, s * 0.08, s * 1.2);
    c.beginPath(); c.moveTo(x + s * 0.24, y - s * 1.2); c.lineTo(x + s * 1.22, y - s * 1.4); c.lineTo(x + s * 1.22, y - s * 1.2); c.lineTo(x + s * 0.24, y - s * 1.0); c.fill();
  } else {
    c.beginPath(); c.moveTo(x + s * 0.32, y - s * 1.2); c.quadraticCurveTo(x + s * 0.8, y - s * 0.9, x + s * 0.6, y - s * 0.45); c.quadraticCurveTo(x + s * 0.7, y - s * 0.85, x + s * 0.32, y - s * 0.95); c.fill();
  }
}
function starPath(c: Ctx, x: number, y: number, r: number, n: number, inner: number, rot = -Math.PI / 2) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i / (n * 2)) * TAU, rr = i % 2 ? r * inner : r;
    i ? c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath();
}
function heartPath(c: Ctx, x: number, y: number, s: number) {
  c.beginPath();
  c.moveTo(x, y + s * 0.35);
  c.bezierCurveTo(x - s * 0.6, y - s * 0.05, x - s * 0.42, y - s * 0.6, x, y - s * 0.24);
  c.bezierCurveTo(x + s * 0.42, y - s * 0.6, x + s * 0.6, y - s * 0.05, x, y + s * 0.35);
  c.closePath();
}
function rays(c: Ctx, x: number, y: number, r0: number, r1: number, n: number, col: string, a: number, width = 0.04, from = 0, to = TAU) {
  for (let i = 0; i < n; i++) {
    const ang = from + ((i + 0.5) / n) * (to - from), w = width;
    const g = c.createRadialGradient(x, y, r0, x, y, r1);
    g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x + Math.cos(ang - w * 0.3) * r0, y + Math.sin(ang - w * 0.3) * r0);
    c.lineTo(x + Math.cos(ang - w) * r1, y + Math.sin(ang - w) * r1);
    c.lineTo(x + Math.cos(ang + w) * r1, y + Math.sin(ang + w) * r1);
    c.lineTo(x + Math.cos(ang + w * 0.3) * r0, y + Math.sin(ang + w * 0.3) * r0);
    c.fill();
  }
}
const lw = (c: Ctx, w: number, col: string) => { c.lineWidth = w; c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round'; };

// ------------------------------------------------------------------ palettes

const SKY = [['#BFD9F2', '#7FA7D9', '#FFFFFF'], ['#F6D5E0', '#E9A8C0', '#FFFFFF'], ['#FFE7B3', '#F2C46B', '#FFFFFF'], ['#DCD3F5', '#A99BE0', '#FFFFFF'], ['#E8EEF4', '#B9C6D3', '#FFFFFF'], ['#FFD9C2', '#F4A582', '#FFF6EE'], ['#CFEFF2', '#86C9D1', '#FFFFFF'], ['#F3E8D2', '#D8BE8E', '#FFFFFF']];
const GOLD = [['#F5C451', '#B8862B', '#FFF4CC'], ['#FFD86B', '#E09A1A', '#FFFFFF'], ['#E8D3A2', '#A88A4A', '#FFFBEF'], ['#FFF3B0', '#F2B705', '#FFFFFF'], ['#F2E6D0', '#C9A66B', '#FFFFFF'], ['#FFB86B', '#E0702A', '#FFF3E0']];
const WOOD = [['#8B5A2B', '#5C3A1C', '#C08A55'], ['#A9743F', '#6E4523', '#D9A86F'], ['#6B4226', '#3E2614', '#9C6B44'], ['#C9A06B', '#8C6438', '#EED1A1'], ['#D4A64A', '#9C7420', '#FFE7A3'], ['#E8E3DA', '#B9B1A3', '#FFFFFF'], ['#3A3A3A', '#151515', '#6A6A6A']];
const FLORAL = [['#F28AA9', '#C2456E', '#FFD6E2'], ['#F7A541', '#D9641E', '#FFE0A8'], ['#B79CED', '#7D5BC9', '#E9DEFF'], ['#F25C54', '#B5302B', '#FFC2B8'], ['#FFD23F', '#E0A100', '#FFF3B0'], ['#7FC8F8', '#3A86C8', '#D6EEFF'], ['#F4B6C2', '#D98196', '#FFE4EA'], ['#FFFFFF', '#D9D2C5', '#F8F4EC'], ['#E86A92', '#9E2A56', '#FFC2D4'], ['#FF9F6E', '#D9572A', '#FFE0CC']];
const GREEN = [['#5FA35F', '#2F6B3B', '#A8D5A2'], ['#8FB573', '#4E7A3A', '#D2E7B8'], ['#2E8B7A', '#16564B', '#8FD3C3'], ['#9C6BC9', '#5B2E8C', '#E0C7F5'], ['#E06A9A', '#9E2A5E', '#FFC2DA'], ['#3E5C9A', '#1D2F5C', '#9DB4E8'], ['#C9A227', '#7A6012', '#F2DC8C'], ['#E37B40', '#9E4A1C', '#FFC9A3'], ['#6FB0A8', '#336B66', '#C7E8E3']];
const BOHO = [['#C8664B', '#E8B49A', '#7C8B6B', '#F2D1B3'], ['#D9A441', '#C8664B', '#9CAF88', '#F5E6C8'], ['#E8A0A0', '#F2D0C4', '#B5C4B1', '#FFFFFF'], ['#9CAF88', '#DCE5D2', '#C8A27A', '#F3EBDD'], ['#7C9CB5', '#C7D7E3', '#E8C07D', '#F5F0E6'], ['#B5838D', '#E5989B', '#FFB4A2', '#FFCDB2'], ['#FF6B6B', '#FFD93D', '#6BCB77', '#4D96FF']];
const BRIGHT = [['#FF2E97', '#FFD23F', '#2EF2FF', '#7B5CFF'], ['#FF6B6B', '#FFD93D', '#6BCB77', '#4D96FF'], ['#F72585', '#B5179E', '#4CC9F0', '#FFD60A'], ['#D4A64A', '#FFFFFF', '#F5E6C8', '#B8862B'], ['#E63946', '#F1FAEE', '#A8DADC', '#457B9D'], ['#FB8500', '#FFB703', '#219EBC', '#8ECAE6']];
const FIRE = [['#FF3D00', '#FF9100', '#FFD740', '#FFF8E1'], ['#D50000', '#FF6D00', '#FFC400', '#FFFDE7'], ['#2962FF', '#00B0FF', '#80D8FF', '#FFFFFF'], ['#AA00FF', '#E040FB', '#FF80AB', '#FFFFFF'], ['#C77800', '#FFB300', '#FFE082', '#FFFFFF']];
const NIGHT = [['#0B1530', '#3B4A8C', '#F2C46B'], ['#FF7A59', '#FFD166', '#5C3A80'], ['#1B4965', '#5FA8D3', '#FFFFFF'], ['#2D6A4F', '#95D5B2', '#FFE8A3'], ['#3C096C', '#9D4EDD', '#FFD60A'], ['#F4A261', '#E76F51', '#264653']];
const INK = [['#2B2B2B'], ['#B8862B'], ['#3E5C9A'], ['#8B5A2B'], ['#FFFFFF'], ['#C2456E']];

// ------------------------------------------------------------------ painters

const P: Painter[] = [
  {
    id: 'clouds', name: 'Heavenly Clouds', tags: 'heaven cloud clouds sky soft watercolor dreamy peace god heavenly glory air', aspect: (s) => (s === 'wisp' ? 2.4 : s === 'bank' ? 2 : 1.4),
    pals: SKY, styles: ['puffy', 'bank', 'wisp', 'glow', 'stack'], count: 96,
    paint: (p) => {
      const { c, W, H, pal, style } = p;
      if (style === 'glow') glow(c, W * 0.5, H * 0.45, W * 0.45, '#FFF6D8', 0.9);
      soft(p, style === 'wisp' ? 10 : 4, () => {
        if (style === 'stack') { cloudBank(p, W * 0.5, H * 0.72, W * 0.9, H * 0.45, [pal[1]!, pal[0]!, pal[2]!]); cloudBank(p, W * 0.45, H * 0.42, W * 0.6, H * 0.35, [pal[0]!, pal[2]!]); }
        else if (style === 'wisp') for (let i = 0; i < 3; i++) cloudBank(p, W * (0.35 + i * 0.15), H * (0.4 + i * 0.12), W * 0.7, H * 0.4, [pal[i % 2]!, pal[2]!], 12);
        else cloudBank(p, W * 0.5, H * 0.6, W * (style === 'bank' ? 0.95 : 0.8), H * 0.6, [pal[1]!, pal[0]!, pal[2]!], style === 'bank' ? 12 : 8);
      });
    },
  },
  {
    id: 'rays', name: 'Rays of Glory', tags: 'light rays sun glory heaven shine burst god holy radiant sunrise bright', aspect: (s) => (s === 'half' ? 2 : 1),
    pals: GOLD, styles: ['glow', 'lines', 'half', 'flare', 'burst'], count: 60,
    paint: (p) => {
      const { c, W, H, pal, style, R } = p;
      const cx = W / 2, cy = style === 'half' ? H * 0.95 : H / 2;
      if (style === 'lines' || style === 'burst') {
        const n = style === 'lines' ? 28 + Math.floor(R() * 12) : 40;
        lw(c, W * 0.008, pal[1]!);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU, r0 = W * (0.18 + R() * 0.06), r1 = W * (0.3 + R() * 0.17);
          c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); c.stroke();
        }
        if (style === 'burst') glow(c, cx, cy, W * 0.25, pal[0]!, 0.8);
        return;
      }
      glow(c, cx, cy, W * 0.5, pal[0]!, 0.6);
      rays(c, cx, cy, W * 0.04, W * 0.5, style === 'half' ? 18 : 28, pal[2]!, 0.7, 0.05, style === 'half' ? Math.PI : 0, TAU);
      glow(c, cx, cy, W * 0.18, '#FFFFFF', 1);
      if (style === 'flare') {
        for (let i = 0; i < 4; i++) glow(c, cx + W * (0.12 + i * 0.09), cy + H * (0.1 + i * 0.07), W * (0.03 + R() * 0.04), pal[i % 3]!, 0.5);
        c.strokeStyle = rgba(pal[0]!, 0.35); c.lineWidth = W * 0.01; c.beginPath(); c.arc(cx, cy, W * 0.32, 0, TAU); c.stroke();
      }
    },
  },
  {
    id: 'gates', name: 'Gates of Heaven', tags: 'heaven gate gates golden glory paradise eternal life god kingdom stairs', aspect: 1,
    pals: GOLD, styles: ['clouds', 'line', 'stairs'], count: 30,
    paint: (p) => {
      const { c, W, H, pal, style } = p;
      const line = style === 'line';
      if (!line) { glow(c, W / 2, H * 0.45, W * 0.5, '#FFF6D8', 0.9); rays(c, W / 2, H * 0.45, W * 0.1, W * 0.5, 24, pal[2]!, 0.6); }
      else { lw(c, W * 0.005, pal[1]!); for (let i = 0; i < 30; i++) { const a = Math.PI + (i / 29) * Math.PI; c.beginPath(); c.moveTo(W / 2 + Math.cos(a) * W * 0.38, H * 0.48 + Math.sin(a) * W * 0.38); c.lineTo(W / 2 + Math.cos(a) * W * 0.47, H * 0.48 + Math.sin(a) * W * 0.47); c.stroke(); } }
      const gold = (x: number, y: number, w: number, h: number) => {
        if (line) { lw(c, W * 0.008, pal[1]!); c.strokeRect(x, y, w, h); return; }
        const g = c.createLinearGradient(x, 0, x + w, 0);
        g.addColorStop(0, pal[1]!); g.addColorStop(0.5, pal[2]!); g.addColorStop(1, pal[1]!);
        c.fillStyle = g; c.fillRect(x, y, w, h);
      };
      // pillars
      for (const x of [W * 0.2, W * 0.72]) { gold(x, H * 0.3, W * 0.08, H * 0.48); gold(x - W * 0.015, H * 0.27, W * 0.11, H * 0.04); if (!line) glow(c, x + W * 0.04, H * 0.24, W * 0.04, pal[2]!, 1); c.fillStyle = pal[0]!; c.beginPath(); c.arc(x + W * 0.04, H * 0.235, W * 0.025, 0, TAU); line ? c.stroke() : c.fill(); }
      // gate: bars and arch
      lw(c, W * 0.011, line ? pal[1]! : pal[1]!);
      c.beginPath(); c.moveTo(W * 0.28, H * 0.42); c.quadraticCurveTo(W * 0.5, H * 0.2, W * 0.72, H * 0.42); c.stroke();
      lw(c, W * 0.007, pal[0]!);
      for (let i = 1; i < 12; i++) { const x = W * 0.28 + (i / 12) * W * 0.44, top = H * 0.42 - Math.sin((i / 12) * Math.PI) * H * 0.11; c.beginPath(); c.moveTo(x, top); c.lineTo(x, H * 0.78); c.stroke(); }
      c.beginPath(); c.moveTo(W * 0.5, H * 0.32); c.lineTo(W * 0.5, H * 0.78); c.lineWidth = W * 0.012; c.stroke();
      for (const y of [0.5, 0.64]) { c.beginPath(); c.moveTo(W * 0.28, H * y); c.lineTo(W * 0.72, H * y); c.stroke(); }
      if (style === 'stairs') for (let i = 0; i < 5; i++) gold(W * (0.3 - i * 0.04), H * (0.78 + i * 0.035), W * (0.4 + i * 0.08), H * 0.03);
      if (!line) soft(p, 4, () => { cloudBank(p, W * 0.5, H * 0.85, W * 1, H * 0.3, ['#E8EEF4', '#FFFFFF'], 10); });
    },
  },
  {
    id: 'dove', name: 'Peace Doves', tags: 'dove bird peace holy spirit pentecost god heaven baptism olive branch hope', aspect: 1.15,
    pals: [['#FFFFFF', '#C9D3DE', '#8FA0B3'], ['#FFFFFF', '#E3D9C8', '#B8A47E'], ['#F5F7FA', '#BCC8D6', '#6E7F96'], ['#FFF8E7', '#F2C46B', '#B8862B'], ['#FFFFFF', '#D6E4FF', '#7FA7D9']],
    styles: ['paint', 'branch', 'line', 'silhouette', 'glow'], count: 60,
    paint: (p) => {
      const { c, W, H, pal, style, R } = p;
      const flip = R() > 0.5;
      c.save();
      if (flip) { c.translate(W, 0); c.scale(-1, 1); }
      if (style === 'glow') glow(c, W * 0.5, H * 0.5, W * 0.48, '#FFF3C4', 0.8);
      const line = style === 'line', sil = style === 'silhouette';
      const fillOf = (a: string, b: string, x0: number, y0: number, x1: number, y1: number) => { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
      const feathers = (ox: number, oy: number, ang: number, span: number, n: number, len: number, back: boolean) => {
        for (let i = n - 1; i >= 0; i--) {
          const t = i / (n - 1), a = ang + (t - 0.5) * span, l = len * (0.55 + 0.45 * Math.sin(t * Math.PI * 0.9 + 0.2));
          c.save(); c.translate(ox, oy); c.rotate(a);
          c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * 0.5, -l * 0.09, l, 0); c.quadraticCurveTo(l * 0.5, l * 0.09, 0, 0);
          if (line) { lw(c, W * 0.006, pal[2]!); c.stroke(); }
          else { c.fillStyle = sil ? pal[2]! : fillOf(back ? pal[1]! : pal[0]!, pal[1]!, 0, 0, l, 0); c.fill(); if (!sil) { c.strokeStyle = rgba(pal[2]!, 0.35); c.lineWidth = W * 0.003; c.stroke(); } }
          c.restore();
        }
      };
      // back wing, tail, body, front wing
      feathers(W * 0.45, H * 0.48, -2.1, 1.0, 9, W * 0.42, true);
      feathers(W * 0.3, H * 0.6, 2.9, 0.6, 6, W * 0.22, true);
      c.beginPath(); c.ellipse(W * 0.47, H * 0.56, W * 0.22, H * 0.11, -0.25, 0, TAU);
      if (line) { lw(c, W * 0.007, pal[2]!); c.stroke(); } else { c.fillStyle = sil ? pal[2]! : fillOf(pal[0]!, pal[1]!, W * 0.4, H * 0.45, W * 0.5, H * 0.68); c.fill(); }
      c.beginPath(); c.arc(W * 0.67, H * 0.44, W * 0.07, 0, TAU);
      if (line) c.stroke(); else c.fill();
      c.fillStyle = line ? 'transparent' : '#E0A100';
      c.beginPath(); c.moveTo(W * 0.73, H * 0.43); c.lineTo(W * 0.8, H * 0.455); c.lineTo(W * 0.73, H * 0.47); c.closePath(); if (line) c.stroke(); else c.fill();
      if (!sil) { c.fillStyle = '#1A1A1A'; c.beginPath(); c.arc(W * 0.685, H * 0.43, W * 0.009, 0, TAU); c.fill(); }
      feathers(W * 0.5, H * 0.5, -1.25, 1.1, 10, W * 0.46, false);
      if (style === 'branch' || (style === 'paint' && R() > 0.5)) {
        lw(c, W * 0.008, '#6B8E23');
        c.beginPath(); c.moveTo(W * 0.78, H * 0.46); c.quadraticCurveTo(W * 0.88, H * 0.55, W * 0.93, H * 0.66); c.stroke();
        for (let i = 0; i < 6; i++) { const t = 0.15 + i * 0.15; leaf(p, W * (0.78 + t * 0.15), H * (0.46 + t * 0.2), W * 0.07, W * 0.025, (i % 2 ? 0.9 : -0.9) + 2.4, '#8FB573', '#4E7A3A', false); }
      }
      c.restore();
    },
  },
  {
    id: 'cross', name: 'Old Rugged Cross', tags: 'cross jesus christ lord easter good friday faith god church wooden crucifix salvation calvary christian', aspect: 0.75,
    pals: WOOD, styles: ['wood', 'drape', 'thorns', 'glow', 'line'], count: 70,
    paint: (p) => {
      const { c, W, H, pal, style, R } = p;
      const vx = W * 0.42, vw = W * 0.16, hy = H * 0.24, hh = W * 0.15, hx = W * 0.1, hw = W * 0.8;
      if (style === 'glow') { glow(c, W / 2, hy + hh / 2, W * 0.55, '#FFE7A3', 0.9); rays(c, W / 2, hy + hh / 2, W * 0.1, W * 0.55, 20, '#FFF3C4', 0.6); }
      if (style === 'line') {
        lw(c, W * 0.012, pal[0]!);
        c.beginPath(); c.moveTo(vx, H * 0.04); c.lineTo(vx + vw, H * 0.04); c.lineTo(vx + vw, hy); c.lineTo(hx + hw, hy); c.lineTo(hx + hw, hy + hh); c.lineTo(vx + vw, hy + hh); c.lineTo(vx + vw, H * 0.96); c.lineTo(vx, H * 0.96); c.lineTo(vx, hy + hh); c.lineTo(hx, hy + hh); c.lineTo(hx, hy); c.lineTo(vx, hy); c.closePath(); c.stroke();
        return;
      }
      const beam = (x: number, y: number, w: number, h: number, vertical: boolean) => {
        // side for depth
        c.fillStyle = pal[1]!;
        c.beginPath(); c.moveTo(x + w, y); c.lineTo(x + w + W * 0.025, y + W * 0.02); c.lineTo(x + w + W * 0.025, y + h + W * 0.02); c.lineTo(x + W * 0.025, y + h + W * 0.02); c.lineTo(x, y + h); c.lineTo(x + w, y + h); c.closePath(); c.fill();
        const g = vertical ? c.createLinearGradient(x, 0, x + w, 0) : c.createLinearGradient(0, y, 0, y + h);
        g.addColorStop(0, pal[2]!); g.addColorStop(0.45, pal[0]!); g.addColorStop(1, shade(pal[0]!, -0.2));
        c.fillStyle = g; c.fillRect(x, y, w, h);
        // grain
        c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
        c.strokeStyle = rgba(pal[1]!, 0.45); c.lineWidth = W * 0.003;
        for (let i = 0; i < 9; i++) {
          c.beginPath();
          if (vertical) { const gx = x + (i + R()) * (w / 9); c.moveTo(gx, y); for (let t = 0; t <= 1; t += 0.1) c.lineTo(gx + Math.sin(t * 9 + i) * w * 0.03, y + t * h); }
          else { const gy = y + (i + R()) * (h / 9); c.moveTo(x, gy); for (let t = 0; t <= 1; t += 0.1) c.lineTo(x + t * w, gy + Math.sin(t * 9 + i) * h * 0.04); }
          c.stroke();
        }
        if (R() > 0.4) { c.fillStyle = rgba(pal[1]!, 0.5); c.beginPath(); c.ellipse(x + w * (0.3 + R() * 0.4), y + h * (0.3 + R() * 0.4), w * 0.06, h * 0.03 + w * 0.02, 0, 0, TAU); c.fill(); }
        c.restore();
      };
      beam(vx, H * 0.04, vw, H * 0.92, true);
      beam(hx, hy, hw, hh, false);
      if (style === 'drape') {
        const cloth = '#FFFFFF';
        c.fillStyle = cloth; c.strokeStyle = rgba('#9AA5B1', 0.6); c.lineWidth = W * 0.004;
        c.beginPath();
        c.moveTo(W * 0.2, hy + hh * 0.2);
        c.quadraticCurveTo(W * 0.5, hy + hh * 1.6, W * 0.8, hy + hh * 0.2);
        c.lineTo(W * 0.82, hy + hh * 0.6);
        c.quadraticCurveTo(W * 0.86, H * 0.55, W * 0.76, H * 0.62);
        c.quadraticCurveTo(W * 0.74, H * 0.45, W * 0.66, hy + hh * 1.2);
        c.quadraticCurveTo(W * 0.5, hy + hh * 2, W * 0.34, hy + hh * 1.2);
        c.quadraticCurveTo(W * 0.26, H * 0.45, W * 0.24, H * 0.62);
        c.quadraticCurveTo(W * 0.14, H * 0.55, W * 0.18, hy + hh * 0.6);
        c.closePath(); c.fill(); c.stroke();
        for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(W * (0.3 + i * 0.1), hy + hh * 0.5); c.quadraticCurveTo(W * (0.32 + i * 0.09), hy + hh * 1.3, W * (0.36 + i * 0.07), hy + hh * 1.6); c.stroke(); }
      }
      if (style === 'thorns') {
        const cx = W / 2, cy = hy + hh / 2;
        lw(c, W * 0.012, '#5C4630');
        for (let k = 0; k < 3; k++) { c.beginPath(); for (let i = 0; i <= 60; i++) { const a = (i / 60) * TAU; const r = W * (0.16 + Math.sin(a * 5 + k) * 0.012); i ? c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.55) : c.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.55); } c.stroke(); }
        lw(c, W * 0.006, '#3E2614');
        for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, r = W * 0.16; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.55; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a + 0.8) * W * 0.035, y + Math.sin(a + 0.8) * W * 0.025); c.stroke(); }
      }
    },
  },
  {
    id: 'calvary', name: 'Calvary Hill', tags: 'calvary three crosses hill easter good friday golgotha jesus christ lord sunset faith', aspect: 1.6,
    pals: NIGHT, styles: ['line', 'sunset', 'silhouette'], count: 30,
    paint: (p) => {
      const { c, W, H, pal, style } = p;
      const ink = style === 'line' ? INK[Math.floor(p.R() * 4)]![0]! : '#1A1A1A';
      if (style === 'sunset') {
        c.save(); c.beginPath(); c.ellipse(W / 2, H * 0.55, W * 0.3, H * 0.44, 0, 0, TAU); c.clip();
        const g = c.createLinearGradient(0, H * 0.1, 0, H); g.addColorStop(0, pal[0]!); g.addColorStop(0.6, pal[1]!); g.addColorStop(1, pal[2]!); c.fillStyle = g; c.fillRect(0, 0, W, H);
        glow(c, W / 2, H * 0.72, W * 0.2, '#FFF3C4', 1); c.restore();
      }
      const cross = (x: number, y: number, s: number) => {
        if (style === 'line') { lw(c, W * 0.006, ink); c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - s); c.moveTo(x - s * 0.32, y - s * 0.72); c.lineTo(x + s * 0.32, y - s * 0.72); c.stroke(); return; }
        c.fillStyle = ink; c.fillRect(x - s * 0.05, y - s, s * 0.1, s); c.fillRect(x - s * 0.33, y - s * 0.76, s * 0.66, s * 0.09);
      };
      c.beginPath(); c.moveTo(W * 0.08, H * 0.92); c.quadraticCurveTo(W * 0.5, H * 0.58, W * 0.92, H * 0.92);
      if (style === 'line') { lw(c, W * 0.004, ink); c.stroke(); } else { c.lineTo(W * 0.92, H * 0.95); c.lineTo(W * 0.08, H * 0.95); c.fillStyle = ink; c.fill(); }
      cross(W * 0.5, H * 0.72, H * 0.5); cross(W * 0.36, H * 0.8, H * 0.32); cross(W * 0.64, H * 0.8, H * 0.32);
    },
  },
  {
    id: 'bible', name: 'Holy Bible', tags: 'bible book word scripture god holy gospel study read church verse devotion', aspect: 1.2,
    pals: [['#5C2E1A', '#3A1C10', '#D4A64A'], ['#1F2937', '#0B1220', '#D4A64A'], ['#7A1F33', '#4A0F1E', '#F2C46B'], ['#F5F0E6', '#C9BFA8', '#B8862B'], ['#1D3A5C', '#0E1F33', '#E8D3A2'], ['#2F4A2F', '#172817', '#E8D3A2']],
    styles: ['closed', 'leaves', 'cross', 'open'], count: 32,
    paint: (p) => {
      const { c, W, H, pal, style } = p;
      if (style === 'leaves') for (let i = 0; i < 9; i++) { leaf(p, W * (0.18 + i * 0.03), H * (0.8 - i * 0.07), W * 0.13, W * 0.04, -0.4 - i * 0.12, '#C9A227', '#7A6012', false); leaf(p, W * (0.82 - i * 0.03), H * (0.8 - i * 0.07), W * 0.13, W * 0.04, 0.4 + i * 0.12, '#C9A227', '#7A6012', false); }
      if (style === 'cross') { c.save(); c.translate(W * 0.68, H * 0.45); c.rotate(0.35); c.fillStyle = '#8B5A2B'; c.fillRect(-W * 0.03, -H * 0.42, W * 0.06, H * 0.7); c.fillRect(-W * 0.13, -H * 0.28, W * 0.26, W * 0.055); c.restore(); }
      if (style === 'open') {
        for (const s of [-1, 1]) {
          c.beginPath(); c.moveTo(W / 2, H * 0.3); c.quadraticCurveTo(W / 2 + s * W * 0.2, H * 0.22, W / 2 + s * W * 0.4, H * 0.28); c.lineTo(W / 2 + s * W * 0.4, H * 0.78); c.quadraticCurveTo(W / 2 + s * W * 0.2, H * 0.72, W / 2, H * 0.8); c.closePath();
          c.fillStyle = '#FBF7EE'; c.fill(); c.strokeStyle = '#C9BFA8'; c.lineWidth = W * 0.004; c.stroke();
          c.strokeStyle = rgba('#8C8170', 0.5); for (let i = 0; i < 9; i++) { const y = H * (0.36 + i * 0.045); c.beginPath(); c.moveTo(W / 2 + s * W * 0.06, y); c.lineTo(W / 2 + s * W * 0.34, y - H * 0.01); c.stroke(); }
        }
        c.fillStyle = pal[0]!; c.fillRect(W * 0.08, H * 0.78, W * 0.84, H * 0.05);
        glow(c, W / 2, H * 0.3, W * 0.3, '#FFF3C4', 0.6);
        return;
      }
      // closed book, three-quarter view
      c.save(); c.translate(W * 0.5, H * 0.52); c.rotate(-0.12);
      const bw = W * 0.46, bh = H * 0.6, t = W * 0.07;
      c.fillStyle = '#F3EBDD'; c.beginPath(); c.moveTo(-bw / 2 + t, -bh / 2 + t * 0.4); c.lineTo(bw / 2 + t, -bh / 2 + t * 0.4); c.lineTo(bw / 2 + t, bh / 2 + t * 0.4); c.lineTo(-bw / 2 + t, bh / 2 + t * 0.4); c.fill();
      c.strokeStyle = rgba('#B9AE98', 0.8); c.lineWidth = W * 0.002; for (let i = 0; i < 10; i++) { c.beginPath(); c.moveTo(bw / 2 + t * (i / 10), -bh / 2 + t * 0.4); c.lineTo(bw / 2 + t * (i / 10), bh / 2 + t * 0.4); c.stroke(); }
      c.fillStyle = pal[2]!; c.fillRect(-bw / 2, bh / 2, bw + t, t * 0.35);
      const g = c.createLinearGradient(-bw / 2, -bh / 2, bw / 2, bh / 2); g.addColorStop(0, shade(pal[0]!, 0.15)); g.addColorStop(1, pal[1]!);
      c.fillStyle = g; c.beginPath(); c.roundRect(-bw / 2, -bh / 2, bw, bh, W * 0.015); c.fill();
      c.fillStyle = shade(pal[1]!, -0.2); c.fillRect(-bw / 2, -bh / 2, W * 0.035, bh);
      c.strokeStyle = pal[2]!; c.lineWidth = W * 0.004; c.strokeRect(-bw / 2 + W * 0.05, -bh / 2 + W * 0.03, bw - W * 0.08, bh - W * 0.06);
      c.fillStyle = pal[2]!; c.fillRect(-W * 0.012 + W * 0.02, -bh * 0.22, W * 0.024, bh * 0.36); c.fillRect(-W * 0.06 + W * 0.02, -bh * 0.12, W * 0.12, W * 0.022);
      c.fillStyle = '#B5302B'; c.fillRect(bw * 0.2, bh / 2, W * 0.025, H * 0.1);
      c.restore();
    },
  },
  {
    id: 'rosary', name: 'Prayer Beads', tags: 'rosary prayer pray beads catholic faith devotion cross', aspect: 0.8,
    pals: [['#8B5A2B', '#C08A55', '#D4A64A'], ['#F5F0E6', '#FFFFFF', '#C0C4CC'], ['#7FC8F8', '#D6EEFF', '#C0C4CC'], ['#B5302B', '#F25C54', '#D4A64A'], ['#2B2B2B', '#6A6A6A', '#C0C4CC'], ['#B79CED', '#E9DEFF', '#D4A64A']],
    styles: ['loop', 'drop'], count: 24,
    paint: (p) => {
      const { c, W, H, pal, style } = p;
      const bead = (x: number, y: number, r: number) => { const g = c.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r); g.addColorStop(0, pal[1]!); g.addColorStop(1, pal[0]!); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
      const n = 40, cy = style === 'drop' ? H * 0.32 : H * 0.36;
      lw(c, W * 0.004, pal[2]!);
      c.beginPath(); c.ellipse(W / 2, cy, W * 0.36, H * 0.26, 0, 0, TAU); c.stroke();
      for (let i = 0; i < n; i++) { const a = Math.PI / 2 + 0.25 + (i / n) * (TAU - 0.5); bead(W / 2 + Math.cos(a) * W * 0.36, cy + Math.sin(a) * H * 0.26, i % 10 === 0 ? W * 0.03 : W * 0.022); }
      const y0 = cy + H * 0.26;
      c.fillStyle = pal[2]!; c.beginPath(); c.arc(W / 2, y0, W * 0.035, 0, TAU); c.fill();
      for (let i = 1; i <= 5; i++) bead(W / 2, y0 + i * H * 0.045, i === 1 || i === 5 ? W * 0.026 : W * 0.02);
      const cx = W / 2, top = y0 + H * 0.29;
      c.fillStyle = pal[2]!; c.fillRect(cx - W * 0.018, top, W * 0.036, H * 0.17); c.fillRect(cx - W * 0.07, top + H * 0.04, W * 0.14, W * 0.034);
    },
  },
  {
    id: 'hands', name: 'Praying Hands', tags: 'praying hands prayer pray worship hands raised surrender god faith intercession thanks', aspect: 0.8,
    pals: [['#2B2B2B'], ['#B8862B'], ['#8B5A2B'], ['#F1C9A5'], ['#C68B59'], ['#8D5524'], ['#3E5C9A']],
    styles: ['line', 'filled', 'rays', 'glow'], count: 28,
    paint: (p) => {
      const { c, W, H, pal, style } = p;
      const ink = pal[0]!;
      const skin = ['#F1C9A5', '#C68B59', '#8D5524'].includes(ink);
      const filled = style === 'filled' || style === 'glow' || skin;
      const tone = skin ? ink : '#E8B98F';
      if (style === 'glow') { glow(c, W / 2, H * 0.3, W * 0.5, '#FFE7A3', 0.85); rays(c, W / 2, H * 0.3, W * 0.12, W * 0.55, 22, '#FFF3C4', 0.55); }
      if (style === 'rays') { lw(c, W * 0.006, ink); for (let i = 0; i < 17; i++) { const a = Math.PI * 1.08 + (i / 16) * Math.PI * 0.84; c.beginPath(); c.moveTo(W / 2 + Math.cos(a) * W * 0.3, H * 0.34 + Math.sin(a) * W * 0.3); c.lineTo(W / 2 + Math.cos(a) * W * 0.44, H * 0.34 + Math.sin(a) * W * 0.44); c.stroke(); } }
      const X = (f: number) => W * f, Y = (f: number) => H * f;
      const half = (s: 1 | -1) => {
        const x = (f: number) => W / 2 + s * X(f);
        const fillOf = () => { if (filled) { const g = c.createLinearGradient(x(0), 0, x(0.22), 0); g.addColorStop(0, shade(tone, 0.14)); g.addColorStop(1, shade(tone, -0.1)); return g; } return shade(ink, 0.9); };
        const edge = filled ? shade(tone, -0.42) : ink, ew = filled ? W * 0.006 : W * 0.008;
        // one finger: a rounded capsule from its tip down into the palm
        const finger = (tx: number, ty: number, bx: number, by: number, w: number) => {
          const ang = Math.atan2(Y(by) - Y(ty), x(bx) - x(tx)) - Math.PI / 2, len = Math.hypot(Y(by) - Y(ty), x(bx) - x(tx));
          c.save(); c.translate(x(tx), Y(ty)); c.rotate(ang);
          c.beginPath(); c.roundRect(-X(w) / 2, 0, X(w), len, [X(w) / 2, X(w) / 2, X(w) * 0.2, X(w) * 0.2]);
          c.restore(); c.fillStyle = fillOf(); c.fill(); lw(c, ew, edge); c.stroke();
        };
        finger(0.165, 0.25, 0.155, 0.48, 0.055);
        finger(0.11, 0.14, 0.12, 0.46, 0.066);
        finger(0.04, 0.05, 0.065, 0.44, 0.075);
        // palm and wrist: filled, outlined only on the outside and bottom
        c.beginPath(); c.moveTo(x(0), Y(0.3)); c.lineTo(x(0.1), Y(0.32)); c.lineTo(x(0.185), Y(0.4));
        c.bezierCurveTo(x(0.205), Y(0.5), x(0.2), Y(0.6), x(0.155), Y(0.72)); c.lineTo(x(0), Y(0.72)); c.closePath();
        c.fillStyle = fillOf(); c.fill();
        c.beginPath(); c.moveTo(x(0.185), Y(0.4)); c.bezierCurveTo(x(0.205), Y(0.5), x(0.2), Y(0.6), x(0.155), Y(0.72)); lw(c, ew, edge); c.stroke();
        // sleeve cuff
        c.beginPath(); c.moveTo(x(0.005), Y(0.71)); c.quadraticCurveTo(x(0.14), Y(0.69), x(0.23), Y(0.72)); c.quadraticCurveTo(x(0.29), Y(0.84), x(0.3), Y(0.97)); c.lineTo(x(0), Y(0.97)); c.closePath();
        c.fillStyle = filled ? (skin || style === "glow" ? "#FFFFFF" : shade(ink, 0.85)) : shade(ink, 0.94); c.fill(); lw(c, ew, filled ? "#9AA5B1" : ink); c.stroke();
        lw(c, W * 0.005, filled ? "#C3CBD3" : ink); c.beginPath(); c.moveTo(x(0.02), Y(0.77)); c.quadraticCurveTo(x(0.15), Y(0.755), x(0.25), Y(0.78)); c.stroke();
        // knuckle creases
        lw(c, W * 0.004, edge);
        for (const [fx, fy] of [[0.06, 0.25], [0.112, 0.3], [0.158, 0.37]] as const) { c.beginPath(); c.moveTo(x(fx - 0.02), Y(fy)); c.quadraticCurveTo(x(fx), Y(fy + 0.012), x(fx + 0.02), Y(fy)); c.stroke(); }
        // thumb, resting in front along the middle
        c.beginPath(); c.moveTo(x(0.004), Y(0.36)); c.bezierCurveTo(x(0.05), Y(0.33), x(0.1), Y(0.4), x(0.095), Y(0.5));
        c.bezierCurveTo(x(0.09), Y(0.58), x(0.05), Y(0.63), x(0.004), Y(0.64)); c.closePath();
        c.fillStyle = filled ? shade(tone, 0.08) : shade(ink, 0.94); c.fill(); lw(c, ew, edge); c.stroke();
        lw(c, W * 0.004, edge); c.beginPath(); c.moveTo(x(0.03), Y(0.38)); c.quadraticCurveTo(x(0.055), Y(0.39), x(0.06), Y(0.415)); c.stroke();
      };
      half(1); half(-1);
      lw(c, W * 0.006, filled ? shade(tone, -0.4) : ink);
      c.beginPath(); c.moveTo(W / 2, Y(0.06)); c.lineTo(W / 2, Y(0.36)); c.stroke();
    },
  },
  {
    id: 'paper', name: 'Parchment & Scrolls', tags: 'paper parchment scroll old vintage note banner sign label background texture letter ancient', aspect: (s) => (s === 'scroll' ? 2.6 : s === 'torn' ? 1.3 : 1),
    pals: [['#F3E3C3', '#D9B98A', '#A67C52'], ['#FFF5D6', '#E8C878', '#B8862B'], ['#F5EDE0', '#E2D2B8', '#B59E7E'], ['#FFE9A8', '#F2B705', '#B07F00'], ['#EFE6D8', '#CBBBA3', '#8C7A62']],
    styles: ['aged', 'scroll', 'torn', 'curl'], count: 32,
    paint: (p) => {
      const { c, W, H, pal, style, R } = p;
      const paperFill = (x0: number, y0: number, x1: number, y1: number) => { const g = c.createRadialGradient((x0 + x1) / 2, (y0 + y1) / 2, 0, (x0 + x1) / 2, (y0 + y1) / 2, Math.max(x1 - x0, y1 - y0) * 0.7); g.addColorStop(0, shade(pal[0]!, 0.25)); g.addColorStop(0.7, pal[0]!); g.addColorStop(1, pal[1]!); return g; };
      if (style === 'scroll') {
        const y0 = H * 0.18, y1 = H * 0.82;
        c.fillStyle = paperFill(W * 0.1, y0, W * 0.9, y1);
        c.beginPath(); c.moveTo(W * 0.1, y0); c.quadraticCurveTo(W * 0.5, y0 + H * 0.06, W * 0.9, y0); c.lineTo(W * 0.9, y1); c.quadraticCurveTo(W * 0.5, y1 + H * 0.06, W * 0.1, y1); c.closePath(); c.fill();
        for (const x of [W * 0.06, W * 0.9]) {
          const g = c.createLinearGradient(x, 0, x + W * 0.05, 0); g.addColorStop(0, pal[2]!); g.addColorStop(0.5, shade(pal[1]!, 0.3)); g.addColorStop(1, pal[2]!);
          c.fillStyle = g; c.beginPath(); c.roundRect(x, y0 - H * 0.08, W * 0.05, y1 - y0 + H * 0.2, W * 0.025); c.fill();
        }
        return;
      }
      const pts: [number, number][] = [];
      const m = W * 0.06, x0 = m, y0 = H * 0.06, x1 = W - m, y1 = H - H * 0.06;
      const jag = style === 'torn' ? 0.03 : 0.008;
      for (let i = 0; i <= 20; i++) pts.push([x0 + (x1 - x0) * (i / 20), y0 + (R() - 0.5) * H * jag]);
      for (let i = 0; i <= 20; i++) pts.push([x1 + (R() - 0.5) * W * jag, y0 + (y1 - y0) * (i / 20)]);
      for (let i = 20; i >= 0; i--) pts.push([x0 + (x1 - x0) * (i / 20), y1 + (R() - 0.5) * H * jag]);
      for (let i = 20; i >= 0; i--) pts.push([x0 + (R() - 0.5) * W * jag, y0 + (y1 - y0) * (i / 20)]);
      c.save(); c.shadowColor = 'rgba(0,0,0,0.18)'; c.shadowBlur = W * 0.03 * p.k; c.shadowOffsetY = H * 0.01 * p.k;
      c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
      c.fillStyle = paperFill(x0, y0, x1, y1); c.fill(); c.restore();
      c.save(); c.clip();
      for (let i = 0; i < 6; i++) glow(c, W * R(), H * R(), W * (0.08 + R() * 0.15), pal[2]!, 0.12);
      if (style === 'aged') { c.strokeStyle = rgba(pal[2]!, 0.5); c.lineWidth = W * 0.02; c.stroke(); }
      c.restore();
      if (style === 'curl') {
        c.fillStyle = shade(pal[1]!, -0.05); c.beginPath(); c.moveTo(x1, y1 - H * 0.2); c.quadraticCurveTo(x1 - W * 0.05, y1 - H * 0.05, x1 - W * 0.2, y1); c.quadraticCurveTo(x1 - W * 0.12, y1 - H * 0.12, x1, y1 - H * 0.2); c.fill();
      }
    },
  },
  {
    id: 'ribbon', name: 'Golden Ribbons', tags: 'ribbon banner label title award gold red celebration sign header', aspect: 3,
    pals: [['#F5C451', '#B8862B', '#FFF4CC'], ['#E63946', '#9D1C26', '#FF8A93'], ['#1D3A5C', '#0E1F33', '#5C87B8'], ['#E86A92', '#9E2A56', '#FFC2D4'], ['#2E8B7A', '#16564B', '#8FD3C3'], ['#7B5CFF', '#4A2FB8', '#C7B8FF']],
    styles: ['wave', 'flat', 'arc'], count: 24,
    paint: (p) => {
      const { c, W, H, pal, style } = p;
      const bend = style === 'arc' ? H * 0.18 : style === 'wave' ? H * 0.06 : 0;
      for (const s of [-1, 1]) {
        const x = W / 2 + s * W * 0.36;
        c.fillStyle = pal[1]!;
        c.beginPath(); c.moveTo(x, H * 0.35 + bend * 0.6); c.lineTo(x + s * W * 0.14, H * 0.35 + bend * 0.7); c.lineTo(x + s * W * 0.1, H * 0.55 + bend * 0.7); c.lineTo(x + s * W * 0.14, H * 0.75 + bend * 0.7); c.lineTo(x, H * 0.75 + bend * 0.6); c.closePath(); c.fill();
        c.fillStyle = shade(pal[1]!, -0.3); c.beginPath(); c.moveTo(x, H * 0.62 + bend * 0.6); c.lineTo(x - s * W * 0.04, H * 0.75 + bend * 0.55); c.lineTo(x, H * 0.75 + bend * 0.6); c.fill();
      }
      const g = c.createLinearGradient(0, H * 0.2, 0, H * 0.65); g.addColorStop(0, pal[2]!); g.addColorStop(0.35, pal[0]!); g.addColorStop(1, pal[1]!);
      c.fillStyle = g;
      c.beginPath(); c.moveTo(W * 0.14, H * 0.22 + bend); c.quadraticCurveTo(W * 0.5, H * 0.22 - bend, W * 0.86, H * 0.22 + bend); c.lineTo(W * 0.86, H * 0.62 + bend); c.quadraticCurveTo(W * 0.5, H * 0.62 - bend, W * 0.14, H * 0.62 + bend); c.closePath(); c.fill();
    },
  },
  {
    id: 'rainbow', name: 'Organic Rainbows', tags: 'rainbow boho kids promise covenant noah cute pastel arch children sunday school', aspect: 1.25,
    pals: BOHO, styles: ['bands', 'dots', 'clouds', 'outline'], count: 32,
    paint: (p) => {
      const { c, W, H, pal, style } = p;
      const cx = W / 2, cy = H * 0.85;
      const n = 4;
      for (let i = 0; i < n; i++) {
        const r = W * (0.42 - i * 0.085), col = pal[i % pal.length]!;
        c.beginPath(); c.arc(cx, cy, r, Math.PI, TAU);
        if (style === 'outline') { lw(c, W * 0.012, col); c.setLineDash(i % 2 ? [W * 0.012, W * 0.025] : []); c.stroke(); c.setLineDash([]); continue; }
        lw(c, W * 0.08, col); c.lineCap = 'butt'; c.stroke();
        if (style === 'dots' && i % 2 === 0) { c.fillStyle = shade(col, 0.6); for (let k = 1; k < 14; k++) { const a = Math.PI + (k / 14) * Math.PI; c.beginPath(); c.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, W * 0.009, 0, TAU); c.fill(); } }
      }
      if (style === 'clouds') for (const x of [W * 0.12, W * 0.88]) { c.fillStyle = '#FFFFFF'; for (const [dx, dy, r] of [[-0.06, 0, 0.06], [0, -0.04, 0.075], [0.06, 0, 0.06]] as const) { c.beginPath(); c.arc(x + dx * W, cy - H * 0.02 + dy * W, r * W, 0, TAU); c.fill(); } }
    },
  },
  {
    id: 'flower', name: 'Sketchy Flowers', tags: 'flower flowers floral bloom spring garden wedding nature mother day bouquet blossom petal', aspect: 0.8,
    pals: FLORAL, styles: ['round', 'pointed', 'layered', 'tulip', 'sketch', 'daisy'], count: 150,
    paint: (p) => {
      const { c, W, H, pal, style, R } = p;
      const heads = 1 + Math.floor(R() * 3);
      for (let h = 0; h < heads; h++) {
        const hx = W * (0.5 + (h - (heads - 1) / 2) * 0.26), hy = H * (0.3 + R() * 0.12) + h * H * 0.04, r = W * (0.17 - heads * 0.015);
        lw(c, W * 0.012, '#4E7A3A');
        c.beginPath(); c.moveTo(hx, hy); c.quadraticCurveTo(hx + (R() - 0.5) * W * 0.2, H * 0.7, W * 0.5, H * 0.97); c.stroke();
        leaf(p, (hx + W * 0.5) / 2, H * 0.72, W * 0.18, W * 0.06, -0.7 - R() * 0.4, '#8FB573', '#4E7A3A', true, style === 'sketch' ? '#2F4A2F' : '');
        if (R() > 0.4) leaf(p, (hx + W * 0.5) / 2, H * 0.8, W * 0.16, W * 0.05, 0.7 + R() * 0.4, '#8FB573', '#4E7A3A', true, style === 'sketch' ? '#2F4A2F' : '');
        c.save(); c.translate(hx, hy);
        if (style === 'tulip') {
          for (const [a, s] of [[-0.35, 0.9], [0.35, 0.9], [0, 1]] as const) { c.save(); c.rotate(a); c.beginPath(); c.moveTo(0, r * 0.6); c.bezierCurveTo(-r * 0.7 * s, r * 0.4, -r * 0.6 * s, -r * 0.6, 0, -r * 0.9 * s); c.bezierCurveTo(r * 0.6 * s, -r * 0.6, r * 0.7 * s, r * 0.4, 0, r * 0.6); const g = c.createLinearGradient(0, -r, 0, r); g.addColorStop(0, pal[2]!); g.addColorStop(1, pal[0]!); c.fillStyle = g; c.fill(); c.strokeStyle = rgba(pal[1]!, 0.6); c.lineWidth = W * 0.004; c.stroke(); c.restore(); }
        } else {
          const n = style === 'daisy' ? 16 : style === 'pointed' ? 8 : 5 + Math.floor(R() * 3);
          const rings = style === 'layered' ? 2 : 1;
          for (let ring = 0; ring < rings; ring++) {
            const rr = r * (1 - ring * 0.35);
            for (let i = 0; i < n; i++) {
              c.save(); c.rotate((i / n) * TAU + ring * 0.3);
              c.beginPath();
              const wd = style === 'daisy' ? rr * 0.14 : style === 'pointed' ? rr * 0.3 : rr * 0.48;
              c.moveTo(0, 0); c.bezierCurveTo(wd, -rr * 0.3, wd, -rr * (style === 'pointed' ? 0.8 : 1), 0, -rr); c.bezierCurveTo(-wd, -rr * (style === 'pointed' ? 0.8 : 1), -wd, -rr * 0.3, 0, 0);
              const g = c.createLinearGradient(0, 0, 0, -rr); g.addColorStop(0, ring ? pal[1]! : shade(pal[1]!, 0.1)); g.addColorStop(1, ring ? pal[0]! : pal[2]!);
              if (style === 'sketch') { c.fillStyle = rgba(pal[0]!, 0.8); c.fill(); lw(c, W * 0.004, '#2B2B2B'); c.stroke(); } else { c.fillStyle = style === 'daisy' ? '#FFFFFF' : g; c.fill(); c.strokeStyle = rgba(pal[1]!, 0.4); c.lineWidth = W * 0.003; c.stroke(); }
              c.restore();
            }
          }
          c.fillStyle = style === 'daisy' ? '#F2B705' : shade(pal[1]!, -0.35);
          c.beginPath(); c.arc(0, 0, r * 0.22, 0, TAU); c.fill();
          c.fillStyle = rgba('#FFFFFF', 0.7); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; c.beginPath(); c.arc(Math.cos(a) * r * 0.12, Math.sin(a) * r * 0.12, r * 0.025, 0, TAU); c.fill(); }
        }
        c.restore();
      }
    },
  },
  {
    id: 'leaves', name: 'Bright Leaves', tags: 'leaf leaves plant tropical nature green botanical monstera palm foliage garden summer', aspect: 0.8,
    pals: GREEN, styles: ['simple', 'monstera', 'palm', 'heart', 'line'], count: 72,
    paint: (p) => {
      const { c, W, H, pal, style } = p;
      if (style === 'monstera') {
        c.save(); c.translate(W * 0.5, H * 0.95); c.rotate(-0.2);
        lw(c, W * 0.014, pal[1]!); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -H * 0.25); c.stroke();
        c.translate(0, -H * 0.2);
        c.beginPath(); c.ellipse(0, -H * 0.33, W * 0.36, H * 0.36, 0, 0, TAU);
        const g = c.createLinearGradient(-W * 0.3, 0, W * 0.3, -H * 0.6); g.addColorStop(0, pal[1]!); g.addColorStop(1, pal[0]!); c.fillStyle = g; c.fill();
        c.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const a = -Math.PI / 2 + s * (0.5 + i * 0.35); c.beginPath(); c.moveTo(Math.cos(a) * W * 0.12, -H * 0.33 + Math.sin(a) * H * 0.12); c.lineTo(Math.cos(a) * W * 0.4, -H * 0.33 + Math.sin(a) * H * 0.4); c.lineWidth = W * 0.025; c.stroke(); }
        c.globalCompositeOperation = 'source-over';
        lw(c, W * 0.008, rgba('#FFFFFF', 0.4)); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -H * 0.66); c.stroke();
        c.restore();
        return;
      }
      if (style === 'palm') {
        lw(c, W * 0.01, pal[1]!); c.beginPath(); c.moveTo(W * 0.5, H * 0.97); c.quadraticCurveTo(W * 0.45, H * 0.5, W * 0.6, H * 0.06); c.stroke();
        for (let i = 0; i < 16; i++) { const t = 0.12 + i * 0.052, x = W * (0.5 - t * 0.02 + t * t * 0.12), y = H * (0.97 - t * 0.9); leaf(p, x, y, W * (0.28 - t * 0.15), W * 0.035, -1.1 - t * 0.3, pal[0]!, pal[1]!, false); leaf(p, x, y, W * (0.28 - t * 0.15), W * 0.035, 1.1 + t * 0.1, pal[0]!, pal[1]!, false); }
        return;
      }
      if (style === 'heart') {
        c.save(); c.translate(W / 2, H * 0.45); c.rotate(Math.PI); heartPath(c, 0, 0, W * 0.75); const g = c.createLinearGradient(0, -H * 0.3, 0, H * 0.3); g.addColorStop(0, pal[0]!); g.addColorStop(1, pal[1]!); c.fillStyle = g; c.fill(); c.restore();
        lw(c, W * 0.008, rgba('#FFFFFF', 0.45)); c.beginPath(); c.moveTo(W / 2, H * 0.92); c.lineTo(W / 2, H * 0.3); c.stroke();
        for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { c.beginPath(); c.moveTo(W / 2, H * (0.75 - i * 0.12)); c.quadraticCurveTo(W / 2 + s * W * 0.15, H * (0.7 - i * 0.12), W / 2 + s * W * 0.28, H * (0.6 - i * 0.12)); c.stroke(); }
        return;
      }
      const line = style === 'line' ? pal[1]! : '';
      leaf(p, W * 0.5, H * 0.97, H * 0.9, W * 0.32, 0.12, pal[0]!, pal[2]!, true, line);
    },
  },
  {
    id: 'foliage', name: 'Bold Foliage', tags: 'foliage leaves plants bouquet greenery botanical nature arrangement wedding corner', aspect: 1,
    pals: GREEN, styles: ['fan', 'spray', 'corner'], count: 72,
    paint: (p) => {
      const { c, W, H, pal, style, R } = p;
      const n = style === 'spray' ? 9 : 6;
      const ox = style === 'corner' ? W * 0.1 : W / 2, oy = style === 'corner' ? H * 0.95 : H * 0.95;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1), ang = style === 'corner' ? 0.1 + t * 1.3 : -0.9 + t * 1.8;
        const len = H * (0.5 + R() * 0.35), col = pal[i % 3]!;
        lw(c, W * 0.006, pal[1]!); c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox + Math.sin(ang) * len * 0.3, oy - Math.cos(ang) * len * 0.3); c.stroke();
        leaf(p, ox + Math.sin(ang) * len * 0.25, oy - Math.cos(ang) * len * 0.25, len * 0.75, W * (style === 'spray' ? 0.06 : 0.11), ang, col, shade(col, -0.25), true);
      }
    },
  },
  {
    id: 'gradient', name: 'Soft Gradients', tags: 'gradient fade glow color blend overlay soft light background ombre', aspect: (s) => (s === 'wide' ? 2 : 1),
    pals: [['#000000', '#000000'], ['#FF9F1C', '#FFE0A8'], ['#3A57FF', '#C7D2FE'], ['#FF2E97', '#FFD23F'], ['#7B5CFF', '#2EF2FF'], ['#FFFFFF', '#FFFFFF'], ['#D4A64A', '#FFF4CC'], ['#14233D', '#4C6FA8']],
    styles: ['down', 'up', 'radial', 'wide', 'duo'], count: 40,
    paint: (p) => {
      const { c, W, H, pal, style } = p;
      let g: CanvasGradient;
      if (style === 'radial') { g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2); g.addColorStop(0, rgba(pal[0]!, 0.95)); g.addColorStop(1, rgba(pal[1]!, 0)); }
      else if (style === 'duo') { g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, pal[0]!); g.addColorStop(1, pal[1]!); }
      else { g = c.createLinearGradient(0, style === 'up' ? H : 0, 0, style === 'up' ? 0 : H); g.addColorStop(0, rgba(pal[0]!, 1)); g.addColorStop(1, rgba(pal[1]!, 0)); }
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    },
  },
  {
    id: 'candle', name: 'Candlelight', tags: 'candle light advent prayer vigil christmas memorial flame glow hope peace night', aspect: 0.6,
    pals: [['#FFFFFF', '#E5E0D5'], ['#FFF5DC', '#E8D3A2'], ['#C8102E', '#7A0A1C'], ['#D4A64A', '#9C7420'], ['#7B5CFF', '#4A2FB8'], ['#F4B6C2', '#C9848F']],
    styles: ['pillar', 'taper', 'trio', 'tealight'], count: 32,
    paint: (p) => {
      const { c, W, H, pal, style } = p;
      const one = (x: number, w: number, top: number) => {
        glow(c, x, top - H * 0.08, W * 0.45, '#FFC94A', 0.45);
        const g = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0); g.addColorStop(0, pal[1]!); g.addColorStop(0.4, pal[0]!); g.addColorStop(1, shade(pal[1]!, -0.15));
        c.fillStyle = g; c.fillRect(x - w / 2, top, w, H * 0.96 - top);
        c.fillStyle = shade(pal[0]!, 0.2); c.beginPath(); c.ellipse(x, top, w / 2, w * 0.12, 0, 0, TAU); c.fill();
        c.fillStyle = pal[0]!; c.beginPath(); c.moveTo(x + w * 0.2, top); c.quadraticCurveTo(x + w * 0.28, top + H * 0.06, x + w * 0.24, top + H * 0.08); c.quadraticCurveTo(x + w * 0.18, top + H * 0.05, x + w * 0.12, top); c.fill();
        lw(c, W * 0.008, '#2B2B2B'); c.beginPath(); c.moveTo(x, top); c.lineTo(x, top - H * 0.03); c.stroke();
        flame(c, x, top - H * 0.02, W * 0.07, H * 0.16, ['#FF9100', '#FFD740', '#FFFDE7']);
      };
      if (style === 'trio') { one(W * 0.22, W * 0.2, H * 0.5); one(W * 0.5, W * 0.22, H * 0.36); one(W * 0.78, W * 0.2, H * 0.58); }
      else if (style === 'taper') one(W / 2, W * 0.14, H * 0.28);
      else if (style === 'tealight') { one(W / 2, W * 0.6, H * 0.78); }
      else one(W / 2, W * 0.42, H * 0.4);
    },
  },
  {
    id: 'lily', name: 'Easter Lilies', tags: 'lily lilies easter flower white resurrection spring funeral memorial purity', aspect: 0.8,
    pals: [['#FFFFFF', '#E8F0D8', '#C9D88F'], ['#FFF5E6', '#FFD9A8', '#E8A15C'], ['#FFE4EA', '#F4B6C2', '#C2456E'], ['#FFFBEF', '#F2E6B8', '#D4A64A']],
    styles: ['single', 'bunch'], count: 16,
    paint: (p) => {
      const { c, W, H, pal, style } = p;
      const bloom = (x: number, y: number, s: number, ang: number) => {
        c.save(); c.translate(x, y); c.rotate(ang);
        for (let i = 0; i < 6; i++) { c.save(); c.rotate((i / 6) * TAU); c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(s * 0.25, -s * 0.3, s * 0.18, -s * 0.8, 0, -s); c.bezierCurveTo(-s * 0.18, -s * 0.8, -s * 0.25, -s * 0.3, 0, 0); const g = c.createLinearGradient(0, 0, 0, -s); g.addColorStop(0, pal[2]!); g.addColorStop(0.35, pal[1]!); g.addColorStop(1, pal[0]!); c.fillStyle = g; c.fill(); c.strokeStyle = rgba(pal[2]!, 0.5); c.lineWidth = s * 0.015; c.stroke(); c.restore(); }
        lw(c, s * 0.02, '#8C6A2B'); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.25; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * s * 0.5, Math.sin(a) * s * 0.5); c.stroke(); c.fillStyle = '#C8743B'; c.beginPath(); c.ellipse(Math.cos(a) * s * 0.52, Math.sin(a) * s * 0.52, s * 0.04, s * 0.02, a, 0, TAU); c.fill(); }
        c.restore();
      };
      lw(c, W * 0.012, '#4E7A3A'); c.beginPath(); c.moveTo(W / 2, H * 0.97); c.quadraticCurveTo(W * 0.48, H * 0.6, W * 0.5, H * 0.4); c.stroke();
      for (let i = 0; i < 4; i++) leaf(p, W * 0.49, H * (0.9 - i * 0.12), W * 0.3, W * 0.05, (i % 2 ? 1 : -1) * 0.6, '#8FB573', '#4E7A3A', false);
      if (style === 'bunch') { bloom(W * 0.3, H * 0.38, W * 0.22, -0.4); bloom(W * 0.7, H * 0.36, W * 0.22, 0.4); bloom(W * 0.5, H * 0.22, W * 0.24, 0); }
      else bloom(W * 0.5, H * 0.32, W * 0.34, 0.15);
    },
  },
  {
    id: 'harvest', name: 'Wheat & Grapes', tags: 'wheat grapes harvest communion bread wine thanksgiving lord supper autumn fall grain', aspect: 0.8,
    pals: [['#D9A441', '#9C7420', '#6B3FA0'], ['#E8C878', '#B8862B', '#3E1F5C'], ['#C9A06B', '#8C6438', '#7FA03C'], ['#F2DC8C', '#C9A227', '#8E4585']],
    styles: ['wheat', 'sheaf', 'grapes', 'both'], count: 32,
    paint: (p) => {
      const { c, W, H, pal, style } = p;
      const stalk = (x: number, y: number, len: number, ang: number) => {
        c.save(); c.translate(x, y); c.rotate(ang);
        lw(c, W * 0.006, pal[1]!); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -len); c.stroke();
        for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const yy = -len + i * len * 0.045 + (s > 0 ? len * 0.02 : 0); c.save(); c.translate(0, yy); c.rotate(s * 0.5); c.fillStyle = pal[0]!; c.beginPath(); c.ellipse(0, -len * 0.025, len * 0.018, len * 0.035, 0, 0, TAU); c.fill(); lw(c, W * 0.002, pal[1]!); c.beginPath(); c.moveTo(0, -len * 0.06); c.lineTo(0, -len * 0.12); c.stroke(); c.restore(); }
        c.restore();
      };
      const grapes = (x: number, y: number, s: number) => {
        leaf(p, x + s * 0.2, y - s * 0.55, s * 0.6, s * 0.3, 0.8, '#8FB573', '#4E7A3A', true);
        const rows = [4, 4, 3, 3, 2, 1];
        rows.forEach((n, r) => { for (let i = 0; i < n; i++) { const gx = x + (i - (n - 1) / 2) * s * 0.17, gy = y - s * 0.4 + r * s * 0.15; const g = c.createRadialGradient(gx - s * 0.03, gy - s * 0.03, s * 0.01, gx, gy, s * 0.1); g.addColorStop(0, shade(pal[2]!, 0.45)); g.addColorStop(1, pal[2]!); c.fillStyle = g; c.beginPath(); c.arc(gx, gy, s * 0.095, 0, TAU); c.fill(); } });
        lw(c, s * 0.02, '#6B4226'); c.beginPath(); c.moveTo(x, y - s * 0.48); c.quadraticCurveTo(x - s * 0.05, y - s * 0.65, x + s * 0.05, y - s * 0.72); c.stroke();
      };
      if (style === 'grapes') grapes(W / 2, H * 0.6, W * 0.75);
      else if (style === 'both') { for (let i = 0; i < 3; i++) stalk(W * 0.35, H * 0.95, H * 0.8, -0.25 + i * 0.12); grapes(W * 0.62, H * 0.7, W * 0.5); }
      else if (style === 'sheaf') { for (let i = 0; i < 7; i++) stalk(W / 2, H * 0.95, H * 0.85, -0.35 + i * 0.12); c.fillStyle = '#B5302B'; c.fillRect(W * 0.42, H * 0.72, W * 0.16, H * 0.04); }
      else stalk(W / 2, H * 0.97, H * 0.9, 0.08);
    },
  },
  {
    id: 'stars', name: 'Shining Stars', tags: 'star stars sparkle shine christmas bethlehem night glow magic twinkle nativity', aspect: 1,
    pals: GOLD, styles: ['glow', 'sparkles', 'bethlehem', 'shooting'], count: 64,
    paint: (p) => {
      const { c, W, H, pal, style, R } = p;
      if (style === 'sparkles') { for (let i = 0; i < 7; i++) { const x = W * (0.15 + R() * 0.7), y = H * (0.15 + R() * 0.7), r = W * (0.04 + R() * 0.12); glow(c, x, y, r * 1.5, pal[0]!, 0.5); starPath(c, x, y, r, 4, 0.18); c.fillStyle = pal[2]!; c.fill(); } return; }
      if (style === 'shooting') { const g = c.createLinearGradient(W * 0.1, H * 0.9, W * 0.7, H * 0.3); g.addColorStop(0, rgba(pal[0]!, 0)); g.addColorStop(1, rgba(pal[0]!, 0.9)); c.strokeStyle = g; c.lineWidth = W * 0.05; c.lineCap = 'round'; c.beginPath(); c.moveTo(W * 0.1, H * 0.9); c.lineTo(W * 0.68, H * 0.32); c.stroke(); glow(c, W * 0.7, H * 0.3, W * 0.25, pal[0]!, 0.7); starPath(c, W * 0.7, H * 0.3, W * 0.13, 5, 0.45); c.fillStyle = pal[2]!; c.fill(); return; }
      if (style === 'bethlehem') { glow(c, W / 2, H * 0.35, W * 0.4, pal[0]!, 0.7); const g = c.createLinearGradient(0, H * 0.35, 0, H); g.addColorStop(0, rgba(pal[2]!, 0.9)); g.addColorStop(1, rgba(pal[2]!, 0)); c.fillStyle = g; c.beginPath(); c.moveTo(W * 0.47, H * 0.35); c.lineTo(W * 0.53, H * 0.35); c.lineTo(W * 0.51, H); c.lineTo(W * 0.49, H); c.fill(); starPath(c, W / 2, H * 0.35, W * 0.22, 8, 0.25); c.fillStyle = pal[2]!; c.fill(); return; }
      glow(c, W / 2, H / 2, W * 0.5, pal[0]!, 0.7); starPath(c, W / 2, H / 2, W * 0.36, 5, 0.45); const g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.36); g.addColorStop(0, pal[2]!); g.addColorStop(1, pal[0]!); c.fillStyle = g; c.fill();
    },
  },
  {
    id: 'hearts', name: 'Watercolour Hearts', tags: 'heart hearts love valentine wedding kindness care romance charity', aspect: 1,
    pals: FLORAL, styles: ['wash', 'sketch', 'cluster', 'gold'], count: 64,
    paint: (p) => {
      const { c, W, H, pal, style, R } = p;
      const one = (x: number, y: number, s: number) => {
        if (style === 'sketch') { lw(c, W * 0.006, pal[1]!); for (let k = 0; k < 3; k++) { c.save(); c.translate((R() - 0.5) * W * 0.01, (R() - 0.5) * W * 0.01); heartPath(c, x, y, s); c.stroke(); c.restore(); } return; }
        if (style === 'gold') { heartPath(c, x, y, s); const g = c.createLinearGradient(x - s / 2, y - s / 2, x + s / 2, y + s / 2); g.addColorStop(0, '#FFF4CC'); g.addColorStop(0.5, '#F5C451'); g.addColorStop(1, '#B8862B'); c.fillStyle = g; c.fill(); return; }
        c.save(); heartPath(c, x, y, s); c.clip();
        soft(p, 3, () => { for (let i = 0; i < 9; i++) glow(c, x + (R() - 0.5) * s * 0.6, y + (R() - 0.5) * s * 0.5, s * (0.3 + R() * 0.3), pal[i % 3]!, 0.7); });
        c.restore();
      };
      if (style === 'cluster') { one(W * 0.38, H * 0.5, W * 0.45); one(W * 0.66, H * 0.4, W * 0.3); one(W * 0.62, H * 0.72, W * 0.22); }
      else one(W / 2, H * 0.55, W * 0.95);
    },
  },
  {
    id: 'music', name: 'Flowing Music', tags: 'music notes song worship sing choir concert melody praise staff hymn band', aspect: 1.6,
    pals: BRIGHT, styles: ['staff', 'float', 'swirl'], count: 48,
    paint: (p) => {
      const { c, W, H, pal, style, R } = p;
      if (style !== 'float') {
        lw(c, W * 0.004, pal[0]!);
        for (let l = 0; l < 5; l++) { c.beginPath(); for (let i = 0; i <= 50; i++) { const t = i / 50, x = W * (0.05 + t * 0.9), y = H * (0.45 + l * 0.04) + Math.sin(t * Math.PI * (style === 'swirl' ? 3 : 2)) * H * 0.18; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
      }
      for (let i = 0; i < 8; i++) { const t = (i + 0.5) / 8, x = W * (0.05 + t * 0.85), y = H * 0.58 + Math.sin(t * Math.PI * (style === 'swirl' ? 3 : 2)) * H * 0.18 + (style === 'float' ? (R() - 0.5) * H * 0.4 : 0); noteGlyph(c, x, y, H * (0.1 + R() * 0.06), pal[i % pal.length]!, R() > 0.6); }
    },
  },
  {
    id: 'party', name: 'Celebration', tags: 'celebration party confetti fireworks balloons birthday anniversary new year festive fun event', aspect: 1,
    pals: BRIGHT, styles: ['confetti', 'fireworks', 'balloons'], count: 60,
    paint: (p) => {
      const { c, W, H, pal, style, R } = p;
      if (style === 'balloons') {
        for (let i = 0; i < 5; i++) { const x = W * (0.25 + i * 0.12 + (R() - 0.5) * 0.05), y = H * (0.25 + R() * 0.2), r = W * 0.11, col = pal[i % pal.length]!;
          lw(c, W * 0.003, '#6A6A6A'); c.beginPath(); c.moveTo(x, y + r * 1.25); c.quadraticCurveTo(x + W * 0.03, H * 0.75, W * 0.5, H * 0.95); c.stroke();
          const g = c.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r * 1.3); g.addColorStop(0, shade(col, 0.5)); g.addColorStop(1, col); c.fillStyle = g; c.beginPath(); c.ellipse(x, y, r, r * 1.2, 0, 0, TAU); c.fill();
          c.beginPath(); c.moveTo(x, y + r * 1.15); c.lineTo(x - r * 0.12, y + r * 1.3); c.lineTo(x + r * 0.12, y + r * 1.3); c.fill(); }
        return;
      }
      if (style === 'fireworks') {
        for (let b = 0; b < 3; b++) { const x = W * (0.3 + R() * 0.4), y = H * (0.3 + R() * 0.4), r = W * (0.15 + R() * 0.15), col = pal[b % pal.length]!; glow(c, x, y, r * 0.6, col, 0.5);
          for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; lw(c, W * 0.006, col); c.beginPath(); c.moveTo(x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.stroke(); c.fillStyle = shade(col, 0.5); c.beginPath(); c.arc(x + Math.cos(a) * r * 1.08, y + Math.sin(a) * r * 1.08, W * 0.008, 0, TAU); c.fill(); } }
        return;
      }
      for (let i = 0; i < 90; i++) { const a = R() * TAU, d = W * (0.05 + Math.sqrt(R()) * 0.42); c.save(); c.translate(W / 2 + Math.cos(a) * d, H / 2 + Math.sin(a) * d); c.rotate(R() * TAU); c.fillStyle = pal[i % pal.length]!; if (i % 3) c.fillRect(-W * 0.012, -W * 0.005, W * 0.024, W * 0.01); else { c.beginPath(); c.arc(0, 0, W * 0.009, 0, TAU); c.fill(); } c.restore(); }
    },
  },
  {
    id: 'fire', name: 'Holy Fire', tags: 'fire flame flames pentecost revival holy spirit burn passion youth camp hot', aspect: 0.8,
    pals: FIRE, styles: ['blaze', 'tongue', 'embers'], count: 24,
    paint: (p) => {
      const { c, W, H, pal, style, R } = p;
      glow(c, W / 2, H * 0.6, W * 0.5, pal[1]!, 0.45);
      if (style === 'tongue') flame(c, W / 2, H * 0.95, W * 0.32, H * 0.85, pal, W * 0.04);
      else for (let i = 0; i < 5; i++) { const x = W * (0.3 + i * 0.1), hh = H * (0.5 + Math.sin(i * 1.7) * 0.15 + 0.2); flame(c, x, H * 0.95, W * 0.13, hh, pal, (R() - 0.5) * W * 0.08); }
      if (style !== 'tongue') for (let i = 0; i < 24; i++) { c.fillStyle = rgba(pal[2]!, 0.4 + R() * 0.6); c.beginPath(); c.arc(W * (0.2 + R() * 0.6), H * (0.05 + R() * 0.5), W * (0.004 + R() * 0.01), 0, TAU); c.fill(); }
    },
  },
  {
    id: 'mountain', name: 'Mountain Scenes', tags: 'mountain mountains nature landscape outdoors camp retreat hike adventure sunrise creation scenery', aspect: (s) => (s === 'badge' ? 1 : 1.6),
    pals: NIGHT, styles: ['badge', 'layers', 'pines'], count: 60,
    paint: (p) => {
      const { c, W, H, pal, style, R } = p;
      c.save();
      if (style === 'badge') { c.beginPath(); c.arc(W / 2, H / 2, W * 0.46, 0, TAU); c.clip(); }
      const sky = c.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, pal[0]!); sky.addColorStop(1, pal[1]!); c.fillStyle = sky; c.fillRect(0, 0, W, H);
      glow(c, W * 0.65, H * 0.4, W * 0.2, pal[2]!, 0.9); c.fillStyle = pal[2]!; c.beginPath(); c.arc(W * 0.65, H * 0.4, W * 0.07, 0, TAU); c.fill();
      for (let l = 0; l < 3; l++) {
        c.fillStyle = mix(pal[1]!, '#0B1020', 0.35 + l * 0.22);
        c.beginPath(); c.moveTo(0, H);
        let x = 0; c.lineTo(0, H * (0.6 + l * 0.1));
        while (x < W) { const w = W * (0.15 + R() * 0.2); c.lineTo(x + w / 2, H * (0.35 + l * 0.12 + R() * 0.12)); x += w; c.lineTo(x, H * (0.62 + l * 0.1)); }
        c.lineTo(W, H); c.fill();
      }
      if (style === 'pines') { c.fillStyle = '#0B1020'; for (let i = 0; i < 9; i++) { const x = W * (i / 8), h = H * (0.2 + R() * 0.15); c.beginPath(); c.moveTo(x, H - h - H * 0.05); c.lineTo(x + W * 0.04, H); c.lineTo(x - W * 0.04, H); c.fill(); } }
      c.restore();
    },
  },
  {
    id: 'animals', name: 'Gentle Creatures', tags: 'animal animals lamb sheep fish butterfly bird kids cute nature creation ark', aspect: 1.2,
    pals: [['#FFFFFF', '#2B2B2B', '#F4B6C2'], ['#F5EDE0', '#5C3A21', '#F28AA9'], ['#7FC8F8', '#3A86C8', '#FFD23F'], ['#F7A541', '#D9641E', '#2B2B2B'], ['#B79CED', '#7D5BC9', '#FFE0A8']],
    styles: ['lamb', 'fish', 'butterfly', 'bird'], count: 40,
    paint: (p) => {
      const { c, W, H, pal, style, R } = p;
      if (style === 'lamb') {
        c.fillStyle = pal[1]!; for (const x of [0.36, 0.44, 0.6, 0.68]) c.fillRect(W * x, H * 0.62, W * 0.04, H * 0.25);
        for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; puff(c, W * 0.52 + Math.cos(a) * W * 0.19, H * 0.5 + Math.sin(a) * H * 0.13, W * 0.09, '#FFFFFF', pal[0] === '#FFFFFF' ? '#E5E0D5' : pal[0]!, 1); }
        c.fillStyle = shade(pal[0]!, -0.05); c.beginPath(); c.ellipse(W * 0.52, H * 0.5, W * 0.2, H * 0.15, 0, 0, TAU); c.fill();
        c.fillStyle = pal[1]!; c.beginPath(); c.ellipse(W * 0.28, H * 0.42, W * 0.08, H * 0.1, -0.3, 0, TAU); c.fill();
        c.beginPath(); c.ellipse(W * 0.24, H * 0.36, W * 0.05, H * 0.025, -0.8, 0, TAU); c.fill(); c.beginPath(); c.ellipse(W * 0.34, H * 0.34, W * 0.05, H * 0.025, 0.6, 0, TAU); c.fill();
        c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(W * 0.26, H * 0.41, W * 0.01, 0, TAU); c.fill();
        c.fillStyle = pal[2]!; c.beginPath(); c.arc(W * 0.3, H * 0.47, W * 0.012, 0, TAU); c.fill();
        return;
      }
      if (style === 'fish') {
        lw(c, W * 0.025, pal[1]!);
        c.beginPath(); c.moveTo(W * 0.12, H * 0.32); c.quadraticCurveTo(W * 0.55, H * 0.05, W * 0.85, H * 0.5); c.quadraticCurveTo(W * 0.55, H * 0.95, W * 0.12, H * 0.68); c.stroke();
        if (R() > 0.5) { c.fillStyle = pal[0]!; c.beginPath(); c.moveTo(W * 0.2, H * 0.38); c.quadraticCurveTo(W * 0.55, H * 0.15, W * 0.8, H * 0.5); c.quadraticCurveTo(W * 0.55, H * 0.85, W * 0.2, H * 0.62); c.quadraticCurveTo(W * 0.3, H * 0.5, W * 0.2, H * 0.38); c.fill(); }
        return;
      }
      if (style === 'butterfly') {
        for (const s of [-1, 1]) {
          for (const [dy, r, k] of [[-0.12, 0.27, 1], [0.15, 0.18, 0.8]] as const) { c.save(); c.translate(W / 2 + s * W * 0.18 * k, H * (0.5 + dy)); const g = c.createRadialGradient(0, 0, 0, 0, 0, W * r); g.addColorStop(0, pal[2]!); g.addColorStop(0.6, pal[0]!); g.addColorStop(1, pal[1]!); c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, W * r * 0.8, H * r * 0.85, s * 0.4, 0, TAU); c.fill(); c.fillStyle = rgba('#FFFFFF', 0.7); c.beginPath(); c.arc(s * W * 0.05, -H * 0.03, W * 0.025, 0, TAU); c.fill(); c.restore(); }
        }
        c.fillStyle = '#2B2B2B'; c.beginPath(); c.ellipse(W / 2, H / 2, W * 0.025, H * 0.22, 0, 0, TAU); c.fill();
        lw(c, W * 0.006, '#2B2B2B'); c.beginPath(); c.moveTo(W * 0.49, H * 0.3); c.quadraticCurveTo(W * 0.45, H * 0.15, W * 0.4, H * 0.12); c.moveTo(W * 0.51, H * 0.3); c.quadraticCurveTo(W * 0.55, H * 0.15, W * 0.6, H * 0.12); c.stroke();
        return;
      }
      // bird
      c.fillStyle = pal[0]!; c.beginPath(); c.ellipse(W * 0.5, H * 0.55, W * 0.24, H * 0.2, 0, 0, TAU); c.fill();
      c.beginPath(); c.arc(W * 0.7, H * 0.4, W * 0.12, 0, TAU); c.fill();
      c.fillStyle = pal[1]!; c.beginPath(); c.ellipse(W * 0.45, H * 0.5, W * 0.16, H * 0.1, -0.4, 0, TAU); c.fill();
      c.beginPath(); c.moveTo(W * 0.28, H * 0.55); c.lineTo(W * 0.1, H * 0.45); c.lineTo(W * 0.14, H * 0.62); c.fill();
      c.fillStyle = pal[2]!; c.beginPath(); c.moveTo(W * 0.8, H * 0.38); c.lineTo(W * 0.9, H * 0.42); c.lineTo(W * 0.8, H * 0.45); c.fill();
      c.fillStyle = '#1A1A1A'; c.beginPath(); c.arc(W * 0.73, H * 0.37, W * 0.015, 0, TAU); c.fill();
    },
  },
  {
    id: 'xmas', name: 'Christmas Joy', tags: 'christmas xmas ornament holly gift wreath winter december holiday advent nativity celebration', aspect: 1,
    pals: [['#C8102E', '#7A0A1C', '#D4A64A'], ['#1F6E43', '#0E3D24', '#F2C46B'], ['#1D3A5C', '#0E1F33', '#E8D3A2'], ['#D4A64A', '#9C7420', '#FFFFFF'], ['#F4B6C2', '#C9848F', '#FFFFFF']],
    styles: ['ornament', 'holly', 'gift', 'wreath'], count: 40,
    paint: (p) => {
      const { c, W, H, pal, style, R } = p;
      if (style === 'ornament') {
        const g = c.createRadialGradient(W * 0.4, H * 0.45, W * 0.04, W / 2, H * 0.58, W * 0.36); g.addColorStop(0, shade(pal[0]!, 0.5)); g.addColorStop(1, pal[1]!);
        c.fillStyle = g; c.beginPath(); c.arc(W / 2, H * 0.58, W * 0.34, 0, TAU); c.fill();
        c.fillStyle = pal[2]!; c.fillRect(W * 0.42, H * 0.18, W * 0.16, H * 0.08); lw(c, W * 0.01, pal[2]!); c.beginPath(); c.arc(W / 2, H * 0.14, W * 0.04, 0, TAU); c.stroke();
        c.save(); c.beginPath(); c.arc(W / 2, H * 0.58, W * 0.34, 0, TAU); c.clip(); c.fillStyle = rgba(pal[2]!, 0.85); c.fillRect(0, H * 0.54, W, H * 0.06); for (let i = 0; i < 6; i++) { starPath(c, W * (0.22 + i * 0.11), H * 0.72, W * 0.025, 5, 0.45); c.fill(); } c.restore();
        return;
      }
      if (style === 'holly') {
        for (const a of [-0.7, 0.7, 0]) { c.save(); c.translate(W / 2, H * 0.55); c.rotate(a + Math.PI); c.beginPath(); c.moveTo(0, 0); for (let i = 1; i <= 5; i++) c.quadraticCurveTo(W * 0.05, H * (0.08 * i - 0.04), W * (i % 2 ? 0.12 : 0.1), H * 0.08 * i); for (let i = 5; i >= 1; i--) c.quadraticCurveTo(-W * 0.05, H * (0.08 * i - 0.04), -W * (i % 2 ? 0.12 : 0.1), H * 0.08 * (i - 1)); c.fillStyle = a === 0 ? '#1F6E43' : '#2E8B57'; c.fill(); c.restore(); }
        for (const [dx, dy] of [[-0.05, 0], [0.05, 0.01], [0, -0.06]] as const) { const x = W * (0.5 + dx), y = H * (0.55 + dy); const g = c.createRadialGradient(x - W * 0.015, y - W * 0.015, 1, x, y, W * 0.05); g.addColorStop(0, '#FF6B6B'); g.addColorStop(1, '#9D1C26'); c.fillStyle = g; c.beginPath(); c.arc(x, y, W * 0.045, 0, TAU); c.fill(); }
        return;
      }
      if (style === 'gift') {
        const g = c.createLinearGradient(W * 0.2, 0, W * 0.8, 0); g.addColorStop(0, pal[1]!); g.addColorStop(0.5, pal[0]!); g.addColorStop(1, pal[1]!);
        c.fillStyle = g; c.fillRect(W * 0.22, H * 0.42, W * 0.56, H * 0.48); c.fillStyle = shade(pal[0]!, 0.15); c.fillRect(W * 0.18, H * 0.34, W * 0.64, H * 0.1);
        c.fillStyle = pal[2]!; c.fillRect(W * 0.46, H * 0.34, W * 0.08, H * 0.56);
        for (const s of [-1, 1]) { c.beginPath(); c.ellipse(W / 2 + s * W * 0.1, H * 0.27, W * 0.11, H * 0.06, s * 0.5, 0, TAU); lw(c, W * 0.03, pal[2]!); c.stroke(); }
        return;
      }
      for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; leaf(p, W / 2 + Math.cos(a) * W * 0.32, H / 2 + Math.sin(a) * H * 0.32, W * 0.13, W * 0.05, a + Math.PI / 2 + (R() - 0.5) * 0.6, i % 2 ? '#2E8B57' : '#1F6E43', '#0E3D24', false); }
      for (let i = 0; i < 10; i++) { const a = R() * TAU; c.fillStyle = pal[0] === '#1F6E43' ? '#C8102E' : pal[0]!; c.beginPath(); c.arc(W / 2 + Math.cos(a) * W * 0.32, H / 2 + Math.sin(a) * H * 0.32, W * 0.02, 0, TAU); c.fill(); }
      c.fillStyle = '#C8102E'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(W / 2 + s * W * 0.07, H * 0.84, W * 0.08, H * 0.045, s * 0.4, 0, TAU); c.fill(); }
    },
  },
];

// ------------------------------------------------------------------ catalogue

const aspectOf = (pt: Painter, style: string) => (typeof pt.aspect === 'function' ? pt.aspect(style) : pt.aspect);
const variant = (pt: Painter, i: number) => {
  const pal = pt.pals[i % pt.pals.length]!, style = pt.styles[Math.floor(i / pt.pals.length + i) % pt.styles.length]!;
  return { pal, style };
};
let catalogue: Graphic[] | undefined;
export function graphics(): Graphic[] {
  return (catalogue ??= P.flatMap((pt) => Array.from({ length: pt.count }, (_, i) => {
    const { style } = variant(pt, i);
    return { id: `${pt.id}-${i}`, name: `${pt.name} ${i + 1}`, collection: pt.name, tags: `${pt.tags} ${style} ${pt.name}`.toLowerCase(), aspect: aspectOf(pt, style) };
  })));
}
export const GRAPHIC_COLLECTIONS = P.map((p) => p.name);

/** Search words that mean the same thing (so "God" finds crosses, doves, light, Bibles…). */
const SYN: Record<string, string> = {
  god: 'cross dove heaven light rays bible hands glory', jesus: 'cross calvary lamb crown light', christ: 'cross calvary lamb light', lord: 'cross light crown',
  heaven: 'clouds gate rays dove glory light', heavenly: 'clouds gate rays', spirit: 'dove fire', holy: 'dove fire bible cross light', pray: 'hands rosary candle', prayer: 'hands rosary candle bible',
  church: 'cross bible candle', worship: 'hands music rays', praise: 'hands music rays celebration', easter: 'cross calvary lily lamb rays', christmas: 'stars xmas candle',
  love: 'hearts', wedding: 'flowers hearts rings', baby: 'animals clouds stars', kids: 'rainbow animals balloons', birthday: 'balloons confetti party gift', faith: 'cross bible hands',
  hope: 'dove candle rays rainbow', peace: 'dove clouds', light: 'rays candle stars', sun: 'rays', sky: 'clouds', angel: 'clouds rays dove', nature: 'leaves flower mountain',
  plant: 'leaves foliage', tree: 'foliage leaves', summer: 'leaves flower sun', spring: 'flower lily', autumn: 'harvest leaves', fall: 'harvest leaves', thanks: 'harvest', thanksgiving: 'harvest',
  communion: 'harvest grapes wheat bread', bread: 'wheat', wine: 'grapes', youth: 'fire lightning party', revival: 'fire', concert: 'music party', song: 'music', sing: 'music',
  banner: 'ribbon scroll', title: 'ribbon', paper: 'scroll parchment', note: 'paper music', frame: 'paper ribbon', background: 'gradient clouds paper', gold: 'rays gates ribbon cross',
  sheep: 'lamb', fish: 'fish', bird: 'dove bird', flowers: 'flower', leaf: 'leaves', star: 'stars', heart: 'hearts', candles: 'candle',
};
/** Graphics matching every word (by tags, synonyms and word starts). */
export function searchGraphics(q: string): Graphic[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const all = graphics();
  const hits = all.filter((g) => words.every((w) => {
    const tags = g.tags.split(' ');
    if (tags.some((t) => t === w || (w.length >= 3 && t.startsWith(w)) || (t.length >= 4 && w.startsWith(t)))) return true;
    const alt = SYN[w] ?? SYN[w.replace(/s$/, '')];
    return !!alt && alt.split(' ').some((a) => tags.some((t) => t === a || t.startsWith(a)));
  }));
  // Mix the collections (a dove, a cross, a Bible, light…), the ones named outright first.
  const groups = new Map<string, Graphic[]>();
  for (const g of hits) groups.set(g.collection, [...(groups.get(g.collection) ?? []), g]);
  const direct = (l: Graphic[]) => words.some((w) => l[0]!.tags.split(' ').includes(w) || l[0]!.collection.toLowerCase().includes(w));
  const lists = [...groups.values()].sort((x, y) => Number(direct(y)) - Number(direct(x)));
  const out: Graphic[] = [];
  for (let i = 0; out.length < hits.length; i++) for (const l of lists) if (l[i]) out.push(l[i]!);
  return out;
}

// ------------------------------------------------------------------ drawing

const byId = new Map<string, { pt: Painter; i: number }>();
P.forEach((pt) => { for (let i = 0; i < pt.count; i++) byId.set(`${pt.id}-${i}`, { pt, i }); });
export const graphicAspect = (id: string) => { const x = byId.get(id); return x ? aspectOf(x.pt, variant(x.pt, x.i).style) : 1; };

/** Paints one graphic at `px` wide (height from its shape) on a transparent canvas. */
export function paintGraphic(id: string, px: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const x = byId.get(id);
  const aspect = x ? aspectOf(x.pt, variant(x.pt, x.i).style) : 1;
  c.width = Math.max(1, Math.round(px));
  c.height = Math.max(1, Math.round(px / aspect));
  if (!x) return c;
  const ctx = c.getContext('2d')!;
  const k = px / 1000;
  ctx.scale(k, k);
  const { pal, style } = variant(x.pt, x.i);
  try {
    x.pt.paint({ c: ctx, W: 1000, H: 1000 / aspect, R: rng(x.i * 31 + 7), pal, style, k });
  } catch {
    /* a painter failed: leave it blank */
  }
  return c;
}
const urls = new Map<string, string>();
/** A data URL for `art:<id>` picture layers (painted once, kept for the visit). */
export function graphicUrl(id: string, px = 900): string {
  const key = `${id}@${px}`;
  let u = urls.get(key);
  if (!u) { u = paintGraphic(id, px).toDataURL('image/png'); urls.set(key, u); if (urls.size > 200) urls.delete(urls.keys().next().value!); }
  return u;
}
export const isArt = (src: string) => src.startsWith('art:');
