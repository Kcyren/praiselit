/**
 * Drawing shapes, icons and box effects the same way on the slide (SVG and CSS), in PDFs (canvas) and in PowerPoint
 * (as pictures, for shapes PowerPoint has no match for).
 */
import type { CSSProperties } from 'react';
import { withAlpha, type BoxDeco, type Dash, type SlideShape } from './sets';

export type P = [number, number];

const starPoints = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 19 : 50;
  const a = (Math.PI / 5) * i - Math.PI / 2;
  return `${(50 + r * Math.cos(a)).toFixed(1)},${(52 + r * Math.sin(a)).toFixed(1)}`;
}).join(' ');
/** The first shapes (rectangle… star): polygons in a 100 × 100 box. */
export const SHAPE_POINTS: Partial<Record<SlideShape['kind'], string>> = {
  triangle: '50,0 100,100 0,100',
  arrow: '0,30 62,30 62,0 100,50 62,100 62,70 0,70',
  star: starPoints,
  line: '',
};

/** A shape's outline as an SVG path, in its own box (100 × 100, or 24 × 24 for icons). Null: drawn as a box (rectangle, oval, frame). */
export function shapePath(s: SlideShape): { d: string; box: number; open: boolean; icon: boolean } | null {
  if (s.kind === 'icon') return { d: s.d ?? '', box: 24, open: true, icon: true };
  if (s.kind === 'path') return { d: s.d ?? '', box: 100, open: !!s.open, icon: false };
  if (s.kind === 'line') return { d: 'M0 50 L100 50', box: 100, open: true, icon: false };
  const p = SHAPE_POINTS[s.kind];
  if (p) return { d: `M${p.split(' ').map((xy) => xy.replace(',', ' ')).join(' L')} Z`, box: 100, open: false, icon: false };
  return null;
}

/** Where a path starts and ends, and the direction it leaves and arrives (for arrow heads). Absolute commands only. */
export function pathEnds(d: string): { a: P; a2: P; z: P; z2: P } | null {
  const tk = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? [];
  const pts: P[] = [];
  let i = 0, cmd = '', cur: P = [0, 0];
  const num = () => Number(tk[i++]);
  while (i < tk.length) {
    if (/[a-zA-Z]/.test(tk[i]!)) cmd = tk[i++]!;
    else if (!cmd || cmd === 'Z' || cmd === 'z') return null;
    switch (cmd) {
      case 'M': cur = [num(), num()]; pts.push(cur); cmd = 'L'; break;
      case 'L': cur = [num(), num()]; pts.push(cur); break;
      case 'H': cur = [num(), cur[1]]; pts.push(cur); break;
      case 'V': cur = [cur[0], num()]; pts.push(cur); break;
      case 'C': { const c1: P = [num(), num()], c2: P = [num(), num()]; cur = [num(), num()]; pts.push(c1, c2, cur); break; }
      case 'S': case 'Q': { const c: P = [num(), num()]; cur = [num(), num()]; pts.push(c, cur); break; }
      case 'T': cur = [num(), num()]; pts.push(cur); break;
      case 'A': { num(); num(); num(); num(); num(); cur = [num(), num()]; pts.push(cur); break; }
      case 'Z': case 'z': break;
      default: return null;
    }
  }
  if (pts.length < 2) return null;
  const far = (p: P, q: P) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) > 0.01;
  const a = pts[0]!, z = pts[pts.length - 1]!;
  const a2 = pts.find((p) => far(p, a)) ?? z;
  const z2 = [...pts].reverse().find((p) => far(p, z)) ?? a;
  return { a, a2, z, z2 };
}

/** An arrow head at `tip`, pointing away from `from` (pixels): its three corners. */
export function arrowHead(tip: P, from: P, size: number): P[] {
  const dx = tip[0] - from[0], dy = tip[1] - from[1], len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len, bx = tip[0] - ux * size, by = tip[1] - uy * size;
  return [tip, [bx - uy * size * 0.55, by + ux * size * 0.55], [bx + uy * size * 0.55, by - ux * size * 0.55]];
}

/** Line dashes for an outline this wide (pixels), or null for a solid line. */
export function dashArray(dash: Dash | undefined, lw: number): number[] | null {
  if (!dash || dash === 'solid') return null;
  const w = Math.max(1, lw);
  return dash === 'dot' ? [w, w * 1.6] : dash === 'dash' ? [w * 4, w * 3] : dash === 'dashdot' ? [w * 4, w * 2, w, w * 2] : [w * 8, w * 3];
}
export const DASH_CSS: Record<Dash, string> = { solid: 'solid', dot: 'dotted', dash: 'dashed', dashdot: 'dashed', long: 'dashed' };

/** Shadow offsets and blur in points, by kind. */
export const SHADOW: Record<'br' | 'b' | 'c' | 'inner', [number, number, number]> = { br: [4, 4, 6], b: [0, 6, 8], c: [0, 0, 10], inner: [2, 2, 6] };
const shadowColor = (d: BoxDeco) => d.shadowColor ?? 'rgba(0,0,0,0.6)';

/** Shadow and glow as a CSS filter (follows any outline: shapes, icons, pictures, words). */
export function effectFilter(d: BoxDeco, pt: (n: number) => number): string | undefined {
  const parts: string[] = [];
  if (d.shadow && d.shadow !== 'inner') {
    const [x, y, b] = SHADOW[d.shadow];
    parts.push(`drop-shadow(${pt(x)}px ${pt(y)}px ${pt(b)}px ${shadowColor(d)})`);
  }
  if (d.glow) parts.push(`drop-shadow(0 0 ${pt(d.glow.size)}px ${d.glow.color})`, `drop-shadow(0 0 ${pt(d.glow.size / 2)}px ${d.glow.color})`);
  return parts.length ? parts.join(' ') : undefined;
}
/** An inner shadow (boxes only), as a CSS box-shadow. */
export const innerShadow = (d: BoxDeco, pt: (n: number) => number) => {
  const [x, y, b] = SHADOW.inner;
  return d.shadow === 'inner' ? `inset ${pt(x)}px ${pt(y)}px ${pt(b)}px ${shadowColor(d)}` : undefined;
};
/** Soft edges (fade at the sides) and a reflection below, as CSS. */
export function softAndReflect(d: BoxDeco, pt: (n: number) => number, oval = false): CSSProperties {
  const css: CSSProperties = {};
  if (d.soft) {
    const s = pt(d.soft);
    const m = oval
      ? `radial-gradient(closest-side, #000 calc(100% - ${s}px), transparent)`
      : `linear-gradient(to right, transparent, #000 ${s}px, #000 calc(100% - ${s}px), transparent), linear-gradient(to bottom, transparent, #000 ${s}px, #000 calc(100% - ${s}px), transparent)`;
    Object.assign(css, { WebkitMaskImage: m, maskImage: m, ...(oval ? {} : { WebkitMaskComposite: 'source-in', maskComposite: 'intersect' }) });
  }
  if (d.reflect) (css as Record<string, string>).WebkitBoxReflect = `below ${pt(2)}px linear-gradient(transparent ${Math.round((1 - d.reflect) * 100)}%, rgba(255,255,255,0.45))`;
  return css;
}

/** The fill as CSS: a colour, a gradient, or nothing. */
export function fillCss(d: BoxDeco): string | undefined {
  if (!d.fill) return undefined;
  if (d.grad) return `linear-gradient(${d.grad.angle}deg, ${withAlpha(d.fill, d.clear)}, ${withAlpha(d.grad.to, d.clear)})`;
  return withAlpha(d.fill, d.clear);
}

/** Colours for the Fill and Outline menus: a row of theme colours with lighter and darker shades, and standard colours. */
export const THEME_COLORS = ['#FFFFFF', '#000000', '#E7E6E6', '#44546A', '#4472C4', '#ED7D31', '#A5A5A5', '#FFC000', '#5B9BD5', '#70AD47'];
export const STANDARD_COLORS = ['#C00000', '#FF0000', '#FFC000', '#FFFF00', '#92D050', '#00B050', '#00B0F0', '#0070C0', '#002060', '#7030A0'];
/** A colour mixed toward white (t > 0) or black (t < 0). */
export function shade(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((c) => Math.round(t > 0 ? c + (255 - c) * t : c * (1 + t)));
  return `#${ch.map((c) => c.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}
/** Five shades under each theme colour, like PowerPoint's menu. */
export function themeShades(hex: string): string[] {
  const n = parseInt(hex.slice(1), 16), lum = ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255;
  const steps = lum > 0.85 ? [-0.05, -0.15, -0.25, -0.35, -0.5] : lum < 0.15 ? [0.5, 0.35, 0.25, 0.15, 0.05] : [0.8, 0.6, 0.4, -0.25, -0.5];
  return steps.map((t) => shade(hex, t));
}

/**
 * Draw a shape on a canvas (PDFs, and pictures of shapes for PowerPoint): fill or gradient, outline and dashes, arrow
 * heads, shadow and glow, turned and flipped. Pictures inside frames are drawn by the caller between `clip` steps.
 */
export function drawShapeOn(c: CanvasRenderingContext2D, sh: SlideShape, x: number, y: number, w: number, h: number, ptPx: (n: number) => number, picture?: (clip: Path2D) => void): void {
  c.save();
  if (sh.rot || sh.flipH || sh.flipV) {
    c.translate(x + w / 2, y + h / 2);
    if (sh.rot) c.rotate((sh.rot * Math.PI) / 180);
    c.scale(sh.flipH ? -1 : 1, sh.flipV ? -1 : 1);
    c.translate(-(x + w / 2), -(y + h / 2));
  }
  const sp = shapePath(sh);
  const path = new Path2D();
  let open = false, icon = false;
  if (sp) {
    open = sp.open; icon = sp.icon;
    if (icon) {
      const k = Math.min(w, h) / 24;
      path.addPath(new Path2D(sp.d), new DOMMatrix().translate(x + (w - 24 * k) / 2, y + (h - 24 * k) / 2).scale(k, k));
    } else path.addPath(new Path2D(sp.d), new DOMMatrix().translate(x, y).scale(w / 100, h / 100));
  } else if (sh.kind === 'ellipse') path.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  else if (sh.kind === 'round') path.roundRect(x, y, w, h, Math.min(w, h) * 0.18);
  else path.rect(x, y, w, h);
  if (sh.shadow && sh.shadow !== 'inner') {
    const [ox, oy, b] = SHADOW[sh.shadow];
    c.shadowColor = sh.shadowColor ?? 'rgba(0,0,0,0.6)'; c.shadowOffsetX = ptPx(ox); c.shadowOffsetY = ptPx(oy); c.shadowBlur = ptPx(b);
  } else if (sh.glow) {
    c.shadowColor = sh.glow.color; c.shadowBlur = ptPx(sh.glow.size) * 1.5;
  }
  const paint = (): string | CanvasGradient | undefined => {
    if (!sh.fill) return undefined;
    if (!sh.grad) return withAlpha(sh.fill, sh.clear);
    const a = ((sh.grad.angle - 90) * Math.PI) / 180, r = Math.hypot(w, h) / 2, cx = x + w / 2, cy = y + h / 2;
    const g = c.createLinearGradient(cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    g.addColorStop(0, withAlpha(sh.fill, sh.clear)); g.addColorStop(1, withAlpha(sh.grad.to, sh.clear));
    return g;
  };
  if (icon) {
    c.strokeStyle = sh.fill ?? '#FFFFFF'; c.lineWidth = (sh.lineW ?? 2) * (Math.min(w, h) / 24); c.lineCap = 'round'; c.lineJoin = 'round';
    c.stroke(path);
    c.restore();
    return;
  }
  const fill = paint();
  if (fill && !open) { c.fillStyle = fill; c.fill(path, 'evenodd'); }
  c.shadowColor = 'transparent';
  if (picture) { c.save(); c.clip(path, 'evenodd'); picture(path); c.restore(); }
  const lineColor = sh.line ?? (open ? sh.fill ?? '#FFFFFF' : undefined);
  if (lineColor) {
    const lw = Math.max(1, ptPx(sh.lineW ?? (open ? 3 : 2)));
    c.strokeStyle = lineColor; c.lineWidth = lw; c.lineJoin = 'round'; c.lineCap = open ? 'round' : 'butt';
    const da = dashArray(sh.dash, lw);
    if (da) c.setLineDash(da);
    c.stroke(path);
    c.setLineDash([]);
    if (sp && open && (sh.head === 'arrow' || sh.tail === 'arrow')) {
      const e = pathEnds(sp.d);
      if (e) {
        const P = ([px, py]: P): P => [x + (px / 100) * w, y + (py / 100) * h];
        c.fillStyle = lineColor;
        for (const [on, tip, from] of [[sh.head === 'arrow', e.a, e.a2], [sh.tail === 'arrow', e.z, e.z2]] as const) {
          if (!on) continue;
          const pts = arrowHead(P(tip), P(from), Math.max(6, lw * 3.5));
          c.beginPath(); c.moveTo(...pts[0]!); c.lineTo(...pts[1]!); c.lineTo(...pts[2]!); c.closePath(); c.fill();
        }
      }
    }
  }
  c.restore();
}
