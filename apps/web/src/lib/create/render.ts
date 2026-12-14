/**
 * Draws a Create project at any moment in time onto a canvas. The editor preview, picture export
 * and video export all use this, so what you see is exactly what you get.
 */
import QRCode from 'qrcode';
import { dove, makeLoopRenderer } from '../loops';
import { renderDesign } from '../designs';
import { graphicUrl, isArt } from './graphics';
import { sceneAt, totalDuration, type Ease, type AnimIn, type ImageAdjust, type ImageLayer, type Layer, type Project, type QrLayer, type Scene, type SceneBg, type ShapeLayer, type TextLayer } from './model';

type Ctx = CanvasRenderingContext2D;

export interface RenderOpts {
  /** Canvas pixels per project pixel. */
  scale: number;
  /** Leave the background out (transparent PNG). */
  transparent?: boolean;
  /** Draw moving backgrounds at this fraction of full size (faster previews). */
  loopScale?: number;
  /** Page number shown by {page} / {pages} text when drawing a single page on its own. */
  page?: { n: number; of: number };
}

/** Page number for the scene being drawn ({page} and {pages} in text). */
let pageNow = { n: 1, of: 1 };
export const shownText = (l: Pick<TextLayer, 'text' | 'uppercase'>) => {
  const t = l.text.includes('{page') ? l.text.replace(/\{pages\}/g, String(pageNow.of)).replace(/\{page\}/g, String(pageNow.n)) : l.text;
  return l.uppercase ? t.toUpperCase() : t;
};

// ------------------------------------------------------------------ assets

/** Called when a picture finishes loading, so a paused preview can redraw. */
export const assetListeners = new Set<() => void>();
const images = new Map<string, HTMLImageElement>();
export function getImage(src: string): HTMLImageElement | null {
  if (!src) return null;
  let im = images.get(src);
  if (!im) {
    im = new Image();
    im.decoding = 'async';
    im.onload = () => assetListeners.forEach((f) => f());
    im.src = isArt(src) ? graphicUrl(src.slice(4)) : src;
    images.set(src, im);
    if (images.size > 120) images.delete(images.keys().next().value!);
  }
  return im.complete && im.naturalWidth ? im : null;
}
export const loadImage = (src: string) =>
  new Promise<void>((res) => {
    const im = getImage(src);
    if (im) return res();
    const el = images.get(src)!;
    el.addEventListener('load', () => res(), { once: true });
    el.addEventListener('error', () => res(), { once: true });
  });

const designSrc = (id: string, w: number) => renderDesign(id, Math.min(1920, Math.max(640, Math.round(w))));

export const fontString = (l: Pick<TextLayer, 'italic' | 'weight' | 'size' | 'font'>, size = l.size) =>
  `${l.italic ? 'italic ' : ''}${l.weight} ${Math.max(1, size)}px "${l.font}", "Segoe UI", sans-serif`;

/** Wait for every picture and font in the project (before exporting). */
export async function preloadProject(p: Project): Promise<void> {
  const jobs: Promise<unknown>[] = [];
  for (const s of p.scenes) {
    if (s.background.kind === 'image') jobs.push(loadImage(s.background.src));
    if (s.background.kind === 'design') jobs.push(loadImage(designSrc(s.background.id, p.w)));
    for (const l of s.layers) {
      if (l.kind === 'image') jobs.push(loadImage(l.src));
      if (l.kind === 'text' && document.fonts) jobs.push(document.fonts.load(fontString(l, 40), l.text).catch(() => undefined));
    }
  }
  await Promise.all(jobs);
}

const loops = new Map<string, { canvas: HTMLCanvasElement; draw: (s: number) => void }>();
function loopFrame(sceneId: string, bg: Extract<SceneBg, { kind: 'loop' }>, w: number, h: number, t: number): HTMLCanvasElement {
  const cw = Math.max(64, Math.round(w)), ch = Math.max(36, Math.round(h));
  const key = `${sceneId}|${cw}x${ch}|${bg.id}|${JSON.stringify(bg.params)}`;
  let hit = loops.get(key);
  if (!hit) {
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const r = makeLoopRenderer(bg.id, canvas, bg.params);
    hit = { canvas, draw: r.draw };
    loops.set(key, hit);
    if (loops.size > 10) loops.delete(loops.keys().next().value!);
  }
  hit.draw(t);
  return hit.canvas;
}

const qrs = new Map<string, { size: number; data: Uint8Array } | null>();
function qrModules(value: string) {
  if (!qrs.has(value)) {
    try {
      const q = QRCode.create(value || ' ', { errorCorrectionLevel: 'M' });
      qrs.set(value, { size: q.modules.size, data: q.modules.data as unknown as Uint8Array });
    } catch {
      qrs.set(value, null);
    }
  }
  return qrs.get(value)!;
}

// ------------------------------------------------------------------ small helpers

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const easeOut = (x: number) => 1 - (1 - clamp01(x)) ** 3;
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
export function easeBy(e: Ease, x: number) {
  switch (e) {
    case 'linear': return x;
    case 'out': return easeOut(x);
    case 'in': return x * x * x;
    case 'back': return Math.min(1.08, backOut(x));
    default: return easeInOut(x);
  }
}
const backOut = (x: number) => {
  const c = 1.9;
  return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2;
};
function hexA(hex: string, a: number) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6), 16) || 0;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp01(a)})`;
}
function rr(ctx: Ctx | Path2D, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}
function coverRect(iw: number, ih: number, w: number, h: number, fit: 'cover' | 'contain') {
  const k = fit === 'cover' ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih);
  return { dw: iw * k, dh: ih * k };
}

// ------------------------------------------------------------------ animation

export interface AnimState {
  alpha: number;
  dx: number;
  dy: number;
  scale: number;
  blur: number;
  /** 0 … 1: how much of the layer is shown (wipe, typewriter). */
  reveal: number;
  typewriter: boolean;
  /** Extra turn in degrees (loop animations). */
  rot: number;
}
/** Loop animations: a gentle repeating movement while the layer is on screen. */
function applyLoop(st: AnimState, l: Layer, local: number, pw: number, ph: number) {
  const kind = l.loop;
  if (!kind || kind === 'none') return;
  const since = local - l.start - (l.anim.in === 'none' ? 0 : l.anim.inDur);
  if (since < 0) return;
  const per = Math.max(0.2, l.loopSpeed ?? 1.6), ph01 = (since % per) / per, s = Math.sin(ph01 * Math.PI * 2);
  const unit = Math.min(pw, ph);
  switch (kind) {
    case 'pulse': st.scale *= 1 + 0.06 * s; break;
    case 'float': st.dy += s * unit * 0.015; break;
    case 'swing': st.rot += s * 8; break;
    case 'spin': st.rot += ph01 * 360; break;
    case 'shake': st.dx += Math.sin(ph01 * Math.PI * 12) * unit * 0.006; break;
    case 'blink': st.alpha *= ph01 < 0.5 ? 1 : 0.25; break;
    case 'breathe': st.alpha *= 0.75 + 0.25 * s; st.scale *= 1 + 0.03 * s; break;
    case 'heartbeat': { const b = ph01 < 0.15 ? Math.sin((ph01 / 0.15) * Math.PI) : ph01 > 0.25 && ph01 < 0.4 ? 0.6 * Math.sin(((ph01 - 0.25) / 0.15) * Math.PI) : 0; st.scale *= 1 + 0.1 * b; break; }
    case 'wobble': st.rot += s * 4; st.dx += s * unit * 0.008; break;
    case 'bounce': st.dy -= Math.abs(s) * unit * 0.03; break;
    case 'drift': st.dx += s * unit * 0.02; st.dy += Math.cos(ph01 * Math.PI * 2) * unit * 0.01; break;
  }
}
function applyAnim(st: AnimState, kind: AnimIn, p: number, entering: boolean, pw: number, ph: number) {
  if (kind === 'none' || p >= 1) return;
  const e = easeOut(p), sgn = entering ? 1 : -1;
  switch (kind) {
    case 'fade': st.alpha *= p; break;
    case 'rise': st.alpha *= p; st.dy += (1 - e) * ph * 0.05 * sgn; break;
    case 'slide-up': st.alpha *= clamp01(p * 2); st.dy += (1 - e) * ph * 0.3 * sgn; break;
    case 'slide-down': st.alpha *= clamp01(p * 2); st.dy -= (1 - e) * ph * 0.3 * sgn; break;
    case 'slide-left': st.alpha *= clamp01(p * 2); st.dx += (1 - e) * pw * 0.35 * sgn; break;
    case 'slide-right': st.alpha *= clamp01(p * 2); st.dx -= (1 - e) * pw * 0.35 * sgn; break;
    case 'zoom-in': st.alpha *= p; st.scale *= 0.5 + 0.5 * e; break;
    case 'zoom-out': st.alpha *= p; st.scale *= 1.6 - 0.6 * e; break;
    case 'pop': st.alpha *= clamp01(p * 3); st.scale *= Math.max(0.01, backOut(clamp01(p))); break;
    case 'blur': st.alpha *= p; st.blur += (1 - e) * 24; break;
    case 'wipe': st.reveal = Math.min(st.reveal, e); break;
    case 'typewriter': st.reveal = Math.min(st.reveal, clamp01(p)); st.typewriter = true; break;
  }
}
export function animState(l: Layer, local: number, pw: number, ph: number): AnimState {
  const st: AnimState = { alpha: 1, dx: 0, dy: 0, scale: 1, blur: 0, reveal: 1, typewriter: false, rot: 0 };
  applyLoop(st, l, local, pw, ph);
  const a = l.anim;
  applyAnim(st, a.in, a.inDur > 0 ? (local - l.start) / a.inDur : 1, true, pw, ph);
  applyAnim(st, a.out, a.outDur > 0 ? (l.end - local) / a.outDur : 1, false, pw, ph);
  // Typewriter only makes sense for text; other layers fade instead.
  if (st.typewriter && l.kind !== 'text') {
    st.alpha *= st.reveal;
    st.reveal = 1;
  }
  return st;
}

// ------------------------------------------------------------------ text

/** Text broken into lines that fit the box width. */
export function layoutText(ctx: Ctx, l: TextLayer): string[] {
  ctx.font = fontString(l);
  setSpacing(ctx, l);
  const text = shownText(l);
  const out: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.split(/(\s+)/);
    let line = '';
    for (const w of words) {
      const test = line + w;
      if (line.trim() && ctx.measureText(test.trimEnd()).width > l.w) {
        out.push(line.trimEnd());
        line = w.trimStart();
      } else line = test;
    }
    out.push(line.trimEnd());
  }
  return out;
}
function setSpacing(ctx: Ctx, l: TextLayer) {
  const c = ctx as Ctx & { letterSpacing?: string };
  if ('letterSpacing' in c) c.letterSpacing = `${(l.size * l.letterSpacing) / 100}px`;
}
let measureCtx: Ctx | undefined;
/** The height the text needs at its current width (the box follows the text). */
export function textHeight(l: TextLayer): number {
  measureCtx ??= document.createElement('canvas').getContext('2d')!;
  const lines = layoutText(measureCtx, l);
  return Math.ceil(lines.length * l.size * l.lineHeight + l.size * 0.3);
}

type Paint = (mode: 'fill' | 'stroke', ox: number, oy: number) => void;
/** Draws text with its effect. `paint` draws the glyphs at an offset. */
function withEffect(ctx: Ctx, l: TextLayer, paint: Paint) {
  const k = l.effectAmount / 50, s = l.size;
  ctx.fillStyle = ctx.strokeStyle = l.color;
  ctx.lineJoin = 'round';
  switch (l.effect) {
    case 'shadow':
      ctx.shadowColor = hexA(l.effectColor, 0.75);
      ctx.shadowOffsetX = ctx.shadowOffsetY = s * 0.05 * k;
      ctx.shadowBlur = s * 0.06 * k;
      paint('fill', 0, 0);
      break;
    case 'lift':
      ctx.shadowColor = `rgba(0,0,0,${0.25 + 0.25 * Math.min(2, k)})`;
      ctx.shadowOffsetY = s * 0.06 * k;
      ctx.shadowBlur = s * 0.35 * k;
      paint('fill', 0, 0);
      break;
    case 'hollow':
      ctx.lineWidth = Math.max(1, s * 0.025 * (0.5 + k));
      paint('stroke', 0, 0);
      break;
    case 'splice': {
      const o = s * 0.05 * k;
      ctx.fillStyle = l.effectColor;
      paint('fill', o, o);
      ctx.lineWidth = Math.max(1, s * 0.025);
      ctx.strokeStyle = l.color;
      paint('stroke', 0, 0);
      break;
    }
    case 'echo': {
      const o = s * 0.05 * k;
      [0.15, 0.3, 0.5].forEach((a, i) => {
        ctx.fillStyle = hexA(l.effectColor, a);
        paint('fill', o * (3 - i), o * (3 - i));
      });
      ctx.fillStyle = l.color;
      paint('fill', 0, 0);
      break;
    }
    case 'outline':
      ctx.lineWidth = Math.max(1, s * 0.1 * k);
      ctx.strokeStyle = l.effectColor;
      paint('stroke', 0, 0);
      paint('fill', 0, 0);
      break;
    case 'neon':
      ctx.shadowColor = l.effectColor;
      ctx.shadowBlur = s * 0.4 * k;
      paint('fill', 0, 0);
      ctx.shadowBlur = s * 0.12 * k;
      paint('fill', 0, 0);
      break;
    case 'glitch': {
      const o = s * 0.035 * k;
      const prev = ctx.globalAlpha;
      ctx.globalAlpha = prev * 0.85;
      ctx.fillStyle = l.effectColor;
      paint('fill', -o, 0);
      ctx.fillStyle = '#FF2E97';
      paint('fill', o, 0);
      ctx.globalAlpha = prev;
      ctx.fillStyle = l.color;
      paint('fill', 0, 0);
      break;
    }
    default:
      paint('fill', 0, 0);
  }
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = ctx.shadowOffsetX = ctx.shadowOffsetY = 0;
}

function drawText(ctx: Ctx, l: TextLayer, st: AnimState) {
  ctx.font = fontString(l);
  setSpacing(ctx, l);
  ctx.textBaseline = 'middle';
  if (l.curve !== 0) return drawCurved(ctx, l, st);
  let lines = layoutText(ctx, l);
  if (st.typewriter && st.reveal < 1) {
    let left = Math.floor(lines.join('').length * st.reveal);
    lines = lines.map((ln) => {
      const part = ln.slice(0, Math.max(0, left));
      left -= ln.length;
      return part;
    });
  }
  const lh = l.size * l.lineHeight, y0 = (-(lines.length - 1) * lh) / 2;
  const x = l.align === 'left' ? -l.w / 2 : l.align === 'right' ? l.w / 2 : 0;
  ctx.textAlign = l.align;
  if (l.effect === 'pill') {
    const pad = l.size * (0.2 + 0.25 * (l.effectAmount / 50)), full = l.size * 1.05;
    ctx.fillStyle = l.effectColor;
    lines.forEach((ln, i) => {
      if (!ln) return;
      const tw = ctx.measureText(ln).width, bx = l.align === 'left' ? x : l.align === 'right' ? x - tw : x - tw / 2;
      ctx.beginPath();
      rr(ctx, bx - pad, y0 + i * lh - full / 2 - pad * 0.35, tw + pad * 2, full + pad * 0.7, (full + pad * 0.7) / 2);
      ctx.fill();
    });
  }
  withEffect(ctx, l, (mode, ox, oy) =>
    lines.forEach((ln, i) => (mode === 'fill' ? ctx.fillText(ln, x + ox, y0 + i * lh + oy) : ctx.strokeText(ln, x + ox, y0 + i * lh + oy))),
  );
  if (l.underline) {
    ctx.fillStyle = l.color;
    const th = Math.max(1, l.size * 0.06);
    lines.forEach((ln, i) => {
      if (!ln) return;
      const tw = ctx.measureText(ln).width, bx = l.align === 'left' ? x : l.align === 'right' ? x - tw : x - tw / 2;
      ctx.fillRect(bx, y0 + i * lh + l.size * 0.42, tw, th);
    });
  }
}

/** Text bent along an arc (curve > 0 arches up, < 0 smiles down). */
function drawCurved(ctx: Ctx, l: TextLayer, st: AnimState) {
  const whole = shownText(l).replace(/\s*\n\s*/g, ' ');
  let text = whole;
  if (st.typewriter) text = text.slice(0, Math.floor(text.length * st.reveal));
  const full = ctx.measureText(whole).width;
  const span = (l.curve / 100) * Math.PI * 1.25, r = full / Math.abs(span), up = l.curve > 0;
  ctx.textAlign = 'center';
  let acc = -full / 2;
  const glyphs: { ch: string; a: number }[] = [];
  for (const ch of text) {
    const cw = ctx.measureText(ch).width;
    glyphs.push({ ch, a: (acc + cw / 2) / r });
    acc += cw;
  }
  withEffect(ctx, l, (mode, ox, oy) => {
    for (const g of glyphs) {
      ctx.save();
      if (up) {
        ctx.translate(r * Math.sin(g.a), r - r * Math.cos(g.a));
        ctx.rotate(g.a);
      } else {
        ctx.translate(r * Math.sin(g.a), -r + r * Math.cos(g.a));
        ctx.rotate(-g.a);
      }
      if (mode === 'fill') ctx.fillText(g.ch, ox, oy);
      else ctx.strokeText(g.ch, ox, oy);
      ctx.restore();
    }
  });
}

// ------------------------------------------------------------------ shapes, pictures, QR

function shapePath(l: ShapeLayer): Path2D {
  const p = new Path2D(), w = l.w, h = l.h;
  switch (l.shape) {
    case 'rect': rr(p, -w / 2, -h / 2, w, h, l.radius); break;
    case 'ellipse': p.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2); break;
    case 'triangle': p.moveTo(0, -h / 2); p.lineTo(w / 2, h / 2); p.lineTo(-w / 2, h / 2); p.closePath(); break;
    case 'star':
    case 'polygon': {
      const n = Math.max(3, Math.round(l.sides)), pts = l.shape === 'star' ? n * 2 : n;
      for (let i = 0; i < pts; i++) {
        const a = -Math.PI / 2 + (i / pts) * Math.PI * 2, k = l.shape === 'star' && i % 2 ? 0.45 : 1;
        const x = Math.cos(a) * (w / 2) * k, y = Math.sin(a) * (h / 2) * k;
        if (i) p.lineTo(x, y);
        else p.moveTo(x, y);
      }
      p.closePath();
      break;
    }
    case 'heart':
      p.moveTo(0, h * 0.35);
      p.bezierCurveTo(-w * 0.55, -h * 0.05, -w * 0.4, -h * 0.55, 0, -h * 0.22);
      p.bezierCurveTo(w * 0.4, -h * 0.55, w * 0.55, -h * 0.05, 0, h * 0.35);
      p.closePath();
      break;
    case 'cross':
      p.rect(-w * 0.11, -h / 2, w * 0.22, h);
      p.rect(-w / 2, -h * 0.29, w, h * 0.2);
      break;
    case 'crown':
      p.moveTo(-w / 2, h / 2); p.lineTo(-w / 2, -h * 0.25); p.lineTo(-w * 0.25, h * 0.08); p.lineTo(0, -h / 2);
      p.lineTo(w * 0.25, h * 0.08); p.lineTo(w / 2, -h * 0.25); p.lineTo(w / 2, h / 2); p.closePath();
      break;
    case 'diamond': p.moveTo(0, -h / 2); p.lineTo(w / 2, 0); p.lineTo(0, h / 2); p.lineTo(-w / 2, 0); p.closePath(); break;
    case 'bubble': {
      const bh = h * 0.78, r = Math.min(w, bh) * 0.25;
      rr(p, -w / 2, -h / 2, w, bh, r);
      p.moveTo(-w * 0.28, -h / 2 + bh - 1); p.lineTo(-w * 0.32, h / 2); p.lineTo(-w * 0.08, -h / 2 + bh - 1); p.closePath();
      break;
    }
    case 'ribbon': {
      const n = Math.min(w * 0.12, h * 0.5);
      p.moveTo(-w / 2, -h / 2); p.lineTo(w / 2, -h / 2); p.lineTo(w / 2 - n, 0); p.lineTo(w / 2, h / 2);
      p.lineTo(-w / 2, h / 2); p.lineTo(-w / 2 + n, 0); p.closePath();
      break;
    }
    case 'badge':
      for (let i = 0; i < 36; i++) {
        const a = -Math.PI / 2 + (i / 36) * Math.PI * 2, k = i % 2 ? 0.88 : 1;
        if (i) p.lineTo(Math.cos(a) * (w / 2) * k, Math.sin(a) * (h / 2) * k);
        else p.moveTo(Math.cos(a) * (w / 2) * k, Math.sin(a) * (h / 2) * k);
      }
      p.closePath();
      break;
    case 'ring':
      p.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      p.ellipse(0, 0, w * 0.36, h * 0.36, 0, Math.PI * 2, 0, true);
      break;
    case 'flame':
      p.moveTo(0, h / 2);
      p.bezierCurveTo(-w * 0.55, h * 0.45, -w * 0.5, -h * 0.05, -w * 0.12, -h * 0.25);
      p.bezierCurveTo(-w * 0.18, -h * 0.05, -w * 0.02, h * 0.02, 0, -h / 2);
      p.bezierCurveTo(w * 0.2, -h * 0.2, w * 0.55, h * 0.05, w * 0.42, h * 0.3);
      p.bezierCurveTo(w * 0.35, h * 0.45, w * 0.2, h / 2, 0, h / 2);
      p.closePath();
      break;
    case 'arch':
      p.moveTo(-w / 2, h / 2); p.lineTo(-w / 2, -h / 2 + w / 2); p.arc(0, -h / 2 + w / 2, w / 2, Math.PI, 0); p.lineTo(w / 2, h / 2); p.closePath();
      break;
    case 'dove': p.rect(-w / 2, -h / 2, w, h); break;
    case 'flower':
    case 'daisy': {
      const n = Math.max(3, Math.round(l.sides)), daisy = l.shape === 'daisy';
      const pl = daisy ? 0.3 : 0.26, pwid = daisy ? Math.min(0.09, 0.9 / n) : Math.min(0.17, 1.5 / n);
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i / n) * Math.PI * 2, cx = Math.cos(a) * w * (daisy ? 0.2 : 0.22), cy = Math.sin(a) * h * (daisy ? 0.2 : 0.22);
        p.moveTo(cx + Math.cos(a) * w * pl, cy + Math.sin(a) * h * pl);
        p.ellipse(cx, cy, w * pl, h * pwid, a, 0, Math.PI * 2);
      }
      p.moveTo(w * 0.13, 0);
      p.ellipse(0, 0, w * 0.13, h * 0.13, 0, 0, Math.PI * 2);
      break;
    }
    case 'blossom':
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i / 5) * Math.PI * 2, cx = Math.cos(a) * w * 0.25, cy = Math.sin(a) * h * 0.25;
        // a petal with a small notch at its tip
        p.moveTo(0, 0);
        p.bezierCurveTo(Math.cos(a - 0.9) * w * 0.45, Math.sin(a - 0.9) * h * 0.45, cx + Math.cos(a - 0.35) * w * 0.3, cy + Math.sin(a - 0.35) * h * 0.3, cx + Math.cos(a) * w * 0.2, cy + Math.sin(a) * h * 0.2);
        p.bezierCurveTo(cx + Math.cos(a + 0.35) * w * 0.3, cy + Math.sin(a + 0.35) * h * 0.3, Math.cos(a + 0.9) * w * 0.45, Math.sin(a + 0.9) * h * 0.45, 0, 0);
      }
      break;
    case 'rose':
      for (const [r, n, off] of [[0.36, 6, 0], [0.26, 5, 0.4], [0.16, 4, 0.9]] as const)
        for (let i = 0; i < n; i++) {
          const a = off + (i / n) * Math.PI * 2, cx = Math.cos(a) * w * r * 0.55, cy = Math.sin(a) * h * r * 0.55;
          p.moveTo(cx + w * r * 0.6, cy);
          p.ellipse(cx, cy, w * r * 0.6, h * r * 0.6, 0, 0, Math.PI * 2);
        }
      p.moveTo(w * 0.07, 0);
      p.ellipse(0, 0, w * 0.07, h * 0.07, 0, 0, Math.PI * 2);
      break;
    case 'tulip':
      p.moveTo(0, h * 0.12);
      p.bezierCurveTo(-w * 0.42, h * 0.1, -w * 0.42, -h * 0.2, -w * 0.34, -h * 0.48);
      p.lineTo(-w * 0.17, -h * 0.28); p.lineTo(0, -h * 0.5); p.lineTo(w * 0.17, -h * 0.28); p.lineTo(w * 0.34, -h * 0.48);
      p.bezierCurveTo(w * 0.42, -h * 0.2, w * 0.42, h * 0.1, 0, h * 0.12);
      p.closePath();
      p.rect(-w * 0.025, h * 0.1, w * 0.05, h * 0.4);
      p.moveTo(0, h * 0.42);
      p.bezierCurveTo(w * 0.05, h * 0.2, w * 0.3, h * 0.15, w * 0.34, h * 0.2);
      p.bezierCurveTo(w * 0.28, h * 0.32, w * 0.1, h * 0.4, 0, h * 0.42);
      break;
    case 'leaf':
      p.moveTo(0, h / 2);
      p.bezierCurveTo(-w * 0.6, h * 0.15, -w * 0.4, -h * 0.35, 0, -h / 2);
      p.bezierCurveTo(w * 0.4, -h * 0.35, w * 0.6, h * 0.15, 0, h / 2);
      p.closePath();
      break;
    case 'sprig': {
      p.moveTo(-w * 0.02, h / 2);
      p.quadraticCurveTo(w * 0.08, 0, -w * 0.02, -h / 2);
      p.lineTo(w * 0.02, -h / 2);
      p.quadraticCurveTo(w * 0.12, 0, w * 0.02, h / 2);
      p.closePath();
      const n = Math.max(3, Math.round(l.sides));
      for (let i = 0; i < n; i++) {
        const t = 0.12 + (i / n) * 0.8, y = h / 2 - t * h, side = i % 2 ? 1 : -1, a = side * 0.9 - Math.PI / 2;
        const cx = w * 0.04 + side * w * 0.16, cy = y - h * 0.03;
        p.moveTo(cx + Math.cos(a) * w * 0.16, cy + Math.sin(a) * h * 0.16);
        p.ellipse(cx, cy, w * 0.17, h * 0.05, a + Math.PI / 2, 0, Math.PI * 2);
      }
      break;
    }
    case 'wreath': {
      const n = Math.max(8, Math.round(l.sides) * 3);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, cx = Math.cos(a) * w * 0.38, cy = Math.sin(a) * h * 0.38;
        p.moveTo(cx, cy);
        p.ellipse(cx, cy, w * 0.11, h * 0.045, a + Math.PI / 2 + 0.6, 0, Math.PI * 2);
      }
      break;
    }
    case 'sunburst': {
      const n = Math.max(6, Math.round(l.sides) * 2);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, d = Math.PI / n * 0.55;
        p.moveTo(Math.cos(a - d) * w * 0.26, Math.sin(a - d) * h * 0.26);
        p.lineTo(Math.cos(a) * w * 0.5, Math.sin(a) * h * 0.5);
        p.lineTo(Math.cos(a + d) * w * 0.26, Math.sin(a + d) * h * 0.26);
        p.closePath();
      }
      p.moveTo(w * 0.22, 0);
      p.ellipse(0, 0, w * 0.22, h * 0.22, 0, 0, Math.PI * 2);
      break;
    }
    case 'book':
      p.moveTo(0, -h * 0.3);
      p.bezierCurveTo(-w * 0.2, -h * 0.45, -w * 0.4, -h * 0.42, -w / 2, -h * 0.36);
      p.lineTo(-w / 2, h * 0.4);
      p.bezierCurveTo(-w * 0.4, h * 0.34, -w * 0.2, h * 0.36, 0, h * 0.48);
      p.bezierCurveTo(w * 0.2, h * 0.36, w * 0.4, h * 0.34, w / 2, h * 0.4);
      p.lineTo(w / 2, -h * 0.36);
      p.bezierCurveTo(w * 0.4, -h * 0.42, w * 0.2, -h * 0.45, 0, -h * 0.3);
      p.closePath();
      break;
    case 'church':
      p.rect(-w * 0.42, -h * 0.02, w * 0.84, h * 0.52);
      p.moveTo(-w * 0.48, 0); p.lineTo(0, -h * 0.22); p.lineTo(w * 0.48, 0); p.closePath();
      p.rect(-w * 0.1, -h * 0.34, w * 0.2, h * 0.3);
      p.moveTo(-w * 0.14, -h * 0.32); p.lineTo(0, -h * 0.44); p.lineTo(w * 0.14, -h * 0.32); p.closePath();
      p.rect(-w * 0.015, -h / 2, w * 0.03, h * 0.09);
      p.rect(-w * 0.05, -h * 0.475, w * 0.1, h * 0.025);
      break;
    case 'candle':
      rr(p, -w * 0.18, -h * 0.12, w * 0.36, h * 0.62, w * 0.04);
      p.moveTo(0, -h * 0.17);
      p.bezierCurveTo(-w * 0.2, -h * 0.22, -w * 0.08, -h * 0.38, 0, -h / 2);
      p.bezierCurveTo(w * 0.08, -h * 0.38, w * 0.2, -h * 0.22, 0, -h * 0.17);
      p.closePath();
      break;
    case 'chalice':
      p.moveTo(-w * 0.42, -h / 2); p.lineTo(w * 0.42, -h / 2);
      p.bezierCurveTo(w * 0.42, -h * 0.05, w * 0.15, h * 0.02, w * 0.06, h * 0.06);
      p.lineTo(w * 0.06, h * 0.34); p.lineTo(w * 0.3, h * 0.44); p.lineTo(w * 0.3, h / 2); p.lineTo(-w * 0.3, h / 2); p.lineTo(-w * 0.3, h * 0.44);
      p.lineTo(-w * 0.06, h * 0.34); p.lineTo(-w * 0.06, h * 0.06);
      p.bezierCurveTo(-w * 0.15, h * 0.02, -w * 0.42, -h * 0.05, -w * 0.42, -h / 2);
      p.closePath();
      break;
    case 'cloud':
      for (const [cx, cy, r] of [[-0.25, 0.1, 0.22], [0, -0.08, 0.3], [0.26, 0.08, 0.22], [0.08, 0.15, 0.22]] as const) {
        p.moveTo(cx * w + r * w, cy * h);
        p.ellipse(cx * w, cy * h, r * w, r * h * 1.2, 0, 0, Math.PI * 2);
      }
      rr(p, -w * 0.47, h * 0.05, w * 0.94, h * 0.3, h * 0.15);
      break;
    case 'blob': {
      const n = 7, seed = Math.round(l.sides) * 9301;
      const r = (i: number) => 0.38 + 0.12 * Math.sin(seed + i * 2.3) * Math.cos(seed * 0.7 + i * 1.1);
      const pt = (i: number) => { const a = (i / n) * Math.PI * 2; return [Math.cos(a) * w * r(i % n), Math.sin(a) * h * r(i % n)] as const; };
      for (let i = 0; i < n; i++) {
        const [x0, y0] = pt(i), [x1, y1] = pt(i + 1), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
        if (!i) { const [xl, yl] = pt(n - 1); p.moveTo((xl + x0) / 2, (yl + y0) / 2); }
        p.quadraticCurveTo(x0, y0, mx, my);
      }
      p.closePath();
      break;
    }
    case 'wave': {
      const n = Math.max(1, Math.round(l.sides) / 2);
      p.moveTo(-w / 2, h / 2); p.lineTo(-w / 2, 0);
      for (let i = 0; i <= 48; i++) { const t = i / 48; p.lineTo(-w / 2 + t * w, Math.sin(t * Math.PI * 2 * n) * h * 0.25 - h * 0.1); }
      p.lineTo(w / 2, h / 2); p.closePath();
      break;
    }
    case 'tag':
      p.moveTo(-w / 2, -h / 2); p.lineTo(w * 0.3, -h / 2); p.lineTo(w / 2, 0); p.lineTo(w * 0.3, h / 2); p.lineTo(-w / 2, h / 2); p.closePath();
      p.moveTo(w * 0.3 + h * 0.08, 0); p.ellipse(w * 0.3, 0, h * 0.08, h * 0.08, 0, 0, Math.PI * 2, true);
      break;
    case 'seal': {
      const n = Math.max(8, Math.round(l.sides) * 2);
      for (let i = 0; i <= n * 4; i++) {
        const a = -Math.PI / 2 + (i / (n * 4)) * Math.PI * 2, k = 0.92 + 0.08 * Math.cos(a * n);
        if (i) p.lineTo(Math.cos(a) * (w / 2) * k, Math.sin(a) * (h / 2) * k);
        else p.moveTo(Math.cos(a) * (w / 2) * k, Math.sin(a) * (h / 2) * k);
      }
      p.closePath();
      break;
    }
    // ---------------- concert & music (every outline runs clockwise; holes run the other way)
    case 'note':
      p.ellipse(-w * 0.14, h * 0.32, w * 0.2, h * 0.14, -0.4, 0, Math.PI * 2);
      p.rect(w * 0.0, -h * 0.48, w * 0.07, h * 0.8);
      p.moveTo(w * 0.07, -h * 0.48);
      p.bezierCurveTo(w * 0.35, -h * 0.35, w * 0.4, -h * 0.1, w * 0.24, h * 0.06);
      p.bezierCurveTo(w * 0.28, -h * 0.12, w * 0.2, -h * 0.24, w * 0.07, -h * 0.27);
      p.closePath();
      break;
    case 'notes':
      p.ellipse(-w * 0.27, h * 0.33, w * 0.17, h * 0.12, -0.35, 0, Math.PI * 2);
      p.ellipse(w * 0.23, h * 0.25, w * 0.17, h * 0.12, -0.35, 0, Math.PI * 2);
      p.rect(-w * 0.15, -h * 0.36, w * 0.06, h * 0.7);
      p.rect(w * 0.35, -h * 0.44, w * 0.06, h * 0.7);
      p.moveTo(-w * 0.15, -h * 0.36); p.lineTo(w * 0.41, -h * 0.48); p.lineTo(w * 0.41, -h * 0.33); p.lineTo(-w * 0.15, -h * 0.21); p.closePath();
      break;
    case 'mic':
      rr(p, -w * 0.5, -h * 0.5, w, h * 0.44, w * 0.5);
      p.rect(-w * 0.42, -h * 0.1, w * 0.84, h * 0.07);
      p.moveTo(-w * 0.3, -h * 0.03); p.lineTo(w * 0.3, -h * 0.03); p.lineTo(w * 0.17, h * 0.5); p.lineTo(-w * 0.17, h * 0.5); p.closePath();
      break;
    case 'guitar':
      p.ellipse(0, h * 0.24, w * 0.3, h * 0.25, 0, 0, Math.PI * 2);
      p.ellipse(0, -h * 0.02, w * 0.22, h * 0.19, 0, 0, Math.PI * 2);
      p.ellipse(0, h * 0.12, w * 0.08, h * 0.07, 0, 0, Math.PI * 2, true);
      p.rect(-w * 0.045, -h * 0.42, w * 0.09, h * 0.24);
      rr(p, -w * 0.08, -h * 0.5, w * 0.16, h * 0.1, w * 0.03);
      break;
    case 'speaker':
      rr(p, -w * 0.36, -h * 0.5, w * 0.72, h, w * 0.06);
      p.ellipse(0, h * 0.17, w * 0.26, h * 0.21, 0, 0, Math.PI * 2, true);
      p.ellipse(0, h * 0.17, w * 0.08, h * 0.065, 0, 0, Math.PI * 2);
      p.ellipse(0, -h * 0.28, w * 0.11, h * 0.09, 0, 0, Math.PI * 2, true);
      break;
    case 'headphones':
      p.moveTo(-w * 0.44, h * 0.12);
      p.ellipse(0, h * 0.12, w * 0.44, h * 0.56, 0, Math.PI, Math.PI * 2);
      p.lineTo(w * 0.34, h * 0.12);
      p.ellipse(0, h * 0.12, w * 0.34, h * 0.46, 0, 0, Math.PI, true);
      p.closePath();
      rr(p, -w * 0.5, h * 0.0, w * 0.2, h * 0.46, w * 0.07);
      rr(p, w * 0.3, h * 0.0, w * 0.2, h * 0.46, w * 0.07);
      break;
    case 'equalizer': {
      const n = Math.max(3, Math.round(l.sides)), bw = w / (n * 1.5 - 0.5);
      for (let i = 0; i < n; i++) {
        const bh = h * (0.3 + 0.7 * Math.abs(Math.sin(i * 1.7 + n)));
        rr(p, -w / 2 + i * bw * 1.5, h / 2 - bh, bw, bh, bw * 0.25);
      }
      break;
    }
    case 'soundwave': {
      const n = Math.max(3, Math.round(l.sides)) * 2 + 1, bw = w / (n * 1.6 - 0.6), mid = (n - 1) / 2;
      for (let i = 0; i < n; i++) {
        const bh = h * (0.18 + 0.82 * Math.abs(Math.sin(i * 0.9 + 0.4))) * (1 - (Math.abs(i - mid) / mid) * 0.55);
        rr(p, -w / 2 + i * bw * 1.6, -bh / 2, bw, bh, bw / 2);
      }
      break;
    }
    case 'spotlight':
      rr(p, -w * 0.14, -h * 0.5, w * 0.28, h * 0.17, w * 0.04);
      p.moveTo(-w * 0.1, -h * 0.33); p.lineTo(w * 0.1, -h * 0.33); p.lineTo(w * 0.5, h * 0.5); p.lineTo(-w * 0.5, h * 0.5); p.closePath();
      break;
    case 'ticket': {
      const r = h * 0.13;
      p.moveTo(-w / 2, -h / 2); p.lineTo(w / 2, -h / 2); p.lineTo(w / 2, -r);
      p.arc(w / 2, 0, r, -Math.PI / 2, Math.PI / 2, true);
      p.lineTo(w / 2, h / 2); p.lineTo(-w / 2, h / 2); p.lineTo(-w / 2, r);
      p.arc(-w / 2, 0, r, Math.PI / 2, -Math.PI / 2, true);
      p.closePath();
      for (let i = 0; i < 5; i++) { const y = -h * 0.36 + i * h * 0.18; p.moveTo(w * 0.22 + h * 0.035, y); p.ellipse(w * 0.22, y, h * 0.035, h * 0.035, 0, 0, Math.PI * 2, true); }
      break;
    }
    case 'lightning':
      p.moveTo(w * 0.1, -h * 0.5); p.lineTo(w * 0.34, -h * 0.5); p.lineTo(w * 0.06, -h * 0.08); p.lineTo(w * 0.32, -h * 0.08);
      p.lineTo(-w * 0.18, h * 0.5); p.lineTo(-w * 0.02, h * 0.06); p.lineTo(-w * 0.32, h * 0.06); p.closePath();
      break;
    case 'drum':
      p.rect(-w * 0.42, -h * 0.12, w * 0.84, h * 0.48);
      p.moveTo(w * 0.42, -h * 0.12); p.ellipse(0, -h * 0.12, w * 0.42, h * 0.13, 0, 0, Math.PI * 2);
      p.moveTo(w * 0.42, h * 0.36); p.ellipse(0, h * 0.36, w * 0.42, h * 0.13, 0, 0, Math.PI * 2);
      p.moveTo(-w * 0.42, -h * 0.5); p.lineTo(-w * 0.36, -h * 0.52); p.lineTo(-w * 0.02, -h * 0.27); p.lineTo(-w * 0.07, -h * 0.25); p.closePath();
      p.moveTo(w * 0.36, -h * 0.52); p.lineTo(w * 0.42, -h * 0.5); p.lineTo(w * 0.07, -h * 0.25); p.lineTo(w * 0.02, -h * 0.27); p.closePath();
      break;
    case 'piano': {
      rr(p, -w / 2, -h / 2, w, h, Math.min(w, h) * 0.06);
      const kw = (w * 0.92) / 7, x0 = -w * 0.46;
      // White keys are see-through, black keys are filled.
      for (let i = 0; i < 7; i++) p.rect(x0 + i * kw + kw * 0.94, -h * 0.4, -kw * 0.88, h * 0.82);
      for (let i = 0; i < 6; i++) if (i !== 2) p.rect(x0 + (i + 1) * kw - kw * 0.28, -h * 0.4, kw * 0.56, h * 0.46);
      break;
    }
    case 'megaphone':
      p.moveTo(-w * 0.28, -h * 0.13); p.lineTo(w * 0.42, -h * 0.46); p.lineTo(w * 0.42, h * 0.46); p.lineTo(-w * 0.28, h * 0.13); p.closePath();
      rr(p, -w * 0.46, -h * 0.16, w * 0.2, h * 0.32, w * 0.04);
      p.rect(-w * 0.14, h * 0.1, w * 0.09, h * 0.3);
      break;
    case 'curtain':
      p.rect(-w / 2, -h / 2, w, h * 0.12);
      p.moveTo(-w / 2, -h * 0.38); p.lineTo(-w * 0.06, -h * 0.38);
      p.bezierCurveTo(-w * 0.08, -h * 0.05, -w * 0.22, h * 0.05, -w * 0.3, h * 0.1);
      p.bezierCurveTo(-w * 0.26, h * 0.25, -w * 0.3, h * 0.4, -w * 0.34, h / 2); p.lineTo(-w / 2, h / 2); p.closePath();
      p.moveTo(w * 0.06, -h * 0.38); p.lineTo(w / 2, -h * 0.38); p.lineTo(w / 2, h / 2); p.lineTo(w * 0.34, h / 2);
      p.bezierCurveTo(w * 0.3, h * 0.4, w * 0.26, h * 0.25, w * 0.3, h * 0.1);
      p.bezierCurveTo(w * 0.22, h * 0.05, w * 0.08, -h * 0.05, w * 0.06, -h * 0.38); p.closePath();
      p.rect(-w / 2, h * 0.44, w, h * 0.06);
      break;
    case 'hand': {
      rr(p, -w * 0.24, -h * 0.06, w * 0.46, h * 0.42, w * 0.1);
      const tips = [-0.36, -0.48, -0.45, -0.33];
      tips.forEach((t, i) => rr(p, -w * 0.24 + i * w * 0.118, h * t, w * 0.105, -h * t + h * 0.04, w * 0.05));
      p.moveTo(-w * 0.22, h * 0.08); p.lineTo(-w * 0.44, -h * 0.14); p.lineTo(-w * 0.37, -h * 0.21); p.lineTo(-w * 0.17, -h * 0.03); p.closePath();
      p.rect(-w * 0.17, h * 0.3, w * 0.32, h * 0.2);
      break;
    }
    case 'vinyl':
      p.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      p.moveTo(w * 0.36, 0); p.ellipse(0, 0, w * 0.36, h * 0.36, 0, 0, Math.PI * 2, true);
      p.moveTo(w * 0.33, 0); p.ellipse(0, 0, w * 0.33, h * 0.33, 0, 0, Math.PI * 2);
      p.moveTo(w * 0.17, 0); p.ellipse(0, 0, w * 0.17, h * 0.17, 0, 0, Math.PI * 2, true);
      p.moveTo(w * 0.04, 0); p.ellipse(0, 0, w * 0.04, h * 0.04, 0, 0, Math.PI * 2);
      break;
    case 'line': p.moveTo(-w / 2, 0); p.lineTo(w / 2, 0); break;
    case 'arrow': {
      const hd = Math.min(w * 0.3, Math.max(l.strokeWidth * 3.5, h * 0.5));
      p.moveTo(-w / 2, 0); p.lineTo(w / 2, 0);
      p.moveTo(w / 2 - hd, -hd * 0.6); p.lineTo(w / 2, 0); p.lineTo(w / 2 - hd, hd * 0.6);
      break;
    }
  }
  return p;
}
function drawShape(ctx: Ctx, l: ShapeLayer) {
  const path = shapePath(l), open = l.shape === 'line' || l.shape === 'arrow';
  if (l.shape === 'dove') {
    // The dove is drawn, not outlined: its colour is the fill.
    ctx.fillStyle = l.fill || l.stroke || '#FFFFFF';
    ctx.save();
    ctx.scale(l.w / 1.8, l.h / 1.25);
    dove(ctx, 0.07, 0.5, 1, 0.9);
    ctx.restore();
    return;
  }
  if (l.fill && !open) {
    if (l.fill2) {
      const g = l.shape === 'ellipse' ? ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(l.w, l.h) / 2) : ctx.createLinearGradient(0, -l.h / 2, 0, l.h / 2);
      g.addColorStop(0, l.fill);
      g.addColorStop(1, l.fill2);
      ctx.fillStyle = g;
    } else ctx.fillStyle = l.fill;
    ctx.fill(path, l.shape === 'ring' || l.shape === 'tag' ? 'evenodd' : 'nonzero');
  }
  if (l.stroke && l.strokeWidth > 0) {
    ctx.strokeStyle = l.stroke;
    ctx.lineWidth = l.strokeWidth;
    ctx.lineCap = l.dash === 'dotted' || open ? 'round' : 'butt';
    ctx.lineJoin = 'round';
    ctx.setLineDash(l.dash === 'dashed' ? [l.strokeWidth * 3, l.strokeWidth * 2] : l.dash === 'dotted' ? [0.01, l.strokeWidth * 2] : []);
    ctx.stroke(path);
    ctx.setLineDash([]);
  }
}

export function imageFilter(l: ImageLayer, extraBlur = 0) {
  const a = l.adjust;
  return `brightness(${a.brightness}%) contrast(${a.contrast}%) saturate(${a.saturation}%) hue-rotate(${a.hue}deg) sepia(${a.sepia ?? 0}%) blur(${(a.blur + extraBlur).toFixed(1)}px)`;
}
/** A picture with a plain background colour taken out (cached per picture, colour and closeness). */
const keyed = new Map<string, HTMLCanvasElement>();
function keyedImage(im: HTMLImageElement, src: string, color: string, tol: number): CanvasImageSource {
  const k = `${src.length}:${src.slice(-64)}:${color}:${tol}`;
  const hit = keyed.get(k);
  if (hit) return hit;
  const max = 1600, s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(im.naturalWidth * s));
  c.height = Math.max(1, Math.round(im.naturalHeight * s));
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(im, 0, 0, c.width, c.height);
  try {
    const d = x.getImageData(0, 0, c.width, c.height), px = d.data;
    const n = parseInt(color.slice(1), 16), r0 = (n >> 16) & 255, g0 = (n >> 8) & 255, b0 = n & 255;
    const lim = (tol / 100) * 255 * 1.2, soft = lim * 0.35;
    for (let i = 0; i < px.length; i += 4) {
      const dist = Math.hypot(px[i]! - r0, px[i + 1]! - g0, px[i + 2]! - b0);
      if (dist < lim) px[i + 3] = 0;
      else if (dist < lim + soft) px[i + 3] = Math.round(px[i + 3]! * ((dist - lim) / soft));
    }
    x.putImageData(d, 0, 0);
  } catch {
    /* a picture from another site cannot be read: leave it as it is */
  }
  keyed.set(k, c);
  if (keyed.size > 24) keyed.delete(keyed.keys().next().value!);
  return c;
}
function drawImageLayer(ctx: Ctx, l: ImageLayer, extraBlur: number) {
  const img = getImage(l.src);
  const im = img && l.keyColor && /^#[0-9a-f]{6}$/i.test(l.keyColor) ? keyedImage(img, l.src, l.keyColor, l.keyTol ?? 30) : img;
  let clip = new Path2D();
  if (l.mask && l.mask !== 'none') clip = shapePath({ shape: l.mask, w: l.w, h: l.h, radius: Math.min(l.w, l.h) * 0.12, sides: l.mask === 'star' ? 5 : 6 } as ShapeLayer);
  else if (l.radius >= 9999) clip.ellipse(0, 0, l.w / 2, l.h / 2, 0, 0, Math.PI * 2);
  else rr(clip, -l.w / 2, -l.h / 2, l.w, l.h, l.radius);
  ctx.save();
  ctx.clip(clip);
  if (!im) {
    ctx.fillStyle = 'rgba(128,128,128,0.3)';
    ctx.fillRect(-l.w / 2, -l.h / 2, l.w, l.h);
  } else {
    const { dw, dh } = coverRect(img!.naturalWidth, img!.naturalHeight, l.w, l.h, l.fit);
    ctx.save();
    ctx.scale(l.flipX ? -1 : 1, l.flipY ? -1 : 1);
    ctx.filter = imageFilter(l, extraBlur);
    ctx.drawImage(im, -dw / 2, -dh / 2, dw, dh);
    ctx.filter = 'none';
    ctx.restore();
    const a = l.adjust;
    if (a.warmth) {
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = a.warmth > 0 ? `rgba(255,140,30,${(a.warmth / 100) * 0.6})` : `rgba(40,120,255,${(-a.warmth / 100) * 0.6})`;
      ctx.fillRect(-l.w / 2, -l.h / 2, l.w, l.h);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (a.tint && a.tintAmount) {
      ctx.globalCompositeOperation = 'color';
      ctx.globalAlpha = (a.tintAmount / 100) * 0.7;
      ctx.fillStyle = a.tint;
      ctx.fillRect(-l.w / 2, -l.h / 2, l.w, l.h);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    if (a.fade) {
      ctx.globalCompositeOperation = 'lighten';
      ctx.fillStyle = `rgba(60,56,64,${(a.fade / 100) * 0.9})`;
      ctx.fillRect(-l.w / 2, -l.h / 2, l.w, l.h);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (a.vignette) {
      const g = ctx.createRadialGradient(0, 0, Math.min(l.w, l.h) * 0.3, 0, 0, Math.hypot(l.w, l.h) / 2);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(0,0,0,${(a.vignette / 100) * 0.85})`);
      ctx.fillStyle = g;
      ctx.fillRect(-l.w / 2, -l.h / 2, l.w, l.h);
    }
  }
  ctx.restore();
  if (l.border > 0) {
    ctx.strokeStyle = l.borderColor;
    ctx.lineWidth = l.border;
    ctx.stroke(clip);
  }
}
function drawQr(ctx: Ctx, l: QrLayer) {
  const m = qrModules(l.value);
  if (l.bg) {
    ctx.fillStyle = l.bg;
    ctx.fillRect(-l.w / 2, -l.h / 2, l.w, l.h);
  }
  if (!m) return;
  const cell = Math.min(l.w, l.h) / (m.size + (l.bg ? 4 : 0)), x0 = (-m.size * cell) / 2, y0 = x0;
  ctx.fillStyle = l.color;
  const path = new Path2D();
  for (let r = 0; r < m.size; r++) for (let c = 0; c < m.size; c++) if (m.data[r * m.size + c]) path.rect(x0 + c * cell, y0 + r * cell, cell + 0.4, cell + 0.4);
  ctx.fill(path);
}

// ------------------------------------------------------------------ scenes

function drawBackground(ctx: Ctx, p: Project, s: Scene, local: number, o: RenderOpts) {
  const bg = s.background, w = p.w, h = p.h;
  const cover = (src: CanvasImageSource, iw: number, ih: number) => {
    const { dw, dh } = coverRect(iw, ih, w, h, 'cover');
    ctx.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh);
  };
  switch (bg.kind) {
    case 'none': return;
    case 'color': ctx.fillStyle = bg.color; ctx.fillRect(0, 0, w, h); return;
    case 'gradient': {
      const a = ((bg.angle - 90) * Math.PI) / 180, R = (Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a))) / 2;
      const g = ctx.createLinearGradient(w / 2 - Math.cos(a) * R, h / 2 - Math.sin(a) * R, w / 2 + Math.cos(a) * R, h / 2 + Math.sin(a) * R);
      g.addColorStop(0, bg.from);
      g.addColorStop(1, bg.to);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      return;
    }
    case 'image': {
      const im = getImage(bg.src);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      if (im) cover(im, im.naturalWidth, im.naturalHeight);
      break;
    }
    case 'design': {
      const im = getImage(designSrc(bg.id, w));
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      if (im) cover(im, im.naturalWidth, im.naturalHeight);
      break;
    }
    case 'loop': {
      const k = (o.loopScale ?? 1) * o.scale;
      // Loops are drawn 16:9-style; taller formats get a loop drawn at their own shape.
      const c = loopFrame(s.id, bg, w * k, h * k, local);
      ctx.drawImage(c, 0, 0, w, h);
      break;
    }
  }
  if (bg.dim > 0) {
    ctx.fillStyle = `rgba(0,0,0,${bg.dim})`;
    ctx.fillRect(0, 0, w, h);
  }
}

export function drawLayer(ctx: Ctx, p: Project, l: Layer, local: number) {
  const st = animState(l, local, p.w, p.h);
  if (st.alpha <= 0.001 || st.reveal <= 0 || st.scale <= 0.001) return;
  ctx.save();
  ctx.globalAlpha *= l.opacity * st.alpha;
  ctx.globalCompositeOperation = l.blend;
  ctx.translate(l.x + st.dx, l.y + st.dy);
  ctx.rotate(((l.rotation + st.rot) * Math.PI) / 180);
  if (st.scale !== 1) ctx.scale(st.scale, st.scale);
  if (st.reveal < 1 && !st.typewriter) {
    const pad = Math.max(l.w, l.h);
    ctx.beginPath();
    ctx.rect(-l.w / 2 - pad, -l.h / 2 - pad, (l.w + pad * 2) * st.reveal, l.h + pad * 2);
    ctx.clip();
  }
  if (st.blur > 0 && l.kind !== 'image') ctx.filter = `blur(${st.blur.toFixed(1)}px)`;
  switch (l.kind) {
    case 'text': drawText(ctx, l, st); break;
    case 'shape': drawShape(ctx, l); break;
    case 'image': drawImageLayer(ctx, l, st.blur); break;
    case 'qr': drawQr(ctx, l); break;
  }
  ctx.restore();
}

const isPlain = (a?: ImageAdjust) =>
  !a || (a.brightness === 100 && a.contrast === 100 && a.saturation === 100 && !a.hue && !a.blur && !a.vignette && !a.warmth && !a.sepia && !a.fade && !a.tintAmount);
let sceneBuf: HTMLCanvasElement | null = null;
function drawSceneRaw(ctx: Ctx, p: Project, s: Scene, local: number, o: RenderOpts) {
  if (!o.transparent) drawBackground(ctx, p, s, local, o);
  for (const l of s.layers) if (!l.hidden && local >= l.start && local <= l.end) drawLayer(ctx, p, l, local);
}
export function drawScene(ctx: Ctx, p: Project, s: Scene, local: number, o: RenderOpts) {
  if (o.page) pageNow = o.page;
  else {
    // Hidden pages are not counted.
    const shown = p.scenes.filter((x) => !x.hidden || x === s);
    pageNow = { n: shown.indexOf(s) + 1 || 1, of: p.scenes.filter((x) => !x.hidden).length || 1 };
  }
  const a = s.adjust;
  if (isPlain(a) || typeof document === 'undefined') return drawSceneRaw(ctx, p, s, local, o);
  // An adjustment over the whole clip: draw it on its own canvas, then copy it back through the filter.
  const W = ctx.canvas.width, H = ctx.canvas.height;
  sceneBuf ??= document.createElement('canvas');
  if (sceneBuf.width !== W || sceneBuf.height !== H) { sceneBuf.width = W; sceneBuf.height = H; }
  const b = sceneBuf.getContext('2d')!;
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.clearRect(0, 0, W, H);
  b.setTransform(ctx.getTransform());
  b.globalAlpha = 1;
  drawSceneRaw(b, p, s, local, o);
  const k = Math.hypot(ctx.getTransform().a, ctx.getTransform().b) || 1;
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.globalCompositeOperation = 'source-atop';
  if (a!.warmth) { b.globalCompositeOperation = 'soft-light'; b.fillStyle = a!.warmth > 0 ? `rgba(255,140,30,${(a!.warmth / 100) * 0.6})` : `rgba(40,120,255,${(-a!.warmth / 100) * 0.6})`; b.fillRect(0, 0, W, H); }
  if (a!.tint && a!.tintAmount) { b.globalCompositeOperation = 'color'; b.globalAlpha = (a!.tintAmount / 100) * 0.7; b.fillStyle = a!.tint; b.fillRect(0, 0, W, H); b.globalAlpha = 1; }
  if (a!.fade) { b.globalCompositeOperation = 'lighten'; b.fillStyle = `rgba(60,56,64,${(a!.fade / 100) * 0.9})`; b.fillRect(0, 0, W, H); }
  if (a!.vignette) {
    b.globalCompositeOperation = 'source-atop';
    const g = b.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) / 2);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${(a!.vignette / 100) * 0.85})`);
    b.fillStyle = g;
    b.fillRect(0, 0, W, H);
  }
  b.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.filter = `brightness(${a!.brightness}%) contrast(${a!.contrast}%) saturate(${a!.saturation}%) hue-rotate(${a!.hue}deg) sepia(${a!.sepia ?? 0}%) blur(${(a!.blur * k).toFixed(1)}px)`;
  ctx.drawImage(sceneBuf, 0, 0);
  ctx.restore();
}

/** Draw the whole project at time t (seconds). */
export function renderFrame(ctx: Ctx, p: Project, t: number, o: RenderOpts) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.filter = 'none';
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(o.scale, 0, 0, o.scale, 0, 0);
  if (!p.scenes.length) return;
  const { index, local } = sceneAt(p, t);
  const s = p.scenes[index]!, tr = s.transition;
  if (index === 0 || tr.kind === 'cut' || local >= tr.dur || tr.dur <= 0) return drawScene(ctx, p, s, local, o);
  const prev = p.scenes[index - 1]!, k = easeBy(tr.ease ?? 'smooth', clamp01(local / tr.dur)), w = p.w, h = p.h;
  const layer = (fn: () => void) => {
    ctx.save();
    fn();
    ctx.restore();
  };
  switch (tr.kind) {
    case 'fade':
      layer(() => drawScene(ctx, p, prev, prev.duration, o));
      layer(() => { ctx.globalAlpha = k; drawScene(ctx, p, s, local, o); });
      break;
    case 'fade-black':
    case 'fade-white': {
      const col = tr.kind === 'fade-black' ? '#000' : '#fff';
      if (k < 0.5) layer(() => drawScene(ctx, p, prev, prev.duration, o));
      else layer(() => drawScene(ctx, p, s, local, o));
      layer(() => { ctx.globalAlpha = 1 - Math.abs(k - 0.5) * 2; ctx.fillStyle = col; ctx.fillRect(0, 0, w, h); });
      break;
    }
    case 'slide-left':
    case 'slide-right':
    case 'slide-up':
    case 'slide-down': {
      const [dx, dy] = tr.kind === 'slide-left' ? [-w, 0] : tr.kind === 'slide-right' ? [w, 0] : tr.kind === 'slide-up' ? [0, -h] : [0, h];
      layer(() => { ctx.translate(k * dx, k * dy); drawScene(ctx, p, prev, prev.duration, o); });
      layer(() => { ctx.translate((k - 1) * dx, (k - 1) * dy); drawScene(ctx, p, s, local, o); });
      break;
    }
    case 'cover-left':
    case 'cover-up':
      layer(() => drawScene(ctx, p, prev, prev.duration, o));
      layer(() => { ctx.translate(tr.kind === 'cover-left' ? (1 - k) * w : 0, tr.kind === 'cover-up' ? (1 - k) * h : 0); drawScene(ctx, p, s, local, o); });
      break;
    case 'wipe-rtl':
    case 'wipe-up':
    case 'wipe-down':
      layer(() => drawScene(ctx, p, prev, prev.duration, o));
      layer(() => {
        ctx.beginPath();
        if (tr.kind === 'wipe-rtl') ctx.rect(w * (1 - k), 0, w * k, h);
        else if (tr.kind === 'wipe-up') ctx.rect(0, h * (1 - k), w, h * k);
        else ctx.rect(0, 0, w, h * k);
        ctx.clip();
        drawScene(ctx, p, s, local, o);
      });
      break;
    case 'zoom-out':
      layer(() => { ctx.globalAlpha = 1 - k; ctx.translate(w / 2, h / 2); ctx.scale(1 - k * 0.3, 1 - k * 0.3); ctx.translate(-w / 2, -h / 2); drawScene(ctx, p, prev, prev.duration, o); });
      layer(() => { ctx.globalAlpha = k; ctx.translate(w / 2, h / 2); ctx.scale(1.25 - 0.25 * k, 1.25 - 0.25 * k); ctx.translate(-w / 2, -h / 2); drawScene(ctx, p, s, local, o); });
      break;
    case 'iris':
      layer(() => drawScene(ctx, p, prev, prev.duration, o));
      layer(() => { ctx.beginPath(); ctx.arc(w / 2, h / 2, Math.hypot(w, h) * 0.5 * k, 0, Math.PI * 2); ctx.clip(); drawScene(ctx, p, s, local, o); });
      break;
    case 'spin':
      layer(() => { ctx.globalAlpha = 1 - k; ctx.translate(w / 2, h / 2); ctx.rotate(k * Math.PI * 0.5); ctx.scale(1 - k * 0.5, 1 - k * 0.5); ctx.translate(-w / 2, -h / 2); drawScene(ctx, p, prev, prev.duration, o); });
      layer(() => { ctx.globalAlpha = k; ctx.translate(w / 2, h / 2); ctx.rotate((k - 1) * Math.PI * 0.5); ctx.scale(0.5 + 0.5 * k, 0.5 + 0.5 * k); ctx.translate(-w / 2, -h / 2); drawScene(ctx, p, s, local, o); });
      break;
    case 'doors':
      layer(() => drawScene(ctx, p, s, local, o));
      layer(() => { ctx.beginPath(); ctx.rect(0, 0, (w / 2) * (1 - k), h); ctx.clip(); ctx.translate(-k * w * 0.5, 0); drawScene(ctx, p, prev, prev.duration, o); });
      layer(() => { ctx.beginPath(); ctx.rect(w / 2 + (w / 2) * k, 0, (w / 2) * (1 - k), h); ctx.clip(); ctx.translate(k * w * 0.5, 0); drawScene(ctx, p, prev, prev.duration, o); });
      break;
    case 'clock':
      layer(() => drawScene(ctx, p, prev, prev.duration, o));
      layer(() => { ctx.beginPath(); ctx.moveTo(w / 2, h / 2); ctx.arc(w / 2, h / 2, Math.hypot(w, h), -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.closePath(); ctx.clip(); drawScene(ctx, p, s, local, o); });
      break;
    case 'zoom':
      layer(() => { ctx.globalAlpha = 1 - k; ctx.translate(w / 2, h / 2); ctx.scale(1 + k * 0.35, 1 + k * 0.35); ctx.translate(-w / 2, -h / 2); drawScene(ctx, p, prev, prev.duration, o); });
      layer(() => { ctx.globalAlpha = k; ctx.translate(w / 2, h / 2); ctx.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k); ctx.translate(-w / 2, -h / 2); drawScene(ctx, p, s, local, o); });
      break;
    case 'wipe':
      layer(() => drawScene(ctx, p, prev, prev.duration, o));
      layer(() => { ctx.beginPath(); ctx.rect(0, 0, w * k, h); ctx.clip(); drawScene(ctx, p, s, local, o); });
      break;
    case 'blur':
      layer(() => { ctx.globalAlpha = 1 - k; ctx.filter = `blur(${(k * 30).toFixed(1)}px)`; drawScene(ctx, p, prev, prev.duration, o); });
      layer(() => { ctx.globalAlpha = k; ctx.filter = `blur(${((1 - k) * 30).toFixed(1)}px)`; drawScene(ctx, p, s, local, o); });
      break;
  }
}

/** The top-most layer under a point (project pixels) that is showing at this moment. */
export function hitTest(s: Scene, local: number, px: number, py: number): Layer | null {
  for (let i = s.layers.length - 1; i >= 0; i--) {
    const l = s.layers[i]!;
    if (l.hidden || local < l.start || local > l.end) continue;
    const a = (-l.rotation * Math.PI) / 180, dx = px - l.x, dy = py - l.y;
    const x = dx * Math.cos(a) - dy * Math.sin(a), y = dx * Math.sin(a) + dy * Math.cos(a);
    const pad = Math.max(8, l.kind === 'shape' && (l.shape === 'line' || l.shape === 'arrow') ? 20 : 0);
    if (Math.abs(x) <= l.w / 2 + pad && Math.abs(y) <= l.h / 2 + pad) return l;
  }
  return null;
}

/** A small picture of the project (projects list). */
export function renderThumb(p: Project, width = 360): string {
  const c = document.createElement('canvas');
  const k = width / p.w;
  c.width = width;
  c.height = Math.round(p.h * k);
  const s0 = p.scenes[0];
  const t = p.cover !== undefined ? Math.min(p.cover, Math.max(0, totalDuration(p) - 0.01)) : s0 ? Math.min(s0.duration * 0.6, Math.max(...s0.layers.map((l) => l.start + l.anim.inDur), 0.5) + 0.05) : 0;
  renderFrame(c.getContext('2d')!, p, t, { scale: k, loopScale: 1 });
  return c.toDataURL('image/jpeg', 0.75);
}
